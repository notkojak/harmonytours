// Palette et libellés de rangs du QG — mêmes valeurs que la version mobile.
export const QG_RANK_COLORS = [
	'#78909C', // I · Initié — ardoise
	'#0D9488', // II · Éclaireur — turquoise
	'#2563EB', // III · Éclaireur confirmé — bleu roi
	'#4338CA', // IV · Chasseur — indigo
	'#7C3AED', // V · Chasseur confirmé — violet
	'#A21CAF', // VI · Meneur — pourpre
	'#B87333', // VII · Vétéran — bronze
	'#9CA9B8', // VIII · Maître — argent
	'#F5C84B' // IX · Légende — or
] as const;

export const QG_RANK_LABELS = [
	'RANG I · INITIÉ',
	'RANG II · ÉCLAIREUR',
	'RANG III · ÉCLAIREUR CONFIRMÉ',
	'RANG IV · CHASSEUR',
	'RANG V · CHASSEUR CONFIRMÉ',
	'RANG VI · MENEUR',
	'RANG VII · VÉTÉRAN',
	'RANG VIII · MAÎTRE',
	'RANG IX · LÉGENDE'
] as const;

export function qgRankColor(level: number): string {
	return QG_RANK_COLORS[Math.max(0, Math.min(QG_RANK_COLORS.length - 1, Math.round(level) - 1))];
}

export function qgRankLabel(level: number): string {
	return QG_RANK_LABELS[Math.max(0, Math.min(QG_RANK_LABELS.length - 1, Math.round(level) - 1))];
}

export function qgRankLight(level: number): string {
	return `color-mix(in srgb, ${qgRankColor(level)} 55%, white)`;
}

export function qgRuleStyle(regle: string): { accent: string; icon: 'block' | 'shield' | 'check' } {
	const r = regle.toLowerCase();
	if (r.startsWith('pas ') || r.startsWith('ne ') || r.startsWith('toujours pas')) {
		return { accent: '#F472B6', icon: 'block' };
	}
	if (r.includes('obligatoire') || r.includes('fermeture') || r.startsWith('doit ')) {
		return { accent: '#F6C453', icon: 'shield' };
	}
	return { accent: '#5EEAD4', icon: 'check' };
}

export function qgRewardColor(category: string): string {
	switch (category.toLowerCase()) {
		case 'temps':
			return '#0E9B9B';
		case 'mobilité':
			return '#3B82F6';
		case 'bons d’achat':
		case "bons d'achat":
			return '#D4A017';
		case 'développement':
			return '#8B5CF6';
		case 'convivialité':
			return '#F97316';
		case 'sortie':
			return '#16A34A';
		default:
			return '#6366F1';
	}
}
