import { action, internalMutation, internalQuery, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import {
	createAccount,
	getAuthUserId,
	invalidateSessions,
	modifyAccountCredentials
} from '@convex-dev/auth/server';
import { internal } from './_generated/api';
import {
	canManageAgency,
	canManageEmployes,
	getCurrentUser,
	isAdmin,
	isZoneManager
} from './permissions';
import type { Doc, Id } from './_generated/dataModel';

const ROLES = [
	'administrateur',
	'directeur de zone',
	'animateur de zone',
	"directeur d'agence",
	"animateur d'équipe",
	'commercial'
] as const;

type Role = (typeof ROLES)[number];

export const getUser = internalQuery({
	args: { id: v.id('users') },
	handler: async (ctx, { id }) => {
		return await ctx.db.get(id);
	}
});

export const getByEmail = internalQuery({
	args: { email: v.string() },
	handler: async (ctx, { email }) => {
		return await ctx.db
			.query('users')
			.withIndex('email', (q) => q.eq('email', email))
			.first();
	}
});

export const fireDoc = internalMutation({
	args: { employeId: v.id('users') },
	handler: async (ctx, { employeId }) => {
		await ctx.db.patch(employeId, { statut: 'viré', firedAt: Date.now() });
	}
});

// Migration : renomme le poste « animateur » (ancien libellé) en « animateur de
// zone » dans les comptes déjà créés.
export const migrateAnimateurRole = internalMutation({
	args: {},
	handler: async (ctx) => {
		const users = await ctx.db.query('users').collect();
		let migrated = 0;
		for (const u of users) {
			// Cast : l'ancien libellé « animateur » n'est plus dans le type du schéma.
			if ((u as { role?: unknown }).role === 'animateur') {
				await ctx.db.patch(u._id, { role: 'animateur de zone' });
				migrated++;
			}
		}
		return { migrated };
	}
});

// Liste des employés pour la page Administration (selon les droits).
export const list = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const agences = await ctx.db.query('agences').collect();
		const users = await ctx.db.query('users').collect();
		const agenceName = (id: Doc<'agences'>['_id'] | undefined) =>
			id ? (agences.find((a) => a._id === id)?.name ?? null) : null;

		const visible = users.filter((u) => {
			// Seuls l'admin et le directeur de zone voient les comptes administrateurs.
			if (u.role === 'administrateur') return isAdmin(user);
			// Tous les managers (dont le directeur d'agence) voient tous les employés,
			// tous postes et toutes agences confondues (y compris soi-même).
			return true;
		});

		return visible.map((u) => ({
			_id: u._id,
			firstName: u.firstName ?? null,
			lastName: u.lastName ?? null,
			email: u.email ?? null,
			role: u.role ?? null,
			agencyId: u.agencyId ?? null,
			agencyName: agenceName(u.agencyId),
			dateEntree: u.dateEntree ?? null,
			birthDate: u.birthDate ?? null,
			photo: u.photo ?? null,
			statut: u.statut ?? 'actif',
			firedAt: u.firedAt ?? null,
			roleHistory: u.roleHistory ?? []
		}));
	}
});

// Création d'un employé par l'admin, le directeur de zone ou le directeur
// d'agence (uniquement pour son agence).
export const create = action({
	args: {
		firstName: v.string(),
		lastName: v.string(),
		email: v.string(),
		birthDate: v.optional(v.string()),
		dateEntree: v.number(),
		role: v.string(),
		agencyId: v.id('agences'),
		password: v.string()
	},
	handler: async (ctx, args) => {
		const userId = await getAuthUserId(ctx);
		if (userId === null) {
			throw new Error('Non connecté.');
		}
		const user = await ctx.runQuery(internal.employes.getUser, { id: userId });
		if (!user || user.statut === 'viré') {
			throw new Error('Accès bloqué.');
		}
		if (!canManageEmployes(user)) {
			throw new Error('Non autorisé.');
		}
		const agence = await ctx.runQuery(internal.agences.get, { id: args.agencyId });
		if (!agence) {
			throw new Error('Agence introuvable.');
		}
		if (!canManageAgency(user, agence)) {
			throw new Error('Non autorisé pour cette agence.');
		}
		if (!(ROLES as readonly string[]).includes(args.role)) {
			throw new Error('Rôle invalide.');
		}
		const existing = await ctx.runQuery(internal.employes.getByEmail, {
			email: args.email
		});
		if (existing) {
			throw new Error('Un compte existe déjà avec cet e-mail.');
		}

		await createAccount(ctx, {
			provider: 'password',
			account: { id: args.email, secret: args.password },
			profile: {
				email: args.email,
				firstName: args.firstName,
				lastName: args.lastName,
				birthDate: args.birthDate,
				role: args.role as Role,
				agencyId: args.agencyId,
				dateEntree: args.dateEntree,
				statut: 'actif',
				roleHistory: [{ role: args.role, at: Date.now() }]
			}
		});
	}
});

