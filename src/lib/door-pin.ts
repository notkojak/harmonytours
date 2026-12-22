// Le pin de porte de BeastDoor, partagé par toutes les surfaces web : le badge
// SVG des cartes du Bilan et l'image PNG posée sur la carte Mapbox. Une seule
// source pour les teintes, le contour et l'émoji, donc le même dessin partout —
// celui de l'appli mobile.

/** Statuts connus, dans l'ordre de la charte. */
export const PIN_STATUSES = [
	'refus',
	'refus_question',
	'non_present',
	'porte_sonnee',
	'etude',
	'deballe',
	'rdv',
	'contact',
	'vente',
	'vente_echouee'
] as const;

// Certaines visites arrivent avec les anciens noms du statut « question posée ».
const ALIASES: Record<string, string> = {
	question_posee: 'refus_question',
	question: 'refus_question',
	refus_avec_question: 'refus_question',
	refus_questionne: 'refus_question',
	traite_question: 'refus_question',
	traite_avec_question: 'refus_question'
};

// Teintes de base, alignées sur la charte de l'appli mobile.
const BASE: Record<string, string> = {
	refus: '#E05252', // Traité : rouge
	refus_question: '#7C5CF6', // Question posée : violet
	non_present: '#8A8A8A', // neutre
	porte_sonnee: '#5CBFCC', // porte sonnée sans résultat qualifié
	etude: '#C3D8FB', // Catalogue : bleu très pâle
	deballe: '#8FB8F9',
	rdv: '#4C8DF6',
	contact: '#2F6BDB',
	vente: '#1E4FAF',
	vente_echouee: '#F0A0A0'
};

/** Émoji du médaillon, le même que dans l'appli mobile. */
export const PIN_EMOJI: Record<string, string> = {
	refus: '🚫',
	refus_question: '❓',
	non_present: '🔔',
	porte_sonnee: '🔔',
	etude: '📖',
	deballe: '📦',
	rdv: '📅',
	contact: '📞',
	vente: '💰',
	vente_echouee: '🚫'
};

/** Écusson hexagonal aux angles arrondis, dessiné dans un carré de 44 unités. */
export const PIN_CONTOUR =
	'M17.6,4.32 Q22,1.94 26.4,4.32 L35.18,9.07 Q39.58,11.45 39.58,16.45 ' +
	'L39.58,23.41 Q39.58,28.41 35.63,31.48 L25.95,38.99 Q22,42.06 18.05,38.99 ' +
	'L8.37,31.48 Q4.42,28.41 4.42,23.41 L4.42,16.45 Q4.42,11.45 8.82,9.07 Z';

/** Côté du pin sur la carte, en pixels logiques. */
export const PIN_SIZE = 36;

/** Densité du pin rasterisé : net sur un écran haute densité. */
export const PIN_PIXEL_RATIO = 2;

export function normalizePinStatus(status: string | null | undefined): string {
	if (!status) return 'non_present';
	return ALIASES[status] ?? status;
}

export function pinEmoji(status: string | null | undefined): string {
	return PIN_EMOJI[normalizePinStatus(status)] ?? '•';
}

export type PinPalette = { haut: string; corps: string; bordHaut: string; bordBas: string };

function clamp(v: number): number {
	return Math.max(0, Math.min(255, Math.round(v)));
}

function toRgb(hex: string): [number, number, number] {
	const clean = hex.replace('#', '');
	return [
		parseInt(clean.slice(0, 2), 16),
		parseInt(clean.slice(2, 4), 16),
		parseInt(clean.slice(4, 6), 16)
	];
}

// Mélange vers le blanc (t > 0) ou vers le noir (t < 0).
function shade(hex: string, t: number): string {
	const target = t >= 0 ? [255, 255, 255] : [0, 0, 0];
	const amount = Math.abs(t);
	const [r, g, b] = toRgb(hex);
	const mix = (c: number, i: number) => clamp(c + (target[i] - c) * amount);
	return `rgb(${mix(r, 0)}, ${mix(g, 1)}, ${mix(b, 2)})`;
}

/** Teintes du badge : corps dégradé, contour plus dense en haut, plus sombre en bas. */
export function pinPalette(status: string | null | undefined): PinPalette {
	const corps = BASE[normalizePinStatus(status)] ?? BASE.non_present;
	return {
		haut: shade(corps, 0.36),
		corps,
		bordHaut: shade(corps, -0.08),
		bordBas: shade(corps, -0.24)
	};
}

