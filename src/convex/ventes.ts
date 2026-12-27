import {
	internalMutation,
	mutation,
	query,
	type MutationCtx,
	type QueryCtx
} from './_generated/server';
import { v } from 'convex/values';
import { paginationOptsValidator } from 'convex/server';
import { canManageEmployes, canWriteCrm, getCurrentUser } from './permissions';
import { canViewAllCrm, isUserInScope, visibleAgencyIds } from './access';
import type { Doc, Id } from './_generated/dataModel';
import { attribuerQgVenteBinome } from './qg';

const produitValidator = v.object({
	produit: v.string(),
	// TVA optionnelle uniquement pour les lignes de ventes historiques.
	tva: v.optional(v.number()),
	montantHT: v.number()
});

const roundCents = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;

// Mode de paiement d'une vente : comptant, ou financement (dossier FI).
const paiementValidator = v.optional(v.union(v.literal('comptant'), v.literal('financement')));

// Avancement du dossier après la vente (case « Suivi » du tableau).
// Seuls les deux états finaux se choisissent ; ils se déduisent des dates.
const suiviValidator = v.union(v.literal('métrée'), v.literal('posée'));

// Nom affiché d'un utilisateur (même format que celui stocké dans vendeurName).
function userName(u: { firstName?: string; lastName?: string; email?: string }): string {
	return `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email || 'Commercial';
}

/**
 * Un commercial peut agir sur ses propres fiches (créateur du contact ou
 * commercial rattaché au RDV), même s'il n'a pas le rôle « écriture CRM ».
 * Les managers gardent l'accès à tout leur périmètre via canWriteCrm.
 */
function peutEcrireContact(user: Doc<'users'>, contact: Doc<'contacts'>): boolean {
	if (contact.createdBy === user._id) return true;
	if (contact.followUp?.commercialId === user._id) return true;
	const myName = userName(user).trim().toLowerCase();
	return (
		!!contact.followUp?.commercial && contact.followUp.commercial.trim().toLowerCase() === myName
	);
}

// Index des utilisateurs, pour afficher « Vendu par X et Y » et retrouver un
// commercial rattaché à partir du nom historique stocké dans le contact.
type People = {
	names: Map<Id<'users'>, string>;
	byName: Map<string, Id<'users'>>;
};

async function loadPeople(ctx: QueryCtx): Promise<People> {
	const users = await ctx.db.query('users').collect();
	const names = new Map<Id<'users'>, string>();
	const byName = new Map<string, Id<'users'>>();
	for (const u of users) {
		const nom = userName(u);
		names.set(u._id, nom);
		byName.set(nom.trim().toLowerCase(), u._id);
		if (u.email) byName.set(u.email.trim().toLowerCase(), u._id);
	}
	return { names, byName };
}

// Binôme d'une vente : les personnes figées sur la vente (`binomeIds`). Pour les
// ventes antérieures à ce champ, on retombe sur l'ancien binôme (commercial
// rattaché au RDV, à défaut vendeur + créateur du contact), mais toujours limité
// à deux personnes. On n'agrège jamais les vendeurs des autres ventes du même
// client : c'est ce qui affichait un troisième « associé ».
function binomeIdsOf(
	vente: Doc<'ventes'>,
	contact: Doc<'contacts'> | undefined,
	byName?: Map<string, Id<'users'>>
): Id<'users'>[] {
	const stored = (vente.binomeIds ?? []).filter((id): id is Id<'users'> => !!id);
	if (stored.length > 0) return [...new Set(stored)].slice(0, 2);

	const nomRattache = contact?.followUp?.commercial?.trim().toLowerCase();
	const rattache =
		contact?.followUp?.commercialId ?? (nomRattache ? byName?.get(nomRattache) : undefined);
	const principal = rattache ?? vente.vendeurId;
	const ids = [principal, contact?.createdBy].filter((id): id is Id<'users'> => !!id);
	return [...new Set(ids)].slice(0, 2);
}

function binomeNamesOf(
	vente: Doc<'ventes'>,
	contact: Doc<'contacts'> | undefined,
	people: People
): string[] {
	const noms = binomeIdsOf(vente, contact, people.byName)
		.map((id) => people.names.get(id))
		.filter((nom): nom is string => !!nom);
	return noms.length > 0 ? noms : [vente.vendeurName];
}

// Binôme à enregistrer sur une vente. Le binôme choisi dans le formulaire fait
// foi ; sinon on fige le binôme courant du dossier : le commercial rattaché au
// RDV, à défaut le vendeur, avec le créateur du contact. Deux personnes maximum.
async function binomePourVente(
	ctx: MutationCtx,
	contact: Doc<'contacts'>,
	vendeurId: Id<'users'>,
	demande?: Id<'users'>[]
): Promise<Id<'users'>[]> {
	if (demande && demande.length > 0) {
		const choisis = [...new Set(demande)].slice(0, 2);
		for (const id of choisis) {
			const vendeur = await ctx.db.get(id);
			if (!vendeur || vendeur.statut === 'viré') throw new Error('Vendeur introuvable ou inactif.');
			if (contact.agencyId && vendeur.agencyId !== contact.agencyId) {
				throw new Error('Les vendeurs doivent appartenir à l’agence du contact.');
			}
		}
		const ids = choisis.includes(vendeurId)
			? [vendeurId, ...choisis.filter((id) => id !== vendeurId)]
			: [vendeurId, ...choisis];
		return [...new Set(ids)].slice(0, 2);
	}

	const users = await ctx.db.query('users').collect();
	const byName = new Map<string, Id<'users'>>();
	for (const u of users) {
		const nom = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
		if (nom) byName.set(nom.toLowerCase(), u._id);
		if (u.email) byName.set(u.email.toLowerCase(), u._id);
	}
	const nomRattache = contact.followUp?.commercial?.trim().toLowerCase();
	const rattache =
		contact.followUp?.commercialId ?? (nomRattache ? byName.get(nomRattache) : undefined);
	const principal = rattache ?? vendeurId;
	const ids = [principal, contact.createdBy].filter((id): id is Id<'users'> => !!id);
	return [...new Set(ids)].slice(0, 2);
}

// Suivi du dossier technique, déduit des seules dates : une pose encore à venir
// est « pose programmée », du jour ou passée c'est « posée » (état final).
// Même règle pour le métrage. Aucune date ⇒ pas de suivi.
function suiviDepuisDates(
	dateMetrage: string | undefined,
	datePose: string | undefined
): 'posée' | 'pose programmée' | 'métrée' | 'métré programmé' | undefined {
	const jour = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
	if (datePose) return datePose > jour ? 'pose programmée' : 'posée';
	if (dateMetrage) return dateMetrage > jour ? 'métré programmé' : 'métrée';
	return undefined;
}

type ProduitVente = { produit: string; tva?: number; montantHT: number };

type NouvelleVente = {
	contact: Doc<'contacts'>;
	vendeurId: Id<'users'>;
	vendeurName: string;
	produits: ProduitVente[];
	totalHT?: number;
	totalTTC?: number;
	date?: number;
	statut?: 'en attente' | 'valide' | 'erreur' | 'annulée';
	suivi?: 'métrée' | 'posée';
	confortee?: boolean;
	paiement?: 'comptant' | 'financement';
	fiStatut?: 'en attente' | 'accepté' | 'refusé';
	fiAccepte?: boolean;
	binomeIds?: Id<'users'>[];
	agencyId?: Id<'agences'>;
};

/**
 * Crée une vente et met à jour la fiche : le contact devient client et, quand
 * un RDV existe, il passe « vendu ». Point d'entrée unique partagé par la
 * saisie directe (addVente) et la conversion d'un devis, pour que les deux
 * chemins produisent exactement la même vente (binôme figé, totaux, agence).
 */
export async function insererVente(ctx: MutationCtx, args: NouvelleVente): Promise<Id<'ventes'>> {
	const { contact } = args;
	if (contact.deletedAt) throw new Error('Contact introuvable.');
	if (args.produits.length === 0) throw new Error('Ajoute au moins un produit.');
	if (
		args.produits.some(
			(p) =>
				!p.produit.trim() ||
				!Number.isFinite(p.montantHT) ||
				p.montantHT < 0 ||
				(p.tva !== undefined && (!Number.isFinite(p.tva) || p.tva < 0))
		)
	) {
		throw new Error('Les produits et montants de la vente sont invalides.');
	}
	if (args.date !== undefined && (!Number.isFinite(args.date) || args.date <= 0)) {
		throw new Error('Date de vente invalide.');
	}

	const totalHT = roundCents(
		args.totalHT ?? args.produits.reduce((sum, p) => sum + p.montantHT, 0)
	);
	const totalTTC = roundCents(
		args.totalTTC ??
			totalHT + args.produits.reduce((sum, p) => sum + (p.montantHT * (p.tva ?? 0)) / 100, 0)
	);
	if (!Number.isFinite(totalHT) || totalHT <= 0)
		throw new Error('Le total HT doit être supérieur à zéro.');
	if (!Number.isFinite(totalTTC) || totalTTC < totalHT) {
		throw new Error('Le total TTC doit être supérieur ou égal au total HT.');
	}
	const fiStatut =
		args.paiement === 'financement'
			? (args.fiStatut ?? (args.fiAccepte ? 'accepté' : 'en attente'))
			: undefined;
	const binomeIds = await binomePourVente(ctx, contact, args.vendeurId, args.binomeIds);

	const venteId = await ctx.db.insert('ventes', {
		statutChangedAt: Date.now(),
		contactId: contact._id,
		vendeurId: args.vendeurId,
		vendeurName: args.vendeurName,
		binomeIds,
		statut: args.statut ?? 'valide',
		...(args.suivi ? { suivi: args.suivi } : {}),
		date: args.date ?? Date.now(),
		produits: args.produits.map(({ produit, montantHT }) => ({ produit, montantHT })),
		totalHT,
		totalTTC,
		...(args.confortee !== undefined ? { confortee: args.confortee } : {}),
		...(args.paiement ? { paiement: args.paiement } : {}),
		...(fiStatut ? { fiStatut, fiAccepte: fiStatut === 'accepté' } : {}),
		agencyId: args.agencyId ?? contact.agencyId
	});

	if (!contact.isClient) {
		await ctx.db.patch(contact._id, { isClient: true });
	}
	// Le RDV devient « vendu » dès qu'une vente est enregistrée. Son état n'est
	// volontairement jamais recalculé ensuite : annuler ou supprimer la vente ne
	// rouvre pas un RDV qui a vendu.
	if (contact.followUp?.type === 'rdv' && contact.followUp.status !== 'vendu') {
		await ctx.db.patch(contact._id, {
			followUp: { ...contact.followUp, status: 'vendu' }
		});
	}
	// QG : le binôme (vendeur + partenaire) gagne l'XP du déballe et de la vente.
	if ((args.statut ?? 'valide') === 'valide') {
		try {
			const membres = [...new Set([args.vendeurId, ...binomeIds])];
			const agence = args.agencyId ?? contact.agencyId;
			await attribuerQgVenteBinome(ctx, {
				venteId: String(venteId),
				contactId: String(contact._id),
				userIds: membres,
				agencyId: agence,
				kind: 'deballe',
				totalHT
			});
			await attribuerQgVenteBinome(ctx, {
				venteId: String(venteId),
				contactId: String(contact._id),
				userIds: membres,
				agencyId: agence,
				kind: 'vente',
				totalHT
			});
		} catch {
			// le gain QG ne doit pas bloquer l'enregistrement de la vente
		}
	}
	return venteId;
}

function produitDepuisTotaux(produit: string, totalHT: number, totalTTC: number): ProduitVente {
	const ht = roundCents(totalHT);
	const ttc = roundCents(totalTTC);
	if (!produit.trim()) throw new Error('Choisis une famille de produit.');
	if (!Number.isFinite(ht) || ht <= 0) throw new Error('Le total HT doit être supérieur à zéro.');
	if (!Number.isFinite(ttc) || ttc < ht) {
		throw new Error('Le total TTC doit être supérieur ou égal au total HT.');
	}
	return { produit: produit.trim(), montantHT: ht };
}

async function managerCanAccessContact(
	ctx: QueryCtx,
	user: Doc<'users'>,
	contact: Doc<'contacts'> | null | undefined,
	roleCheck: (user: Doc<'users'>) => boolean
): Promise<boolean> {
	if (!contact?.agencyId || !roleCheck(user)) return false;
	const agencies = await visibleAgencyIds(ctx, user);
	return agencies === null || agencies.has(contact.agencyId as Id<'agences'>);
}

async function canManageVenteInScope(
	ctx: QueryCtx,
	user: Doc<'users'>,
	vente: Doc<'ventes'>,
	contact: Doc<'contacts'> | null | undefined
): Promise<boolean> {
	if (vente.vendeurId === user._id || (vente.binomeIds ?? []).includes(user._id)) return true;
	if (contact?.createdBy === user._id) return true;
	return managerCanAccessContact(ctx, user, contact, canManageEmployes);
}

// Ajoute une vente à un contact : le contact devient un client.
// Le vendeur est l'utilisateur connecté par défaut, ou le commercial choisi (vendeurId).
// État du dossier de financement : en attente, accepté par l'organisme ou refusé.
const fiStatutValidator = v.union(
	v.literal('en attente'),
	v.literal('accepté'),
	v.literal('refusé')
);

export const addVente = mutation({
	args: {
		contactId: v.id('contacts'),
		produit: v.string(),
		totalHT: v.number(),
		totalTTC: v.number(),
		vendeurId: v.optional(v.id('users')),
		// Binôme crédité de la vente (1 ou 2 personnes). Absent, le serveur fige
		// le binôme courant du dossier.
		binomeIds: v.optional(v.array(v.id('users'))),
		// Date de la vente (ms) : par défaut maintenant, modifiable pour saisir
		// une vente plus ancienne.
		date: v.optional(v.number()),
		// Suivi commercial : vente confortée, mode de paiement et acceptation du
		// financement (FI) quand le paiement est un financement.
		confortee: v.optional(v.boolean()),
		suivi: v.optional(suiviValidator),
		paiement: paiementValidator,
		fiStatut: v.optional(fiStatutValidator),
		fiAccepte: v.optional(v.boolean())
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const contact = await ctx.db.get(args.contactId);
		if (!contact || contact.deletedAt) {
			throw new Error('Contact introuvable.');
		}
		// Le commercial saisit ses propres ventes ; les managers écrivent sur tout
		// leur périmètre. Le contrôle de rôle seul bloquait tout le monde sauf les
		// managers, qui devaient ressaisir les ventes à leur place.
		const managerCanWrite = await managerCanAccessContact(ctx, user, contact, canWriteCrm);
		if (!managerCanWrite && !peutEcrireContact(user, contact)) {
			throw new Error('Non autorisé.');
		}

		let vendeurId = user._id;
		let vendeurName =
			`${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email || 'Commercial';
		if (args.vendeurId) {
			if (args.vendeurId !== user._id && !managerCanWrite) {
				throw new Error('Non autorisé à choisir un autre vendeur.');
			}
			const vendeur = await ctx.db.get(args.vendeurId);
			if (!vendeur || vendeur.statut === 'viré') {
				throw new Error('Vendeur introuvable.');
			}
			if (contact.agencyId && vendeur.agencyId !== contact.agencyId) {
				throw new Error('Le vendeur doit appartenir à l’agence du contact.');
			}
			vendeurId = vendeur._id;
			vendeurName =
				`${vendeur.firstName ?? ''} ${vendeur.lastName ?? ''}`.trim() ||
				vendeur.email ||
				'Commercial';
		}

		return await insererVente(ctx, {
			contact,
			vendeurId,
			vendeurName,
			produits: [produitDepuisTotaux(args.produit, args.totalHT, args.totalTTC)],
			totalHT: args.totalHT,
			totalTTC: args.totalTTC,
			date: args.date,
			// Une vente est validée dès sa saisie : plus de statut « en attente ».
			statut: 'valide',
			suivi: args.suivi,
			confortee: args.confortee,
			paiement: args.paiement,
			fiStatut: args.fiStatut,
			fiAccepte: args.fiAccepte,
			binomeIds: args.binomeIds,
			agencyId: contact.agencyId ?? user.agencyId
		});
	}
});