// Changement de poste : le rôle est mis à jour et l'historique est conservé.
export const updateRole = mutation({
	args: {
		employeId: v.id('users'),
		role: v.string()
	},
	handler: async (ctx, { employeId, role }) => {
		const user = await getCurrentUser(ctx);
		if (!canManageEmployes(user)) {
			throw new Error('Non autorisé.');
		}
		if (!(ROLES as readonly string[]).includes(role)) {
			throw new Error('Rôle invalide.');
		}
		const target = await ctx.db.get(employeId);
		if (!target) {
			throw new Error('Employé introuvable.');
		}
		const agence = target.agencyId ? await ctx.db.get(target.agencyId) : null;
		if (!canManageAgency(user, agence)) {
			throw new Error('Non autorisé pour cette agence.');
		}
		await ctx.db.patch(employeId, {
			role: role as Role,
			roleHistory: [...(target.roleHistory ?? []), { role, at: Date.now() }]
		});
	}
});

// Modification du profil d'un employé (nom, prénom, date de naissance,
// date d'entrée, agence, rôle). Le changement de rôle est historisé.
export const update = mutation({
	args: {
		employeId: v.id('users'),
		firstName: v.optional(v.string()),
		lastName: v.optional(v.string()),
		birthDate: v.optional(v.string()),
		dateEntree: v.optional(v.number()),
		agencyId: v.optional(v.id('agences')),
		role: v.optional(v.string())
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		if (!canManageEmployes(user)) {
			throw new Error('Non autorisé.');
		}
		const target = await ctx.db.get(args.employeId);
		if (!target) {
			throw new Error('Employé introuvable.');
		}
		const currentAgency = target.agencyId ? await ctx.db.get(target.agencyId) : null;
		if (!canManageAgency(user, currentAgency)) {
			throw new Error('Non autorisé pour cette agence.');
		}
		if (args.agencyId && args.agencyId !== target.agencyId) {
			const newAgency = await ctx.db.get(args.agencyId);
			if (!canManageAgency(user, newAgency)) {
				throw new Error('Non autorisé pour cette agence.');
			}
		}

		const patch: {
			firstName?: string;
			lastName?: string;
			birthDate?: string;
			dateEntree?: number;
			agencyId?: Doc<'agences'>['_id'];
			role?: Role;
			roleHistory?: { role: string; at: number }[];
		} = {};
		if (args.firstName !== undefined) patch.firstName = args.firstName;
		if (args.lastName !== undefined) patch.lastName = args.lastName;
		if (args.birthDate !== undefined) patch.birthDate = args.birthDate;
		if (args.dateEntree !== undefined) patch.dateEntree = args.dateEntree;
		if (args.agencyId !== undefined) patch.agencyId = args.agencyId;
		if (args.role !== undefined) {
			if (!(ROLES as readonly string[]).includes(args.role)) {
				throw new Error('Rôle invalide.');
			}
			patch.role = args.role as Role;
			patch.roleHistory = [...(target.roleHistory ?? []), { role: args.role, at: Date.now() }];
		}

		await ctx.db.patch(args.employeId, patch);
	}
});

