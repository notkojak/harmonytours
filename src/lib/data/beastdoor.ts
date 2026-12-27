// Helpers métier pour le bilan de prospection (portes importées depuis
// l'app mobile BeastDoor). Statuts et couleurs miroirs de l'app mobile pour
// rester cohérents avec la carte et le tableau de bord BeastDoor.

export type PorteRow = {
	id: string;
	label: string;
	street?: string | null;
	postalCode?: string | null;
	city: string;
	latitude?: number | null;
	longitude?: number | null;
	status?: string | null;
	notes?: string | null;
	contactName?: string | null;
	phone?: string | null;
	email?: string | null;
	createdAt: number;
	updatedAt: number;
	deletedAt?: number | null;
};

export type VisiteRow = {
	id: string;
	addressId: string;
	status?: string | null;
	note?: string | null;
	productType?: string | null;
	revenueCents?: number | null;
	splitWithPartner?: boolean | null;
	source?: string | null;
	score?: number | null;
	visitedAt: number;
	createdAt: number;
	updatedAt: number;
	deletedAt?: number | null;
};

// Statuts porte à porte (messages de l'app BeastDoor).
export type DoorStatus =
	| 'refus' // Traitées
	| 'refus_question' // Questions posées
	| 'non_present' // Non présent
	| 'porte_sonnee' // Porte sonnée (résultat non qualifié)
	| 'explore' // Exploré : porte sonnée puis revenue après au moins 2 h
	| 'etude' // Catalogue
	| 'deballe' // Déballe
	| 'rdv' // RDV
	| 'contact' // Contact
	| 'vente' // Vente
	| 'vente_echouee'; // Vente annulée

const STATUS_LABELS: Record<string, string> = {
	refus: 'Traitées',
	refus_question: 'Questions posées',
	non_present: 'Non présent',
	porte_sonnee: 'Porte sonnée',
	explore: 'Explorée',
	etude: 'Catalogue',
	deballe: 'Déballe',
	rdv: 'RDV',
	contact: 'Contact',
	vente: 'Vente',
	vente_echouee: 'Vente annulée'
};

// Teintes des statuts, alignées sur la charte bravaux.fr : une seule teinte, le
// bleu de marque, du plus pâle (on frappe à la porte) au plus dense (la vente
// est signée), le gris pour ce qui est neutre (personne) et le rouge de la
// charte pour ce qui ne donnera rien. Avant, chaque statut avait sa couleur
// propre — bleu, émeraude, ambre, violet, vert, rose — et l'écran parlait huit
// langues à la fois ; ici c'est le libellé qui dit l'étape, la couleur dit
// seulement « neutre / ça avance / c'est gagné / c'est perdu ».
const STATUS_COLORS: Record<string, { dot: string; badge: string }> = {
	refus: { dot: 'bg-destructive', badge: 'bg-destructive/15 text-destructive' },
	refus_question: {
		dot: 'bg-amber-500',
		badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
	},
	non_present: { dot: 'bg-ink-mute', badge: 'bg-glass-3 text-ink-mute' },
	porte_sonnee: { dot: 'bg-brand/30', badge: 'bg-brand/10 text-brand' },
	explore: { dot: 'bg-[#1E40AF]', badge: 'bg-[#1E40AF]/15 text-[#1D4ED8] dark:text-[#93C5FD]' },
	etude: { dot: 'bg-brand/40', badge: 'bg-brand/10 text-brand' },
	deballe: { dot: 'bg-brand/60', badge: 'bg-brand/12 text-brand' },
	rdv: { dot: 'bg-brand', badge: 'bg-brand/15 text-brand' },
	contact: { dot: 'bg-brand/75', badge: 'bg-brand/15 text-brand' },
	vente: { dot: 'bg-brand', badge: 'bg-brand text-white' },
	vente_echouee: {
		dot: 'bg-destructive/55',
		badge: 'bg-destructive/10 text-destructive/80'
	}
};

// Couleur de la pastille (marqueur Mapbox) sur la carte du bilan : les mêmes
// tons, du bleu de marque le plus pâle au plus profond, avec le rouge et le
// gris. Le gris reste lisible sur le fond sombre comme sur le fond clair.
const STATUS_PIN: Record<string, string> = {
	refus: '#cf2e2e', // rouge de la charte
	refus_question: '#d28a16', // ambre
	non_present: '#8a8a8a', // gris
	porte_sonnee: '#5cbfcc', // porte sonnée
	explore: '#1e40af', // explorée : bleu foncé
	etude: '#9ad8e0', // bleu très pâle
	deballe: '#5cbfcc', // bleu clair
	rdv: '#24a2b3', // bleu de marque
	contact: '#1a7f8d', // bleu dense
	vente: '#0f5f6b', // bleu profond : la vente est signée
	vente_echouee: '#e08585' // rouge pâle
};