// Change le statut d'une vente : en attente (non validée), valide, erreur ou
// annulée. Le vendeur de la vente, le créateur du contact lié ou un manager
// (administrateur, directeur de zone, directeur d'agence) peut le modifier —
// mêmes droits que la modification de la vente (`updateVente`).
export const updateStatut = mutation({
	args: {
		venteId: v.id('ventes'),
		statut: v.union(
			v.literal('en attente'),
			v.literal('valide'),
			v.literal('erreur'),
			v.literal('annulée')
		)
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const vente = await ctx.db.get(args.venteId);
		if (!vente || vente.deletedAt) {
			throw new Error('Vente introuvable.');
		}
		const contact = await ctx.db.get(vente.contactId);
		const allowed = await canManageVenteInScope(ctx, user, vente, contact);
		if (!allowed) {
			throw new Error('Non autorisé.');
		}
		// Le statut du RDV n'est volontairement pas recalculé : un RDV qui a vendu
		// reste « vendu » même si la vente passe ensuite en annulée.
		// Sortir de l'erreur efface aussi le dossier d'erreur : sinon la fiche
		// garderait les documents manquants d'un dossier désormais validé.
		await ctx.db.patch(args.venteId, {
			statut: args.statut,
			statutChangedAt: Date.now(),
			...(args.statut === 'erreur' ? {} : { erreur: undefined })
		});
		// QG : le binôme partage l'XP de la vente et de son annulation.
		const membres = binomeIdsOf(vente, contact ?? undefined);
		const cibles = membres.length ? membres : [vente.vendeurId];
		const agence = vente.agencyId ?? contact?.agencyId;
		try {
			if (args.statut === 'valide' && vente.statut !== 'valide') {
				await attribuerQgVenteBinome(ctx, {
					venteId: String(vente._id),
					contactId: String(vente.contactId),
					userIds: cibles,
					agencyId: agence,
					kind: 'deballe',
					totalHT: vente.totalHT
				});
				await attribuerQgVenteBinome(ctx, {
					venteId: String(vente._id),
					contactId: String(vente.contactId),
					userIds: cibles,
					agencyId: agence,
					kind: 'vente',
					totalHT: vente.totalHT
				});
			} else if (args.statut === 'annulée' && vente.statut === 'valide') {
				// Une vente annulée pénalise les deux membres du binôme.
				await attribuerQgVenteBinome(ctx, {
					venteId: String(vente._id),
					contactId: String(vente.contactId),
					userIds: cibles,
					agencyId: agence,
					kind: 'annulation',
					totalHT: vente.totalHT
				});
			}
		} catch {
			// ne pas bloquer le changement de statut de la vente
		}
	}
});

