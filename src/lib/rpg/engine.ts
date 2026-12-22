// Moteur RPG de Hunter, miroir de celui de BeastDoor.
// Aucune statistique n’est inventée : les métriques viennent des visites,
// portes et compteurs GMS réellement importés depuis l’application mobile.

export const XP_PER_QUESTION = 10;
export const XP_PER_CONTACT = 30;
export const XP_PER_RDV = 100;
export const XP_PER_SALE = 150;

export type RpgGrade = {
	level: number;
	emoji: string;
	title: string;
	minXp: number;
};

export const RPG_GRADES: RpgGrade[] = [
	{ level: 1, emoji: '🌱', title: 'Apprenti', minXp: 0 },
	{ level: 2, emoji: '🧭', title: 'Prospecteur', minXp: 500 },
	{ level: 3, emoji: '🔭', title: 'Éclaireur', minXp: 2000 },
	{ level: 4, emoji: '🎯', title: 'Chasseur de prospects', minXp: 5000 },
	{ level: 5, emoji: '🏠', title: 'Expert habitat', minXp: 10000 },
	{ level: 6, emoji: '🏆', title: 'Maître commercial', minXp: 20000 },
	{ level: 7, emoji: '👑', title: 'Légende de la rénovation', minXp: 40000 }
];

export type CareerView = {
	xp: number;
	level: number;
	grade: RpgGrade;
	next: RpgGrade | null;
	progress: number;
	xpToNext: number;
};

export function careerView(xp: number): CareerView {
	const safeXp = Math.max(0, Math.floor(xp));
	let index = 0;
	for (let i = 0; i < RPG_GRADES.length; i++) {
		if (safeXp >= RPG_GRADES[i].minXp) index = i;
	}
	const grade = RPG_GRADES[index];
	const next = index + 1 < RPG_GRADES.length ? RPG_GRADES[index + 1] : null;
	const span = next ? next.minXp - grade.minXp : 1;
	return {
		xp: safeXp,
		level: grade.level,
		grade,
		next,
		progress: next ? Math.min(1, Math.max(0, (safeXp - grade.minXp) / span)) : 1,
		xpToNext: next ? Math.max(0, next.minXp - safeXp) : 0
	};
}

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export const RARITY_LABEL: Record<Rarity, string> = {
	common: 'Commun',
	rare: 'Rare',
	epic: 'Épique',
	legendary: 'Légendaire',
	mythic: 'Mythique'
};

export const RARITY_COLOR: Record<Rarity, string> = {
	common: '#9CA3AF',
	rare: '#60A5FA',
	epic: '#A78BFA',
	legendary: '#7DD3FC',
	mythic: '#F472B6'
};

export type ChestId = 'bronze' | 'silver' | 'gold' | 'epic' | 'legendary';

export type ChestDef = {
	id: ChestId;
	label: string;
	emoji: string;
	color: string;
	weights: Partial<Record<Rarity, number>>;
};

export const CHESTS: ChestDef[] = [
	{
		id: 'bronze',
		label: 'Coffre de bronze',
		emoji: '🥉',
		color: '#B08968',
		weights: { common: 70, rare: 25, epic: 5 }
	},
	{
		id: 'silver',
		label: "Coffre d'argent",
		emoji: '🥈',
		color: '#C0C7D1',
		weights: { common: 40, rare: 40, epic: 18, legendary: 2 }
	},
	{
		id: 'gold',
		label: "Coffre d'or",
		emoji: '🥇',
		color: '#F5D58A',
		weights: { rare: 35, epic: 45, legendary: 18, mythic: 2 }
	},
	{
		id: 'epic',
		label: 'Coffre épique',
		emoji: '💎',
		color: '#A78BFA',
		weights: { rare: 15, epic: 50, legendary: 30, mythic: 5 }
	},
	{
		id: 'legendary',
		label: 'Coffre légendaire',
		emoji: '👑',
		color: '#7DD3FC',
		weights: { epic: 25, legendary: 55, mythic: 20 }
	}
];

export function chestDef(id: ChestId): ChestDef {
	return CHESTS.find((c) => c.id === id) ?? CHESTS[0];
}

export type LootType = 'title' | 'avatar' | 'frame' | 'theme' | 'collection' | 'gold';

export type LootItem = {
	id: string;
	name: string;
	type: LootType;
	rarity: Rarity;
	emoji: string;
	description: string;
	value?: number;
};

