// Le pin de porte de BeastDoor, partagé par toutes les surfaces web : le badge
// SVG des cartes du Bilan et l'image raster posée sur les cartes Mapbox. Une
// seule source pour les teintes, le contour et l'icône vectorielle, donc le
// même dessin partout — celui de l'appli mobile.

/** Statuts connus, dans l'ordre de la charte. */
export const PIN_STATUSES = [
	'refus',
	'refus_question',
	'non_present',
	'porte_sonnee',
	'explore',
	'etude',
	'deballe',
	'rdv',
	'contact',
	'vente',
	'vente_echouee'
] as const;

/** Badge gris « maison à sonner » des campagnes (lecture seule, sans statut). */
export const PIN_A_SONNER = 'a_sonner';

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
	explore: '#1E40AF', // explorée : sonnée puis revenue après 2 h, bleu foncé
	etude: '#C3D8FB', // Catalogue : bleu très pâle
	deballe: '#8FB8F9',
	rdv: '#4C8DF6',
	contact: '#2F6BDB',
	vente: '#1E4FAF',
	vente_echouee: '#F0A0A0',
	[PIN_A_SONNER]: '#9CA3AF' // maison pas encore sonnée : badge gris, discret
};

/** Émoji du médaillon, le même que dans l'appli mobile. */
export const PIN_EMOJI: Record<string, string> = {
	refus: '🚫',
	refus_question: '❓',
	non_present: '🔔',
	porte_sonnee: '🔔',
	explore: '🎩',
	etude: '📖',
	deballe: '📦',
	rdv: '📅',
	contact: '📞',
	vente: '💰',
	vente_echouee: '🚫',
	[PIN_A_SONNER]: '🏠'
};