// Ventes visibles par l'utilisateur connecté, triées de la plus récente à la
// plus ancienne.
//
// Un commercial ne voit que les ventes qui lui sont liées (vendeur, créateur du
// contact, ou commercial lié au RDV). Les managers (animateur, directeur d'agence,
// directeur de zone, administrateur) voient toutes les ventes de leur périmètre et
// peuvent les filtrer par personne (personId, un commercial du périmètre).
export const listVentes = query({
	args: {
		personId: v.optional(v.id('users'))
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);

		const allContacts = await ctx.db.query('contacts').collect();
		const contactMap = new Map(allContacts.map((c) => [c._id, c]));
		// Les ventes archivées — et celles d'une fiche archivée — sortent des
		// listes, des totaux et des exports.
		const allVentes = (await ctx.db.query('ventes').collect()).filter(
			(v) => !v.deletedAt && !contactMap.get(v.contactId)?.deletedAt
		);
		const people = await loadPeople(ctx);

		const build = (ventes: Doc<'ventes'>[]) =>
			ventes
				.map((v) => {
					const contact = contactMap.get(v.contactId);
					const binomeNames = binomeNamesOf(v, contact, people);
					return {
						...v,
						vendeurDisplay: binomeNames.join(' et '),
						binomeNames,
						contactName: contact?.name ?? '—',
						contact: contact
							? {
									...contact,
									createdByName: contact.createdBy ? people.names.get(contact.createdBy) : undefined
								}
							: null
					};
				})
				.sort((a, b) => b.date - a.date);

		// Périmètre manager : toutes les ventes de l'agence/zone, filtrées par personne.
		if (canViewAllCrm(user)) {
			const scopeIds = await visibleAgencyIds(ctx, user);
			let target: Doc<'users'> | null = null;
			let targetName = '';
			if (args.personId) {
				if (!(await isUserInScope(ctx, user, args.personId))) {
					throw new Error('Non autorisé.');
				}
				target = await ctx.db.get(args.personId);
				targetName = target ? `${target.firstName ?? ''} ${target.lastName ?? ''}`.trim() : '';
			}

			const ventes = allVentes.filter((v) => {
				const contact = contactMap.get(v.contactId);
				const agencyId = contact?.agencyId ?? v.agencyId;
				if (!agencyId) return false;
				if (scopeIds !== null && !scopeIds.has(agencyId as Id<'agences'>)) return false;
				if (target) {
					const linked =
						v.vendeurId === target._id ||
						(v.binomeIds ?? []).includes(target._id) ||
						(contact != null && contact.createdBy === target._id) ||
						(!!targetName &&
							!!contact?.followUp?.commercial &&
							contact.followUp.commercial.trim().toLowerCase() === targetName.toLowerCase());
					if (!linked) return false;
				}
				return true;
			});
			return build(ventes);
		}

		// Commercial : uniquement ses ventes (vendeur, créateur du contact, ou
		// commercial lié au RDV).
		const myName = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
		const visibleContactIds = new Set<string>();
		for (const c of allContacts) {
			if (c.deletedAt) continue;
			if (c.createdBy === user._id) visibleContactIds.add(c._id);
			if (myName && c.followUp?.commercial === myName) visibleContactIds.add(c._id);
		}
		const ventes = allVentes.filter(
			(v) =>
				v.vendeurId === user._id ||
				(v.binomeIds ?? []).includes(user._id) ||
				visibleContactIds.has(v.contactId)
		);
		return build(ventes);
	}
});