export const LOOT: LootItem[] = [
	// Commun
	{
		id: 'title_matin',
		name: 'Prospecteur du matin',
		type: 'title',
		rarity: 'common',
		emoji: '🌅',
		description: 'Titre exclusif — ceux qui ouvrent la journée.'
	},
	{
		id: 'avatar_walker',
		name: 'Marcheur',
		type: 'avatar',
		rarity: 'common',
		emoji: '🚶',
		description: 'Avatar de terrain.'
	},
	{
		id: 'frame_steel',
		name: 'Cadre acier',
		type: 'frame',
		rarity: 'common',
		emoji: '⬜',
		description: 'Cadre de profil graphite/acier.'
	},
	{
		id: 'theme_graphite',
		name: 'Graphite',
		type: 'theme',
		rarity: 'common',
		emoji: '⬛',
		description: 'Le thème historique bleu nuit de la maison Hunter.'
	},
	{
		id: 'collection_key',
		name: 'Clé de bronze',
		type: 'collection',
		rarity: 'common',
		emoji: '🗝️',
		description: 'Première clé du tableau de chasse.'
	},
	{
		id: 'gold_pouch',
		name: 'Pochette de pièces',
		type: 'gold',
		rarity: 'common',
		emoji: '🪙',
		description: '+40 pièces.',
		value: 40
	},
	// Rare
	{
		id: 'title_rue',
		name: 'Chasseur de rue',
		type: 'title',
		rarity: 'rare',
		emoji: '🛣️',
		description: 'Titre exclusif — tu connais chaque trottoir.'
	},
	{
		id: 'avatar_fox',
		name: 'Renard',
		type: 'avatar',
		rarity: 'rare',
		emoji: '🦊',
		description: 'Avatar rusé.'
	},
	{
		id: 'frame_copper',
		name: 'Cadre cuivré',
		type: 'frame',
		rarity: 'rare',
		emoji: '🟫',
		description: 'Cadre de profil cuivre.'
	},
	{
		id: 'theme_night',
		name: 'Bleu nuit',
		type: 'theme',
		rarity: 'rare',
		emoji: '🌌',
		description: 'Accent bleu profond.'
	},
	{
		id: 'collection_compass',
		name: 'Boussole du prospecteur',
		type: 'collection',
		rarity: 'rare',
		emoji: '🧭',
		description: 'Elle indique toujours la prochaine porte.'
	},
	{
		id: 'gold_bag',
		name: 'Bourse de pièces',
		type: 'gold',
		rarity: 'rare',
		emoji: '💰',
		description: '+120 pièces.',
		value: 120
	},
	// Épique
	{
		id: 'title_refus',
		name: 'Dompteur de refus',
		type: 'title',
		rarity: 'epic',
		emoji: '🛡️',
		description: 'Titre exclusif — aucun non ne t’arrête.'
	},
	{
		id: 'avatar_wolf',
		name: 'Loup',
		type: 'avatar',
		rarity: 'epic',
		emoji: '🐺',
		description: 'Avatar de meute.'
	},
	{
		id: 'frame_neon',
		name: 'Cadre néon',
		type: 'frame',
		rarity: 'epic',
		emoji: '🟪',
		description: 'Cadre de profil lumineux.'
	},
	{
		id: 'theme_royal',
		name: 'Or royal',
		type: 'theme',
		rarity: 'epic',
		emoji: '🟨',
		description: 'Accent doré de la cour.'
	},
	{
		id: 'collection_trophy',
		name: 'Trophée de la tournée',
		type: 'collection',
		rarity: 'epic',
		emoji: '🏆',
		description: 'Preuve d’une tournée accomplie.'
	},
	{
		id: 'gold_chest',
		name: 'Coffret de pièces',
		type: 'gold',
		rarity: 'epic',
		emoji: '💎',
		description: '+300 pièces.',
		value: 300
	},
	// Légendaire
	{
		id: 'title_oracle',
		name: 'Oracle du RDV',
		type: 'title',
		rarity: 'legendary',
		emoji: '🔮',
		description: 'Titre exclusif — tu vois le rendez-vous avant qu’il existe.'
	},
	{
		id: 'avatar_lion',
		name: 'Lion',
		type: 'avatar',
		rarity: 'legendary',
		emoji: '🦁',
		description: 'Avatar du roi du quartier.'
	},
	{
		id: 'frame_flame',
		name: 'Cadre flamme',
		type: 'frame',
		rarity: 'legendary',
		emoji: '🟧',
		description: 'Cadre de profil en feu.'
	},
	{
		id: 'theme_dawn',
		name: 'Aurore',
		type: 'theme',
		rarity: 'legendary',
		emoji: '🌅',
		description: 'Accent corail du lever de soleil.'
	},
	{
		id: 'collection_relic',
		name: 'Relique du clos',
		type: 'collection',
		rarity: 'legendary',
		emoji: '🏺',
		description: 'Objet de collection rare.'
	},
	// Mythique
	{
		id: 'title_legend',
		name: 'Légende de la rénovation',
		type: 'title',
		rarity: 'mythic',
		emoji: '👑',
		description: 'Titre ultime de la carrière.'
	},
	{
		id: 'avatar_dragon',
		name: 'Dragon',
		type: 'avatar',
		rarity: 'mythic',
		emoji: '🐉',
		description: 'Avatar mythique.'
	},
	{
		id: 'frame_mythic',
		name: 'Cadre mythique',
		type: 'frame',
		rarity: 'mythic',
		emoji: '🟥',
		description: 'Cadre de profil légendaire.'
	},
	{
		id: 'theme_eclipse',
		name: 'Éclipse',
		type: 'theme',
		rarity: 'mythic',
		emoji: '🌑',
		description: 'Accent rose sombre.'
	},
	{
		id: 'collection_crown',
		name: 'Couronne du maître',
		type: 'collection',
		rarity: 'mythic',
		emoji: '👑',
		description: 'Couronne des légendes.'
	}
];