const STATUS_RGB: Record<string, string> = {
	refus: 'rgba(207,46,46,0.85)',
	refus_question: 'rgba(210,138,22,0.9)',
	non_present: 'rgba(138,138,138,0.85)',
	porte_sonnee: 'rgba(92,191,204,0.9)',
	explore: 'rgba(30,64,175,0.92)',
	etude: 'rgba(154,216,224,0.85)',
	deballe: 'rgba(92,191,204,0.9)',
	rdv: 'rgba(36,162,179,0.85)',
	contact: 'rgba(26,127,141,0.9)',
	vente: 'rgba(15,95,107,0.9)',
	vente_echouee: 'rgba(224,133,133,0.9)'
};

const QUESTION_TREATED_ALIASES = new Set([
	'question_posee',
	'question',
	'refus_avec_question',
	'refus_questionne',
	'traité avec question',
	'traite_question',
	'traite_avec_question',
	'traité_avec_question'
]);

export function normalizeDoorStatus(status: string | null | undefined): string | null {
	if (!status) return null;
	return QUESTION_TREATED_ALIASES.has(status) ? 'refus_question' : status;
}

export function doorStatusLabel(status: string | null | undefined): string {
	const normalized = normalizeDoorStatus(status);
	if (!normalized) return '—';
	return STATUS_LABELS[normalized] ?? normalized;
}

export function doorStatusDot(status: string | null | undefined): string {
	const normalized = normalizeDoorStatus(status);
	if (!normalized) return 'bg-glass-3';
	return STATUS_COLORS[normalized]?.dot ?? 'bg-glass-3';
}

export function doorStatusBadge(status: string | null | undefined): string {
	const normalized = normalizeDoorStatus(status);
	if (!normalized) return 'bg-glass-3 text-foreground';
	return STATUS_COLORS[normalized]?.badge ?? 'bg-glass-3 text-foreground';
}

export function doorStatusPin(status: string | null | undefined): string {
	const normalized = normalizeDoorStatus(status);
	if (!normalized) return '#8a8a8a';
	return STATUS_PIN[normalized] ?? '#8a8a8a';
}

export function doorStatusRgb(status: string | null | undefined): string {
	const normalized = normalizeDoorStatus(status);
	if (!normalized) return 'rgba(138,138,138,0.85)';
	return STATUS_RGB[normalized] ?? 'rgba(138,138,138,0.85)';
}

// Ordre d'affichage des lignes du bilan tap (même logique que le mobile).
// `key` = clé de l'agrégat (camelCase dans BilanStats / JourStat) ;
// `status` = statut BeastDoor (snake_case), utilisé pour le filtre et la couleur.
export const PIPELINE_ORDER: { key: string; status: string | null; label: string }[] = [
	{ key: 'refus', status: 'refus', label: 'Traitées' },
	{ key: 'refusQuestion', status: 'refus_question', label: 'Questions posées' },
	{ key: 'rdv', status: 'rdv', label: 'RDV' },
	{ key: 'contact', status: 'contact', label: 'Contact' }
];

export type JourStat = {
	date: string; // 'YYYY-MM-DD'
	refus: number;
	refusQuestion: number;
	rdv: number;
	contact: number;
};

export type BilanStats = {
	refus: number;
	refusQuestion: number;
	rdv: number;
	contact: number;
};

export function emptyBilan(): BilanStats {
	return {
		refus: 0,
		refusQuestion: 0,
		rdv: 0,
		contact: 0
	};
}

function addStatus(b: BilanStats, status: string | null | undefined) {
	switch (normalizeDoorStatus(status)) {
		case 'refus':
			b.refus++;
			break;
		case 'refus_question':
			b.refusQuestion++;
			break;
		case 'rdv':
			b.rdv++;
			break;
		case 'contact':
			b.contact++;
			break;
	}
}

// Agrège les visites d'une liste sur une période [startISO, endISO[ (jours inclus).
export function bilanSurPeriode(
	visites: VisiteRow[],
	startISO: string,
	endISOExclusive: string
): BilanStats {
	const b = emptyBilan();
	const start = Date.parse(startISO);
	const end = Date.parse(endISOExclusive);
	for (const v of visites) {
		if (v.visitedAt < start || v.visitedAt >= end) continue;
		if (v.deletedAt != null) continue;
		// Les visites GMS (source = 'gms') sont comptées dans le bilan GMS
		// séparé, pas dans les résultats porte-à-porte.
		if (v.source === 'gms') continue;
		addStatus(b, v.status);
	}
	return b;
}