// Icônes vectorielles des médaillons : les mêmes glyphes Material Rounded que
// `iconForStatus` dans l'appli BeastDoor (block, help, menu_book, payments…),
// exprimés dans leur repère 24 × 24. Le web et le mobile dessinent donc le
// même badge, sans dépendre des émojis de la police système.
export const PIN_ICON_PATHS: Record<string, string> = {
	refus:
		'M8.1 21.213q-1.825-.788-3.175-2.138T2.788 15.9T2 12t.788-3.9t2.137-3.175T8.1 2.788T12 2t3.9.788t3.175 2.137T21.213 8.1T22 12t-.788 3.9t-2.137 3.175t-3.175 2.138T12 22t-3.9-.788m8.825-2.887q.4-.3.75-.65t.65-.75L7.075 5.675q-.4.3-.75.65t-.65.75z',
	refus_question:
		'M12.838 17.638q.362-.363.362-.888t-.362-.888t-.888-.362t-.887.363t-.363.887t.363.888t.887.362t.888-.363M12 22q-2.075 0-3.9-.788t-3.175-2.137T2.788 15.9T2 12t.788-3.9t2.137-3.175T8.1 2.788T12 2t3.9.788t3.175 2.137T21.213 8.1T22 12t-.788 3.9t-2.137 3.175t-3.175 2.138T12 22m.1-14.3q.625 0 1.088.4t.462 1q0 .55-.337.975t-.763.8q-.575.5-1.012 1.1t-.438 1.35q0 .35.263.588t.612.237q.375 0 .638-.25t.337-.625q.1-.525.45-.937t.75-.788q.575-.55.988-1.2t.412-1.45q0-1.275-1.037-2.087T12.1 6q-.95 0-1.812.4T8.975 7.625q-.175.3-.112.638t.337.512q.35.2.725.125t.625-.425q.275-.375.688-.575t.862-.2',
	non_present:
		'M12.713 17.213Q13 16.925 13 16.5h-2q0 .425.288.713T12 17.5t.713-.288M8.5 16h7q.2 0 .35-.15t.15-.35t-.15-.35t-.35-.15H15v-2.35q0-1.1-.6-2T12.75 9.5v-.25q0-.325-.213-.537T12 8.5t-.537.213t-.213.537v.25q-1.05.25-1.65 1.15t-.6 2V15h-.5q-.2 0-.35.15T8 15.5t.15.35t.35.15M4 19v-9q0-.475.213-.9t.587-.7l6-4.5q.275-.2.575-.3T12 3.5t.625.1t.575.3l6 4.5q.375.275.588.7T20 10v9q0 .825-.588 1.413T18 21H6q-.825 0-1.412-.587T4 19m2 0h12v-9l-6-4.5L6 10zm6-6.75',
	porte_sonnee:
		'M5 19q-.425 0-.712-.288T4 18t.288-.712T5 17h1v-7q0-2.075 1.25-3.687T10.5 4.2v-.7q0-.625.438-1.062T12 2t1.063.438T13.5 3.5v.7q2 .5 3.25 2.113T18 10v7h1q.425 0 .713.288T20 18t-.288.713T19 19zm7 3q-.825 0-1.412-.587T10 20h4q0 .825-.587 1.413T12 22M3 10q-.425 0-.712-.325t-.238-.75q.2-1.875 1.05-3.488t2.175-2.812q.325-.275.738-.25t.662.375t.2.75t-.375.7q-.975.925-1.6 2.15T4.075 9q-.05.425-.35.713T3 10m18 0q-.425 0-.725-.288T19.925 9q-.2-1.425-.825-2.65T17.5 4.2q-.325-.3-.375-.7t.2-.75t.663-.375t.737.25q1.325 1.2 2.175 2.812t1.05 3.488q.05.425-.237.75T21 10',
	etude:
		'M13 17.05q1.1-.525 2.213-.788T17.5 16q.9 0 1.763.15T21 16.6V6.7q-.825-.35-1.713-.525T17.5 6q-1.175 0-2.325.3T13 7.2zm-1.662 2.338q-.313-.088-.588-.238q-.975-.575-2.05-.862T6.5 18q-1.05 0-2.062.275T2.5 19.05q-.525.275-1.012-.025T1 18.15V6.1q0-.275.138-.525T1.55 5.2q1.175-.575 2.413-.888T6.5 4q1.45 0 2.838.375T12 5.5q1.275-.75 2.663-1.125T17.5 4q1.3 0 2.538.313t2.412.887q.275.125.413.375T23 6.1v12.05q0 .575-.487.875t-1.013.025q-.925-.5-1.937-.775T17.5 18q-1.125 0-2.2.288t-2.05.862q-.275.15-.587.238t-.663.087t-.663-.088M14 8.776q0-.225.163-.462T14.525 8q.725-.25 1.45-.375T17.5 7.5q.5 0 .988.063t.962.162q.225.05.388.25t.162.45q0 .425-.275.625t-.7.1q-.35-.075-.737-.112T17.5 9q-.65 0-1.275.125t-1.2.325q-.45.175-.737-.025T14 8.775m0 5.5q0-.225.163-.462t.362-.313q.725-.25 1.45-.375T17.5 13q.5 0 .988.063t.962.162q.225.05.388.25t.162.45q0 .425-.275.625t-.7.1q-.35-.075-.737-.112T17.5 14.5q-.65 0-1.275.113t-1.2.312q-.45.175-.737-.012T14 14.275m0-2.75q0-.225.163-.462t.362-.313q.725-.25 1.45-.375t1.525-.125q.5 0 .988.063t.962.162q.225.05.388.25t.162.45q0 .425-.275.625t-.7.1q-.35-.075-.737-.112t-.788-.038q-.65 0-1.275.125t-1.2.325q-.45.175-.737-.025t-.288-.65',
	deballe:
		'M5 22q-.825 0-1.412-.587T3 20V8.725q-.45-.275-.725-.712T2 7V4q0-.825.588-1.412T4 2h16q.825 0 1.413.588T22 4v3q0 .575-.275 1.013T21 8.724V20q0 .825-.587 1.413T19 22zM4 7h16V4H4zm6 7h4q.425 0 .713-.288T15 13t-.288-.712T14 12h-4q-.425 0-.712.288T9 13t.288.713T10 14',
	rdv: 'm10.95 15.45l3.475-3.475q.3-.3.725-.3t.725.3t.3.725t-.3.725L11.65 17.65q-.3.3-.7.3t-.7-.3l-2.125-2.125q-.3-.3-.3-.725t.3-.725t.725-.3t.725.3zM5 22q-.825 0-1.412-.587T3 20V6q0-.825.588-1.412T5 4h1V3q0-.425.288-.712T7 2t.713.288T8 3v1h8V3q0-.425.288-.712T17 2t.713.288T18 3v1h1q.825 0 1.413.588T21 6v14q0 .825-.587 1.413T19 22zm0-2h14V10H5z',
	contact:
		'M20 12q-.4 0-.712-.288T18.925 11q-.325-2.325-1.963-3.963T13 5.076q-.425-.05-.712-.35T12 4t.3-.712t.7-.238q3.15.35 5.375 2.575T20.95 11q.05.4-.238.7T20 12m-4.175 0q-.325 0-.575-.225t-.375-.6q-.2-.725-.763-1.287t-1.287-.763q-.375-.125-.6-.375T12 8.15q0-.5.35-.812t.775-.213q1.4.325 2.413 1.338t1.337 2.412q.1.425-.225.775t-.825.35m4.125 9q-3.125 0-6.175-1.362t-5.55-3.863t-3.862-5.55T3 4.05q0-.45.3-.75t.75-.3H8.1q.35 0 .625.238t.325.562l.65 3.5q.05.4-.025.675T9.4 8.45L6.975 10.9q.5.925 1.187 1.787t1.513 1.663q.775.775 1.625 1.438T13.1 17l2.35-2.35q.225-.225.588-.337t.712-.063l3.45.7q.35.1.575.363T21 15.9v4.05q0 .45-.3.75t-.75.3',
	vente:
		'M3 20q-.825 0-1.412-.587T1 18V8q0-.425.288-.712T2 7t.713.288T3 8v10h16q.425 0 .713.288T20 19t-.288.713T19 20zm4-4q-.825 0-1.412-.587T5 14V6q0-.825.588-1.412T7 4h14q.825 0 1.413.588T23 6v8q0 .825-.587 1.413T21 16zm2-2q0-.825-.587-1.412T7 12v2zm10 0h2v-2q-.825 0-1.412.588T19 14m-5-1q1.25 0 2.125-.875T17 10t-.875-2.125T14 7t-2.125.875T11 10t.875 2.125T14 13M7 8q.825 0 1.413-.587T9 6H7zm14 0V6h-2q0 .825.588 1.413T21 8',
	vente_echouee:
		'M11 5.1V4q0-.425.288-.712T12 3t.713.288T13 4v1.05q.75.15 1.413.538t1.162.962q.275.35.238.763T15.425 8t-.763.238t-.687-.388q-.35-.425-.85-.662T12.05 6.95q-.275 0-.537.075t-.513.2q-.4.175-.787.025T9.65 6.7t-.025-.788t.55-.562q.2-.1.413-.15T11 5.1m8.1 16.8L15.2 18q-.375.375-1.025.613T13 18.9V20q0 .425-.288.713T12 21t-.712-.288T11 20v-1.15q-1.1-.275-1.925-.913T7.75 16.35q-.2-.4-.075-.825T8.2 14.9q.425-.2.838-.05t.637.55q.375.7 1.012 1.15T12.2 17q.45 0 .825-.112t.725-.338L2.1 4.9q-.275-.275-.275-.7t.275-.7t.7-.275t.7.275l17 17q.275.275.275.7t-.275.7t-.7.275t-.7-.275',
	// Maison (Material « home ») pour les maisons de campagne restant à sonner.
	[PIN_A_SONNER]: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
	// Chapeau d'explorateur pour une porte explorée (sonnée puis revenue après 2 h).
	explore:
		'M12 5.2C9.2 5.2 7.2 8.3 6.4 14.9C5.2 15.1 3.9 15.4 2.6 15.9C2.2 16.1 2.1 16.5 2.4 16.9C4.2 18.5 7.6 19.4 12 19.4C16.4 19.4 19.8 18.5 21.6 16.9C21.9 16.5 21.8 16.1 21.4 15.9C20.1 15.4 18.8 15.1 17.6 14.9C16.8 8.3 14.8 5.2 12 5.2Z'
};