export function lootById(id: string): LootItem | undefined {
	return LOOT.find((item) => item.id === id);
}

export function rollLoot(chest: ChestId, rng: () => number = Math.random): LootItem {
	const def = chestDef(chest);
	const entries = Object.entries(def.weights) as [Rarity, number][];
	const total = entries.reduce((sum, [, w]) => sum + w, 0);
	let roll = rng() * total;
	let rarity: Rarity = entries[entries.length - 1][0];
	for (const [r, weight] of entries) {
		roll -= weight;
		if (roll <= 0) {
			rarity = r;
			break;
		}
	}
	const pool = LOOT.filter((item) => item.rarity === rarity);
	return pool[Math.floor(rng() * pool.length)] ?? LOOT[0];
}

export type ChestReward = {
	item: LootItem;
	isNew: boolean;
	chest: ChestId;
};

export type QuestCategory = 'daily' | 'weekly' | 'exceptional' | 'event';
export type QuestDifficulty = 'facile' | 'moyen' | 'difficile' | 'epique' | 'legendaire';
export type QuestStatus = 'disponible' | 'en cours' | 'terminee' | 'recuperee';

export const CATEGORY_LABEL: Record<QuestCategory, string> = {
	daily: 'Quotidiennes',
	weekly: 'Hebdomadaires',
	exceptional: 'Exceptionnelles',
	event: 'Événements'
};

export type RpgMetrics = {
	// Aujourd’hui
	prospectionsDay: number;
	conversationsDay: number;
	contactsDay: number;
	rdvDay: number;
	salesDay: number;
	// Semaine
	prospectionsWeek: number;
	conversationsWeek: number;
	contactsWeek: number;
	rdvWeek: number;
	salesWeek: number;
	sectorsWeek: number;
	// Mois
	prospectionsMonth: number;
	rdvMonth: number;
	salesMonth: number;
	rdvHonoresMonth: number;
	// Carrière
	totalProspections: number;
	totalQuestions: number;
	totalContacts: number;
	totalRdv: number;
	totalSales: number;
	totalDoors: number;
	totalSectors: number;
	recordQuestionsDay: number;
	trainingSteps: number;
	// Équipe
	teamRdvMonth: number;
	teamSalesMonth: number;
	teamMembers: number;
};

export type MetricKey = keyof RpgMetrics;

export type RpgQuestDef = {
	id: string;
	name: string;
	description: string;
	category: QuestCategory;
	metric: MetricKey;
	target: number;
	difficulty: QuestDifficulty;
	xp: number;
	gold: number;
	chest?: ChestId;
	emoji: string;
};