// Met une vente en erreur (statut « erreur ») avec les documents manquants et
// une note argumentée. Réservé aux managers (admin, directeur de zone, directeur d'agence).
export const setErreur = mutation({
	args: {
		venteId: v.id('ventes'),
		manquants: v.array(v.string()),
		note: v.string()
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		if (!canManageEmployes(user)) {
			throw new Error('Non autorisé : réservé à l’administration.');
		}
		const vente = await ctx.db.get(args.venteId);
		if (!vente || vente.deletedAt) {
			throw new Error('Vente introuvable.');
		}
		const contact = await ctx.db.get(vente.contactId);
		if (!(await managerCanAccessContact(ctx, user, contact, canManageEmployes))) {
			throw new Error('Non autorisé pour cette agence.');
		}
		const managerName =
			`${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email || 'Manager';
		await ctx.db.patch(args.venteId, {
			statut: 'erreur',
			statutChangedAt: Date.now(),
			erreur: {
				manquants: args.manquants,
				note: args.note,
				at: Date.now(),
				par: managerName
			}
		});
	}
});

// Supprime l'erreur d'une vente : la vente repasse en « valide » et l'erreur est effacée.
export const removeErreur = mutation({
	args: { venteId: v.id('ventes') },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		if (!canManageEmployes(user)) {
			throw new Error('Non autorisé : réservé à l’administration.');
		}
		const vente = await ctx.db.get(args.venteId);
		if (!vente || vente.deletedAt) {
			throw new Error('Vente introuvable.');
		}
		const contact = await ctx.db.get(vente.contactId);
		if (!(await managerCanAccessContact(ctx, user, contact, canManageEmployes))) {
			throw new Error('Non autorisé pour cette agence.');
		}
		await ctx.db.patch(args.venteId, {
			statut: 'valide',
			statutChangedAt: Date.now(),
			erreur: undefined
		});
	}
});

// Suppression d'une vente, réservée aux managers (admin, directeur de zone,
// directeur d'agence). Si c'était la dernière vente du contact, il redevient
// un simple contact (isClient à false).
export const removeVente = mutation({
	args: { venteId: v.id('ventes') },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		if (!canManageEmployes(user)) {
			throw new Error('Non autorisé : réservé à l’administration.');
		}
		const vente = await ctx.db.get(args.venteId);
		if (!vente || vente.deletedAt) {
			throw new Error('Vente introuvable.');
		}
		const contact = await ctx.db.get(vente.contactId);
		if (!(await managerCanAccessContact(ctx, user, contact, canManageEmployes))) {
			throw new Error('Non autorisé pour cette agence.');
		}
		// Suppression douce : la vente sort des totaux mais reste auditable. Le
		// contact redevient un simple contact seulement s'il n'a plus aucune vente
		// active. Le RDV, lui, reste « vendu » : supprimer la vente ne rouvre pas
		// un rendez-vous qui avait abouti.
		await ctx.db.patch(args.venteId, { deletedAt: Date.now(), deletedBy: user._id });
		const remaining = await ctx.db
			.query('ventes')
			.withIndex('by_contact', (q) => q.eq('contactId', vente.contactId))
			.collect();
		if (!remaining.some((v) => !v.deletedAt)) {
			await ctx.db.patch(vente.contactId, { isClient: false });
		}
	}
});

// Modifie une vente existante : famille de produit et totaux HT/TTC.
// La ventilation de TVA n'est plus demandée ni recalculée.
// Autorisé au vendeur, au créateur du contact ou aux managers.
export const updateVente = mutation({
	args: {
		venteId: v.id('ventes'),
		produit: v.string(),
		totalHT: v.number(),
		totalTTC: v.number(),
		vendeurId: v.optional(v.id('users')),
		// Binôme de la vente : le formulaire l'envoie tel quel. Absent, il n'est
		// pas modifié (sauf changement de vendeur, où le nouveau vendeur prend la
		// place de l'ancien dans le binôme).
		binomeIds: v.optional(v.array(v.id('users'))),
		// Date de la vente (ms) : corrigeable (la vente se déplace alors dans les
		// statistiques du mois correspondant).
		date: v.optional(v.number()),
		confortee: v.optional(v.boolean()),
		paiement: paiementValidator,
		fiStatut: v.optional(fiStatutValidator),
		fiAccepte: v.optional(v.boolean())
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const vente = await ctx.db.get(args.venteId);
		if (!vente || vente.deletedAt) {
			throw new Error('Vente introuvable.');
		}
		const contact = await ctx.db.get(vente.contactId);
		const allowed = await canManageVenteInScope(ctx, user, vente, contact);
		if (!allowed) {
			throw new Error('Non autorisé.');
		}
		const ligneCalculee = produitDepuisTotaux(args.produit, args.totalHT, args.totalTTC);
		const totalHT = roundCents(args.totalHT);
		const totalTTC = roundCents(args.totalTTC);
		// Une ancienne vente peut avoir plusieurs lignes produit. Tant que la
		// famille principale n'est pas changée, on conserve leurs libellés et répartit
		// le nouveau HT au prorata, avec le dernier centime affecté à la dernière ligne.
		const anciennesLignes = vente.produits ?? [];
		const garderLignes =
			anciennesLignes.length > 1 && anciennesLignes[0]?.produit === ligneCalculee.produit;
		let produits = [ligneCalculee];
		if (garderLignes) {
			const ancienTotal = anciennesLignes.reduce((sum, p) => sum + p.montantHT, 0);
			if (ancienTotal > 0) {
				let restant = totalHT;
				produits = anciennesLignes.map((p, index) => {
					const montantHT =
						index === anciennesLignes.length - 1
							? restant
							: roundCents((totalHT * p.montantHT) / ancienTotal);
					restant = roundCents(restant - montantHT);
					return { produit: p.produit, montantHT };
				});
			}
		}

		const patch: {
			produits: ProduitVente[];
			tvaDetail?: { taux: number; montant: number }[] | undefined;
			totalTVA?: number | undefined;
			totalHT: number;
			totalTTC: number;
			vendeurId?: Id<'users'>;
			vendeurName?: string;
			binomeIds?: Id<'users'>[];
			date?: number;
			confortee?: boolean;
			paiement?: 'comptant' | 'financement';
			fiStatut?: 'en attente' | 'accepté' | 'refusé' | undefined;
			fiAccepte?: boolean | undefined;
		} = {
			produits,
			tvaDetail: undefined,
			totalTVA: undefined,
			totalHT,
			totalTTC
		};

		if (args.date !== undefined) {
			if (!Number.isFinite(args.date) || args.date <= 0) throw new Error('Date de vente invalide.');
			patch.date = args.date;
		}
		if (args.confortee !== undefined) patch.confortee = args.confortee;
		if (args.paiement !== undefined) {
			patch.paiement = args.paiement;
			// Repasser au comptant efface le suivi de financement ; sinon `fiStatut`
			// fait foi et `fiAccepte` reste écrit pour les lectures historiques.
			const fiStatut =
				args.paiement === 'financement'
					? (args.fiStatut ?? (args.fiAccepte ? 'accepté' : 'en attente'))
					: undefined;
			patch.fiStatut = fiStatut;
			patch.fiAccepte = fiStatut ? fiStatut === 'accepté' : undefined;
		}

		let vendeurId = vente.vendeurId;
		if (args.vendeurId && args.vendeurId !== vente.vendeurId) {
			const vendeur = await ctx.db.get(args.vendeurId);
			if (!vendeur || vendeur.statut === 'viré') {
				throw new Error('Vendeur introuvable.');
			}
			if (contact?.agencyId && vendeur.agencyId !== contact.agencyId) {
				throw new Error('Le vendeur doit appartenir à l’agence du contact.');
			}
			vendeurId = vendeur._id;
			patch.vendeurId = vendeur._id;
			patch.vendeurName =
				`${vendeur.firstName ?? ''} ${vendeur.lastName ?? ''}`.trim() ||
				vendeur.email ||
				'Commercial';
		}

		if (contact) {
			if (args.binomeIds !== undefined) {
				// Le formulaire envoie le binôme complet : il fait foi.
				patch.binomeIds = await binomePourVente(ctx, contact, vendeurId, args.binomeIds);
			} else if (vendeurId !== vente.vendeurId) {
				// Changement de vendeur sans choix explicite : le nouveau vendeur
				// remplace l'ancien, le partenaire reste le même.
				const partenaire = binomeIdsOf(vente, contact).find((id) => id !== vente.vendeurId);
				patch.binomeIds = [...new Set([vendeurId, ...(partenaire ? [partenaire] : [])])].slice(
					0,
					2
				);
			}
		}

		await ctx.db.patch(args.venteId, patch);
	}
});

// Confortation : le client a confirmé la vente. Case séparée du suivi
// métrage / pose, modifiable à tout moment depuis la fiche.
export const setConfortation = mutation({
	args: { venteId: v.id('ventes'), confortee: v.boolean() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const vente = await ctx.db.get(args.venteId);
		if (!vente || vente.deletedAt) throw new Error('Vente introuvable.');
		const contact = await ctx.db.get(vente.contactId);
		const allowed = await canManageVenteInScope(ctx, user, vente, contact);
		if (!allowed) throw new Error('Non autorisé.');
		await ctx.db.patch(args.venteId, { confortee: args.confortee });
	}
});

// État du dossier de financement, modifiable directement depuis la fiche :
// en attente, accepté ou refusé. Réservé aux ventes payées en financement.
// Mêmes droits que la vente (vendeur, binôme, créateur du contact, manager).
export const setFiStatut = mutation({
	args: { venteId: v.id('ventes'), fiStatut: fiStatutValidator },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const vente = await ctx.db.get(args.venteId);
		if (!vente || vente.deletedAt) throw new Error('Vente introuvable.');
		if (vente.paiement !== 'financement') {
			throw new Error('Cette vente n’est pas financée.');
		}
		const contact = await ctx.db.get(vente.contactId);
		const allowed = await canManageVenteInScope(ctx, user, vente, contact);
		if (!allowed) throw new Error('Non autorisé.');
		await ctx.db.patch(args.venteId, {
			fiStatut: args.fiStatut,
			// `fiAccepte` reste écrit pour les lectures historiques.
			fiAccepte: args.fiStatut === 'accepté'
		});
	}
});

// Dates du dossier d'une vente : métrage technique et pose, saisies après coup
// depuis la fiche client/vente. Renseigner une date recopie la pose dans
// `datesPoses` pour l'agenda ; vider une date revient en arrière. Poser une
// date de pose vaut métrage fait : la date de métrage est alignée sur la pose
// si elle manque, et l'étape est confirmée d'office. La confirmation est sinon
// remise à zéro à chaque changement de date. Mêmes droits que la vente.
export const setDatesVente = mutation({
	args: {
		venteId: v.id('ventes'),
		dateMetrage: v.optional(v.string()),
		datePose: v.optional(v.string())
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const vente = await ctx.db.get(args.venteId);
		if (!vente || vente.deletedAt) throw new Error('Vente introuvable.');
		const contact = await ctx.db.get(vente.contactId);
		const allowed = await canManageVenteInScope(ctx, user, vente, contact);
		if (!allowed) throw new Error('Non autorisé.');

		const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
		const patch: Record<string, unknown> = {};
		// Les autres dates de pose (posées depuis l'ancien agenda) sont conservées.
		const autresPoses = (vente.datesPoses ?? []).filter((d) => d.id !== 'fiche');

		if (args.dateMetrage !== undefined) {
			if (args.dateMetrage && !isIsoDate(args.dateMetrage)) {
				throw new Error('Date de métrage invalide.');
			}
			patch.dateMetrage = args.dateMetrage || undefined;
			patch.metrageConfirmeAt = undefined;
		}

		if (args.datePose !== undefined) {
			if (args.datePose && !isIsoDate(args.datePose)) {
				throw new Error('Date de pose invalide.');
			}
			patch.datePose = args.datePose || undefined;
			patch.poseConfirmeAt = undefined;
			patch.datesPoses = args.datePose
				? [...autresPoses, { id: 'fiche', date: args.datePose }]
				: autresPoses;
		}

		// Le suivi se déduit des dates et du calendrier, via le même helper que
		// l'agenda et la fiche : une pose encore à venir est « pose programmée »,
		// du jour ou passée elle attend une confirmation explicite.
		const metrage = args.dateMetrage !== undefined ? args.dateMetrage : vente.dateMetrage;
		const pose = args.datePose !== undefined ? args.datePose : vente.datePose;
		// Une pose datée suppose le métrage fait : on aligne la date de métrage
		// quand elle manque et on valide l'étape, sans demander une confirmation
		// supplémentaire pour un travail déjà couvert par la pose.
		if (args.datePose) {
			if (!metrage) patch.dateMetrage = args.datePose;
			patch.metrageConfirmeAt = Date.now();
		}
		patch.suivi = suiviDepuisDates(metrage, pose);

		await ctx.db.patch(args.venteId, patch as never);
	}
});

// Confirme (ou infirme) qu'une étape technique a bien eu lieu. Une date passée
// ne suffit pas : c'est cette validation qui fait passer la pose / le métrage de
// « à confirmer » à « posée » / « métrée ».
export const confirmerEtape = mutation({
	args: {
		venteId: v.id('ventes'),
		etape: v.union(v.literal('metrage'), v.literal('pose')),
		confirme: v.optional(v.boolean())
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const vente = await ctx.db.get(args.venteId);
		if (!vente || vente.deletedAt) throw new Error('Vente introuvable.');
		const contact = await ctx.db.get(vente.contactId);
		const allowed = await canManageVenteInScope(ctx, user, vente, contact);
		if (!allowed) throw new Error('Non autorisé.');

		const confirme = args.confirme !== false;
		if (args.etape === 'metrage') {
			if (confirme && !vente.dateMetrage) throw new Error('Aucune date de métrage à confirmer.');
			await ctx.db.patch(args.venteId, {
				metrageConfirmeAt: confirme ? Date.now() : undefined
			});
		} else {
			if (confirme && !vente.datePose) throw new Error('Aucune date de pose à confirmer.');
			await ctx.db.patch(args.venteId, {
				poseConfirmeAt: confirme ? Date.now() : undefined
			});
		}
	}
});

// Supprime une date de pose affichée dans l'agenda. La date de la fiche est
// recopiée dans `datesPoses` avec l'id « fiche » : la supprimer doit aussi
// vider `datePose` et recalculer le suivi, sinon la pose réapparaît sur la
// fiche alors qu'elle a disparu de l'agenda.
export const removeDatePose = mutation({
	args: { venteId: v.id('ventes'), datePoseId: v.string() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const vente = await ctx.db.get(args.venteId);
		if (!vente || vente.deletedAt) {
			throw new Error('Vente introuvable.');
		}
		const contact = await ctx.db.get(vente.contactId);
		const allowed = await canManageVenteInScope(ctx, user, vente, contact);
		if (!allowed) {
			throw new Error('Non autorisé.');
		}
		const patch: Record<string, unknown> = {
			datesPoses: (vente.datesPoses ?? []).filter((d) => d.id !== args.datePoseId)
		};
		if (args.datePoseId === 'fiche') {
			patch.datePose = undefined;
			patch.poseConfirmeAt = undefined;
			patch.suivi = suiviDepuisDates(vente.dateMetrage, undefined);
		}
		await ctx.db.patch(args.venteId, patch as never);
	}
});

// Supprime la date de métrage d'une vente depuis l'agenda. Le suivi est
// recalculé : une pose déjà saisie, si elle existe, reprend la main.
export const removeDateMetrage = mutation({
	args: { venteId: v.id('ventes') },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const vente = await ctx.db.get(args.venteId);
		if (!vente || vente.deletedAt) {
			throw new Error('Vente introuvable.');
		}
		const contact = await ctx.db.get(vente.contactId);
		const allowed = await canManageVenteInScope(ctx, user, vente, contact);
		if (!allowed) {
			throw new Error('Non autorisé.');
		}
		await ctx.db.patch(args.venteId, {
			dateMetrage: undefined,
			metrageConfirmeAt: undefined,
			suivi: suiviDepuisDates(undefined, vente.datePose)
		});
	}
});

// Maintenance : aligne les dossiers déjà datés avant la règle « une pose vaut
// métrage fait ». Pour toute vente qui a une date de pose sans métrage confirmé
// on recopie la pose en métrage si besoin et on valide l'étape, afin que la
// fiche et les alertes ne réclament plus une confirmation inutile.
export const reparerMetragesPoses = internalMutation({
	args: { dryRun: v.optional(v.boolean()) },
	handler: async (ctx, { dryRun }) => {
		const ventes = await ctx.db.query('ventes').collect();
		const corrigees: { id: Id<'ventes'>; dateMetrage: string }[] = [];
		for (const vente of ventes) {
			if (vente.deletedAt || !vente.datePose || vente.metrageConfirmeAt) continue;
			const dateMetrage = vente.dateMetrage ?? vente.datePose;
			corrigees.push({ id: vente._id, dateMetrage });
			if (dryRun) continue;
			await ctx.db.patch(vente._id, { dateMetrage, metrageConfirmeAt: Date.now() });
		}
		return { total: corrigees.length, corrigees };
	}
});

// Maintenance : initialise la confirmation des étapes déjà passées avant
// l'arrivée des alertes « à confirmer ». Sans ce rattrapage, toutes les poses
// historiques remonteraient comme non confirmées. Réservé aux managers.
export const backfillConfirmations = mutation({
	args: { dryRun: v.optional(v.boolean()) },
	handler: async (ctx, { dryRun }) => {
		const user = await getCurrentUser(ctx);
		if (!canManageEmployes(user)) {
			throw new Error('Non autorisé : réservé à l’administration.');
		}
		const scopeIds = await visibleAgencyIds(ctx, user);
		const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
		const contacts = await ctx.db.query('contacts').collect();
		const contactById = new Map(contacts.map((c) => [c._id, c]));
		const ventes = await ctx.db.query('ventes').collect();

		let poses = 0;
		let metrages = 0;
		for (const vente of ventes) {
			if (vente.deletedAt) continue;
			const contact = contactById.get(vente.contactId);
			const agencyId = contact?.agencyId ?? vente.agencyId;
			if (scopeIds !== null && (!agencyId || !scopeIds.has(agencyId))) continue;

			if (vente.datePose && vente.datePose <= today && !vente.poseConfirmeAt) {
				poses++;
				if (!dryRun) await ctx.db.patch(vente._id, { poseConfirmeAt: Date.now() });
			} else if (
				!vente.datePose &&
				vente.dateMetrage &&
				vente.dateMetrage <= today &&
				!vente.metrageConfirmeAt
			) {
				metrages++;
				if (!dryRun) await ctx.db.patch(vente._id, { metrageConfirmeAt: Date.now() });
			}
		}
		return { poses, metrages, dryRun: !!dryRun };
	}
});

// Ventes en erreur visibles par l'utilisateur connecté (tableau de bord).
// Les managers voient toutes les ventes en erreur de leur périmètre ;
// les autres ne voient que les ventes qui leur sont liées.
export const listVentesEnErreur = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const allVentes = await ctx.db.query('ventes').collect();
		const ventesErreur = allVentes.filter((v) => v.statut === 'erreur' && !v.deletedAt);
		if (ventesErreur.length === 0) return [];

		const allContacts = await ctx.db.query('contacts').collect();
		const contactMap = new Map(allContacts.map((c) => [c._id, c]));
		const myName = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
		const isManager = canManageEmployes(user);
		const scopeAll = user.role === 'administrateur' || user.role === 'directeur de zone';

		const visible = ventesErreur.filter((v) => {
			const contact = contactMap.get(v.contactId);
			if (contact?.deletedAt) return false;
			if (isManager) {
				if (scopeAll) return true;
				// Directeur d'agence : uniquement les ventes de son agence.
				return (contact?.agencyId ?? v.agencyId) === user.agencyId;
			}
			return (
				v.vendeurId === user._id ||
				(v.binomeIds ?? []).includes(user._id) ||
				(contact !== undefined && contact.createdBy === user._id) ||
				(!!myName && contact?.followUp?.commercial === myName)
			);
		});
		const people = await loadPeople(ctx);

		return visible
			.map((v) => {
				const contact = contactMap.get(v.contactId);
				const binomeNames = binomeNamesOf(v, contact, people);
				return {
					...v,
					vendeurDisplay: binomeNames.join(' et '),
					binomeNames,
					contactName: contact?.name ?? '—',
					contactPhone: contact?.phone ?? null,
					contactProjet: contact?.projet ?? null
				};
			})
			.sort((a, b) => (b.erreur?.at ?? b.date) - (a.erreur?.at ?? a.date));
	}
});

// Ventes d'un contact précis (pour la fiche).
export const getVentes = query({
	args: { contactId: v.id('contacts') },
	handler: async (ctx, { contactId }) => {
		const user = await getCurrentUser(ctx);
		const contact = await ctx.db.get(contactId);
		if (!contact) return [];

		const ventes = (
			await ctx.db
				.query('ventes')
				.withIndex('by_contact', (q) => q.eq('contactId', contactId))
				.collect()
		).filter((v) => !v.deletedAt);
		const myName = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();

		// Visibilité : je suis vendeur d'une vente, ou le RDV du contact m'est lié,
		// ou je suis créateur du contact — ou je suis manager avec accès à l'agence
		// du contact (donc à ses ventes).
		let canSee = false;
		if (canViewAllCrm(user) && contact.agencyId) {
			const scopeIds = await visibleAgencyIds(ctx, user);
			canSee = scopeIds === null || scopeIds.has(contact.agencyId as Id<'agences'>);
		}
		const isMine =
			canSee ||
			ventes.some((v) => v.vendeurId === user._id || (v.binomeIds ?? []).includes(user._id)) ||
			(!!myName && contact.followUp?.commercial === myName) ||
			contact.createdBy === user._id;
		if (!isMine) return [];

		// Chaque vente porte son propre binôme : le libellé ne dépend que d'elle.
		const people = await loadPeople(ctx);
		return ventes
			.map((v) => {
				const binomeNames = binomeNamesOf(v, contact, people);
				return {
					...v,
					vendeurDisplay: binomeNames.join(' et '),
					binomeNames
				};
			})
			.sort((a, b) => b.date - a.date);
	}
});

// Clients visibles par l'utilisateur connecté, triés par nom.
//
// Pour un commercial : contacts ayant au moins une vente dont il est le vendeur,
// ou dont un RDV lui est lié (followUp.commercial = son nom), ou qu'il a créés
// et vendus en binôme. En binôme, le client appartient aux deux commerciaux.
//
// Pour un manager (animateur, directeur d'agence, directeur de zone,
// administrateur) : tous les clients de son périmètre, filtrés par personne
// (personId) quand un commercial est sélectionné.
export const listClients = query({
	args: {
		personId: v.optional(v.id('users'))
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);

		const allVentes = (await ctx.db.query('ventes').collect()).filter((v) => !v.deletedAt);
		const ventesByContact = new Map<string, Doc<'ventes'>[]>();
		for (const v of allVentes) {
			const list = ventesByContact.get(v.contactId) ?? [];
			list.push(v);
			ventesByContact.set(v.contactId, list);
		}

		const allContacts = await ctx.db.query('contacts').collect();
		const contactMap = new Map(allContacts.map((c) => [c._id, c]));
		const people = await loadPeople(ctx);

		const buildClients = (contactIds: Set<string>) => {
			const clients: Array<{
				contact: Doc<'contacts'> & { createdByName?: string };
				ventes: Array<Doc<'ventes'> & { vendeurDisplay: string; binomeNames: string[] }>;
				totalTTC: number;
			}> = [];
			for (const id of contactIds) {
				const contact = contactMap.get(id as Id<'contacts'>);
				if (!contact || contact.deletedAt) continue;
				const ventesList = ventesByContact.get(id) ?? [];
				if (ventesList.length === 0) continue;
				const totalTTC = ventesList.reduce((sum, v) => sum + v.totalTTC, 0);
				clients.push({
					contact: {
						...contact,
						createdByName: contact.createdBy ? people.names.get(contact.createdBy) : undefined
					},
					ventes: ventesList.map((v) => {
						const binomeNames = binomeNamesOf(v, contact, people);
						return {
							...v,
							vendeurDisplay: binomeNames.join(' et '),
							binomeNames
						};
					}),
					totalTTC
				});
			}
			return clients.sort((a, b) => (a.contact.name ?? '').localeCompare(b.contact.name ?? ''));
		};

		// Périmètre manager : tous les clients de l'agence/zone, filtrés par personne.
		if (canViewAllCrm(user)) {
			const scopeIds = await visibleAgencyIds(ctx, user);
			let target: Doc<'users'> | null = null;
			let targetName = '';
			if (args.personId) {
				if (!(await isUserInScope(ctx, user, args.personId))) {
					throw new Error('Non autorisé.');
				}
				target = await ctx.db.get(args.personId);
				targetName = target ? `${target.firstName ?? ''} ${target.lastName ?? ''}`.trim() : '';
			}

			const contactIds = new Set<string>();
			for (const contact of allContacts) {
				if (!contact.agencyId) continue;
				if (scopeIds !== null && !scopeIds.has(contact.agencyId as Id<'agences'>)) {
					continue;
				}
				if ((ventesByContact.get(contact._id)?.length ?? 0) === 0) continue;
				if (target) {
					const linked =
						contact.createdBy === target._id ||
						(ventesByContact
							.get(contact._id)
							?.some(
								(v) => v.vendeurId === target._id || (v.binomeIds ?? []).includes(target._id)
							) ??
							false) ||
						(!!targetName &&
							!!contact.followUp?.commercial &&
							contact.followUp.commercial.trim().toLowerCase() === targetName.toLowerCase());
					if (!linked) continue;
				}
				contactIds.add(contact._id);
			}
			return buildClients(contactIds);
		}

		// Commercial : contacts qui lui sont liés (vendeur, créateur, RDV partagé).
		const myName = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
		const contactIds = new Set<string>();

		// 1) Contacts ayant une vente signée par moi, seul ou en binôme.
		for (const v of allVentes) {
			if (v.vendeurId === user._id || (v.binomeIds ?? []).includes(user._id)) {
				contactIds.add(v.contactId);
			}
		}

		// 2) Contacts dont le RDV est lié à moi (commercial partagé).
		if (myName) {
			const shared = await ctx.db
				.query('contacts')
				.filter((q) => q.eq(q.field('followUp.commercial'), myName))
				.collect();
			for (const c of shared) contactIds.add(c._id);
		}

		// 3) Contacts que j'ai créés ayant au moins une vente : en binôme, le
		// client appartient aussi au commercial qui a pris le contact.
		const myContacts = await ctx.db
			.query('contacts')
			.withIndex('by_createdBy', (q) => q.eq('createdBy', user._id))
			.collect();
		for (const c of myContacts) {
			if ((ventesByContact.get(c._id)?.length ?? 0) > 0) contactIds.add(c._id);
		}

		return buildClients(contactIds);
	}
});

// Migration : fige le binôme sur chaque vente existante.
//
// Le binôme était jusqu'ici recalculé depuis le contact et l'ensemble des
// ventes du client : deux ventes signées par deux commerciaux différents
// finissaient avec trois noms sur chaque ligne. On enregistre désormais, pour
// chaque vente, le couple « commercial rattaché au RDV (à défaut le vendeur) +
// créateur du contact » — deux personnes maximum. Le `vendeurId` reste intact.
export const migrateBinomeVentes = internalMutation({
	args: { dryRun: v.optional(v.boolean()) },
	handler: async (ctx, { dryRun }) => {
		const users = await ctx.db.query('users').collect();
		const byName = new Map<string, Id<'users'>>();
		for (const u of users) {
			const nom = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
			if (nom) byName.set(nom.toLowerCase(), u._id);
			if (u.email) byName.set(u.email.toLowerCase(), u._id);
		}

		const ventes = await ctx.db.query('ventes').collect();
		let updated = 0;
		const details: Array<{
			venteId: Id<'ventes'>;
			avant: Id<'users'>[];
			apres: Id<'users'>[];
		}> = [];

		for (const vente of ventes) {
			const contact = await ctx.db.get(vente.contactId);
			const nomRattache = (contact?.followUp?.commercial ?? '').trim().toLowerCase();
			const rattache =
				contact?.followUp?.commercialId ?? (nomRattache ? byName.get(nomRattache) : undefined);
			const principal = rattache ?? vente.vendeurId;
			const ids = [
				...new Set([principal, contact?.createdBy].filter((id): id is Id<'users'> => !!id))
			].slice(0, 2);

			const avant = vente.binomeIds ?? [];
			if (avant.length === ids.length && avant.every((id, i) => id === ids[i])) continue;

			updated++;
			if (details.length < 100) details.push({ venteId: vente._id, avant, apres: ids });
			if (!dryRun) await ctx.db.patch(vente._id, { binomeIds: ids });
		}

		return { total: ventes.length, updated, dryRun: !!dryRun, details };
	}
});

// Nettoyage par lots des champs TVA historiques. Les nouvelles
// ventes ne stockent que les lignes produit HT et les totaux HT/TTC.
export const clearLegacyTaxFields = internalMutation({
	args: { paginationOpts: paginationOptsValidator },
	handler: async (ctx, { paginationOpts }) => {
		const page = await ctx.db.query('ventes').order('asc').paginate(paginationOpts);
		let updated = 0;
		for (const vente of page.page) {
			const produits = vente.produits.map(({ produit, montantHT }) => ({ produit, montantHT }));
			const hasLegacyTax =
				vente.totalTVA !== undefined ||
				(vente.tvaDetail?.length ?? 0) > 0 ||
				vente.produits.some((p) => p.tva !== undefined);
			if (!hasLegacyTax) continue;
			await ctx.db.patch(vente._id, {
				produits,
				tvaDetail: undefined,
				totalTVA: undefined
			});
			updated++;
		}
		return { updated, isDone: page.isDone, continueCursor: page.continueCursor };
	}
});
