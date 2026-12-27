import { internalMutation, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { getCurrentUser } from './permissions';

// ---------------------------------------------------------------------------
// QG du chasseur — première version.
// XP de carrière (jamais dépensée) + crédits QG (monnaie de la boutique).
// Les gains sont attribués côté serveur à partir des actions réelles.
// ---------------------------------------------------------------------------

export const QG_LEVELS = [
	{
		level: 1,
		title: 'Débutant',
		minXp: 0,
		adminValidation: false,
		responsibilities: [
			'Pas de prospection seul',
			'Pas présent en rendez-vous',
			'Samedi obligatoire',
			'Fermeture obligatoire de GMS'
		]
	},
	{
		level: 2,
		title: 'Prospecteur',
		minXp: 1600,
		adminValidation: false,
		responsibilities: [
			'Pas présent en rendez-vous',
			'Prospection seul',
			'Samedi obligatoire',
			'Fermeture obligatoire de GMS'
		]
	},
	{
		level: 3,
		title: 'Prospecteur confirmé',
		minXp: 20000,
		adminValidation: false,
		responsibilities: [
			'Présent au rendez-vous',
			'Prospection seul',
			'Possibilité d’acheter un samedi de repos',
			'3 fermetures de GMS par semaine'
		]
	},
	{
		level: 4,
		title: 'Commercial',
		minXp: 40000,
		adminValidation: false,
		responsibilities: [
			'Prospection seul',
			'Pas de samedi obligatoire',
			'Capacité pour avoir un billet pour acheter une voiture',
			'Autonome sur ses propres rendez-vous',
			'1 fermeture de GMS par semaine'
		]
	},
	{
		level: 5,
		title: 'Commercial confirmé',
		minXp: 80000,
		adminValidation: false,
		responsibilities: [
			'Ne fait plus les samedis',
			'Autonome sur les rendez-vous et les ventes',
			'Déballer les rendez-vous des prospecteurs'
		]
	},
	{
		level: 6,
		title: 'Animateur d’équipe commerciale',
		minXp: 160000,
		adminValidation: true,
		responsibilities: [
			'Gère une équipe commerciale',
			'Des prospecteurs lui sont dédiés',
			'Promotion soumise à validation administrative'
		]
	},
	{
		level: 7,
		title: 'Coordinateur des ventes',
		minXp: 240000,
		adminValidation: true,
		responsibilities: [
			'Coordinateur des ventes',
			'Coordonne la gestion des dossiers de l’agence',
			'Réalisation de formation',
			'Promotion soumise à validation administrative'
		]
	},
	{
		level: 8,
		title: 'Chef des ventes',
		minXp: 360000,
		adminValidation: true,
		responsibilities: [
			'Chef des ventes',
			'Encadre les équipes commerciales',
			'Promotion soumise à validation administrative'
		]
	},
	{
		level: 9,
		title: 'Directeur d’agence',
		minXp: 520000,
		adminValidation: true,
		responsibilities: [
			'Directeur d’agence',
			'Dirige l’agence et développe l’équipe',
			'Promotion soumise à validation administrative'
		]
	}
] as const;

export const QG_REWARDS = [
	{
		id: 'demi-journee-repos',
		title: 'Demi-journée de repos',
		description: 'Une demi-journée libérée pour souffler.',
		category: 'Temps',
		cost: 10,
		minLevel: 2,
		approvalRequired: true
	},
	{
		id: 'journee-repos',
		title: 'Journée de repos',
		description: 'Une journée complète de repos supplémentaire.',
		category: 'Temps',
		cost: 15,
		minLevel: 2,
		approvalRequired: true
	},
	{
		id: 'samedi-repos',
		title: 'Samedi de repos',
		description: 'Billet samedi : ne pas travailler le samedi, selon le planning.',
		category: 'Temps',
		cost: 20,
		minLevel: 3,
		approvalRequired: true
	},
	{
		id: 'voiture-1-mois',
		title: 'Location voiture personnelle 1 mois',
		description: 'Billet voiture : un mois de location d’un véhicule personnel le mois suivant.',
		category: 'Mobilité',
		cost: 50,
		minLevel: 4,
		approvalRequired: true
	},
	{
		id: 'amazon-50',
		title: 'Carte cadeau Amazon 50 €',
		description: 'Une carte cadeau de 50 € envoyée par e-mail.',
		category: 'Bons d’achat',
		cost: 30,
		minLevel: 2,
		approvalRequired: true
	},
	{
		id: 'amazon-100',
		title: 'Carte cadeau Amazon 100 €',
		description: 'Une carte cadeau de 100 € envoyée par e-mail.',
		category: 'Bons d’achat',
		cost: 45,
		minLevel: 3,
		approvalRequired: true
	},
	{
		id: 'booster-terrain',
		title: 'Bon booster accompagnement terrain — journée',
		description: 'Une journée sur le terrain avec un confirmé ou un coach.',
		category: 'Développement',
		cost: 10,
		minLevel: 3,
		approvalRequired: true
	},
	{
		id: 'formation-coaching',
		title: 'Formation ou coaching commercial',
		description: 'Une formation ou une séance de coaching commercial.',
		category: 'Développement',
		cost: 5,
		minLevel: 2,
		approvalRequired: true
	}
] as const;

export const QG_COLLECTIF_REWARDS = [
	{
		id: 'petit-dejeuner-equipe',
		title: 'Petit-déjeuner d’équipe',
		description: 'Un petit-déjeuner partagé à l’agence pour bien démarrer la journée.',
		category: 'Convivialité',
		cost: 10
	},
	{
		id: 'afterwork-equipe',
		title: 'Afterwork d’équipe',
		description: 'Un moment convivial après le travail, financé par la caisse collective.',
		category: 'Convivialité',
		cost: 20
	},
	{
		id: 'restaurant-equipe',
		title: 'Restaurant d’équipe',
		description: 'Un déjeuner ou un dîner au restaurant pour toute l’agence.',
		category: 'Sortie',
		cost: 55
	},
	{
		id: 'activite-team-building',
		title: 'Activité team building',
		description: 'Karting, bowling, escape game ou autre activité choisie par l’équipe.',
		category: 'Sortie',
		cost: 80
	},
	{
		id: 'sortie-plein-air',
		title: 'Sortie extérieure',
		description: 'Une journée d’activité extérieure en équipe.',
		category: 'Sortie',
		cost: 110
	}
] as const;

type EvenementQg = {
	eventKey: string;
	xp: number;
	credits: number;
	label: string;
	category: string;
};

// Barème événementiel : chaque action réellement réalisée sur une porte est
// créditée une fois (clé eventKey par porte), les annulations déduisent l'XP.
const EVENEMENTS: Record<string, EvenementQg> = {
	porte_sonnee: {
		eventKey: 'base',
		xp: 1,
		credits: 0,
		label: 'Porte sonnée / explorée',
		category: 'Prospection'
	},
	explore: {
		// Deuxième sonnage de la même porte : événement distinct pour
		// rapporter à nouveau 1 XP, comme la première sonnerie.
		eventKey: 'explore',
		xp: 1,
		credits: 0,
		label: 'Porte explorée (2e sonnage)',
		category: 'Prospection'
	},
	refus: { eventKey: 'base', xp: 1, credits: 0, label: 'Porte traitée', category: 'Prospection' },
	question_posee: {
		eventKey: 'question',
		xp: 5,
		credits: 0,
		label: 'Question posée',
		category: 'Prospection'
	},
	refus_question: {
		eventKey: 'question',
		xp: 5,
		credits: 0,
		label: 'Question posée',
		category: 'Prospection'
	},
	question: {
		eventKey: 'question',
		xp: 5,
		credits: 0,
		label: 'Question posée',
		category: 'Prospection'
	},
	contact: {
		eventKey: 'contact',
		xp: 25,
		credits: 0,
		label: 'Contact (rappel)',
		category: 'Rendez-vous'
	},
	// Seul un RDV obtenu rapporte 1 crédit (XP inchangée).
	rdv: { eventKey: 'rdv', xp: 300, credits: 1, label: 'RDV obtenu', category: 'Rendez-vous' }
};

const EVENEMENTS_GMS: Record<
	string,
	{ xp: number; credits: number; label: string; category: string }
> = {
	question: { xp: 5, credits: 0, label: 'Question GMS', category: 'Prospection' },
	contact: { xp: 25, credits: 0, label: 'Contact GMS (rappel)', category: 'Rendez-vous' },
	rdv: { xp: 300, credits: 1, label: 'RDV GMS', category: 'Rendez-vous' }
};

const ROLES_GESTION = new Set([
	'administrateur',
	'directeur de zone',
	"directeur d'agence",
	'animateur de zone',
	'manager'
]);

// Membres exclus de l'organigramme et des classements (demande direction).
const QG_MEMBRES_EXCLUS = new Set(['jordan brunot', 'yanis salhi']);

function estMembreExcluQg(u: any): boolean {
	if (!u) return false;
	const nom = [u.firstName, u.lastName].filter(Boolean).join(' ').trim().toLowerCase();
	const email = String(u.email ?? '').toLowerCase();
	return QG_MEMBRES_EXCLUS.has(nom) || QG_MEMBRES_EXCLUS.has(email.split('@')[0]);
}

export function niveauPourXp(xp: number, niveauValide = 0) {
	const safe = Math.max(0, Math.floor(Number(xp) || 0));
	const valide = Math.max(0, Math.floor(Number(niveauValide) || 0));
	let index = 0;
	for (let i = 0; i < QG_LEVELS.length; i++) {
		const niveau = QG_LEVELS[i];
		if (safe < niveau.minXp) continue;
		if (niveau.adminValidation && valide < niveau.level) continue;
		index = i;
	}
	const current = QG_LEVELS[index];
	const next = index + 1 < QG_LEVELS.length ? QG_LEVELS[index + 1] : null;
	const span = next ? next.minXp - current.minXp : 1;
	const awaitingAdminValidation = Boolean(
		next?.adminValidation && safe >= next.minXp && valide < next.level
	);
	return {
		xpTotal: safe,
		level: current.level,
		title: current.title,
		minXp: current.minXp,
		adminValidation: current.adminValidation,
		responsibilities: [...current.responsibilities],
		next: next
			? {
					level: next.level,
					title: next.title,
					minXp: next.minXp,
					adminValidation: next.adminValidation
				}
			: null,
		xpToNext: next ? Math.max(0, next.minXp - safe) : 0,
		awaitingAdminValidation,
		progress: next ? Math.min(1, Math.max(0, (safe - current.minXp) / span)) : 1
	};
}

async function comptePour(ctx: any, userId: any, agencyId?: any) {
	const existing = await ctx.db
		.query('qgComptes')
		.withIndex('by_user', (q: any) => q.eq('userId', userId))
		.first();
	if (existing) return existing;
	return { userId, agencyId, xpTotal: 0, credits: 0, updatedAt: 0, _new: true };
}

async function crediter(
	ctx: any,
	userId: any,
	agencyId: any,
	xpDelta: number,
	creditsDelta: number,
	maintenant = Date.now()
) {
	const existing = await ctx.db
		.query('qgComptes')
		.withIndex('by_user', (q: any) => q.eq('userId', userId))
		.first();
	if (existing) {
		await ctx.db.patch(existing._id, {
			xpTotal: Math.max(0, Number(existing.xpTotal ?? 0) + xpDelta),
			// Les crédits peuvent devenir négatifs si l'avantage a déjà été dépensé
			// avant l'annulation d'une porte : la dette se résorbe aux gains suivants.
			credits: Number(existing.credits ?? 0) + creditsDelta,
			updatedAt: maintenant
		});
	} else {
		await ctx.db.insert('qgComptes', {
			userId,
			agencyId,
			xpTotal: Math.max(0, xpDelta),
			credits: Math.max(0, creditsDelta),
			updatedAt: maintenant
		});
	}
}

/** Crédite (ou débite) la caisse collective de l'agence, avec journal idempotent. */
async function crediterCollectif(
	ctx: any,
	agencyId: any,
	creditsDelta: number,
	sourceKey: string,
	label: string,
	kind = 'gain',
	maintenant = Date.now()
) {
	if (!agencyId || !creditsDelta) return;
	const deja: any[] = await ctx.db
		.query('qgCollectifJournal')
		.withIndex('by_source', (q: any) => q.eq('sourceKey', sourceKey))
		.collect();
	if (deja.length) return;
	const compte: any = await ctx.db
		.query('qgCollectifComptes')
		.withIndex('by_agency', (q: any) => q.eq('agencyId', agencyId))
		.first();
	if (compte) {
		await ctx.db.patch(compte._id, {
			credits: Number(compte.credits ?? 0) + creditsDelta,
			updatedAt: maintenant
		});
	} else {
		await ctx.db.insert('qgCollectifComptes', {
			agencyId,
			credits: Math.max(0, creditsDelta),
			updatedAt: maintenant
		});
	}
	await ctx.db.insert('qgCollectifJournal', {
		agencyId,
		kind,
		label,
		creditsDelta,
		sourceKey,
		createdAt: maintenant
	});
}

/** Date du jour à Paris (YYYY-MM-DD), utilisée pour la portée du Double XP. */
function jourParisQg(maintenant = Date.now()): string {
	return new Date(maintenant).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
}

/**
 * Multiplicateur QG en vigueur pour l'agence à cet instant : 2 si l'admin a
 * activé le Double XP pour la journée de Paris en cours, sinon 1. Le boost
 * expire donc automatiquement à minuit (heure de Paris), sans tâche planifiée.
 */
async function multiplicateurQg(ctx: any, agencyId: any, maintenant = Date.now()): Promise<number> {
	if (!agencyId) return 1;
	const booster: any = await ctx.db
		.query('qgBoosters')
		.withIndex('by_agency', (q: any) => q.eq('agencyId', agencyId))
		.first();
	return booster?.doubleXpDate === jourParisQg(maintenant) ? 2 : 1;
}

// ---------------------------------------------------------------------------
// Missions hebdomadaires : objectifs de la semaine (lundi → dimanche, Paris)
// qui rapportent un bonus d'XP unique par semaine et par mission.
// ---------------------------------------------------------------------------
export const QG_MISSIONS_HEBDO = [
	{
		id: 'rdv',
		label: 'Prendre 10 rendez-vous',
		description: 'Rendez-vous de vente obtenus cette semaine (porte-à-porte et GMS).',
		target: 10,
		unit: 'rendez-vous',
		bonusXp: 500,
		bonusCredits: 5
	},
	{
		id: 'questions',
		label: 'Poser 100 questions',
		description: 'Questions posées aux prospects cette semaine, tous canaux confondus.',
		target: 100,
		unit: 'questions',
		bonusXp: 200,
		bonusCredits: 0
	},
	{
		id: 'ventes',
		label: 'Faire 2 ventes',
		description: 'Ventes signées et validées cette semaine.',
		target: 2,
		unit: 'ventes',
		bonusXp: 500,
		bonusCredits: 5
	}
] as const;

/** Clé de semaine ISO simplifiée : date du lundi (YYYY-MM-DD) à Paris. */
function lundiSemaineParis(maintenant = Date.now()): string {
	const jour = new Date(maintenant).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
	const d = new Date(`${jour}T12:00:00Z`);
	const dow = d.getUTCDay(); // 0 dimanche … 6 samedi
	const diff = dow === 0 ? -6 : 1 - dow;
	d.setUTCDate(d.getUTCDate() + diff);
	return d.toISOString().slice(0, 10);
}

function datePlusJours(dateIso: string, jours: number): string {
	const d = new Date(`${dateIso}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + jours);
	return d.toISOString().slice(0, 10);
}

/** Compte les actions utiles de la semaine à partir du journal QG actif. */
async function compterActionsSemaineQg(
	ctx: any,
	userId: any,
	maintenant = Date.now()
): Promise<{ rdv: number; questions: number; ventes: number; weekKey: string; entrees: any[] }> {
	const weekKey = lundiSemaineParis(maintenant);
	const borne = maintenant - 8 * 24 * 60 * 60 * 1000;
	const entrees: any[] = await ctx.db
		.query('qgJournal')
		.withIndex('by_user_created', (q: any) => q.eq('userId', userId).gte('createdAt', borne))
		.collect();
	const actives = entrees.filter(
		(e) => e.kind === 'gain' && !e.reversedAt && lundiSemaineParis(e.createdAt) === weekKey
	);
	let rdv = 0;
	let questions = 0;
	const ventesIds = new Set<string>();
	for (const e of actives) {
		const label = String(e.label ?? '');
		const source = String(e.sourceKey ?? '');
		if (/^RDV (obtenu|GMS)/.test(label)) rdv++;
		if (/^Question (posée|GMS)/.test(label)) questions++;
		// Une vente en binôme crée une entrée par membre : on ne compte
		// qu'une seule fois la vente, via son identifiant unique.
		if (/^Vente signée/.test(label) && source.startsWith('vente:')) {
			const parties = source.split(':');
			if (parties.length >= 3 && parties[2] === 'vente' && parties[1]) {
				ventesIds.add(parties[1]);
			}
		}
	}
	let ventes = 0;
	for (const venteId of ventesIds) {
		try {
			const vente: any = await ctx.db.get(venteId as any);
			// Une vente annulée, en erreur ou supprimée ne compte plus.
			if (vente && !vente.deletedAt && vente.statut === 'valide') ventes++;
		} catch {
			// identifiant de vente historique invalide : ignoré
		}
	}
	return { rdv, questions, ventes, weekKey, entrees: actives };
}

/** Crédite les bonus des missions atteintes et les retire si l'objectif retombe. */
export async function attribuerMissionsHebdo(
	ctx: any,
	userId: any,
	agencyId: any,
	maintenant = Date.now()
): Promise<number> {
	if (!userId) return 0;
	const { rdv, questions, ventes, weekKey, entrees } = await compterActionsSemaineQg(
		ctx,
		userId,
		maintenant
	);
	const progress: Record<string, number> = { rdv, questions, ventes };
	let bonusTotal = 0;
	for (const mission of QG_MISSIONS_HEBDO) {
		const sourceKey = `mission-semaine:${String(userId)}:${weekKey}:${mission.id}`;
		const bonusActif = entrees.find(
			(e) => e.kind === 'gain' && !e.reversedAt && e.sourceKey === sourceKey
		);
		const atteint = (progress[mission.id] ?? 0) >= mission.target;
		if (atteint && !bonusActif) {
			// Les bonus de mission sont fixes : jamais doublés par le Double XP.
			// Les crédits de mission alimentent aussi la cagnotte agence.
			const xpGain = mission.bonusXp;
			const creditsGain = mission.bonusCredits ?? 0;
			await crediter(ctx, userId, agencyId, xpGain, creditsGain, maintenant);
			await ctx.db.insert('qgJournal', {
				userId,
				agencyId,
				kind: 'gain',
				category: 'Mission hebdomadaire',
				label: `Mission semaine : ${mission.label}`,
				xpDelta: xpGain,
				creditsDelta: creditsGain,
				sourceKey,
				createdAt: maintenant
			});
			if (creditsGain > 0) {
				await crediterCollectif(
					ctx,
					agencyId,
					creditsGain,
					`collectif:${sourceKey}`,
					`Mission hebdomadaire : ${mission.label}`,
					'gain',
					maintenant
				);
			}
			bonusTotal += xpGain;
		} else if (!atteint && bonusActif) {
			// L'objectif n'est plus atteint (question déduite, porte supprimée,
			// vente annulée…) : on retire le bonus déjà versé.
			const xpPerdu = Number(bonusActif.xpDelta ?? mission.bonusXp);
			const creditsPerdus = Number(bonusActif.creditsDelta ?? mission.bonusCredits ?? 0);
			await ctx.db.patch(bonusActif._id, { reversedAt: maintenant });
			await crediter(ctx, userId, agencyId, -xpPerdu, -creditsPerdus, maintenant);
			if (creditsPerdus > 0) {
				await crediterCollectif(
					ctx,
					agencyId,
					-creditsPerdus,
					`collectif:reversal:${sourceKey}:${maintenant}:${crypto.randomUUID()}`,
					`Mission hebdomadaire retirée : ${mission.label}`,
					'correction',
					maintenant
				);
			}
			await ctx.db.insert('qgJournal', {
				userId,
				agencyId,
				kind: 'correction',
				category: 'Mission hebdomadaire',
				label: `Mission semaine retirée : ${mission.label}`,
				xpDelta: -xpPerdu,
				creditsDelta: -creditsPerdus,
				sourceKey: `reversal:${sourceKey}:${maintenant}:${crypto.randomUUID()}`,
				createdAt: maintenant
			});
			bonusTotal -= xpPerdu;
		}
	}
	return bonusTotal;
}

/** Progression publique des missions de la semaine pour l'utilisateur connecté. */
export const missionsHebdo = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const maintenant = Date.now();
		const { rdv, questions, ventes, weekKey, entrees } = await compterActionsSemaineQg(
			ctx,
			user._id,
			maintenant
		);
		const progress: Record<string, number> = { rdv, questions, ventes };
		const missions = QG_MISSIONS_HEBDO.map((mission) => {
			const sourceKey = `mission-semaine:${String(user._id)}:${weekKey}:${mission.id}`;
			const entree = entrees.find((e) => e.sourceKey === sourceKey);
			const actuel = Math.min(mission.target, progress[mission.id] ?? 0);
			return {
				...mission,
				progress: actuel,
				atteint: actuel >= mission.target,
				bonusAttribue: Boolean(entree),
				bonusXpAttribue: entree ? Number(entree.xpDelta ?? mission.bonusXp) : 0
			};
		});
		return {
			weekKey,
			debut: weekKey,
			fin: datePlusJours(weekKey, 6),
			missions
		};
	}
});

/** Permet au tableau de bord de créditer les bonus atteints (idempotent). */
export const reclamerMissionsHebdo = mutation({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const bonus = await attribuerMissionsHebdo(ctx, user._id, (user as any).agencyId, Date.now());
		return { ok: true, bonus };
	}
});

/** État public du Double XP pour l'agence de l'utilisateur connecté. */
export const etatDoubleXp = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const agencyId = (user as any).agencyId;
		const aujourdHui = jourParisQg();
		if (!agencyId) return { actif: false, aujourdHui, dateActive: null };
		const booster: any = await ctx.db
			.query('qgBoosters')
			.withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
			.first();
		const dateActive = booster?.doubleXpDate ?? null;
		return { actif: dateActive === aujourdHui, aujourdHui, dateActive };
	}
});

/** Active ou désactive le Double XP pour la journée de Paris en cours. Admin uniquement. */
export const basculerDoubleXp = mutation({
	args: { actif: v.boolean() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const role = String((user as any)?.role ?? '').toLowerCase();
		if (role !== 'administrateur' && !(user as any)?.isAdmin) {
			throw new Error('Seuls les administrateurs peuvent gérer le Double XP.');
		}
		const agencyId = (user as any).agencyId;
		if (!agencyId) throw new Error('Ton compte doit être rattaché à une agence.');
		const maintenant = Date.now();
		const aujourdHui = jourParisQg(maintenant);
		const existant: any = await ctx.db
			.query('qgBoosters')
			.withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
			.first();
		const doubleXpDate = args.actif ? aujourdHui : undefined;
		if (existant) {
			await ctx.db.patch(existant._id, {
				doubleXpDate,
				updatedAt: maintenant,
				updatedBy: user._id
			});
		} else {
			await ctx.db.insert('qgBoosters', {
				agencyId,
				doubleXpDate,
				updatedAt: maintenant,
				updatedBy: user._id
			});
		}
		return { ok: true, actif: args.actif, date: args.actif ? aujourdHui : null };
	}
});

/**
 * Attribue l'XP et les crédits correspondant au statut atteint sur une porte.
 * Idempotent : une porte ne donne chaque palier qu'une seule fois, et seule
 * la différence avec le meilleur palier déjà validé est créditée.
 */
export async function attribuerQgPourStatut(
	ctx: any,
	params: { userId: any; agencyId?: any; doorId?: string; status?: string }
): Promise<boolean> {
	const { userId, agencyId, doorId, status } = params;
	if (!userId || !doorId || !status) return false;
	const evenement = EVENEMENTS[status];
	if (!evenement) return false;
	const sourceKey = `door:${doorId}:event:${evenement.eventKey}`;
	const dejas: any[] = await ctx.db
		.query('qgJournal')
		.withIndex('by_source', (q: any) => q.eq('sourceKey', sourceKey))
		.collect();
	if (dejas.some((e) => !e.reversedAt)) return false;
	const maintenant = Date.now();
	const mult = await multiplicateurQg(ctx, agencyId, maintenant);
	const xpDelta = evenement.xp * mult;
	const creditsDelta = evenement.credits * mult;
	const label = mult > 1 ? `${evenement.label} (Double XP)` : evenement.label;
	await crediter(ctx, userId, agencyId, xpDelta, creditsDelta, maintenant);
	await ctx.db.insert('qgJournal', {
		userId,
		agencyId,
		kind: 'gain',
		category: evenement.category,
		label,
		xpDelta,
		creditsDelta,
		doorId,
		sourceKey,
		createdAt: maintenant
	});
	if (creditsDelta > 0) {
		await crediterCollectif(
			ctx,
			agencyId,
			creditsDelta,
			`collectif:${sourceKey}`,
			`Contribution collective : ${label}`,
			'gain',
			maintenant
		);
	}
	try {
		await attribuerMissionsHebdo(ctx, userId, agencyId, maintenant);
	} catch {
		// le bonus de mission sera retenté à la prochaine attribution ou réclamation
	}
	return true;
}

/** Attribue l'XP et les crédits GMS pour chaque unité nouvellement comptée. */
export async function attribuerQgPourGms(
	ctx: any,
	params: {
		userId: any;
		agencyId?: any;
		date: string;
		champ: 'question' | 'contact' | 'rdv';
		avant: number;
		apres: number;
	}
): Promise<number> {
	const { userId, agencyId, date, champ, avant, apres } = params;
	const evenement = EVENEMENTS_GMS[champ];
	if (!evenement || !userId || !date) return 0;
	const debut = Math.max(0, Math.floor(Number(avant) || 0));
	const fin = Math.max(0, Math.floor(Number(apres) || 0));
	// Déduction (question retirée, contact/RDV décrémenté) : on annule les
	// derniers gains GMS correspondants, l'XP, les crédits et les missions.
	if (fin < debut) {
		const maintenant = Date.now();
		let retires = 0;
		for (let index = fin + 1; index <= debut; index++) {
			const sourceKey = `gms:${String(userId)}:${date}:${champ}:${index}`;
			const gains: any[] = await ctx.db
				.query('qgJournal')
				.withIndex('by_source', (q: any) => q.eq('sourceKey', sourceKey))
				.collect();
			const actif = gains.find((e) => e.kind === 'gain' && !e.reversedAt);
			if (!actif) continue;
			const xpPerdu = Number(actif.xpDelta ?? 0);
			// On ne retire que les crédits prévus par le barème actuel. Les
			// anciens gains (question à 3 crédits, RDV à 25 crédits, avant la
			// refonte et la remise à zéro) ne doivent pas rendre le solde négatif.
			const multGain = xpPerdu > evenement.xp ? 2 : 1;
			const creditsTheoriques = evenement.credits * multGain;
			const creditsPerdus = Math.min(
				Math.max(0, Number(actif.creditsDelta ?? 0)),
				creditsTheoriques
			);
			await ctx.db.patch(actif._id, { reversedAt: maintenant });
			await crediter(ctx, userId, agencyId, -xpPerdu, -creditsPerdus, maintenant);
			if (creditsPerdus > 0) {
				await crediterCollectif(
					ctx,
					agencyId,
					-creditsPerdus,
					`collectif:reversal:${sourceKey}:${maintenant}:${crypto.randomUUID()}`,
					`Correction GMS : ${actif.label ?? evenement.label}`,
					'correction',
					maintenant
				);
			}
			await ctx.db.insert('qgJournal', {
				userId,
				agencyId,
				kind: 'correction',
				category: evenement.category,
				label: `Déduction GMS : ${evenement.label}`,
				xpDelta: -xpPerdu,
				creditsDelta: -creditsPerdus,
				sourceKey: `reversal:${sourceKey}:${maintenant}:${crypto.randomUUID()}`,
				createdAt: maintenant
			});
			retires++;
		}
		if (retires > 0) {
			try {
				await attribuerMissionsHebdo(ctx, userId, agencyId, maintenant);
			} catch {
				// Le bonus de mission sera réconcilié à la prochaine réclamation.
			}
		}
		return -retires;
	}
	let attribues = 0;
	for (let index = debut + 1; index <= fin; index++) {
		const sourceKey = `gms:${String(userId)}:${date}:${champ}:${index}`;
		const dejas: any[] = await ctx.db
			.query('qgJournal')
			.withIndex('by_source', (q: any) => q.eq('sourceKey', sourceKey))
			.collect();
		if (dejas.some((e) => !e.reversedAt)) continue;
		const maintenant = Date.now();
		const mult = await multiplicateurQg(ctx, agencyId, maintenant);
		const xpDelta = evenement.xp * mult;
		const creditsDelta = evenement.credits * mult;
		const label = mult > 1 ? `${evenement.label} (Double XP)` : evenement.label;
		await crediter(ctx, userId, agencyId, xpDelta, creditsDelta, maintenant);
		await ctx.db.insert('qgJournal', {
			userId,
			agencyId,
			kind: 'gain',
			category: evenement.category,
			label,
			xpDelta,
			creditsDelta,
			sourceKey,
			createdAt: maintenant
		});
		if (creditsDelta > 0) {
			await crediterCollectif(
				ctx,
				agencyId,
				creditsDelta,
				`collectif:${sourceKey}`,
				`Contribution collective : ${label}`,
				'gain',
				maintenant
			);
		}
		attribues++;
	}
	if (attribues > 0) {
		try {
			await attribuerMissionsHebdo(ctx, userId, agencyId, Date.now());
		} catch {
			// ignoré : le bonus sera retenté plus tard
		}
	}
	return attribues;
}

/** Pénalité XP pour un rendez-vous annulé (une seule fois par annulation). */
export async function attribuerQgRdvAnnule(
	ctx: any,
	params: { userId: any; agencyId?: any; contactId: string; annulationDate: number }
): Promise<boolean> {
	const { userId, agencyId, contactId, annulationDate } = params;
	if (!userId || !contactId) return false;
	const sourceKey = `rdv_annule:${contactId}:${annulationDate}`;
	const dejas: any[] = await ctx.db
		.query('qgJournal')
		.withIndex('by_source', (q: any) => q.eq('sourceKey', sourceKey))
		.collect();
	if (dejas.some((e) => !e.reversedAt)) return false;
	const maintenant = Date.now();
	await crediter(ctx, userId, agencyId, -200, 0, maintenant);
	await ctx.db.insert('qgJournal', {
		userId,
		agencyId,
		kind: 'gain',
		category: 'Rendez-vous',
		label: 'RDV annulé',
		xpDelta: -200,
		creditsDelta: 0,
		sourceKey,
		createdAt: maintenant
	});
	return true;
}

/** XP gagnée lorsqu'un manager valide une étape d'un arbre de progression. */
export const XP_PAR_ETAPE_PROGRESSION = 30;

/**
 * Attribue (ou retire) l'XP d'une étape de progression validée. Idempotent :
 * une étape validée ne rapporte l'XP qu'une seule fois ; la retirer annule
 * cette XP, puis la revalider la redonne.
 */
export async function attribuerXpPourEtapeProgression(
	ctx: any,
	params: {
		userId: any;
		agencyId?: any;
		tree: string;
		treeLabel: string;
		step: string;
		stepLabel: string;
		valide: boolean;
	}
): Promise<boolean> {
	const { userId, agencyId, tree, treeLabel, step, stepLabel, valide } = params;
	const sourceKey = `progression:${String(userId)}:${tree}:${step}`;
	const entrees: any[] = await ctx.db
		.query('qgJournal')
		.withIndex('by_source', (q: any) => q.eq('sourceKey', sourceKey))
		.collect();
	const actif = entrees.find((e) => e.kind === 'gain' && !e.reversedAt);
	const maintenant = Date.now();
	if (valide) {
		if (actif) return false;
		const mult = await multiplicateurQg(ctx, agencyId, maintenant);
		const xpGain = XP_PAR_ETAPE_PROGRESSION * mult;
		await crediter(ctx, userId, agencyId, xpGain, 0, maintenant);
		await ctx.db.insert('qgJournal', {
			userId,
			agencyId,
			kind: 'gain',
			category: 'Progression',
			label: `Progression : ${treeLabel} · ${stepLabel}${mult > 1 ? ' (Double XP)' : ''}`,
			xpDelta: xpGain,
			creditsDelta: 0,
			sourceKey,
			createdAt: maintenant
		});
		return true;
	}
	if (!actif) return false;
	// Retire exactement l'XP réellement créditée (doublée ou non).
	const xpActif = Number(actif.xpDelta ?? XP_PAR_ETAPE_PROGRESSION);
	await ctx.db.patch(actif._id, { reversedAt: maintenant });
	await crediter(ctx, userId, agencyId, -xpActif, 0, maintenant);
	await ctx.db.insert('qgJournal', {
		userId,
		agencyId,
		kind: 'correction',
		label: `Étape retirée : ${treeLabel} · ${stepLabel}`,
		xpDelta: -xpActif,
		creditsDelta: 0,
		sourceKey: `reversal:progression:${String(userId)}:${tree}:${step}:${maintenant}`,
		createdAt: maintenant
	});
	return true;
}

/**
 * Annule tous les gains QG encore actifs d'une porte (porte supprimée, visite
 * supprimée ou campagne remise en actif). Les écritures de gain sont marquées
 * annulées et une écriture de correction négative est ajoutée au journal.
 */
export async function revoquerQgPourPorte(
	ctx: any,
	params: { doorId?: string; label?: string }
): Promise<boolean> {
	const { doorId } = params;
	if (!doorId) return false;
	const entrees: any[] = await ctx.db
		.query('qgJournal')
		.withIndex('by_door', (q: any) => q.eq('doorId', doorId))
		.collect();
	const gains = entrees.filter((e) => e.kind === 'gain' && !e.reversedAt);
	if (!gains.length) return false;
	let xpTotal = 0;
	let creditsTotal = 0;
	for (const gain of gains) {
		xpTotal += Number(gain.xpDelta ?? 0);
		// Seul un RDV de porte rapporte des crédits aujourd'hui (1, ou 2 en
		// Double XP). Les anciens crédits de porte (2 à 25) ayant été remis à
		// zéro ne sont pas déduits une seconde fois.
		const source = String(gain.sourceKey ?? '');
		if (/:event:rdv$/.test(source)) {
			const anciens = Math.max(0, Number(gain.creditsDelta ?? 0));
			if (anciens <= 2) creditsTotal += anciens;
		}
	}
	const maintenant = Date.now();
	for (const gain of gains) {
		await ctx.db.patch(gain._id, { reversedAt: maintenant });
	}
	const premier = gains[0];
	await crediter(ctx, premier.userId, premier.agencyId, -xpTotal, -creditsTotal, maintenant);
	const reversalKey = `reversal:${doorId}:${maintenant}:${crypto.randomUUID()}`;
	await ctx.db.insert('qgJournal', {
		userId: premier.userId,
		agencyId: premier.agencyId,
		kind: 'correction',
		label: params.label ?? 'Porte supprimée : gains annulés',
		xpDelta: -xpTotal,
		creditsDelta: -creditsTotal,
		doorId,
		sourceKey: reversalKey,
		createdAt: maintenant
	});
	await crediterCollectif(
		ctx,
		premier.agencyId,
		-creditsTotal,
		`collectif:${reversalKey}`,
		params.label ?? 'Porte supprimée : contribution collective annulée',
		'correction',
		maintenant
	);
	// Les gains de la porte étant annulés, les missions hebdomadaires
	// repassent éventuellement sous leur objectif : on retire le bonus associé.
	try {
		await attribuerMissionsHebdo(ctx, premier.userId, premier.agencyId, maintenant);
	} catch {
		// La réconciliation sera retentée par la réclamation du tableau de bord.
	}
	return true;
}

export const monProfil = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const compte: any = await ctx.db
			.query('qgComptes')
			.withIndex('by_user', (q) => q.eq('userId', user._id))
			.first();
		const xpTotal = Number(compte?.xpTotal ?? 0);
		const credits = Number(compte?.credits ?? 0);
		const niveau = niveauPourXp(xpTotal, Number(compte?.niveauValide ?? 0));
		const role = String((user as any).role ?? '').toLowerCase();
		return {
			userId: String(user._id),
			isAdmin: role === 'administrateur' || Boolean((user as any).isAdmin),
			credits,
			...niveau
		};
	}
});

export const boutique = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const compte: any = await ctx.db
			.query('qgComptes')
			.withIndex('by_user', (q) => q.eq('userId', user._id))
			.first();
		const xpTotal = Number(compte?.xpTotal ?? 0);
		const credits = Number(compte?.credits ?? 0);
		const niveau = niveauPourXp(xpTotal, Number(compte?.niveauValide ?? 0));
		const demandes: any[] = await ctx.db
			.query('qgDemandes')
			.withIndex('by_user', (q) => q.eq('userId', user._id))
			.order('desc')
			.take(50);
		const role = String((user as any).role ?? '').toLowerCase();
		const manager = ROLES_GESTION.has(role) || Boolean((user as any).isAdmin);
		return {
			xpTotal,
			credits,
			level: niveau.level,
			title: niveau.title,
			next: niveau.next,
			progress: niveau.progress,
			xpToNext: niveau.xpToNext,
			responsibilities: niveau.responsibilities,
			manager,
			rewards: QG_REWARDS.map((r) => ({
				...r,
				levelOk: niveau.level >= r.minLevel,
				affordable: credits >= r.cost
			})),
			demandes: demandes.map((d) => ({
				_id: d._id,
				id: d.id,
				rewardId: d.rewardId,
				rewardTitle: d.rewardTitle,
				cost: d.cost,
				status: d.status,
				note: d.note ?? '',
				createdAt: d.createdAt,
				decidedAt: d.decidedAt ?? null
			}))
		};
	}
});

/** Parcours complet des niveaux : paliers, déblocages et avantages ouverts. */
export const parcoursNiveaux = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const compte: any = await ctx.db
			.query('qgComptes')
			.withIndex('by_user', (q) => q.eq('userId', user._id))
			.first();
		const xpTotal = Number(compte?.xpTotal ?? 0);
		const valide = Number(compte?.niveauValide ?? 0);
		const courant = niveauPourXp(xpTotal, valide);
		return {
			xpTotal,
			level: courant.level,
			title: courant.title,
			levels: QG_LEVELS.map((niveau) => ({
				level: niveau.level,
				title: niveau.title,
				minXp: niveau.minXp,
				responsibilities: [...niveau.responsibilities],
				adminValidation: niveau.adminValidation,
				xpAtteint: xpTotal >= niveau.minXp,
				unlocked: xpTotal >= niveau.minXp && (!niveau.adminValidation || valide >= niveau.level),
				enAttenteValidation:
					niveau.adminValidation && xpTotal >= niveau.minXp && valide < niveau.level,
				isCurrent: niveau.level === courant.level,
				xpRestant: Math.max(0, niveau.minXp - xpTotal),
				avantages: QG_REWARDS.filter((r) => r.minLevel === niveau.level).map((r) => ({
					id: r.id,
					title: r.title,
					cost: r.cost
				}))
			}))
		};
	}
});

export const demander = mutation({
	args: { rewardId: v.string() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const reward = QG_REWARDS.find((r) => r.id === args.rewardId);
		if (!reward) throw new Error('Avantage introuvable.');
		const compte: any = await ctx.db
			.query('qgComptes')
			.withIndex('by_user', (q) => q.eq('userId', user._id))
			.first();
		const xpTotal = Number(compte?.xpTotal ?? 0);
		const credits = Number(compte?.credits ?? 0);
		const niveau = niveauPourXp(xpTotal, Number(compte?.niveauValide ?? 0));
		if (niveau.level < reward.minLevel) {
			throw new Error(`Cet avantage est réservé au niveau ${reward.minLevel} (${reward.title}).`);
		}
		if (credits < reward.cost) {
			throw new Error(`Il manque ${reward.cost - credits} crédits QG pour cet avantage.`);
		}
		const demandes: any[] = await ctx.db
			.query('qgDemandes')
			.withIndex('by_user', (q) => q.eq('userId', user._id))
			.collect();
		if (demandes.some((d) => d.rewardId === reward.id && d.status === 'en_attente')) {
			throw new Error('Tu as déjà une demande en attente pour cet avantage.');
		}
		const id = crypto.randomUUID();
		const maintenant = Date.now();
		await ctx.db.patch(compte._id, { credits: credits - reward.cost, updatedAt: maintenant });
		await ctx.db.insert('qgDemandes', {
			id,
			userId: user._id,
			rewardId: reward.id,
			rewardTitle: reward.title,
			cost: reward.cost,
			status: 'en_attente',
			createdAt: maintenant,
			updatedAt: maintenant
		});
		await ctx.db.insert('qgJournal', {
			userId: user._id,
			agencyId: (user as any).agencyId,
			kind: 'depense',
			label: `Demande : ${reward.title}`,
			xpDelta: 0,
			creditsDelta: -reward.cost,
			sourceKey: `demande:${id}`,
			createdAt: maintenant
		});
		return { id, creditsRestants: credits - reward.cost };
	}
});

export const annulerDemande = mutation({
	args: { demandeId: v.string() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const demande: any = await ctx.db
			.query('qgDemandes')
			.withIndex('by_doc_id', (q) => q.eq('id', args.demandeId))
			.first();
		if (!demande) throw new Error('Demande introuvable.');
		if (String(demande.userId) !== String(user._id)) throw new Error('Non autorisé.');
		if (demande.status !== 'en_attente')
			throw new Error('Cette demande ne peut plus être annulée.');
		const maintenant = Date.now();
		await ctx.db.patch(demande._id, {
			status: 'annulee',
			updatedAt: maintenant,
			decidedAt: maintenant
		});
		await crediter(ctx, user._id, (user as any).agencyId, 0, demande.cost, maintenant);
		await ctx.db.insert('qgJournal', {
			userId: user._id,
			agencyId: (user as any).agencyId,
			kind: 'remboursement',
			label: `Annulation : ${demande.rewardTitle}`,
			xpDelta: 0,
			creditsDelta: demande.cost,
			sourceKey: `remboursement:${demande.id}`,
			createdAt: maintenant
		});
		return { ok: true };
	}
});

export const decider = mutation({
	args: { demandeId: v.string(), accepter: v.boolean(), note: v.optional(v.string()) },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const role = String((user as any).role ?? '').toLowerCase();
		if (!ROLES_GESTION.has(role) && !(user as any).isAdmin) {
			throw new Error('Seuls les responsables peuvent valider une demande.');
		}
		const demande: any = await ctx.db
			.query('qgDemandes')
			.withIndex('by_doc_id', (q) => q.eq('id', args.demandeId))
			.first();
		if (!demande) throw new Error('Demande introuvable.');
		if (demande.status !== 'en_attente') throw new Error('Cette demande a déjà été traitée.');
		const maintenant = Date.now();
		if (args.accepter) {
			await ctx.db.patch(demande._id, {
				status: 'validee',
				note: args.note?.trim().slice(0, 300) ?? '',
				decidedBy: user._id,
				decidedAt: maintenant,
				updatedAt: maintenant
			});
		} else {
			await ctx.db.patch(demande._id, {
				status: 'refusee',
				note: args.note?.trim().slice(0, 300) ?? '',
				decidedBy: user._id,
				decidedAt: maintenant,
				updatedAt: maintenant
			});
			await crediter(ctx, demande.userId, (user as any).agencyId, 0, demande.cost, maintenant);
			await ctx.db.insert('qgJournal', {
				userId: demande.userId,
				agencyId: (user as any).agencyId,
				kind: 'remboursement',
				label: `Demande refusée : ${demande.rewardTitle}`,
				xpDelta: 0,
				creditsDelta: demande.cost,
				sourceKey: `remboursement:${demande.id}`,
				createdAt: maintenant
			});
		}
		return { ok: true };
	}
});

export const demandesEquipe = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const role = String((user as any).role ?? '').toLowerCase();
		if (!ROLES_GESTION.has(role) && !(user as any).isAdmin) return [];
		const demandes: any[] = await ctx.db
			.query('qgDemandes')
			.withIndex('by_status', (q) => q.eq('status', 'en_attente'))
			.collect();
		const out = [];
		for (const d of demandes.sort((a, b) => b.createdAt - a.createdAt)) {
			const u: any = await ctx.db.get(d.userId);
			const name =
				[u?.firstName, u?.lastName].filter(Boolean).join(' ').trim() || u?.email || 'Employé';
			out.push({
				id: d.id,
				rewardTitle: d.rewardTitle,
				cost: d.cost,
				createdAt: d.createdAt,
				userName: name,
				userId: d.userId
			});
		}
		return out;
	}
});

/** Remise à zéro complète d'un compte QG (XP, crédits et historique). */
export const reinitialiserCompte = internalMutation({
	args: { userId: v.id('users') },
	handler: async (ctx, args) => {
		const compte: any = await ctx.db
			.query('qgComptes')
			.withIndex('by_user', (q) => q.eq('userId', args.userId))
			.first();
		const maintenant = Date.now();
		if (compte) {
			await ctx.db.patch(compte._id, {
				xpTotal: 0,
				credits: 0,
				niveauValide: undefined,
				updatedAt: maintenant
			});
		}
		const journal: any[] = await ctx.db
			.query('qgJournal')
			.withIndex('by_user_created', (q) => q.eq('userId', args.userId))
			.collect();
		for (const entree of journal) {
			await ctx.db.delete(entree._id);
		}
		return { compte: Boolean(compte), journalSupprime: journal.length };
	}
});

/**
 * Réinitialisation mensuelle manuelle des crédits QG, réservée à l'admin.
 * Remet à zéro les crédits personnels et la caisse collective de son agence.
 * L'XP, les niveaux, les rangs et l'historique sont conservés ; les demandes
 * encore en attente sont annulées sans remboursement pour éviter qu'un refus
 * du mois suivant ne recrédite des crédits de l'ancien mois.
 */
export const reinitialiserCreditsMensuels = mutation({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const role = String((user as any)?.role ?? '').toLowerCase();
		if (role !== 'administrateur' && !(user as any)?.isAdmin) {
			throw new Error('Seuls les administrateurs peuvent réinitialiser les crédits mensuels.');
		}
		const agencyId = (user as any).agencyId;
		const maintenant = Date.now();
		let comptes = 0;
		let creditsPersonnels = 0;
		let creditsCollectifs = 0;
		let demandesAnnulees = 0;

		const comptesQg: any[] = await ctx.db.query('qgComptes').collect();
		for (const compte of comptesQg) {
			if (agencyId && compte.agencyId && String(compte.agencyId) !== String(agencyId)) continue;
			const ancien = Number(compte.credits ?? 0);
			if (ancien !== 0) {
				creditsPersonnels += ancien;
				await ctx.db.insert('qgJournal', {
					userId: compte.userId,
					agencyId: compte.agencyId,
					kind: 'correction',
					label: 'Réinitialisation mensuelle des crédits',
					xpDelta: 0,
					creditsDelta: -ancien,
					sourceKey: `reset-mensuel:${String(compte.userId)}:${maintenant}:${crypto.randomUUID()}`,
					createdAt: maintenant
				});
			}
			await ctx.db.patch(compte._id, { credits: 0, updatedAt: maintenant });
			comptes++;
		}

		const comptesCollectifs: any[] = await ctx.db.query('qgCollectifComptes').collect();
		for (const compte of comptesCollectifs) {
			if (agencyId && String(compte.agencyId) !== String(agencyId)) continue;
			const ancien = Number(compte.credits ?? 0);
			if (ancien !== 0) {
				creditsCollectifs += ancien;
				await ctx.db.insert('qgCollectifJournal', {
					agencyId: compte.agencyId,
					kind: 'correction',
					label: 'Réinitialisation mensuelle des crédits collectifs',
					creditsDelta: -ancien,
					sourceKey: `collectif-reset-mensuel:${String(compte.agencyId)}:${maintenant}:${crypto.randomUUID()}`,
					createdAt: maintenant
				});
			}
			await ctx.db.patch(compte._id, { credits: 0, updatedAt: maintenant });
		}

		const demandes: any[] = await ctx.db
			.query('qgDemandes')
			.withIndex('by_status', (q) => q.eq('status', 'en_attente'))
			.collect();
		for (const demande of demandes) {
			if (agencyId) {
				const demandeur: any = await ctx.db.get(demande.userId);
				if (!demandeur || String(demandeur.agencyId ?? '') !== String(agencyId)) continue;
			}
			await ctx.db.patch(demande._id, {
				status: 'annulee',
				note: 'Réinitialisation mensuelle des crédits',
				decidedBy: user._id,
				decidedAt: maintenant,
				updatedAt: maintenant
			});
			demandesAnnulees++;
		}

		const demandesCollectives: any[] = await ctx.db.query('qgCollectifDemandes').collect();
		for (const demande of demandesCollectives) {
			if (demande.status !== 'en_attente') continue;
			if (agencyId && String(demande.agencyId) !== String(agencyId)) continue;
			await ctx.db.patch(demande._id, {
				status: 'annulee',
				note: 'Réinitialisation mensuelle des crédits',
				decidedBy: user._id,
				decidedAt: maintenant,
				updatedAt: maintenant
			});
			demandesAnnulees++;
		}

		return { ok: true, comptes, creditsPersonnels, creditsCollectifs, demandesAnnulees };
	}
});

// ---------------------------------------------------------------------------
// Caisse et boutique collectives de l'agence.
// Chaque gain individuel sur une porte alimente aussi la caisse collective.
// ---------------------------------------------------------------------------

function estManager(user: any): boolean {
	const role = String(user?.role ?? '').toLowerCase();
	return ROLES_GESTION.has(role) || Boolean(user?.isAdmin);
}

export const collectif = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const agencyId = (user as any).agencyId;
		if (!agencyId) {
			return { agencyId: null, credits: 0, manager: estManager(user), rewards: [], demandes: [] };
		}
		const compte: any = await ctx.db
			.query('qgCollectifComptes')
			.withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
			.first();
		const credits = Number(compte?.credits ?? 0);
		const demandes: any[] = await ctx.db
			.query('qgCollectifDemandes')
			.withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
			.order('desc')
			.take(60);
		const enrichies = [];
		for (const d of demandes) {
			const u: any = await ctx.db.get(d.userId);
			const name =
				[u?.firstName, u?.lastName].filter(Boolean).join(' ').trim() || u?.email || 'Employé';
			enrichies.push({
				id: d.id,
				rewardId: d.rewardId,
				rewardTitle: d.rewardTitle,
				cost: d.cost,
				status: d.status,
				note: d.note ?? '',
				createdAt: d.createdAt,
				decidedAt: d.decidedAt ?? null,
				userId: d.userId,
				userName: name,
				mine: String(d.userId) === String(user._id)
			});
		}
		return {
			agencyId,
			credits,
			manager: estManager(user),
			rewards: QG_COLLECTIF_REWARDS.map((r) => ({
				...r,
				affordable: credits >= r.cost
			})),
			demandes: enrichies
		};
	}
});

export const demanderCollectif = mutation({
	args: { rewardId: v.string() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const agencyId = (user as any).agencyId;
		if (!agencyId) throw new Error('Ton compte doit être rattaché à une agence.');
		const reward = QG_COLLECTIF_REWARDS.find((r) => r.id === args.rewardId);
		if (!reward) throw new Error('Avantage collectif introuvable.');
		const compte: any = await ctx.db
			.query('qgCollectifComptes')
			.withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
			.first();
		const credits = Number(compte?.credits ?? 0);
		if (credits < reward.cost) {
			throw new Error(`Il manque ${reward.cost - credits} crédits collectifs pour cet avantage.`);
		}
		const existantes: any[] = await ctx.db
			.query('qgCollectifDemandes')
			.withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
			.collect();
		if (existantes.some((d) => d.rewardId === reward.id && d.status === 'en_attente')) {
			throw new Error('Une demande est déjà en attente pour cet avantage collectif.');
		}
		const id = crypto.randomUUID();
		const maintenant = Date.now();
		await ctx.db.patch(compte._id, { credits: credits - reward.cost, updatedAt: maintenant });
		await ctx.db.insert('qgCollectifDemandes', {
			id,
			agencyId,
			userId: user._id,
			rewardId: reward.id,
			rewardTitle: reward.title,
			cost: reward.cost,
			status: 'en_attente',
			createdAt: maintenant,
			updatedAt: maintenant
		});
		await ctx.db.insert('qgCollectifJournal', {
			agencyId,
			kind: 'depense',
			label: `Demande collective : ${reward.title}`,
			creditsDelta: -reward.cost,
			sourceKey: `collectif-demande:${id}`,
			createdAt: maintenant
		});
		return { id, creditsRestants: credits - reward.cost };
	}
});

export const annulerDemandeCollectif = mutation({
	args: { demandeId: v.string() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const demande: any = await ctx.db
			.query('qgCollectifDemandes')
			.withIndex('by_doc_id', (q) => q.eq('id', args.demandeId))
			.first();
		if (!demande) throw new Error('Demande collective introuvable.');
		if (String(demande.userId) !== String(user._id) && !estManager(user)) {
			throw new Error('Non autorisé.');
		}
		if (demande.status !== 'en_attente')
			throw new Error('Cette demande ne peut plus être annulée.');
		const maintenant = Date.now();
		await ctx.db.patch(demande._id, {
			status: 'annulee',
			decidedAt: maintenant,
			updatedAt: maintenant
		});
		const compte: any = await ctx.db
			.query('qgCollectifComptes')
			.withIndex('by_agency', (q) => q.eq('agencyId', demande.agencyId))
			.first();
		if (compte) {
			await ctx.db.patch(compte._id, {
				credits: Number(compte.credits ?? 0) + demande.cost,
				updatedAt: maintenant
			});
		}
		await ctx.db.insert('qgCollectifJournal', {
			agencyId: demande.agencyId,
			kind: 'remboursement',
			label: `Annulation collective : ${demande.rewardTitle}`,
			creditsDelta: demande.cost,
			sourceKey: `collectif-remboursement:${demande.id}`,
			createdAt: maintenant
		});
		return { ok: true };
	}
});

export const deciderCollectif = mutation({
	args: { demandeId: v.string(), accepter: v.boolean(), note: v.optional(v.string()) },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		if (!estManager(user)) {
			throw new Error('Seuls les responsables peuvent valider une demande collective.');
		}
		const demande: any = await ctx.db
			.query('qgCollectifDemandes')
			.withIndex('by_doc_id', (q) => q.eq('id', args.demandeId))
			.first();
		if (!demande) throw new Error('Demande collective introuvable.');
		const agenceUtilisateur = (user as any).agencyId;
		if (agenceUtilisateur && String(demande.agencyId) !== String(agenceUtilisateur)) {
			throw new Error('Non autorisé pour cette agence.');
		}
		if (demande.status !== 'en_attente') throw new Error('Cette demande a déjà été traitée.');
		const maintenant = Date.now();
		if (args.accepter) {
			await ctx.db.patch(demande._id, {
				status: 'validee',
				note: args.note?.trim().slice(0, 300) ?? '',
				decidedBy: user._id,
				decidedAt: maintenant,
				updatedAt: maintenant
			});
		} else {
			await ctx.db.patch(demande._id, {
				status: 'refusee',
				note: args.note?.trim().slice(0, 300) ?? '',
				decidedBy: user._id,
				decidedAt: maintenant,
				updatedAt: maintenant
			});
			const compte: any = await ctx.db
				.query('qgCollectifComptes')
				.withIndex('by_agency', (q) => q.eq('agencyId', demande.agencyId))
				.first();
			if (compte) {
				await ctx.db.patch(compte._id, {
					credits: Number(compte.credits ?? 0) + demande.cost,
					updatedAt: maintenant
				});
			}
			await ctx.db.insert('qgCollectifJournal', {
				agencyId: demande.agencyId,
				kind: 'remboursement',
				label: `Demande collective refusée : ${demande.rewardTitle}`,
				creditsDelta: demande.cost,
				sourceKey: `collectif-remboursement:${demande.id}`,
				createdAt: maintenant
			});
		}
		return { ok: true };
	}
});

/** Catégorie d'un gain, avec repli pour les anciennes écritures sans catégorie. */
function categorieGain(entree: any): string {
	if (entree.category) return String(entree.category);
	const label = String(entree.label ?? '');
	if (label.startsWith('Progression')) return 'Progression';
	if (label.includes('Vente')) return 'Vente';
	if (label.includes('RDV') || label.includes('Contact') || label.includes('Déballe')) {
		return 'Rendez-vous';
	}
	return 'Prospection';
}

/**
 * Classement de l'agence : XP totale et XP par domaine (Prospection,
 * Rendez-vous, Vente, Progression), sur le mois en cours ou depuis toujours.
 */
export const classement = query({
	args: { periode: v.optional(v.string()) },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const periode =
			args.periode === 'semaine' ? 'semaine' : args.periode === 'mois' ? 'mois' : 'tout';
		const agencyId = (user as any).agencyId;
		const maintenant = new Date();
		const debutMois = Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), 1);
		// Semaine calendaire du lundi au dimanche (heure UTC du serveur).
		const debutSemaine = new Date(
			Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate())
		);
		debutSemaine.setUTCDate(debutSemaine.getUTCDate() - ((debutSemaine.getUTCDay() + 6) % 7));
		const debutSemaineMs = debutSemaine.getTime();
		const users: any[] = await ctx.db.query('users').collect();
		const membres = (
			agencyId
				? users.filter((u) => String(u.agencyId ?? '') === String(agencyId))
				: users.filter((u) => String(u._id) === String(user._id))
		).filter((u) => u.statut !== 'viré' && !estMembreExcluQg(u));
		const stats = new Map<string, any>();
		for (const m of membres) {
			const nom =
				[m.firstName, m.lastName].filter(Boolean).join(' ').trim() || m.email || 'Employé';
			stats.set(String(m._id), {
				userId: String(m._id),
				name: nom,
				photo: m.photo ?? '',
				total: 0,
				prospection: 0,
				rendezVous: 0,
				vente: 0,
				progression: 0
			});
		}
		const journal: any[] = await ctx.db.query('qgJournal').collect();
		for (const e of journal) {
			if (e.kind !== 'gain' || e.reversedAt || Number(e.xpDelta ?? 0) <= 0) continue;
			if (agencyId && String(e.agencyId ?? '') !== String(agencyId)) continue;
			if (periode === 'semaine' && Number(e.createdAt ?? 0) < debutSemaineMs) continue;
			if (periode === 'mois' && Number(e.createdAt ?? 0) < debutMois) continue;
			const s = stats.get(String(e.userId));
			if (!s) continue;
			const xp = Number(e.xpDelta ?? 0);
			s.total += xp;
			const cat = categorieGain(e);
			if (cat === 'Vente') s.vente += xp;
			else if (cat === 'Rendez-vous') s.rendezVous += xp;
			else if (cat === 'Progression') s.progression += xp;
			else s.prospection += xp;
		}
		const classement = [...stats.values()].sort(
			(a, b) => b.total - a.total || a.name.localeCompare(b.name, 'fr')
		);
		let rang = 0;
		let precedent: number | null = null;
		for (const membre of classement) {
			if (precedent === null || membre.total !== precedent) rang++;
			membre.rang = rang;
			precedent = membre.total;
		}
		return {
			periode,
			totalAgence: classement.reduce((sum, m) => sum + m.total, 0),
			classement
		};
	}
});

function estAdmin(user: any): boolean {
	return String(user?.role ?? '').toLowerCase() === 'administrateur' || Boolean(user?.isAdmin);
}

/** Liste des promotions aux niveaux 6 à 9 en attente de validation administrative. */
export const promotionsAValider = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		if (!estAdmin(user)) return [];
		const agencyId = (user as any).agencyId;
		const users: any[] = await ctx.db.query('users').collect();
		const out = [];
		for (const u of users) {
			if (u.statut === 'viré' || estMembreExcluQg(u)) continue;
			if (agencyId && String(u.agencyId ?? '') !== String(agencyId)) continue;
			const compte: any = await ctx.db
				.query('qgComptes')
				.withIndex('by_user', (q) => q.eq('userId', u._id))
				.first();
			const xpTotal = Number(compte?.xpTotal ?? 0);
			const valide = Number(compte?.niveauValide ?? 0);
			const prochain = Math.max(6, valide + 1);
			if (prochain > QG_LEVELS.length) continue;
			const niveau = QG_LEVELS[prochain - 1];
			if (xpTotal < niveau.minXp) continue;
			const courant = niveauPourXp(xpTotal, valide);
			const name =
				[u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.email || 'Employé';
			out.push({
				userId: u._id,
				name,
				photo: u.photo ?? '',
				xpTotal,
				niveauActuel: courant.level,
				niveauActuelTitre: courant.title,
				niveauSuivant: prochain,
				niveauSuivantTitre: niveau.title,
				nextMinXp: niveau.minXp
			});
		}
		return out.sort((a, b) => b.xpTotal - a.xpTotal);
	}
});

/** Valide administrativement le passage au palier suivant parmi 6 à 9. */
export const validerNiveau = mutation({
	args: { userId: v.id('users'), niveau: v.number() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		if (!estAdmin(user)) throw new Error('Validation réservée à l’administration.');
		const cible: any = await ctx.db.get(args.userId);
		if (!cible) throw new Error('Employé introuvable.');
		const agenceAdmin = (user as any).agencyId;
		if (agenceAdmin && cible.agencyId && String(agenceAdmin) !== String(cible.agencyId)) {
			throw new Error('Non autorisé pour cette agence.');
		}
		const niveau = QG_LEVELS.find((n) => n.level === args.niveau);
		if (!niveau || !niveau.adminValidation) {
			throw new Error('Ce palier n’est pas soumis à validation administrative.');
		}
		const compte: any = await ctx.db
			.query('qgComptes')
			.withIndex('by_user', (q) => q.eq('userId', args.userId))
			.first();
		const xpTotal = Number(compte?.xpTotal ?? 0);
		if (xpTotal < niveau.minXp) {
			throw new Error(`XP insuffisante : ${niveau.minXp} XP requis pour ${niveau.title}.`);
		}
		const valide = Number(compte?.niveauValide ?? 0);
		const attendu = Math.max(6, valide + 1);
		if (args.niveau !== attendu) {
			throw new Error(`Il faut d’abord valider le palier ${attendu}.`);
		}
		const maintenant = Date.now();
		await ctx.db.patch(compte._id, { niveauValide: args.niveau, updatedAt: maintenant });
		await ctx.db.insert('qgJournal', {
			userId: args.userId,
			agencyId: cible.agencyId,
			kind: 'validation',
			label: `Niveau ${niveau.level} · ${niveau.title} validé par l’administration`,
			xpDelta: 0,
			creditsDelta: 0,
			sourceKey: `validation:niveau:${String(args.userId)}:${args.niveau}`,
			createdAt: maintenant
		});
		return { ok: true, niveau: args.niveau };
	}
});

/** Organigramme de l'agence : niveaux effectifs et rattachements des prospecteurs. */
export const organigramme = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const agencyId = (user as any).agencyId;
		if (!agencyId) return { membres: [], affectations: [] };
		const users: any[] = await ctx.db.query('users').collect();
		const membres = [];
		for (const u of users) {
			if (u.statut === 'viré' || estMembreExcluQg(u)) continue;
			if (String(u.agencyId ?? '') !== String(agencyId)) continue;
			const compte: any = await ctx.db
				.query('qgComptes')
				.withIndex('by_user', (q) => q.eq('userId', u._id))
				.first();
			const xpTotal = Number(compte?.xpTotal ?? 0);
			const niveau = niveauPourXp(xpTotal, Number(compte?.niveauValide ?? 0));
			const name =
				[u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.email || 'Employé';
			membres.push({
				userId: String(u._id),
				name,
				photo: u.photo ?? '',
				role: u.role ?? '',
				xpTotal,
				level: niveau.level,
				title: niveau.title
			});
		}
		const affectations: any[] = await ctx.db
			.query('qgAffectations')
			.withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
			.collect();
		return {
			membres: membres.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, 'fr')),
			affectations: affectations.map((a) => ({
				managerId: String(a.managerId),
				prospecteurId: String(a.prospecteurId)
			}))
		};
	}
});

/** Affecte un prospecteur à un animateur d’équipe commerciale (palier 6 minimum validé). */
export const assignerProspecteur = mutation({
	args: { managerId: v.id('users'), prospecteurId: v.id('users') },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		if (!estAdmin(user)) throw new Error('Seule l’administration peut modifier l’organigramme.');
		const agencyId = (user as any).agencyId;
		if (!agencyId) throw new Error('Compte sans agence.');
		if (String(args.managerId) === String(args.prospecteurId)) {
			throw new Error('Un employé ne peut pas être son propre prospecteur.');
		}
		const manager: any = await ctx.db.get(args.managerId);
		const prospecteur: any = await ctx.db.get(args.prospecteurId);
		if (!manager || !prospecteur) throw new Error('Employé introuvable.');
		if (
			String(manager.agencyId ?? '') !== String(agencyId) ||
			String(prospecteur.agencyId ?? '') !== String(agencyId)
		) {
			throw new Error('Les deux employés doivent appartenir à ton agence.');
		}
		if (manager.statut === 'viré' || prospecteur.statut === 'viré') {
			throw new Error('Un employé viré ne peut pas être affecté.');
		}
		const compteManager: any = await ctx.db
			.query('qgComptes')
			.withIndex('by_user', (q) => q.eq('userId', args.managerId))
			.first();
		const niveauManager = niveauPourXp(
			Number(compteManager?.xpTotal ?? 0),
			Number(compteManager?.niveauValide ?? 0)
		);
		const estAdminManager =
			String(manager.role ?? '').toLowerCase() === 'administrateur' || Boolean(manager.isAdmin);
		if (niveauManager.level < 6 && !estAdminManager) {
			throw new Error(
				'L’animateur doit avoir validé au minimum le palier 6 · Animateur d’équipe commerciale.'
			);
		}
		const compteProspecteur: any = await ctx.db
			.query('qgComptes')
			.withIndex('by_user', (q) => q.eq('userId', args.prospecteurId))
			.first();
		const niveauProspecteur = niveauPourXp(
			Number(compteProspecteur?.xpTotal ?? 0),
			Number(compteProspecteur?.niveauValide ?? 0)
		);
		if (
			niveauProspecteur.level >= 6 ||
			String(prospecteur.role ?? '').toLowerCase() === 'administrateur'
		) {
			throw new Error(
				'Ce membre est déjà manager ou direction : il ne peut pas être affecté comme prospecteur.'
			);
		}
		const existante: any = await ctx.db
			.query('qgAffectations')
			.withIndex('by_prospecteur', (q) => q.eq('prospecteurId', args.prospecteurId))
			.first();
		const maintenant = Date.now();
		if (existante) {
			await ctx.db.patch(existante._id, {
				managerId: args.managerId,
				agencyId,
				updatedAt: maintenant,
				updatedBy: user._id
			});
		} else {
			await ctx.db.insert('qgAffectations', {
				agencyId,
				managerId: args.managerId,
				prospecteurId: args.prospecteurId,
				createdAt: maintenant,
				updatedAt: maintenant,
				updatedBy: user._id
			});
		}
		return { ok: true };
	}
});

/** Retire un prospecteur de son animateur d’équipe commerciale. */
export const retirerProspecteur = mutation({
	args: { prospecteurId: v.id('users') },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		if (!estAdmin(user)) throw new Error('Seule l’administration peut modifier l’organigramme.');
		const existante: any = await ctx.db
			.query('qgAffectations')
			.withIndex('by_prospecteur', (q) => q.eq('prospecteurId', args.prospecteurId))
			.first();
		if (!existante) return { ok: true };
		if (String(existante.agencyId) !== String((user as any).agencyId)) {
			throw new Error('Non autorisé pour cette agence.');
		}
		await ctx.db.delete(existante._id);
		return { ok: true };
	}
});

/** Affecte par défaut tous les membres actifs d'une agence à un manager (usage admin). */
export const affecterTousAuManager = internalMutation({
	args: { managerId: v.id('users') },
	handler: async (ctx, args) => {
		const manager: any = await ctx.db.get(args.managerId);
		if (!manager) throw new Error('Manager introuvable.');
		const agencyId = manager.agencyId;
		if (!agencyId) throw new Error('Le manager doit être rattaché à une agence.');
		const users: any[] = await ctx.db.query('users').collect();
		const maintenant = Date.now();
		let affectes = 0;
		for (const u of users) {
			if (String(u._id) === String(args.managerId)) continue;
			if (u.statut === 'viré' || estMembreExcluQg(u)) continue;
			if (String(u.agencyId ?? '') !== String(agencyId)) continue;
			if (String(u.role ?? '').toLowerCase() === 'administrateur') continue;
			const existante: any = await ctx.db
				.query('qgAffectations')
				.withIndex('by_prospecteur', (q) => q.eq('prospecteurId', u._id))
				.first();
			if (existante) {
				await ctx.db.patch(existante._id, {
					managerId: args.managerId,
					agencyId,
					updatedAt: maintenant,
					updatedBy: args.managerId
				});
			} else {
				await ctx.db.insert('qgAffectations', {
					agencyId,
					managerId: args.managerId,
					prospecteurId: u._id,
					createdAt: maintenant,
					updatedAt: maintenant,
					updatedBy: args.managerId
				});
			}
			affectes++;
		}
		return { managerId: String(args.managerId), affectes };
	}
});

/** Retire les affectations des membres exclus de l'organigramme. */
export const nettoyerAffectationsExclues = internalMutation({
	args: {},
	handler: async (ctx) => {
		const rows: any[] = await ctx.db.query('qgAffectations').collect();
		let supprimees = 0;
		for (const row of rows) {
			const u: any = await ctx.db.get(row.prospecteurId);
			if (estMembreExcluQg(u)) {
				await ctx.db.delete(row._id);
				supprimees++;
			}
		}
		return { supprimees };
	}
});

/**
 * XP d'une vente / du déballe / de l'annulation d'une vente pour chaque membre
 * du binôme. Les crédits QG ne sont pas partagés ici : seul le commercial
 * principal (ou le système de crédits existant) les gère.
 */
export async function attribuerQgVenteBinome(
	ctx: any,
	params: {
		venteId: string;
		contactId: string;
		userIds: any[];
		agencyId?: any;
		kind: 'deballe' | 'vente' | 'annulation';
		totalHT?: number;
	}
): Promise<number> {
	const { venteId, contactId, userIds, agencyId, kind, totalHT } = params;
	const montant = Number(totalHT ?? 0);
	const maintenant = Date.now();
	const mult = await multiplicateurQg(ctx, agencyId, maintenant);
	// Barème crédits : une vente < 15 000 € HT = 5 crédits, sinon 10 crédits.
	// Double XP : les gains positifs (XP et crédits) sont doublés ; les
	// pénalités d'annulation restent au barème normal.
	const creditsVenteBase = montant < 15000 ? 5 : 10;
	const creditsVente = creditsVenteBase * mult;
	const config =
		kind === 'deballe'
			? { xp: 50 * mult, credits: 0, label: 'Déballe catalogue', category: 'Rendez-vous' }
			: kind === 'annulation'
				? { xp: -300, credits: 0, label: 'Vente annulée', category: 'Vente' }
				: { xp: 500 * mult, credits: creditsVente, label: 'Vente signée', category: 'Vente' };
	const membres = [...new Set(userIds.filter(Boolean).map(String))];
	let attribues = 0;
	for (const membre of membres) {
		const sourceKey =
			kind === 'deballe'
				? `deballe:${contactId}:${membre}`
				: kind === 'vente'
					? `vente:${venteId}:vente:${membre}`
					: `vente:${venteId}:annulation:${membre}`;
		const dejas: any[] = await ctx.db
			.query('qgJournal')
			.withIndex('by_source', (q: any) => q.eq('sourceKey', sourceKey))
			.collect();
		if (dejas.some((e) => !e.reversedAt)) continue;
		// Un passage manuel du RDV en « vendu » a déjà crédité la vente au
		// commercial responsable : on ne la redonne pas à la création de la vente.
		if (kind === 'vente') {
			const dejaManuel: any[] = await ctx.db
				.query('qgJournal')
				.withIndex('by_source', (q: any) => q.eq('sourceKey', `rdv_vendu:${contactId}:${membre}`))
				.collect();
			if (dejaManuel.some((e) => !e.reversedAt)) continue;
		}
		let creditsDelta = config.credits;
		if (kind === 'annulation') {
			// Annule exactement les crédits réellement gagnés par la vente
			// (0 pour les ventes historiques antérieures à ce barème).
			const gainsVente: any[] = await ctx.db
				.query('qgJournal')
				.withIndex('by_source', (q: any) => q.eq('sourceKey', `vente:${venteId}:vente:${membre}`))
				.collect();
			const gainActif = gainsVente.find((e) => e.kind === 'gain' && !e.reversedAt);
			creditsDelta = gainActif ? -Number(gainActif.creditsDelta ?? 0) : 0;
		}
		await crediter(ctx, membre, agencyId, config.xp, creditsDelta, maintenant);
		await ctx.db.insert('qgJournal', {
			userId: membre,
			agencyId,
			kind: 'gain',
			category: config.category,
			label: kind === 'annulation' || mult === 1 ? config.label : `${config.label} (Double XP)`,
			xpDelta: config.xp,
			creditsDelta,
			sourceKey,
			createdAt: maintenant
		});
		attribues++;
	}
	// Missions hebdomadaires : chaque membre du binôme crédité pour une vente
	// validée voit sa mission « Faire 2 ventes » progresser.
	if (kind === 'vente' && attribues > 0) {
		for (const membre of membres) {
			try {
				await attribuerMissionsHebdo(ctx, membre as any, agencyId, maintenant);
			} catch {
				// le bonus sera retenté à la prochaine attribution ou réclamation
			}
		}
	}
	// Cagnotte agence : même barème, une seule fois par vente (pas par membre).
	if (kind === 'vente' && attribues > 0) {
		await crediterCollectif(
			ctx,
			agencyId,
			creditsVente,
			`collectif:vente:${venteId}`,
			mult > 1 ? 'Vente signée (Double XP)' : 'Vente signée',
			'gain'
		);
	}
	if (kind === 'annulation' && attribues > 0) {
		// Une vente annulée ne compte plus dans « Faire 2 ventes » : on
		// réconcilie la mission pour retirer le bonus si le seuil n'est plus atteint.
		for (const membre of membres) {
			try {
				await attribuerMissionsHebdo(ctx, membre as any, agencyId, maintenant);
			} catch {
				// ignoré : la réclamation suivante réconciliera
			}
		}
		const gainsCollectifs: any[] = await ctx.db
			.query('qgCollectifJournal')
			.withIndex('by_source', (q: any) => q.eq('sourceKey', `collectif:vente:${venteId}`))
			.collect();
		const creditsCollectifs = gainsCollectifs.reduce(
			(total: number, e: any) => total + Number(e.creditsDelta ?? 0),
			0
		);
		if (creditsCollectifs > 0) {
			await crediterCollectif(
				ctx,
				agencyId,
				-creditsCollectifs,
				`collectif:annulation:vente:${venteId}`,
				'Vente annulée',
				'correction'
			);
		}
	}
	return attribues;
}

/** CRM : un rendez-vous passé en « déballé » rapporte +50 XP au commercial. */
export async function attribuerQgDeballeRdv(
	ctx: any,
	params: { contactId: string; userId: any; agencyId?: any }
): Promise<boolean> {
	const { contactId, userId, agencyId } = params;
	if (!userId || !contactId) return false;
	const sourceKey = `deballe:${contactId}:${String(userId)}`;
	const dejas: any[] = await ctx.db
		.query('qgJournal')
		.withIndex('by_source', (q: any) => q.eq('sourceKey', sourceKey))
		.collect();
	if (dejas.some((e) => !e.reversedAt)) return false;
	const maintenant = Date.now();
	const mult = await multiplicateurQg(ctx, agencyId, maintenant);
	const xpGain = 50 * mult;
	await crediter(ctx, userId, agencyId, xpGain, 0, maintenant);
	await ctx.db.insert('qgJournal', {
		userId,
		agencyId,
		kind: 'gain',
		category: 'Rendez-vous',
		label: mult > 1 ? 'Déballe catalogue (Double XP)' : 'Déballe catalogue',
		xpDelta: xpGain,
		creditsDelta: 0,
		sourceKey,
		createdAt: maintenant
	});
	return true;
}

/** CRM : un rendez-vous passé en « vendu » rapporte +500 XP au commercial. */
export async function attribuerQgVenteRdv(
	ctx: any,
	params: { contactId: string; userId: any; agencyId?: any }
): Promise<boolean> {
	const { contactId, userId, agencyId } = params;
	if (!userId || !contactId) return false;
	const sourceKey = `rdv_vendu:${contactId}:${String(userId)}`;
	const dejas: any[] = await ctx.db
		.query('qgJournal')
		.withIndex('by_source', (q: any) => q.eq('sourceKey', sourceKey))
		.collect();
	if (dejas.some((e) => !e.reversedAt)) return false;
	const maintenant = Date.now();
	const mult = await multiplicateurQg(ctx, agencyId, maintenant);
	const xpGain = 500 * mult;
	await crediter(ctx, userId, agencyId, xpGain, 0, maintenant);
	await ctx.db.insert('qgJournal', {
		userId,
		agencyId,
		kind: 'gain',
		category: 'Vente',
		label: mult > 1 ? 'Vente signée (Double XP)' : 'Vente signée',
		xpDelta: xpGain,
		creditsDelta: 0,
		sourceKey,
		createdAt: maintenant
	});
	return true;
}