export const RPG_QUESTS: RpgQuestDef[] = [
	// Quotidiennes
	{
		id: 'daily_tournee',
		name: 'La tournée du jour',
		description: 'Effectuer 20 prospections sur le terrain.',
		category: 'daily',
		metric: 'prospectionsDay',
		target: 20,
		difficulty: 'facile',
		xp: 120,
		gold: 30,
		emoji: '🥾'
	},
	{
		id: 'daily_conversations',
		name: 'Trouver les mots',
		description: 'Réaliser 5 conversations qualifiées.',
		category: 'daily',
		metric: 'conversationsDay',
		target: 5,
		difficulty: 'facile',
		xp: 80,
		gold: 20,
		emoji: '💬'
	},
	{
		id: 'daily_rdv',
		name: 'Décrocher des RDV',
		description: 'Obtenir 2 rendez-vous dans la journée.',
		category: 'daily',
		metric: 'rdvDay',
		target: 2,
		difficulty: 'moyen',
		xp: 150,
		gold: 40,
		chest: 'bronze',
		emoji: '📅'
	},
	{
		id: 'daily_contact',
		name: 'Le premier lien',
		description: 'Obtenir 1 contact qualifié.',
		category: 'daily',
		metric: 'contactsDay',
		target: 1,
		difficulty: 'facile',
		xp: 60,
		gold: 15,
		emoji: '🤝'
	},
	// Hebdomadaires
	{
		id: 'weekly_prospections',
		name: 'Le raid de la semaine',
		description: 'Effectuer 100 prospections cette semaine.',
		category: 'weekly',
		metric: 'prospectionsWeek',
		target: 100,
		difficulty: 'difficile',
		xp: 500,
		gold: 150,
		chest: 'silver',
		emoji: '⚔️'
	},
	{
		id: 'weekly_rdv',
		name: 'La moisson de RDV',
		description: 'Obtenir 10 rendez-vous cette semaine.',
		category: 'weekly',
		metric: 'rdvWeek',
		target: 10,
		difficulty: 'difficile',
		xp: 450,
		gold: 120,
		chest: 'silver',
		emoji: '🌾'
	},
	{
		id: 'weekly_sales',
		name: 'Conclure la semaine',
		description: 'Générer 3 ventes cette semaine.',
		category: 'weekly',
		metric: 'salesWeek',
		target: 3,
		difficulty: 'epique',
		xp: 700,
		gold: 200,
		chest: 'gold',
		emoji: '💰'
	},
	{
		id: 'weekly_sectors',
		name: 'Explorateur de secteurs',
		description: 'Prospecter 5 secteurs différents cette semaine.',
		category: 'weekly',
		metric: 'sectorsWeek',
		target: 5,
		difficulty: 'moyen',
		xp: 300,
		gold: 80,
		chest: 'bronze',
		emoji: '🗺️'
	},
	{
		id: 'weekly_conversations',
		name: 'La voix du quartier',
		description: 'Réaliser 25 conversations qualifiées cette semaine.',
		category: 'weekly',
		metric: 'conversationsWeek',
		target: 25,
		difficulty: 'moyen',
		xp: 280,
		gold: 70,
		emoji: '📣'
	},
	// Exceptionnelles
	{
		id: 'ex_first_sale',
		name: 'Première vente',
		description: 'Signer ta première vente.',
		category: 'exceptional',
		metric: 'totalSales',
		target: 1,
		difficulty: 'epique',
		xp: 500,
		gold: 200,
		chest: 'gold',
		emoji: '🥇'
	},
	{
		id: 'ex_five_sales_week',
		name: 'Cinq sur cinq',
		description: 'Réaliser 5 ventes en une semaine.',
		category: 'exceptional',
		metric: 'salesWeek',
		target: 5,
		difficulty: 'legendaire',
		xp: 1000,
		gold: 400,
		chest: 'epic',
		emoji: '🌟'
	},
	{
		id: 'ex_ten_sales_month',
		name: 'Mois en or',
		description: 'Atteindre 10 ventes sur le mois.',
		category: 'exceptional',
		metric: 'salesMonth',
		target: 10,
		difficulty: 'legendaire',
		xp: 1500,
		gold: 500,
		chest: 'legendary',
		emoji: '👑'
	},
	{
		id: 'ex_explorer',
		name: 'Nouveaux territoires',
		description: 'Découvrir et travailler 5 secteurs différents.',
		category: 'exceptional',
		metric: 'totalSectors',
		target: 5,
		difficulty: 'moyen',
		xp: 350,
		gold: 100,
		chest: 'bronze',
		emoji: '🧭'
	},
	{
		id: 'ex_record',
		name: 'Record personnel',
		description: 'Poser 20 questions sur une même journée.',
		category: 'exceptional',
		metric: 'recordQuestionsDay',
		target: 20,
		difficulty: 'difficile',
		xp: 400,
		gold: 100,
		chest: 'silver',
		emoji: '🔥'
	},
	{
		id: 'ex_hundred',
		name: 'Centurion',
		description: 'Poser 100 questions en carrière.',
		category: 'exceptional',
		metric: 'totalQuestions',
		target: 100,
		difficulty: 'moyen',
		xp: 300,
		gold: 80,
		emoji: '💯'
	},
	// Événements
	{
		id: 'event_daily_challenge',
		name: 'Challenge du jour',
		description: 'Réaliser 10 conversations qualifiées aujourd’hui.',
		category: 'event',
		metric: 'conversationsDay',
		target: 10,
		difficulty: 'moyen',
		xp: 180,
		gold: 60,
		chest: 'bronze',
		emoji: '⚡'
	},
	{
		id: 'event_week_challenge',
		name: 'Défi de la semaine',
		description: 'Obtenir 5 rendez-vous cette semaine.',
		category: 'event',
		metric: 'rdvWeek',
		target: 5,
		difficulty: 'moyen',
		xp: 250,
		gold: 80,
		chest: 'silver',
		emoji: '🏹'
	},
	{
		id: 'event_month_competition',
		name: 'Compétition mensuelle',
		description: 'Réaliser 5 ventes ce mois-ci.',
		category: 'event',
		metric: 'salesMonth',
		target: 5,
		difficulty: 'epique',
		xp: 600,
		gold: 180,
		chest: 'gold',
		emoji: '🏆'
	},
	{
		id: 'event_collective',
		name: 'Objectif collectif',
		description: 'Toute l’équipe décroche 20 RDV ce mois-ci.',
		category: 'event',
		metric: 'teamRdvMonth',
		target: 20,
		difficulty: 'difficile',
		xp: 500,
		gold: 100,
		chest: 'gold',
		emoji: '🛡️'
	}
];