// Émoji dessiné dans un canvas : la même liste que le mobile, avec les polices
// couleurs de la plateforme.
const EMOJI_FONT =
	'"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "Android Emoji", sans-serif';

/**
 * Décalage à ajouter à la ligne de base pour que l'ENCRE de l'émoji soit
 * centrée sur [centre]. Les polices d'émoji n'ont pas la même hauteur d'encre
 * que le texte : sans mesure, l'émoji paraît trop bas ou trop haut.
 *
 * Renvoie 0 hors navigateur (rendu serveur).
 */
export function emojiBaselineOffset(emoji: string, fontSize = 12.5): number {
	if (typeof document === 'undefined') return 0;
	const ctx = document.createElement('canvas').getContext('2d');
	if (!ctx) return 0;
	ctx.font = `${fontSize}px ${EMOJI_FONT}`;
	const m = ctx.measureText(emoji);
	const ascendant = m.actualBoundingBoxAscent ?? 0;
	const descendant = m.actualBoundingBoxDescent ?? 0;
	return (ascendant - descendant) / 2;
}

/**
 * Rasterise un pin pour Mapbox (`map.addImage`). Le dessin suit le même repère
 * de 44 unités que le SVG, avec la même inclinaison et le même médaillon blanc.
 */
export function pinImageData(status: string | null | undefined): ImageData | null {
	if (typeof document === 'undefined') return null;
	const px = PIN_SIZE * PIN_PIXEL_RATIO;
	const canvas = document.createElement('canvas');
	canvas.width = px;
	canvas.height = px;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;

	const { haut, corps, bordHaut, bordBas } = pinPalette(status);
	const contour = new Path2D(PIN_CONTOUR);

	ctx.scale(px / 44, px / 44);
	// Légère vue isométrique, comme le pin de la carte mobile.
	ctx.translate(22, 22);
	ctx.rotate((-4.3 * Math.PI) / 180);
	ctx.translate(-22, -22);

	// Corps bombé.
	const corpsGradient = ctx.createLinearGradient(0, 0, 44, 44);
	corpsGradient.addColorStop(0, haut);
	corpsGradient.addColorStop(1, corps);
	ctx.fillStyle = corpsGradient;
	ctx.fill(contour);

	// Contour épais.
	const bordGradient = ctx.createLinearGradient(0, 0, 0, 44);
	bordGradient.addColorStop(0, bordHaut);
	bordGradient.addColorStop(1, bordBas);
	ctx.strokeStyle = bordGradient;
	ctx.lineWidth = 1.4;
	ctx.lineJoin = 'round';
	ctx.stroke(contour);

	// Reflet du haut.
	ctx.save();
	ctx.beginPath();
	ctx.ellipse(22, 9, 12, 6, 0, 0, Math.PI * 2);
	ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
	ctx.fill();
	ctx.restore();

	// Médaillon blanc en relief.
	ctx.beginPath();
	ctx.arc(22, 21.56, 9.02, 0, Math.PI * 2);
	ctx.fillStyle = '#ffffff';
	ctx.fill();
	ctx.strokeStyle = '#e3e6ec';
	ctx.lineWidth = 0.5;
	ctx.stroke();

	// Émoji du statut, centré sur l'encre : la ligne de base est décalée de la
	// demi-différence entre l'ascendant et le descendant réels.
	ctx.font = `12.5px ${EMOJI_FONT}`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'alphabetic';
	ctx.fillStyle = '#111a2c';
	const texte = pinEmoji(status);
	const mesures = ctx.measureText(texte);
	const demiEncre =
		((mesures.actualBoundingBoxAscent ?? 0) - (mesures.actualBoundingBoxDescent ?? 0)) / 2;
	ctx.fillText(texte, 22, 21.56 + demiEncre);

	return ctx.getImageData(0, 0, px, px);
}

/** Identifiant de l'image Mapbox d'un statut. */
export function pinImageId(status: string | null | undefined): string {
	return `pin-${normalizePinStatus(status)}`;
}

/**
 * Expression `icon-image` de la couche des portes : chaque porte prend l'image
 * de son statut.
 */
export function pinIconExpression(): unknown {
	const pairs: (string | unknown)[] = [];
	for (const status of PIN_STATUSES) {
		pairs.push(status, pinImageId(status));
	}
	return ['match', ['get', 'status'], ...pairs, pinImageId('non_present')];
}