// Licenciement : accès bloqué + sessions révoquées.
// L'employé reste visible dans le tableau jusqu'à la fin du mois en cours.
export const fire = action({
	args: { employeId: v.id('users') },
	handler: async (ctx, { employeId }) => {
		const userId = await getAuthUserId(ctx);
		if (userId === null) {
			throw new Error('Non connecté.');
		}
		const user = await ctx.runQuery(internal.employes.getUser, { id: userId });
		if (!user || user.statut === 'viré') {
			throw new Error('Accès bloqué.');
		}
		if (!canManageEmployes(user)) {
			throw new Error('Non autorisé.');
		}
		const target = await ctx.runQuery(internal.employes.getUser, { id: employeId });
		if (!target) {
			throw new Error('Employé introuvable.');
		}
		const agence = target.agencyId
			? await ctx.runQuery(internal.agences.get, { id: target.agencyId })
			: null;
		if (!canManageAgency(user, agence)) {
			throw new Error('Non autorisé pour cette agence.');
		}
		await ctx.runMutation(internal.employes.fireDoc, { employeId });
		await invalidateSessions(ctx, { userId: employeId });
	}
});

// Réinitialisation du mot de passe d'un employé : réservée à l'administrateur
// et au directeur d'agence (même permission que la création de compte). Les
// sessions ouvertes de l'employé sont invalidées pour forcer une reconnexion.
export const resetPassword = action({
	args: {
		employeId: v.id('users'),
		password: v.string()
	},
	handler: async (ctx, { employeId, password }) => {
		const userId = await getAuthUserId(ctx);
		if (userId === null) {
			throw new Error('Non connecté.');
		}
		const user = await ctx.runQuery(internal.employes.getUser, { id: userId });
		if (!user || user.statut === 'viré') {
			throw new Error('Accès bloqué.');
		}
		if (!canManageEmployes(user)) {
			throw new Error('Non autorisé.');
		}
		if (password.length < 6) {
			throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
		}
		const target = await ctx.runQuery(internal.employes.getUser, { id: employeId });
		if (!target?.email) {
			throw new Error('Employé introuvable.');
		}
		const agence = target.agencyId
			? await ctx.runQuery(internal.agences.get, { id: target.agencyId })
			: null;
		if (!canManageAgency(user, agence)) {
			throw new Error('Non autorisé pour cette agence.');
		}
		await modifyAccountCredentials(ctx, {
			provider: 'password',
			account: { id: target.email, secret: password }
		});
		await invalidateSessions(ctx, { userId: employeId });
	}
});

// Personnes disponibles pour rattacher un RDV : même périmètre que le connecté,
// actives. L'utilisateur connecté et les administrateurs en font partie : un
// manager qui suit lui-même un rendez-vous doit pouvoir se rattacher.
export const listRdvCommerciaux = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const users = await ctx.db.query('users').collect();
		const scopeAll = user.role === 'administrateur' || user.role === 'directeur de zone';
		return users
			.filter((u) => {
				if (u.statut === 'viré') return false;
				if (!scopeAll && u.agencyId !== user.agencyId) return false;
				return true;
			})
			.map((u) => ({
				_id: u._id,
				firstName: u.firstName ?? '',
				lastName: u.lastName ?? '',
				role: u.role ?? null,
				photo: u.photo ?? null
			}));
	}
});