export function questValue(quest: RpgQuestDef, metrics: RpgMetrics): number {
	return Math.max(0, Math.floor(metrics[quest.metric] ?? 0));
}

export function questStatus(
	quest: RpgQuestDef,
	metrics: RpgMetrics,
	claimed: string[]
): QuestStatus {
	if (claimed.includes(quest.id)) return 'recuperee';
	const value = questValue(quest, metrics);
	if (value >= quest.target) return 'terminee';
	if (value > 0) return 'en cours';
	return 'disponible';
}

export function questProgress(quest: RpgQuestDef, metrics: RpgMetrics): number {
	return Math.min(1, Math.max(0, questValue(quest, metrics) / quest.target));
}

// ---------------------------------------------------------------------------
// Statistiques réelles importées de BeastDoor
// ---------------------------------------------------------------------------

export type VisitLite = {
	id: string;
	addressId: string;
	status?: string | null;
	source?: string | null;
	visitedAt: number;
	deletedAt?: number | null;
	productType?: string | null;
	revenueCents?: number | null;
	userId?: string;
};

export type GmsStatLite = {
	id?: string;
	date: string;
	salutation?: number | null;
	flyer?: number | null;
	question?: number | null;
	contact?: number | null;
	rdv?: number | null;
	deletedAt?: number | null;
	userId?: string;
};

export type PorteLite = {
	id: string;
	city?: string | null;
	postalCode?: string | null;
	label?: string;
	status?: string | null;
	deletedAt?: number | null;
	userId?: string;
};

export type SectorState = 'inexplore' | 'exploration' | 'prospecte' | 'maitrise' | 'conquis';

export type SectorStats = {
	key: string;
	name: string;
	total: number;
	visited: number;
	remaining: number;
	questions: number;
	rdv: number;
	sales: number;
	penetration: number;
	state: SectorState;
};

export const SECTOR_STATE_LABEL: Record<SectorState, string> = {
	inexplore: 'Inexploré',
	exploration: 'En exploration',
	prospecte: 'Prospecté',
	maitrise: 'Maîtrisé',
	conquis: 'Conquis'
};

export const SECTOR_STATE_EMOJI: Record<SectorState, string> = {
	inexplore: '🌫️',
	exploration: '🧭',
	prospecte: '🗺️',
	maitrise: '🏰',
	conquis: '🚩'
};

function statusKey(status: string | null | undefined): string {
	const s = (status ?? '').toLowerCase();
	if (s === 'question_posee' || s === 'refus_question' || s === 'question') return 'question';
	if (s === 'contact') return 'contact';
	if (s === 'rdv') return 'rdv';
	if (s === 'vente') return 'vente';
	if (s === 'non_present') return 'non_present';
	if (s === 'refus' || s === 'traite' || s === 'traitee') return 'refus';
	return s;
}

