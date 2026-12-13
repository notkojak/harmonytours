import type { Map as MapboxMap } from 'mapbox-gl';
import { getTheme } from '../theme.js';
import { isOlderThanSixMonths } from './dates.js';

// Couleur par défaut d'une nouvelle zone (bleu).
export const DEFAULT_ZONE_COLOR = '#3b82f6';

// Rouge : une zone rouge affiche sur la carte le nombre de jours avant sa
// re-prospection (au lieu du nom des commerciaux).
export const ZONE_RED = '#f43f5e';

// Vert appliqué automatiquement à une zone non re-prospectée depuis 6 mois.
export const COLOR_OLD = '#22c55e';

// Palette proposée pour choisir la couleur d'une zone.
export const ZONE_PALETTE = [
	'#f43f5e', // rouge
	'#f97316', // orange
	'#fbb03b', // ambre
	'#eab308', // jaune
	'#22c55e', // vert
	'#14b8a6', // turquoise
	'#3b82f6', // bleu
	'#8b5cf6', // violet
	'#ec4899', // rose
	'#64748b' // ardoise
];

export const COLOR_OUTLINE = '#ffffff';

export const FILL_OPACITY = 0.2;
export const FILL_OPACITY_ACTIVE = 0.3;
export const OUTLINE_WIDTH = 2;

export const STYLE_URL = 'mapbox://styles/mapbox/dark-v11';
export const LIGHT_STYLE_URL = 'mapbox://styles/mapbox/light-v11';

// Fond 3D Standard, le même que l'appli mobile : relief du terrain et
// bâtiments en volume, vus d'une caméra inclinée.
export const CARTE_3D_STYLE_URL = 'mapbox://styles/mapbox/standard';

// Inclinaison de la caméra : sans elle, le fond Standard reste vu du dessus.
// 55° donne la vue de maquette demandée, sans rendre les rues illisibles.
export const CARTE_3D_PITCH = 55;

/**
 * Réglages du fond Standard pour un rendu « ville miniature » : bâtiments et
 * végétation en volume, étiquettes commerciales masquées, thème atténué.
 * Les noms de rues restent affichés (utile au terrain).
 *
 * Limite de Mapbox Standard : les bâtiments restent des volumes extrudés depuis
 * les empreintes. Les toits en tuiles, fenêtres, cheminées et variantes de
 * modèles par bâtiment ne sont pas possibles sans un moteur 3D séparé.
 */
export function configurerFondMiniature(m: MapboxMap): void {
	const reglages: Array<[string, string | boolean]> = [
		['show3dObjects', true],
		['showPointOfInterestLabels', false],
		['showTransitLabels', false],
		['showLandmarkIcons', true],
		['showLandmarkIconLabels', false],
		['showPedestrianRoads', true],
		['theme', 'faded']
	];
	for (const [cle, valeur] of reglages) {
		try {
			m.setConfigProperty('basemap', cle, valeur);
		} catch {
			// Clé absente de cette version du fond : on l'ignore.
		}
	}
}

/**
 * Applique l'éclairage du fond Standard selon le thème : jour en clair, nuit en
 * sombre. Le fond ne change pas, donc les calques et le tracé des zones
 * restent en place.
 */
export function appliquerEclairage3D(m: MapboxMap): void {
	try {
		m.setConfigProperty('basemap', 'lightPreset', getTheme() === 'light' ? 'day' : 'night');
	} catch {
		// Fond sans import « basemap » : rien à changer.
	}
}

// `light-v11` peint les noms de lieux en gris (49 à 71 % de clarté selon
// l'importance du lieu) : sur un fond clair, une ville secondaire s'efface.
// La charte dit noir, on force donc l'encre sur les couches de lieux, avec un
// halo blanc renforcé pour rester lisible par-dessus routes, eau et zones.
export const LIEUX_LABEL_LAYERS = [
	'settlement-major-label',
	'settlement-minor-label',
	'settlement-subdivision-label',
	'state-label',
	'country-label'
] as const;

const LIEUX_INK = '#000000';

/**
 * Repasse en noir les noms de villes, quartiers, départements et pays.
 * À rappeler après chaque chargement de style (le style efface les
 * surcharges) et en thème clair uniquement : en sombre les libellés sont clairs.
 */ export function encreLibellesLieux(m: MapboxMap): void {
	for (const id of LIEUX_LABEL_LAYERS) {
		if (!m.getLayer(id)) continue;
		try {
			// Seule la couleur change : le halo blanc du style reste, c'est lui qui
			// tient le texte par-dessus les routes et les zones de la carte.
			m.setPaintProperty(id, 'text-color', LIEUX_INK);
		} catch {
			// couche absente ou non modifiable dans ce style : on garde l'original.
		}
	}
}

// Couleur affichée d'une zone : sa couleur personnalisée, sauf si l'option
// « repasser en vert après 6 mois » est activée et que la dernière
// prospection remonte à plus de 6 mois.
export function zoneDisplayColor(z: {
	color?: string | null;
	greenWhenOld?: boolean | null;
	lastProspected: string | null;
}): string {
	if (z.greenWhenOld && isOlderThanSixMonths(z.lastProspected)) return COLOR_OLD;
	return z.color ?? DEFAULT_ZONE_COLOR;
}

// Une zone est « rouge » quand sa couleur affichée est le rouge.
export function isRedZone(z: {
	color?: string | null;
	greenWhenOld?: boolean | null;
	lastProspected: string | null;
}): boolean {
	return zoneDisplayColor(z).toLowerCase() === ZONE_RED.toLowerCase();
}