// Commerciaux pouvant être vendeur d'une vente : même périmètre que le connecté,
// actifs, hors administrateurs (sauf soi-même). L'utilisateur connecté est en premier.
export const listVendeurs = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const users = await ctx.db.query('users').collect();
		const scopeAll = user.role === 'administrateur' || user.role === 'directeur de zone';
		return users
			.filter((u) => {
				if (u._id === user._id) return true;
				if (u.statut === 'viré') return false;
				if (u.role === 'administrateur') return false;
				if (!scopeAll && u.agencyId !== user.agencyId) return false;
				return true;
			})
			.map((u) => ({
				_id: u._id,
				firstName: u.firstName ?? '',
				lastName: u.lastName ?? '',
				name: `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email || 'Commercial',
				isMe: u._id === user._id
			}))
			.sort((a, b) => (a.isMe ? -1 : b.isMe ? 1 : 0));
	}
});

// Membres visibles dans le tableau : les actifs, plus les virés pour les
// périodes entièrement antérieures à leur licenciement (phénomène de "fin de
// mois" : le tableau d'octobre ne montre pas quelqu'un parti en octobre).
// Statistiques réelles : objectifs fixes (CA 30 000 €, 40 RDV), RDV par source,
// RDV traités (vendu + déballé), ventes et CA (HT) de la période sélectionnée
// (jour / semaine / mois autour de la date), plus le CA total de la période.
// Quand 2 commerciaux sont liés à un RDV / une vente (créateur + commercial
// rattaché), chacun compte 0,5 et le montant HT est divisé par 2.
//
// « Traité » compte aussi les ventes de la période qui ne tombent pas sur la
// date d'un RDV déjà compté (client sans RDV, ou vente datée un autre jour) :
// +1, ou 0,5 pour chacun en binôme (créateur du contact + commercial rattaché
// au RDV, à défaut le vendeur de la vente).
export const listTeamMembers = query({
	args: {
		period: v.union(v.literal('mois'), v.literal('semaine'), v.literal('jour')),
		date: v.string()
	},
	handler: async (ctx, args) => {
		// Vérifie la session (la query reste accessible à tout employé connecté).
		await getCurrentUser(ctx);

		// Bornes de la période : [startISO, endISO[ pour les RDV (date string),
		// [startTs, endTs[ pour les ventes (timestamp).
		let [y, m, d] = args.date.split('-').map(Number);
		if (!y || !m || !d) {
			const now = new Date();
			y = now.getFullYear();
			m = now.getMonth() + 1;
			d = now.getDate();
		}
		const iso = (dt: Date) =>
			`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
				dt.getDate()
			).padStart(2, '0')}`;
		const ts = (s: string) => {
			const [yy, mm, dd] = s.split('-').map(Number);
			return new Date(yy, mm - 1, dd).getTime();
		};
		let startISO: string;
		let endISO: string;
		if (args.period === 'jour') {
			startISO = iso(new Date(y, m - 1, d));
			endISO = iso(new Date(y, m - 1, d + 1));
		} else if (args.period === 'semaine') {
			// Semaine du lundi au dimanche contenant la date.
			const dow = (new Date(y, m - 1, d).getDay() + 6) % 7;
			startISO = iso(new Date(y, m - 1, d - dow));
			endISO = iso(new Date(y, m - 1, d - dow + 7));
		} else {
			startISO = `${y}-${String(m).padStart(2, '0')}-01`;
			endISO = iso(new Date(y, m, 1));
		}
		const startTs = ts(startISO);
		const endTs = ts(endISO);

		const users = await ctx.db.query('users').collect();

		// Toutes les personnes liées à une agence apparaissent dans le tableau,
		// quelle que soit l'agence du connecté (y compris les administrateurs
		// rattachés à une agence, comme Pierre).
		const visible = users.filter((u) => {
			if (!u.agencyId) return false;
			if (u.statut === 'viré') {
				// Un employé viré ne figure plus dans le tableau dès que la période
				// touche son licenciement : il reste visible pour les périodes
				// entièrement antérieures (l'historique ne bouge pas), mais le mois
				// où il est parti — et les suivants — ne le montrent plus.
				if (u.firedAt == null) return false;
				return endTs <= u.firedAt;
			}
			return true;
		});
		const visibleIds = new Set(visible.map((u) => u._id));

		// Nom complet -> id utilisateur (followUp.commercial stocke le nom affiché).
		const byName = new Map<string, Id<'users'>>();
		for (const u of users) {
			const name = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
			if (name) byName.set(name, u._id);
		}

		// Les fiches et ventes archivées sortent des chiffres : le CA d'un mois ne
		// doit pas bouger quand une fiche est supprimée par erreur, et une fiche
		// archivée ne doit plus compter ses RDV.
		const allContacts = await ctx.db.query('contacts').collect();
		const archivedContactIds = new Set(
			allContacts.filter((c) => c.deletedAt).map((c) => c._id as string)
		);
		const contacts = allContacts.filter((c) => !c.deletedAt);
		const ventes = (await ctx.db.query('ventes').collect()).filter(
			(v) => !v.deletedAt && !archivedContactIds.has(v.contactId)
		);
		// Contact par id : sert au partage des ventes (vendeur + créateur du contact).
		const contactById = new Map(contacts.map((c) => [c._id, c]));
		// Index mémoire pour éviter de reparcourir toutes les ventes à chaque RDV.
		const ventesByContact = new Map<Id<'contacts'>, Doc<'ventes'>[]>();
		for (const vente of ventes) {
			const lignes = ventesByContact.get(vente.contactId) ?? [];
			lignes.push(vente);
			ventesByContact.set(vente.contactId, lignes);
		}

		type Stats = {
			rdvTap: number;
			rdvGms: number;
			total: number;
			rdvTraites: number;
			ventes: number;
			caPeriode: number;
			caAttente: number;
			caErreur: number;
			caAnnulations: number;
			caTotal: number;
		};
		const empty = (): Stats => ({
			rdvTap: 0,
			rdvGms: 0,
			total: 0,
			rdvTraites: 0,
			ventes: 0,
			caPeriode: 0,
			caAttente: 0,
			caErreur: 0,
			caAnnulations: 0,
			caTotal: 0
		});
		const stats = new Map<string, Stats>();
		const get = (id: string): Stats => {
			let s = stats.get(id);
			if (!s) {
				s = empty();
				stats.set(id, s);
			}
			return s;
		};

		// Les personnes liées à un élément, parmi les membres visibles. Le total
		// se partage entre elles (0,5 chacun à deux, 1/3 à trois) : un compteur
		// ne peut pas valoir plus que l'élément qu'il compte.
		const partners = (...ids: Array<Id<'users'> | undefined>) => {
			const uniq = [...new Set(ids.filter((id): id is Id<'users'> => id !== undefined))];
			const visiblePartners = uniq.filter((id) => visibleIds.has(id));
			return {
				ids: visiblePartners,
				share: visiblePartners.length > 0 ? 1 / visiblePartners.length : 1
			};
		};

		// Commercial rattaché au RDV du contact (nom affiché dans followUp).
		// Quand le RDV est repassé en rappel, le suivi courant ne porte plus le
		// commercial : on reprend celui du RDV, tracé dans l'historique, pour ne
		// pas déplacer la vente d'un commercial à l'autre.
		const commercialRattache = (contact: Doc<'contacts'> | undefined) => {
			// L'id prime sur le nom : c'est lui qui survit à un renommage.
			if (contact?.followUp?.commercialId) return contact.followUp.commercialId;
			const nom = (contact?.followUp?.commercial ?? '').trim();
			if (nom) return byName.get(nom);
			if (contact?.followUp?.type !== 'rappel') return undefined;
			const history = contact.rdvHistory ?? [];
			for (let i = history.length - 1; i >= 0; i--) {
				const trace = history[i];
				const nomHistorique = typeof trace === 'object' ? (trace.commercial ?? '').trim() : '';
				if (nomHistorique) return byName.get(nomHistorique);
			}
			return undefined;
		};

		// Binôme d'une vente : celui figé sur la vente (`binomeIds`). Pour les
		// documents antérieurs au champ, on retombe sur l'ancienne règle : créateur
		// du contact + commercial rattaché au RDV, à défaut vendeur de la vente.
		// On ne mélange jamais les vendeurs des autres ventes du client : une même
		// vente ne peut pas être partagée entre trois personnes.
		const binome = (vente: Doc<'ventes'> | undefined, contact: Doc<'contacts'> | undefined) => {
			const figes = (vente?.binomeIds ?? []).filter((id): id is Id<'users'> => !!id);
			if (figes.length > 0) return partners(...figes);
			const rattache = commercialRattache(contact);
			if (rattache) return partners(contact?.createdBy, rattache);
			return partners(contact?.createdBy, vente?.vendeurId);
		};

		// Prises de RDV d'un contact : chaque entrée de l'historique correspond à
		// un rendez-vous pris. On ignore les archives de rappel. Le RDV en cours
		// (suivi courant) est la dernière entrée ; les précédentes restent des RDV
		// antérieurs, qui continuent de compter.
		type Rendezvous = {
			at: number;
			motif?: 'confortation' | 'gestion';
			status?: 'annulé' | 'déballé' | 'vendu' | 'à reprogrammer';
			date?: string;
		};
		const rdvPrisesDe = (c: Doc<'contacts'>): Rendezvous[] => {
			const fu = c.followUp;
			const courant = fu?.type === 'rdv';
			const entries = (c.rdvHistory ?? []).filter(
				(e) => typeof e === 'number' || e.type !== 'rappel'
			);
			if (entries.length === 0) {
				if (!courant || !fu) return [];
				return [
					{
						at: c.dateContact ?? c._creationTime,
						motif: fu.motif,
						status: fu.status,
						date: fu.date
					}
				];
			}
			return entries.map((e, i) => {
				const obj = typeof e === 'object' ? e : undefined;
				const estCourant = courant && i === entries.length - 1;
				return {
					at: obj?.at ?? c.dateContact ?? c._creationTime,
					motif: estCourant ? fu?.motif : obj?.motif,
					status: estCourant ? fu?.status : obj?.status,
					date: estCourant ? fu?.date : obj?.date
				};
			});
		};
		// Les historiques sont calculés une seule fois par contact : la même
		// fonction sert aux RDV traités et à la déduplication des ventes.
		const rdvByContact = new Map(contacts.map((contact) => [contact._id, rdvPrisesDe(contact)]));

		// RDV : un contact peut avoir plusieurs rendez-vous (nouveau RDV ajouté
		// sans supprimer le précédent). Chaque prise compte dans la période de sa
		// date de prise, et chaque RDV traité dans celle de sa date planifiée.
		// Le RDV compte 1 pour le créateur du contact uniquement (son pipeline).
		// Le RDV traité (déballé / vendu) est partagé 0,5 / 0,5 avec le commercial
		// du RDV ou le vendeur de la vente (binôme).
		for (const c of contacts) {
			for (const prise of rdvByContact.get(c._id) ?? []) {
				// Un RDV de confortation est un rendez-vous de suivi : il ne compte
				// ni dans les RDV pris, ni dans les RDV traités.
				if (prise.motif === 'confortation') continue;
				if (prise.at >= startTs && prise.at < endTs && c.createdBy && visibleIds.has(c.createdBy)) {
					const s = get(c.createdBy);
					if (c.source === 'TAP') s.rdvTap += 1;
					else if (c.source === 'GMS') s.rdvGms += 1;
					s.total += 1;
				}
				const treated = prise.status === 'vendu' || prise.status === 'déballé';
				if (treated && prise.date && prise.date >= startISO && prise.date < endISO) {
					// La vente du contact porte le binôme ; on préfère une vente valide,
					// mais une vente annulée compte quand même (elle a été conclue).
					const ventesContact = ventesByContact.get(c._id) ?? [];
					const sale =
						ventesContact.find((v) => v.statut !== 'annulée') ?? ventesContact[0];
					const { ids, share } = binome(sale, c);
					for (const id of ids) {
						get(id).rdvTraites += share;
					}
				}
			}
		}

		// Ventes de la période qui ne correspondent à aucun RDV déjà compté : un
		// client peut acheter sans RDV placé (ou la vente être datée un autre jour
		// que le RDV). Sans ça, ces ventes n'apparaîtraient nulle part dans la
		// colonne « traité ». Chacune compte +1, ou 0,5 pour chaque personne en
		// binôme (créateur du contact + commercial rattaché au RDV, à défaut le
		// vendeur) — et une vente à la date d'un RDV déjà compté dans la période
		// n'est jamais recomptée (pas de doublon).
		for (const v of ventes) {
			// Une vente annulée ne prouve pas qu'un RDV a été traité.
			if (v.statut === 'annulée') continue;
			if (v.date < startTs || v.date >= endTs) continue;
			const contact = contactById.get(v.contactId);
			const fu = contact?.followUp;
			// Le RDV est déjà compté par la boucle RDV (contact traité compris, y
			// compris un RDV archivé) : la vente ne doit pas ajouter une seconde
			// fois le même dossier.
			const rdvDejaCompte =
				!!contact &&
				(rdvByContact.get(contact._id) ?? []).some(
					(p) =>
						(p.status === 'vendu' || p.status === 'déballé') &&
						!!p.date &&
						p.date >= startISO &&
						p.date < endISO
				);
			if (rdvDejaCompte) continue;
			// Le seul RDV de la fiche est une confortation : la vente compte dans
			// le CA, mais pas comme un RDV traité.
			const rdvConfortation =
				fu?.type === 'rdv' &&
				fu.motif === 'confortation' &&
				fu.date >= startISO &&
				fu.date < endISO;
			if (rdvConfortation) continue;
			const { ids, share } = binome(v, contact);
			for (const id of ids) get(id).rdvTraites += share;
		}

		// Le CA est basé sur le HT. Une vente conclue en binôme est divisée par deux
		// entre les deux personnes du binôme : le créateur du contact et le
		// commercial rattaché au RDV (à défaut, le vendeur de la vente).

		// CA total de la période sélectionnée (colonne TOTAL HT) : les ventes
		// VALIDÉES et « en attente » comptent (une vente en attente est déjà
		// conclue, elle attend seulement sa validation). Les ventes « erreur » et
		// « annulée » restent exclues et suivies à part. Suit le jour / semaine / mois.
		for (const v of ventes) {
			if (v.statut !== 'valide' && v.statut !== 'en attente') continue;
			if (v.date < startTs || v.date >= endTs) continue;
			const { ids, share } = binome(v, contactById.get(v.contactId));
			for (const id of ids) get(id).caTotal += v.totalHT * share;
		}

		// Période : ventes et CA de la période sélectionnée. Les ventes annulées
		// comptent toujours (le CA mois ne retombe pas à 0) ; les ventes en erreur
		// sont déduites du CA mois et suivies à part dans caErreur ; les ventes en
		// attente (non validées) sont suivies à part dans caAttente.
		for (const v of ventes) {
			if (v.date < startTs || v.date >= endTs) continue;
			const { ids, share } = binome(v, contactById.get(v.contactId));
			for (const id of ids) {
				const s = get(id);
				s.ventes += share;
				if (v.statut === 'erreur') s.caErreur += v.totalHT * share;
				else if (v.statut === 'en attente') s.caAttente += v.totalHT * share;
				else s.caPeriode += v.totalHT * share;
			}
		}

		// Annulations de la période : CA (HT) des ventes annulées, partagé comme le CA.
		for (const v of ventes) {
			if (v.statut !== 'annulée' || v.date < startTs || v.date >= endTs) continue;
			const { ids, share } = binome(v, contactById.get(v.contactId));
			for (const id of ids) get(id).caAnnulations += v.totalHT * share;
		}

		// Objectifs mensuels de la période sélectionnée (toujours le mois, même en
		// vue semaine / jour). Valeurs par défaut si non renseignés.
		const objectifMois = `${y}-${String(m).padStart(2, '0')}`;
		const objectifs = await ctx.db
			.query('objectifs')
			.withIndex('by_mois', (q) => q.eq('mois', objectifMois))
			.collect();
		const objectifByUser = new Map<string, { ca: number; rdv: number }>();
		for (const o of objectifs) objectifByUser.set(o.userId, { ca: o.ca, rdv: o.rdv });

		// Superviseurs de zone (animateur de zone, directeur de zone) : absents du
		// tableau par défaut — ils n'apparaissent que s'ils ont compté quelque
		// chose sur la période : CA, vente en attente, RDV ou RDV traité (un
		// animateur de zone qui prospecte doit apparaître, même avant validation).
		const aDeLActivite = (s: Stats) =>
			s.caTotal > 0 ||
			s.caPeriode > 0 ||
			s.caAttente > 0 ||
			s.caErreur > 0 ||
			s.caAnnulations > 0 ||
			s.ventes > 0 ||
			s.total > 0 ||
			s.rdvTraites > 0;

		return visible
			.filter((u) => !isZoneManager(u) || aDeLActivite(stats.get(u._id) ?? empty()))
			.map((u) => {
				const s = stats.get(u._id) ?? empty();
				const obj = objectifByUser.get(u._id);
				return {
					_id: u._id,
					firstName: u.firstName ?? '',
					lastName: u.lastName ?? '',
					email: u.email ?? '',
					role: u.role ?? null,
					statut: u.statut ?? 'actif',
					objectiveCa: obj?.ca ?? 30000,
					objectiveRdv: obj?.rdv ?? 40,
					rdvTap: s.rdvTap,
					rdvGms: s.rdvGms,
					total: s.total,
					rdvTraites: s.rdvTraites,
					ventes: s.ventes,
					caPeriode: s.caPeriode,
					caAttente: s.caAttente,
					caErreur: s.caErreur,
					caAnnulations: s.caAnnulations,
					caTotal: s.caTotal
				};
			});
	}
});
