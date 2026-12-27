export const CIVILITES = ['M.', 'Mme', 'Melle'] as const;

export const SUIVI_TIMES = [
	'10:00',
	'10:30',
	'11:00',
	'11:30',
	'14:00',
	'14:30',
	'15:00',
	'15:30',
	'16:00',
	'16:30',
	'17:00',
	'17:30',
	'18:00',
	'18:30',
	'19:00',
	'19:30'
] as const;

/**
 * Dimensions et surfaces unifiées pour les formulaires et fiches contact :
 * - Tous les champs de saisie (Input, SelectTrigger, Date, Adresse) partagent
 *   exactement la même hauteur (40px / h-10), le même arrondi (rounded-xl) et
 *   la même bordure/surface.
 */
export const CONTACT_FIELD_CLASS =
	'h-10 w-full rounded-xl bg-white px-3.5 text-[13px] text-[#101218] caret-[#101218] transition-colors placeholder:text-[#8e8e9b] hover:bg-white focus-visible:bg-white data-[size=default]:h-10 [&_svg]:text-[#5f5f66]';

export const CONTACT_TEXTAREA_CLASS =
	'min-h-24 rounded-xl border-line bg-white text-[13px] text-[#101218] caret-[#101218] shadow-none placeholder:text-[#8e8e9b]';

export const CONTACT_SECTION_CLASS = 'rounded-2xl bg-card2/60 p-4';

export const CONTACT_VIEW_CARD_CLASS = 'rounded-2xl bg-card2/70 p-4';

export const CONTACT_SECTION_TITLE_CLASS =
	'flex items-center gap-2 text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase';

export const CONTACT_LABEL_CLASS = 'text-[12px] font-semibold text-foreground';

export function civiliteChipClass(active: boolean): string {
	return [
		'inline-flex h-7 items-center rounded-full px-2.5 text-[11px] font-semibold transition-all',
		active
			? 'bg-primary text-primary-foreground shadow-xs'
			: 'bg-card text-muted-foreground hover:bg-glass-3 hover:text-foreground'
	].join(' ');
}

export function suiviTileClass(active: boolean, ton: 'rdv' | 'rappel'): string {
	return [
		'flex h-11 items-center gap-2.5 rounded-xl px-3 text-left transition-all',
		active
			? ton === 'rdv'
				? 'bg-brand/15 text-foreground'
				: 'bg-amber-500/15 text-foreground'
			: 'bg-card text-muted-foreground hover:bg-glass-2 hover:text-foreground'
	].join(' ');
}

export function suiviTileIconClass(active: boolean, ton: 'rdv' | 'rappel'): string {
	if (ton === 'rdv') {
		return [
			'grid size-7 shrink-0 place-items-center rounded-lg transition-colors',
			active ? 'bg-brand text-primary-foreground' : 'bg-brand/15 text-brand'
		].join(' ');
	}
	return [
		'grid size-7 shrink-0 place-items-center rounded-lg transition-colors',
		active ? 'bg-amber-500 text-white' : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
	].join(' ');
}

export function initialsOf(name: string | null | undefined): string {
	return (name ?? '')
		.trim()
		.split(/\s+/)
		.map((w) => w[0] ?? '')
		.slice(0, 2)
		.join('')
		.toUpperCase();
}

type ContactStatusInput = {
	statut?: string | null;
	followUp?: { type?: string | null; status?: string | null; motif?: string | null } | null;
};

/** Libellé unifié d'un contact (liste + fiche). */
export function contactStatusLabel(c: ContactStatusInput): string {
	if (c.statut === 'traité') return 'Traité';
	if (c.followUp?.type === 'rdv') {
		const s = c.followUp.status;
		if (s === 'déballé') return 'Déballé';
		if (s === 'à reprogrammer') return 'À reprogrammer';
		if (s === 'vendu') return 'Vendu';
		if (s === 'annulé') return 'Annulé';
		if (c.followUp.motif === 'confortation') return 'Confortation';
		if (c.followUp.motif === 'gestion') return 'Gestion dossier';
		return 'RDV';
	}
	if (c.followUp?.type === 'rappel') return 'Rappel';
	return 'Actif';
}

/** Palette sémantique unifiée pour les badges de statut (liste + fiche). */
export function contactStatusClass(c: ContactStatusInput): string {
	if (c.statut === 'traité') return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
	if (c.followUp?.type === 'rdv') {
		const s = c.followUp.status;
		if (s === 'déballé') return 'bg-violet-500/15 text-violet-700 dark:text-violet-300';
		if (s === 'à reprogrammer') return 'bg-amber-500/20 text-amber-800 dark:text-amber-300';
		if (s === 'vendu') return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
		if (s === 'annulé') return 'bg-red-500/15 text-red-700 dark:text-red-300';
		if (c.followUp.motif === 'confortation')
			return 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300';
		if (c.followUp.motif === 'gestion') return 'bg-slate-500/12 text-slate-700 dark:text-slate-300';
		return 'bg-brand/15 text-brand dark:text-brand';
	}
	if (c.followUp?.type === 'rappel') return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
	return 'bg-glass-2 text-muted-foreground';
}

export function rdvStatusLabel(
	status: string | null | undefined,
	motif?: string | null | undefined
): string {
	if (status === 'déballé') return 'Déballé';
	if (status === 'à reprogrammer') return 'À reprogrammer';
	if (status === 'annulé') return 'Annulé';
	if (status === 'vendu') return 'Vendu';
	if (motif === 'confortation') return 'Confortation';
	if (motif === 'gestion') return 'Gestion dossier';
	return 'Programmé';
}

export function rdvStatusClass(
	status: string | null | undefined,
	motif?: string | null | undefined
): string {
	return contactStatusClass({ followUp: { type: 'rdv', status, motif } });
}