export function isQuestionStatus(status: string | null | undefined): boolean {
	const s = statusKey(status);
	return s === 'question' || s === 'contact' || s === 'rdv';
}

function startOfDay(ts: number): number {
	const d = new Date(ts);
	return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function startOfWeek(ts: number): number {
	const d = new Date(startOfDay(ts));
	const dow = (d.getDay() + 6) % 7;
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow).getTime();
}

function startOfMonth(ts: number): number {
	const d = new Date(ts);
	return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

function isoDay(ts: number): string {
	const d = new Date(ts);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type PeriodStats = {
	prospections: number;
	questions: number;
	contacts: number;
	rdv: number;
	sales: number;
	sectors: number;
};

function emptyPeriod(): PeriodStats {
	return { prospections: 0, questions: 0, contacts: 0, rdv: 0, sales: 0, sectors: 0 };
}

export type RpgStats = {
	metrics: RpgMetrics;
	territory: SectorStats[];
	today: PeriodStats;
	week: PeriodStats;
	month: PeriodStats;
};

export function buildRpgStats(
	visites: VisitLite[],
	gmsStats: GmsStatLite[],
	portes: PorteLite[],
	options: {
		now?: number;
		trainingSteps?: number;
		teamRdvMonth?: number;
		teamSalesMonth?: number;
		teamMembers?: number;
	} = {}
): RpgStats {
	const now = options.now ?? Date.now();
	const dayStart = startOfDay(now);
	const weekStart = startOfWeek(now);
	const monthStart = startOfMonth(now);
	const todayISO = isoDay(now);
	const monthISO = isoDay(monthStart);
	const weekISO = isoDay(weekStart);

	const cleanVisits = visites.filter((v) => v.deletedAt == null && v.source !== 'gms');
	const cleanGms = gmsStats.filter((g) => g.deletedAt == null);
	const activePortes = portes.filter((p) => p.deletedAt == null);
	const porteById = new Map(activePortes.map((p) => [p.id, p]));

	const today = emptyPeriod();
	const week = emptyPeriod();
	const month = emptyPeriod();
	const career = emptyPeriod();
	const todaySectors = new Set<string>();
	const weekSectors = new Set<string>();
	const monthSectors = new Set<string>();
	const careerSectors = new Set<string>();
	const dayQuestions = new Map<string, number>();

	const sectorOfVisit = (v: VisitLite): string => {
		const p = porteById.get(v.addressId);
		return p
			? `${p.postalCode ?? ''} ${p.city ?? ''}`.trim() || 'Secteur inconnu'
			: 'Secteur inconnu';
	};

	for (const v of cleanVisits) {
		const ts = v.visitedAt;
		if (!Number.isFinite(ts)) continue;
		const s = statusKey(v.status);
		const question = s === 'question' || s === 'contact' || s === 'rdv';
		const contact = s === 'contact';
		const rdv = s === 'rdv';
		const sale = s === 'vente';
		const sector = sectorOfVisit(v);
		const day = isoDay(ts);
		const apply = (p: PeriodStats) => {
			p.prospections++;
			if (question) p.questions++;
			if (contact) p.contacts++;
			if (rdv) p.rdv++;
			if (sale) p.sales++;
		};
		apply(career);
		careerSectors.add(sector);
		if (question) dayQuestions.set(day, (dayQuestions.get(day) ?? 0) + 1);
		if (ts >= monthStart) {
			apply(month);
			monthSectors.add(sector);
		}
		if (ts >= weekStart) {
			apply(week);
			weekSectors.add(sector);
		}
		if (ts >= dayStart) {
			apply(today);
			todaySectors.add(sector);
		}
	}

	for (const g of cleanGms) {
		const q = (g.question ?? 0) + (g.contact ?? 0) + (g.rdv ?? 0);
		const c = g.contact ?? 0;
		const r = g.rdv ?? 0;
		const sal = g.salutation ?? 0;
		const apply = (p: PeriodStats) => {
			p.prospections += sal + q;
			p.questions += q;
			p.contacts += c;
			p.rdv += r;
		};
		apply(career);
		const day = g.date;
		if (q > 0) dayQuestions.set(day, (dayQuestions.get(day) ?? 0) + q);
		if (g.date >= monthISO) apply(month);
		if (g.date >= weekISO) apply(week);
		if (g.date === todayISO) apply(today);
	}

	today.sectors = todaySectors.size;
	week.sectors = weekSectors.size;
	month.sectors = monthSectors.size;
	career.sectors = careerSectors.size;

	// Territoires : regroupés par code postal + ville des portes de l’utilisateur.
	const sectors = new Map<
		string,
		{
			name: string;
			total: number;
			visited: Set<string>;
			questions: number;
			rdv: number;
			sales: number;
		}
	>();
	for (const p of activePortes) {
		const key = `${p.postalCode ?? ''} ${p.city ?? ''}`.trim() || 'Secteur inconnu';
		let entry = sectors.get(key);
		if (!entry) {
			entry = { name: key, total: 0, visited: new Set(), questions: 0, rdv: 0, sales: 0 };
			sectors.set(key, entry);
		}
		entry.total++;
	}
	for (const v of cleanVisits) {
		const key = sectorOfVisit(v);
		let entry = sectors.get(key);
		if (!entry) {
			entry = { name: key, total: 0, visited: new Set(), questions: 0, rdv: 0, sales: 0 };
			sectors.set(key, entry);
		}
		entry.visited.add(v.addressId);
		const s = statusKey(v.status);
		if (s === 'question' || s === 'contact' || s === 'rdv') entry.questions++;
		if (s === 'rdv') entry.rdv++;
		if (s === 'vente') entry.sales++;
	}
	const territory: SectorStats[] = [...sectors.entries()]
		.map(([key, e]) => {
			const total = Math.max(e.total, e.visited.size);
			const visited = e.visited.size;
			const penetration = total > 0 ? Math.min(1, visited / total) : 0;
			let state: SectorState = 'inexplore';
			if (visited > 0) state = 'exploration';
			if (penetration >= 0.35) state = 'prospecte';
			if (penetration >= 0.65) state = 'maitrise';
			if (penetration >= 0.9 && (e.rdv > 0 || e.sales > 0)) state = 'conquis';
			return {
				key,
				name: e.name,
				total,
				visited,
				remaining: Math.max(0, total - visited),
				questions: e.questions,
				rdv: e.rdv,
				sales: e.sales,
				penetration,
				state
			};
		})
		.sort(
			(a, b) =>
				b.penetration - a.penetration || b.visited - a.visited || a.name.localeCompare(b.name)
		);

	const recordQuestionsDay = [...dayQuestions.values()].reduce((m, n) => Math.max(m, n), 0);

	const metrics: RpgMetrics = {
		prospectionsDay: today.prospections,
		conversationsDay: today.questions,
		contactsDay: today.contacts,
		rdvDay: today.rdv,
		salesDay: today.sales,
		prospectionsWeek: week.prospections,
		conversationsWeek: week.questions,
		contactsWeek: week.contacts,
		rdvWeek: week.rdv,
		salesWeek: week.sales,
		sectorsWeek: week.sectors,
		prospectionsMonth: month.prospections,
		rdvMonth: month.rdv,
		salesMonth: month.sales,
		rdvHonoresMonth: options.teamRdvMonth ?? 0,
		totalProspections: career.prospections,
		totalQuestions: career.questions,
		totalContacts: career.contacts,
		totalRdv: career.rdv,
		totalSales: career.sales,
		totalDoors: new Set(cleanVisits.map((v) => v.addressId)).size,
		totalSectors: career.sectors,
		recordQuestionsDay,
		trainingSteps: options.trainingSteps ?? 0,
		teamRdvMonth: options.teamRdvMonth ?? 0,
		teamSalesMonth: options.teamSalesMonth ?? 0,
		teamMembers: options.teamMembers ?? 0
	};

	return { metrics, territory, today, week, month };
}

export function careerXpFromMetrics(metrics: RpgMetrics): number {
	return (
		metrics.totalQuestions * XP_PER_QUESTION +
		metrics.totalContacts * XP_PER_CONTACT +
		metrics.totalRdv * XP_PER_RDV +
		metrics.totalSales * XP_PER_SALE +
		metrics.trainingSteps * 50
	);
}

// ---------------------------------------------------------------------------
// Arbre de talents (cosmétique uniquement : aucun avantage commercial)
// ---------------------------------------------------------------------------

export type TalentBranchId =
	'prospection' | 'negociation' | 'expertise' | 'organisation' | 'performance';

export type TalentNode = {
	id: string;
	label: string;
	description: string;
	emoji: string;
	unlockItem?: string;
};

export type TalentBranch = {
	id: TalentBranchId;
	label: string;
	emoji: string;
	color: string;
	description: string;
	nodes: TalentNode[];
};

export const TALENT_BRANCHES: TalentBranch[] = [
	{
		id: 'prospection',
		label: 'Prospection',
		emoji: '🥾',
		color: '#4C8DF6',
		description: 'Efficacité sur le terrain et régularité.',
		nodes: [
			{
				id: 'prospection_1',
				label: 'Pas assuré',
				description: 'Ouvre la voie du terrain.',
				emoji: '👣'
			},
			{
				id: 'prospection_2',
				label: 'Œil du chasseur',
				description: 'Débloque le titre Chasseur de rue.',
				emoji: '👁️',
				unlockItem: 'title_rue'
			},
			{
				id: 'prospection_3',
				label: 'Tournée parfaite',
				description: 'Débloque le trophée de la tournée.',
				emoji: '🏆',
				unlockItem: 'collection_trophy'
			}
		]
	},
	{
		id: 'negociation',
		label: 'Négociation',
		emoji: '🤝',
		color: '#8AB4F8',
		description: 'Créer le lien et transformer en RDV.',
		nodes: [
			{
				id: 'negociation_1',
				label: 'Écoute active',
				description: 'Comprendre avant de convaincre.',
				emoji: '👂'
			},
			{
				id: 'negociation_2',
				label: 'Réponse au refus',
				description: 'Débloque le titre Dompteur de refus.',
				emoji: '🛡️',
				unlockItem: 'title_refus'
			},
			{
				id: 'negociation_3',
				label: 'Oracle du RDV',
				description: 'Débloque le titre Oracle du RDV.',
				emoji: '🔮',
				unlockItem: 'title_oracle'
			}
		]
	},
	{
		id: 'expertise',
		label: 'Expertise habitat',
		emoji: '🏠',
		color: '#38BDF8',
		description: 'Maîtrise des solutions de rénovation.',
		nodes: [
			{
				id: 'expertise_1',
				label: 'Diagnostic',
				description: 'Lire un logement et ses besoins.',
				emoji: '🔎'
			},
			{
				id: 'expertise_2',
				label: 'PAC & climatisation',
				description: 'Débloque l’avatar du Loup.',
				emoji: '🌡️',
				unlockItem: 'avatar_wolf'
			},
			{
				id: 'expertise_3',
				label: 'Rénovation globale',
				description: 'Débloque le titre Légende de la rénovation.',
				emoji: '🏛️',
				unlockItem: 'title_legend'
			}
		]
	},
	{
		id: 'organisation',
		label: 'Organisation',
		emoji: '🗓️',
		color: '#A78BFA',
		description: 'Suivi des prospects et des rendez-vous.',
		nodes: [
			{
				id: 'organisation_1',
				label: 'Agenda maîtrisé',
				description: 'Un rendez-vous, une promesse tenue.',
				emoji: '📅'
			},
			{
				id: 'organisation_2',
				label: 'Relance utile',
				description: 'Débloque le cadre néon.',
				emoji: '🔁',
				unlockItem: 'frame_neon'
			},
			{
				id: 'organisation_3',
				label: 'Stratège du quartier',
				description: 'Débloque la boussole du prospecteur.',
				emoji: '🧭',
				unlockItem: 'collection_compass'
			}
		]
	},
	{
		id: 'performance',
		label: 'Performance',
		emoji: '⚡',
		color: '#FF6B6B',
		description: 'Résultats commerciaux et dépassement de soi.',
		nodes: [
			{
				id: 'performance_1',
				label: 'Élan',
				description: 'Transformer l’effort en résultats.',
				emoji: '🔥'
			},
			{
				id: 'performance_2',
				label: 'Closing',
				description: 'Débloque le cadre flamme.',
				emoji: '🎯',
				unlockItem: 'frame_flame'
			},
			{
				id: 'performance_3',
				label: 'Légende',
				description: 'Débloque l’avatar du Dragon.',
				emoji: '🐉',
				unlockItem: 'avatar_dragon'
			}
		]
	}
];

export function talentPointsForLevel(level: number): number {
	return Math.max(0, level - 1);
}

export function talentBranchNodes(branch: TalentBranch): TalentNode[] {
	return branch.nodes;
}

export function talentUnlocked(branch: TalentBranch, index: number, allocated: string[]): boolean {
	if (index <= 0) return allocated.includes(branch.nodes[0].id);
	return (
		allocated.includes(branch.nodes[index - 1].id) && allocated.includes(branch.nodes[index].id)
	);
}

export function levelChest(level: number): ChestId {
	if (level >= 7) return 'legendary';
	if (level >= 6) return 'epic';
	if (level >= 5) return 'gold';
	if (level >= 3) return 'silver';
	return 'bronze';
}
