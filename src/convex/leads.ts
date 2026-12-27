import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { getCurrentUser, ROLE_ADMIN } from './permissions';
import { nameKeyOf, phoneKeyOf } from './contacts';

const statutValidator = v.union(
	v.literal('nouveau'),
	v.literal('a_rappeler'),
	v.literal('rdv'),
	v.literal('devis'),
	v.literal('gagne'),
	v.literal('perdu'),
	v.literal('traite')
);

const PROJET_PAR_OFFRE: Record<string, string> = {
	solaire: 'Photovoltaïque',
	clim: 'PAC A/A',
	'pompe-a-chaleur-air-eau': 'PAC A/E'
};

function assertAdmin(user: Doc<'users'>) {
	if (user.role !== ROLE_ADMIN) {
		throw new Error('Accès réservé à l’administrateur.');
	}
}

function displayName(u: { firstName?: string; lastName?: string; email?: string }): string {
	return `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email || 'Commercial';
}

function assertSuiviDate(type: 'rappel' | 'rdv', date: string) {
	const [y, m, d] = date.split('-').map(Number);
	if (
		!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
		!Number.isInteger(y) ||
		!Number.isInteger(m) ||
		!Number.isInteger(d) ||
		new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10) !== date
	) {
		throw new Error('Date invalide.');
	}
	if (type === 'rdv' && new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0) {
		throw new Error('Les RDV ne peuvent pas être planifiés un dimanche.');
	}
}

/**
 * Création publique d'un lead depuis les landing pages (sans authentification).
 * Un même numéro ne crée pas de doublon dans les 24 dernières heures.
 */
export const create = mutation({
	args: {
		nom: v.string(),
		telephone: v.string(),
		codePostal: v.string(),
		offre: v.string(),
		reponses: v.optional(v.any()),
		resultat: v.optional(v.string()),
		creneau: v.optional(v.string()),
		source: v.optional(v.string()),
		utmSource: v.optional(v.string()),
		utmMedium: v.optional(v.string()),
		utmCampaign: v.optional(v.string()),
		utmContent: v.optional(v.string()),
		utmTerm: v.optional(v.string()),
		fbclid: v.optional(v.string()),
		pagePath: v.optional(v.string())
	},
	handler: async (ctx, args) => {
		const nom = args.nom.trim().slice(0, 120);
		const telephone = args.telephone.trim().slice(0, 30);
		const codePostal = args.codePostal.trim().slice(0, 10);
		const phoneKey = phoneKeyOf(telephone) ?? '';
		if (nom.length < 2 || phoneKey.length < 8 || !/^\d{5}$/.test(codePostal)) {
			throw new Error('Demande incomplète.');
		}
		const existant = await ctx.db
			.query('leads')
			.withIndex('by_phone_key', (q) => q.eq('phoneKey', phoneKey))
			.order('desc')
			.first();
		const maintenant = Date.now();
		if (existant && maintenant - existant._creationTime < 24 * 60 * 60 * 1000) {
			await ctx.db.patch(existant._id, {
				nom,
				codePostal,
				offre: args.offre,
				reponses: args.reponses,
				resultat: args.resultat,
				creneau: args.creneau,
				source: 'LEAD',
				utmSource: args.utmSource,
				utmMedium: args.utmMedium,
				utmCampaign: args.utmCampaign,
				utmContent: args.utmContent,
				utmTerm: args.utmTerm,
				fbclid: args.fbclid,
				pagePath: args.pagePath,
				updatedAt: maintenant
			});
			return existant._id;
		}
		return await ctx.db.insert('leads', {
			nom,
			telephone,
			phoneKey,
			codePostal,
			offre: args.offre,
			reponses: args.reponses,
			resultat: args.resultat,
			creneau: args.creneau,
			source: 'LEAD',
			utmSource: args.utmSource,
			utmMedium: args.utmMedium,
			utmCampaign: args.utmCampaign,
			utmContent: args.utmContent,
			utmTerm: args.utmTerm,
			fbclid: args.fbclid,
			pagePath: args.pagePath,
			statut: 'nouveau',
			note: '',
			createdAt: maintenant,
			updatedAt: maintenant
		});
	}
});

/** Liste des leads : réservée à l'administrateur. */
export const list = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		assertAdmin(user);
		return await ctx.db.query('leads').order('desc').collect();
	}
});

/** Compteurs par statut : réservés à l'administrateur. */
export const counts = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		assertAdmin(user);
		const leads = await ctx.db.query('leads').collect();
		const parStatut: Record<string, number> = {
			nouveau: 0,
			a_rappeler: 0,
			rdv: 0,
			devis: 0,
			gagne: 0,
			perdu: 0,
			traite: 0
		};
		for (const lead of leads) {
			const s = lead.statut ?? 'nouveau';
			parStatut[s] = (parStatut[s] ?? 0) + 1;
		}
		return { total: leads.length, parStatut };
	}
});

/** Mise à jour du statut et/ou de la note : réservée à l'administrateur. */
export const update = mutation({
	args: {
		leadId: v.id('leads'),
		statut: v.optional(statutValidator),
		note: v.optional(v.string())
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		assertAdmin(user);
		const lead = await ctx.db.get(args.leadId);
		if (!lead) throw new Error('Lead introuvable.');
		const patch: { statut?: typeof args.statut; note?: string; updatedAt: number } = {
			updatedAt: Date.now()
		};
		if (args.statut !== undefined) patch.statut = args.statut;
		if (args.note !== undefined) patch.note = args.note;
		await ctx.db.patch(args.leadId, patch);
		return args.leadId;
	}
});

/** Marque un lead comme traité (ou le rouvre) : réservé à l'administrateur. */
export const marquerTraite = mutation({
	args: {
		leadId: v.id('leads'),
		traite: v.boolean()
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		assertAdmin(user);
		const lead = await ctx.db.get(args.leadId);
		if (!lead) throw new Error('Lead introuvable.');
		const maintenant = Date.now();
		if (args.traite) {
			if (lead.statut === 'traite') return args.leadId;
			await ctx.db.patch(args.leadId, {
				statutAvantTraite: lead.statut ?? 'nouveau',
				statut: 'traite',
				updatedAt: maintenant
			});
		} else {
			const precedent = lead.statutAvantTraite;
			const statut =
				precedent &&
				precedent !== 'traite' &&
				precedent !== 'devis' &&
				precedent !== 'gagne' &&
				precedent !== 'perdu'
					? (precedent as 'nouveau' | 'a_rappeler' | 'rdv')
					: 'nouveau';
			await ctx.db.patch(args.leadId, {
				statut,
				statutAvantTraite: undefined,
				updatedAt: maintenant
			});
		}
		return args.leadId;
	}
});

/**
 * Transforme un lead en vrai contact avec un suivi (rappel ou rendez-vous).
 * Le contact est créé au nom de l'administrateur qui transforme le lead : il
 * apparaît dans les contacts, l'agenda et les statistiques comme un vrai RDV.
 */
export const convertir = mutation({
	args: {
		leadId: v.id('leads'),
		type: v.union(v.literal('rappel'), v.literal('rdv')),
		date: v.string(),
		time: v.optional(v.string()),
		address: v.optional(v.string()),
		addressStreet: v.optional(v.string()),
		addressPostalCode: v.optional(v.string()),
		addressCity: v.optional(v.string()),
		latitude: v.optional(v.number()),
		longitude: v.optional(v.number())
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		assertAdmin(user);
		const lead = await ctx.db.get(args.leadId);
		if (!lead) throw new Error('Lead introuvable.');
		if (lead.contactId) {
			const existant = await ctx.db.get(lead.contactId);
			if (existant && !existant.deletedAt) {
				throw new Error('Ce lead a déjà été transformé en contact.');
			}
		}
		assertSuiviDate(args.type, args.date);
		const phoneKey = lead.phoneKey || phoneKeyOf(lead.telephone);
		if (!phoneKey) throw new Error('Téléphone invalide.');
		const maintenant = Date.now();
		const commercial = displayName(user);
		let agencyId = user.agencyId;
		if (!agencyId) {
			const agences = await ctx.db.query('agences').collect();
			agencyId = agences.find((a) => a.name.trim().toLowerCase() === 'tours')?._id;
		}

		const parties: string[] = [];
		if (lead.resultat) parties.push(`Résultat simulateur : ${lead.resultat}`);
		if (lead.reponses && typeof lead.reponses === 'object') {
			const lignes = Object.entries(lead.reponses as Record<string, unknown>)
				.filter(([, valeur]) => valeur !== null && valeur !== undefined && valeur !== '')
				.map(([cle, valeur]) => `${cle} : ${String(valeur)}`);
			if (lignes.length > 0) parties.push(`Réponses simulateur :\n${lignes.join('\n')}`);
		}
		if (lead.note?.trim()) parties.push(lead.note.trim());
		const note = parties.length > 0 ? parties.join('\n\n') : undefined;

		const adresseSaisie = args.address?.trim() ?? '';
		const adresse = adresseSaisie || lead.codePostal;
		const cpExtrait = adresse.match(/\b(\d{5})\b/)?.[1];
		const addressPostalCode = args.addressPostalCode?.trim() || cpExtrait || lead.codePostal;
		const addressStreet = args.addressStreet?.trim() || undefined;
		const addressCity = args.addressCity?.trim() || undefined;

		const contactId = await ctx.db.insert('contacts', {
			name: lead.nom,
			address: adresse,
			...(addressStreet ? { addressStreet } : {}),
			addressPostalCode,
			...(addressCity ? { addressCity } : {}),
			...(args.latitude !== undefined ? { latitude: args.latitude } : {}),
			...(args.longitude !== undefined ? { longitude: args.longitude } : {}),
			phone: lead.telephone,
			phoneKey,
			nameKey: nameKeyOf(lead.nom),
			projet: PROJET_PAR_OFFRE[lead.offre] ?? lead.offre,
			source: 'LEAD',
			...(note ? { note } : {}),
			statut: 'actif',
			followUp: {
				type: args.type,
				date: args.date,
				...(args.type === 'rdv' && args.time ? { time: args.time } : {}),
				commercial,
				commercialId: user._id
			},
			rdvHistory: args.type === 'rdv' ? [{ at: maintenant }] : undefined,
			agencyId,
			createdBy: user._id
		});
		await ctx.db.patch(args.leadId, {
			statut: args.type === 'rdv' ? 'rdv' : 'a_rappeler',
			contactId,
			updatedAt: maintenant
		});
		return contactId;
	}
});

/** Suppression d'un lead : réservée à l'administrateur. */
export const remove = mutation({
	args: { leadId: v.id('leads') },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		assertAdmin(user);
		const lead = await ctx.db.get(args.leadId);
		if (!lead) throw new Error('Lead introuvable.');
		await ctx.db.delete(args.leadId);
		return true;
	}
});