/** Chemin SVG de l'icône du médaillon pour un statut (24 × 24). */
export function pinIconPath(status: string | null | undefined): string {
	return PIN_ICON_PATHS[normalizePinStatus(status)] ?? PIN_ICON_PATHS.non_present;
}

// Encre colorée de l'icône dans le médaillon : une teinte soutenue de la
// couleur du badge, assez foncée pour rester lisible sur le blanc.
const PIN_ICON_INK: Record<string, string> = {
	refus: '#B91C1C',
	refus_question: '#6D28D9',
	non_present: '#4B5563',
	porte_sonnee: '#0E7490',
	explore: '#1D4ED8',
	etude: '#1E40AF',
	deballe: '#2563EB',
	rdv: '#1D4ED8',
	contact: '#1E40AF',
	vente: '#1E3A8A',
	vente_echouee: '#BE5A5A',
	[PIN_A_SONNER]: '#4B5563'
};

/** Encre colorée de l'icône vectorielle du médaillon. */
export function pinIconColor(status: string | null | undefined): string {
	return PIN_ICON_INK[normalizePinStatus(status)] ?? '#1D4ED8';
}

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

	// Icône vectorielle colorée du statut au centre du médaillon blanc.
	ctx.save();
	ctx.translate(22 - 8.4, 21.56 - 8.4);
	ctx.scale(0.7, 0.7);
	ctx.fillStyle = pinIconColor(status);
	ctx.fill(new Path2D(pinIconPath(status)));
	ctx.restore();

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
	for (const status of [...PIN_STATUSES, PIN_A_SONNER]) {
		pairs.push(status, pinImageId(status));
	}
	return ['match', ['get', 'status'], ...pairs, pinImageId('non_present')];
}