// Détail jour par jour couvrant tous les jours de [startISO, monthsEnd[.
// Les jours sans visite sont présentés avec des zéros (pour le tableau).
export function detailParJour(
	visites: VisiteRow[],
	startISO: string,
	endISOExclusive: string
): JourStat[] {
	const out: JourStat[] = [];
	let cursor = Date.parse(startISO);
	const end = Date.parse(endISOExclusive);
	const row = new Map<number, JourStat>();
	for (const v of visites) {
		if (v.visitedAt < cursor || v.visitedAt >= end) continue;
		if (v.deletedAt != null) continue;
		// Même règle que le bilan : les visites GMS vont dans le bilan GMS.
		if (v.source === 'gms') continue;
		const day = new Date(v.visitedAt).getDate();
		let stat = row.get(day);
		if (!stat) {
			stat = {
				date: '',
				refus: 0,
				refusQuestion: 0,
				rdv: 0,
				contact: 0
			};
			row.set(day, stat);
		}
		switch (normalizeDoorStatus(v.status)) {
			case 'refus':
				stat.refus++;
				break;
			case 'refus_question':
				stat.refusQuestion++;
				break;
			case 'rdv':
				stat.rdv++;
				break;
			case 'contact':
				stat.contact++;
				break;
		}
	}

	const d = new Date(cursor);
	while (cursor < end) {
		const stat = row.get(d.getDate());
		out.push({
			date: d.toISOString().slice(0, 10),
			refus: stat?.refus ?? 0,
			refusQuestion: stat?.refusQuestion ?? 0,
			rdv: stat?.rdv ?? 0,
			contact: stat?.contact ?? 0
		});
		d.setDate(d.getDate() + 1);
		cursor = d.getTime();
	}
	return out;
}

export function dayStartISO(date: Date): string {
	const d = new Date(date);
	d.setHours(0, 0, 0, 0);
	return isoOf(d);
}

export function todayISO(): string {
	return isoOf(new Date());
}

function isoOf(d: Date): string {
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	return `${y}-${m}-${day}`;
}

export function addDaysISO(iso: string, days: number): string {
	const d = new Date(iso + 'T12:00:00');
	d.setDate(d.getDate() + days);
	return isoOf(d);
}

export function monthStartISO(iso: string): string {
	return iso.slice(0, 7) + '-01';
}

export function firstDayOfMonth(date: Date): string {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
}

export function fmtEuros(cents: number): string {
	return (cents / 100).toLocaleString('fr-FR', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});
}

// ---------------------------------------------------------------------------
// Bilan GMS (soigne la distinction avec le bilan « portes »)
// ---------------------------------------------------------------------------

// Compteur GMS quotidien (importé depuis la tablette) : salutations, flyers et
// questions posées sur les grandes surfaces, par jour.
export type GmsStatRow = {
	id: string;
	date: string; // 'YYYY-MM-DD'
	salutation: number;
	flyer: number;
	question: number;
	// Compteurs « Contact » / « RDV » tapés sur l'écran GMS de l'app (une fois
	// qu'une étude a donné un rappel ou un RDV).
	contact?: number | null;
	rdv?: number | null;
	createdAt: number;
	updatedAt: number;
	deletedAt?: number | null;
};

export type GmsBilan = {
	question: number;
	contact: number;
	rdv: number;
};

export function emptyGms(): GmsBilan {
	return { question: 0, contact: 0, rdv: 0 };
}

// Agrège les résultats GMS de la période [startISO, endISOExclusive[. Les
// questions / contacts / RDV des compteurs journaliers sont additionnés aux
// visites GMS marquées comme contact ou RDV.
export function bilangmsSurPeriode(
	gmsDaily: GmsStatRow[],
	visites: VisiteRow[],
	startISO: string,
	endISOExclusive: string
): GmsBilan {
	const b = emptyGms();
	const start = Date.parse(startISO);
	const end = Date.parse(endISOExclusive);
	for (const g of gmsDaily) {
		if (!g.date) continue;
		const t = Date.parse(g.date);
		if (t < start || t >= end) continue;
		if (g.deletedAt != null) continue;
		b.question += g.question;
		b.contact += g.contact ?? 0;
		b.rdv += g.rdv ?? 0;
	}
	for (const v of visites) {
		if (v.source !== 'gms') continue;
		if (v.visitedAt < start || v.visitedAt >= end) continue;
		if (v.deletedAt != null) continue;
		switch (v.status) {
			case 'contact':
				b.contact++;
				break;
			case 'rdv':
				b.rdv++;
				break;
		}
	}
	return b;
}
