import { action, internalMutation, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { getCurrentUser } from './permissions';
import { revoquerQgPourPorte } from './qg';

// ---------------------------------------------------------------------------
// Campagnes de conquête de territoire.
//
// L'objectif n'est jamais saisi par le manager : l'inventaire automatique
// compte les MAISONS INDIVIDUELLES de la zone à partir de la BD TOPO IGN.
// Les immeubles collectifs (plusieurs logements) sont exclus. La progression
// est maisons uniques sonnées / maisons inventoriées.
// ---------------------------------------------------------------------------

type LonLat = [number, number];
type ZoneGeometry = { type: 'Polygon'; coordinates: number[][][] };

function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const xi = Number(ring[i][0]);
		const yi = Number(ring[i][1]);
		const xj = Number(ring[j][0]);
		const yj = Number(ring[j][1]);
		const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
		if (intersect) inside = !inside;
	}
	return inside;
}

function centroidOfGeometry(geometry: any): LonLat | null {
	if (!geometry || !Array.isArray(geometry.coordinates)) return null;
	let rings: number[][][] = [];
	if (geometry.type === 'Polygon') {
		rings = [geometry.coordinates[0]];
	} else if (geometry.type === 'MultiPolygon') {
		for (const polygon of geometry.coordinates) {
			if (Array.isArray(polygon?.[0])) rings.push(polygon[0]);
		}
	} else if (Array.isArray(geometry.coordinates[0]?.[0])) {
		rings = geometry.coordinates as number[][][];
	}
	if (!rings.length) return null;
	let best = rings[0];
	let bestArea = 0;
	for (const ring of rings) {
		let area = 0;
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			area += Number(ring[j][0]) * Number(ring[i][1]) - Number(ring[i][0]) * Number(ring[j][1]);
		}
		area = Math.abs(area) / 2;
		if (area > bestArea) {
			bestArea = area;
			best = ring;
		}
	}
	let sx = 0;
	let sy = 0;
	let n = 0;
	for (const point of best) {
		sx += Number(point[0]);
		sy += Number(point[1]);
		n++;
	}
	if (!n) return null;
	return [sx / n, sy / n];
}

export type MaisonInventoriee = {
	houseKey: string;
	label: string;
	latitude: number;
	longitude: number;
	postalCode: string;
	city: string;
};

function estMaisonIndividuelle(props: Record<string, unknown>): boolean {
	const usage1 = String(props.usage_1 ?? '').toLowerCase();
	const nature = String(props.nature ?? '').toLowerCase();
	const usage2 = String(props.usage_2 ?? '').toLowerCase();
	const etat = String(props.etat_de_l_objet ?? '').toLowerCase();
	if (etat && !etat.includes('en service')) return false;
	if (!usage1.includes('résidentiel') && !usage1.includes('residentiel')) return false;
	if (nature.includes('collectif')) return false;
	if (props.construction_legere === true) return false;
	const nb = props.nombre_de_logements;
	const logements = typeof nb === 'number' ? nb : Number(nb);
	if (Number.isFinite(logements) && logements > 1) return false;
	// Une annexe sans logement n'est pas une maison sonnable.
	if (usage2.includes('annexe') && !(Number.isFinite(logements) && logements === 1)) return false;
	return true;
}

/**
 * Inventaire automatique d'une zone : interroge la BD TOPO IGN (WFS public),
 * filtre les maisons individuelles résidentielles et ne garde que les
 * bâtiments dont le centre est dans le polygone.
 */
export const inventaire = action({
	args: { geometry: v.any() },
	handler: async (_ctx, args): Promise<{ houses: MaisonInventoriee[] }> => {
		const geometry = args.geometry as ZoneGeometry;
		const ring = geometry?.coordinates?.[0];
		if (!Array.isArray(ring) || ring.length < 4) {
			throw new Error('Tracé de zone invalide.');
		}
		let minLon = Infinity;
		let maxLon = -Infinity;
		let minLat = Infinity;
		let maxLat = -Infinity;
		for (const point of ring) {
			const lon = Number(point[0]);
			const lat = Number(point[1]);
			minLon = Math.min(minLon, lon);
			maxLon = Math.max(maxLon, lon);
			minLat = Math.min(minLat, lat);
			maxLat = Math.max(maxLat, lat);
		}
		if (![minLon, maxLon, minLat, maxLat].every(Number.isFinite)) {
			throw new Error('Coordonnées de zone invalides.');
		}
		const bbox = `${minLon},${minLat},${maxLon},${maxLat},EPSG:4326`;
		const base = 'https://data.geopf.fr/wfs/ows';
		const houses: MaisonInventoriee[] = [];
		const seen = new Set<string>();
		const pageSize = 2000;
		let start = 0;
		for (let page = 0; page < 12; page++) {
			const params = new URLSearchParams({
				SERVICE: 'WFS',
				VERSION: '2.0.0',
				REQUEST: 'GetFeature',
				TYPENAMES: 'BDTOPO_V3:batiment',
				COUNT: String(pageSize),
				STARTINDEX: String(start),
				SRSNAME: 'EPSG:4326',
				BBOX: bbox,
				OUTPUTFORMAT: 'application/json'
			});
			const response = await fetch(`${base}?${params.toString()}`, {
				headers: { 'User-Agent': 'Hunter/1.0 (inventaire campagnes)' }
			});
			if (!response.ok) {
				throw new Error(`Inventaire IGN indisponible (${response.status}).`);
			}
			const data = (await response.json()) as {
				features?: Array<{ geometry?: any; properties?: Record<string, unknown> }>;
				numberMatched?: number;
				totalFeatures?: number;
			};
			const features = data.features ?? [];
			for (const feature of features) {
				const props = feature.properties ?? {};
				const key = String(props.cleabs ?? '');
				if (!key || seen.has(key)) continue;
				if (!estMaisonIndividuelle(props)) continue;
				const center = centroidOfGeometry(feature.geometry);
				if (!center) continue;
				if (!pointInRing(center[0], center[1], ring)) continue;
				seen.add(key);
				houses.push({
					houseKey: key,
					label: '',
					latitude: center[1],
					longitude: center[0],
					postalCode: '',
					city: ''
				});
			}
			start += features.length;
			const matched = Number(data.numberMatched ?? data.totalFeatures ?? start);
			if (features.length < pageSize || start >= matched) break;
		}
		// Ordre stable nord → sud puis ouest → est, libellés lisibles.
		houses.sort((a, b) => b.latitude - a.latitude || a.longitude - b.longitude);
		houses.forEach((house, index) => {
			house.label = `Maison ${index + 1}`;
		});
		return { houses };
	}
});

const ROLES_GESTION = new Set([
	'administrateur',
	'directeur de zone',
	"directeur d'agence",
	'animateur de zone',
	'manager'
]);

/** Enregistre une campagne avec l'inventaire calculé automatiquement. */
export const enregistrer = mutation({
	args: {
		name: v.string(),
		zoneExternalId: v.string(),
		geometry: v.any(),
		consigne: v.string(),
		houses: v.array(
			v.object({
				houseKey: v.string(),
				label: v.string(),
				latitude: v.number(),
				longitude: v.number(),
				postalCode: v.optional(v.string()),
				city: v.optional(v.string())
			})
		)
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const role = String((user as any).role ?? '').toLowerCase();
		if (!ROLES_GESTION.has(role) && !(user as any).isAdmin) {
			throw new Error('Seuls les responsables peuvent créer une campagne.');
		}
		if (!args.name.trim()) throw new Error('Donne un nom à la campagne.');
		if (!args.houses.length) {
			throw new Error('Aucune maison individuelle détectée dans cette zone.');
		}
		const now = Date.now();
		const id = crypto.randomUUID();
		const agencyId = (user as any).agencyId as any;
		// Une seule campagne active (ou en cours de cycle) par zone.
		const campagnesAgence: any[] = agencyId
			? await ctx.db
					.query('campagnes')
					.withIndex('by_agency', (q: any) => q.eq('agencyId', agencyId))
					.collect()
			: await ctx.db.query('campagnes').collect();
		const existante = campagnesAgence.find(
			(c: any) =>
				String(c.zoneExternalId) === String(args.zoneExternalId) && c.status !== 'archived'
		);
		if (existante) {
			throw new Error(
				'Cette zone a déjà une campagne. Supprime-la ou attends qu’elle soit refaisable.'
			);
		}
		await ctx.db.insert('campagnes', {
			id,
			name: args.name.trim().slice(0, 90),
			zoneExternalId: args.zoneExternalId,
			geometry: args.geometry,
			consigne: args.consigne.trim().slice(0, 600),
			agencyId,
			createdBy: user._id,
			totalHouses: args.houses.length,
			inventoryStatus: 'ready',
			inventoryVersion: 1,
			status: 'active',
			createdAt: now,
			updatedAt: now
		});
		let batch = 0;
		for (const house of args.houses) {
			await ctx.db.insert('campagneMaisons', {
				campaignId: id,
				houseKey: house.houseKey,
				label: house.label || 'Maison',
				latitude: house.latitude,
				longitude: house.longitude,
				postalCode: house.postalCode ?? '',
				city: house.city ?? '',
				createdAt: now
			});
			batch++;
		}
		return { id, totalHouses: args.houses.length };
	}
});

/**
 * Modifie une campagne : uniquement son nom et sa consigne. Le périmètre n'est
 * plus élargissable depuis une campagne : la zone est la source de vérité et
 * une nouvelle zone se recrée librement.
 */
export const modifier = mutation({
	args: {
		campaignId: v.string(),
		name: v.string(),
		consigne: v.string()
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const role = String((user as any).role ?? '').toLowerCase();
		if (!ROLES_GESTION.has(role) && !(user as any).isAdmin) {
			throw new Error('Seuls les responsables peuvent modifier une campagne.');
		}
		if (!args.name.trim()) throw new Error('Donne un nom à la campagne.');
		const campaign = (await ctx.db
			.query('campagnes')
			.withIndex('by_doc_id', (q) => q.eq('id', args.campaignId))
			.first()) as any;
		if (!campaign) throw new Error('Campagne introuvable.');
		if (
			campaign.agencyId &&
			(user as any).agencyId &&
			String(campaign.agencyId) !== String((user as any).agencyId)
		) {
			throw new Error('Non autorisé pour cette agence.');
		}
		await ctx.db.patch(campaign._id, {
			name: args.name.trim().slice(0, 90),
			consigne: args.consigne.trim().slice(0, 600),
			updatedAt: Date.now()
		});
		return { id: campaign.id, totalHouses: campaign.totalHouses ?? 0 };
	}
});

/**
 * Supprime définitivement une campagne : la campagne elle-même, son inventaire
 * de maisons et son journal de sonnages (marqués supprimés pour que le mobile
 * les retire à la synchronisation). Les portes et visites réelles déjà posées
 * sur le terrain restent intactes.
 */
export const supprimer = mutation({
	args: { campaignId: v.string() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const role = String((user as any).role ?? '').toLowerCase();
		if (!ROLES_GESTION.has(role) && !(user as any).isAdmin) {
			throw new Error('Seuls les responsables peuvent supprimer une campagne.');
		}
		const campaign = (await ctx.db
			.query('campagnes')
			.withIndex('by_doc_id', (q) => q.eq('id', args.campaignId))
			.first()) as any;
		if (!campaign) throw new Error('Campagne introuvable.');
		if (
			campaign.agencyId &&
			(user as any).agencyId &&
			String(campaign.agencyId) !== String((user as any).agencyId)
		) {
			throw new Error('Non autorisé pour cette agence.');
		}
		const now = Date.now();
		const maisons = (await ctx.db
			.query('campagneMaisons')
			.withIndex('by_campaign', (q) => q.eq('campaignId', campaign.id))
			.collect()) as any[];
		const rings = (await ctx.db
			.query('campagneSonnages')
			.withIndex('by_campaign', (q) => q.eq('campaignId', campaign.id))
			.collect()) as any[];
		let deletedHouses = 0;
		for (const house of maisons) {
			await ctx.db.delete(house._id);
			deletedHouses++;
		}
		let deletedRings = 0;
		for (const ring of rings) {
			if (ring.deletedAt) continue;
			await ctx.db.patch(ring._id, { deletedAt: now, updatedAt: now });
			deletedRings++;
		}
		await ctx.db.delete(campaign._id);
		// Le territoire (zone) est supprimé avec sa campagne : un seul bouton,
		// une seule action pour toute la fiche de conquête.
		let deletedZone = false;
		if (campaign.zoneExternalId) {
			const zone = (await ctx.db
				.query('zones')
				.withIndex('by_externalId', (q) => q.eq('externalId', String(campaign.zoneExternalId)))
				.first()) as any;
			if (
				zone &&
				(!zone.agencyId ||
					!campaign.agencyId ||
					String(zone.agencyId) === String(campaign.agencyId))
			) {
				await ctx.db.delete(zone._id);
				deletedZone = true;
			}
		}
		return { id: campaign.id, deletedHouses, deletedRings, deletedZone };
	}
});

/** Rayon de rattachement d'une porte BeastDoor à une maison inventoriée. */
const RAYON_SONNAGE_METRES = 25;

/** Statuts qui comptent comme une maison explorée dans la conquête. */
const STATUTS_EXPLORATION = new Set<string>([
	'explore',
	'refus',
	'question_posee',
	'refus_question',
	'question',
	'rdv',
	'contact'
]);
// Un territoire conquis redevient « refaisable » un an après sa conquête.
const ANNEE_MS = 365 * 24 * 60 * 60 * 1000;
// Statuts remis à zéro quand on relance une campagne : les portes simplement
// sonnées ou explorées redeviennent « maison à sonner ». Les portes traitées,
// questionnées, RDV, contacts et ventes sont conservées.
const STATUTS_REINITIALISES = new Set<string>(['porte_sonnee', 'explore']);

/**
 * Portes actives réellement posées sur les maisons d'une campagne : pour
 * chaque maison, la porte la plus récemment mise à jour dans le rayon de
 * rattachement. Une porte ne marque que la maison la plus proche.
 *
 * C'est la seule source de vérité du statut « maison sonnée » : les lignes
 * `campagneSonnages` restent un journal de synchronisation, mais un sonnage
 * orphelin (sans porte active) ne compte ni ne s'affiche plus.
 */
// Taille de maille (~55 m en latitude, ~37 m en longitude à la latitude de la
// France). Avec un rayon de rattachement de 25 m, seules les 9 mailles voisines
// peuvent contenir une maison proche : on évite de parcourir tout l'inventaire
// pour chaque porte (370 maisons × 1 000 portes dépassait le 1 s de Convex).
const MAILLE_GRILLE_DEGRES = 0.0005;

function cleMaille(lat: number, lon: number): string {
	return `${Math.floor(lat / MAILLE_GRILLE_DEGRES)}:${Math.floor(lon / MAILLE_GRILLE_DEGRES)}`;
}

/**
 * Portes actives réellement posées sur les maisons d'une campagne : pour
 * chaque maison, la porte la plus récemment mise à jour dans le rayon de
 * rattachement. Une porte ne marque que la maison la plus proche.
 *
 * Les portes sont lues une seule fois par agence dans `list`, puis passées ici :
 * la recherche utilise une grille spatiale pour rester sous la seconde.
 */
function portesSurMaisonsCampagne(portes: any[], houses: any[]): Map<string, any> {
	const grille = new Map<string, any[]>();
	for (const house of houses) {
		const lat = Number(house.latitude);
		const lon = Number(house.longitude);
		if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
		const key = cleMaille(lat, lon);
		const cell = grille.get(key);
		if (cell) cell.push(house);
		else grille.set(key, [house]);
	}
	const parMaison = new Map<string, any>();
	for (const porte of portes) {
		if (porte.deletedAt) continue;
		if (porte.latitude == null || porte.longitude == null) continue;
		const lat = Number(porte.latitude);
		const lon = Number(porte.longitude);
		if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
		const iLat = Math.floor(lat / MAILLE_GRILLE_DEGRES);
		const iLon = Math.floor(lon / MAILLE_GRILLE_DEGRES);
		let maisonProche: any = null;
		let distanceMin = Infinity;
		for (let dLat = -1; dLat <= 1; dLat++) {
			for (let dLon = -1; dLon <= 1; dLon++) {
				const cell = grille.get(`${iLat + dLat}:${iLon + dLon}`);
				if (!cell) continue;
				for (const house of cell) {
					const d = distanceMetres(lat, lon, Number(house.latitude), Number(house.longitude));
					if (d <= RAYON_SONNAGE_METRES && d < distanceMin) {
						maisonProche = house;
						distanceMin = d;
					}
				}
			}
		}
		if (!maisonProche) continue;
		const actuelle = parMaison.get(maisonProche.houseKey);
		if (!actuelle || Number(porte.updatedAt ?? 0) >= Number(actuelle.updatedAt ?? 0)) {
			parMaison.set(maisonProche.houseKey, porte);
		}
	}
	return parMaison;
}

async function progressionCampagne(ctx: any, campaign: any, portes: any[]) {
	const houses = (await ctx.db
		.query('campagneMaisons')
		.withIndex('by_campaign', (q: any) => q.eq('campaignId', campaign.id))
		.collect()) as any[];
	const portesParMaison = portesSurMaisonsCampagne(portes, houses);
	const byUser = new Map<string, Set<string>>();
	const libelles = new Map<string, string>();
	for (const h of houses) libelles.set(String(h.houseKey), String(h.label ?? ''));
	let lastRing: any = null;
	let lastPorteAt = -1;
	let exploredCount = 0;
	for (const [houseKey, porte] of portesParMaison) {
		const userId = String(porte.userId ?? '');
		const set = byUser.get(userId) ?? new Set<string>();
		set.add(houseKey);
		byUser.set(userId, set);
		if (STATUTS_EXPLORATION.has(String(porte.status ?? ''))) exploredCount++;
		const porteAt = Number(porte.createdAt ?? porte.updatedAt ?? 0);
		if (!lastRing || porteAt > lastPorteAt) {
			lastPorteAt = porteAt;
			lastRing = {
				houseKey,
				houseLabel: libelles.get(houseKey) ?? '',
				rungAt: porteAt,
				outcome: porte.status ?? 'porte_sonnee',
				userId
			};
		}
	}
	const total = campaign.totalHouses ?? 0;
	const rungCount = portesParMaison.size;
	// Pourcentage d'exploration : portes actives dont le statut est Exploré,
	// Traité, Question posée, RDV ou Contact, rapportées aux maisons inventoriées.
	const percent = total > 0 ? Math.min(100, Math.round((exploredCount / total) * 1000) / 10) : 0;
	return {
		rungCount,
		exploredCount,
		remaining: Math.max(0, total - exploredCount),
		percent,
		lastRing,
		byUser: [...byUser.entries()].map(([userId, keys]) => ({
			userId,
			rungCount: keys.size
		}))
	};
}

/**
 * Passe en « Territoire acquis » toute campagne active dont toutes les maisons
 * sont explorées. Appelée après les mises à jour de portes venues du terrain.
 */
export async function verifierCampagnesConquises(
	ctx: any,
	agencyId: any,
	maintenant = Date.now()
): Promise<number> {
	if (!agencyId) return 0;
	const campagnes: any[] = (await ctx.db
		.query('campagnes')
		.withIndex('by_agency', (q: any) => q.eq('agencyId', agencyId))
		.collect()) as any[];
	const actives = campagnes.filter((c) => c.status === 'active');
	if (!actives.length) return 0;
	const portes: any[] = await ctx.db
		.query('portesBeastdoor')
		.withIndex('by_agency', (q: any) => q.eq('agencyId', agencyId))
		.collect();
	let conquises = 0;
	for (const campaign of actives) {
		const houses: any[] = await ctx.db
			.query('campagneMaisons')
			.withIndex('by_campaign', (q: any) => q.eq('campaignId', campaign.id))
			.collect();
		const total = Number(campaign.totalHouses ?? houses.length ?? 0);
		if (total <= 0) continue;
		const portesParMaison = portesSurMaisonsCampagne(portes, houses);
		let exploredCount = 0;
		for (const porte of portesParMaison.values()) {
			if (STATUTS_EXPLORATION.has(String(porte.status ?? ''))) exploredCount++;
		}
		if (exploredCount >= total) {
			await ctx.db.patch(campaign._id, {
				status: 'conquered',
				conqueredAt: maintenant,
				updatedAt: maintenant
			});
			conquises++;
		}
	}
	return conquises;
}

/** Vérifie toutes les agences : utilisée après déploiement pour rattraper les
 * campagnes déjà totalement explorées avant l'ajout du passage automatique. */
export const verifierConquetes = internalMutation({
	args: {},
	handler: async (ctx) => {
		const campagnes: any[] = await ctx.db.query('campagnes').collect();
		const agences = new Set<string>();
		for (const c of campagnes) {
			if (c.status === 'active' && c.agencyId) agences.add(String(c.agencyId));
		}
		let conquises = 0;
		for (const agence of agences) conquises += await verifierCampagnesConquises(ctx, agence);
		return { agences: agences.size, conquises };
	}
});

/** Campagnes visibles : toutes celles de l'agence pour un responsable, les
 * siennes pour un commercial. Chaque ligne porte sa progression calculée. */
export const list = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const role = String((user as any).role ?? '').toLowerCase();
		const manager = ROLES_GESTION.has(role) || (user as any).isAdmin;
		const all = (await ctx.db.query('campagnes').collect()) as any[];
		const zones = (await ctx.db.query('zones').collect()) as any[];
		const activeZoneIds = new Set(zones.map((z) => String(z.externalId ?? '')));
		// Campagnes d'équipe : tous les membres de l'agence voient et utilisent
		// les mêmes campagnes, quel que soit le commercial qui les a créées.
		const agenceUtilisateur = (user as any).agencyId;
		const visible = all
			.filter((c) => {
				if (c.status === 'archived') return false;
				// Une campagne n'est active que si sa zone existe encore.
				if (!activeZoneIds.has(String(c.zoneExternalId ?? ''))) return false;
				if (agenceUtilisateur) {
					return !c.agencyId || String(c.agencyId) === String(agenceUtilisateur);
				}
				// Compte sans agence (administrateur multi-agences) : voit tout.
				return manager || String(c.createdBy) === String(user._id);
			})
			.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
		// Une seule lecture des portes par agence, partagée par toutes les campagnes.
		const portesParAgence = new Map<string, any[]>();
		const chargerPortes = async (agencyId: any): Promise<any[]> => {
			const key = String(agencyId ?? '');
			const cached = portesParAgence.get(key);
			if (cached) return cached;
			const docs: any[] = agencyId
				? await ctx.db
						.query('portesBeastdoor')
						.withIndex('by_agency', (q: any) => q.eq('agencyId', agencyId))
						.collect()
				: await ctx.db.query('portesBeastdoor').collect();
			portesParAgence.set(key, docs);
			return docs;
		};
		const out = [];
		const maintenant = Date.now();
		for (const campaign of visible) {
			const portes = await chargerPortes(campaign.agencyId);
			const progress = await progressionCampagne(ctx, campaign, portes);
			// Statut effectif : un territoire conquis depuis un an redevient
			// « refaisable » sans attendre une mutation de fond.
			let statutEffectif = campaign.status;
			const conquiseAt = Number(campaign.conqueredAt ?? 0);
			if (campaign.status === 'conquered' && conquiseAt > 0) {
				if (maintenant - conquiseAt >= ANNEE_MS) statutEffectif = 'a_refaire';
			}
			out.push({
				...campaign,
				...progress,
				status: statutEffectif,
				conqueredAt: conquiseAt || undefined,
				refaisableAt: conquiseAt ? conquiseAt + ANNEE_MS : undefined
			});
		}
		return out;
	}
});

/** Maisons d'une campagne pour dessiner la carte de conquête. */
export const maisons = query({
	args: { campaignId: v.string() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const campaign = (await ctx.db
			.query('campagnes')
			.withIndex('by_doc_id', (q) => q.eq('id', args.campaignId))
			.first()) as any;
		if (!campaign) return [];
		const role = String((user as any).role ?? '').toLowerCase();
		const manager = ROLES_GESTION.has(role) || (user as any).isAdmin;
		const agenceUtilisateur = (user as any).agencyId;
		if (
			agenceUtilisateur &&
			campaign.agencyId &&
			String(campaign.agencyId) !== String(agenceUtilisateur)
		) {
			return [];
		}
		if (!agenceUtilisateur && !manager && String(campaign.createdBy) !== String(user._id))
			return [];
		const houses = (await ctx.db
			.query('campagneMaisons')
			.withIndex('by_campaign', (q) => q.eq('campaignId', args.campaignId))
			.collect()) as any[];
		// Seule une porte réelle posée sur la maison affiche son badge (couleur
		// et icône de son statut actuel). Un sonnage sans porte n'apparaît pas.
		const portes: any[] = campaign.agencyId
			? await ctx.db
					.query('portesBeastdoor')
					.withIndex('by_agency', (q) => q.eq('agencyId', campaign.agencyId))
					.collect()
			: await ctx.db.query('portesBeastdoor').collect();
		const portesParMaison = portesSurMaisonsCampagne(portes, houses);
		return houses.map((h) => {
			const porte = portesParMaison.get(h.houseKey);
			return {
				houseKey: h.houseKey,
				label: h.label,
				latitude: h.latitude,
				longitude: h.longitude,
				postalCode: h.postalCode ?? '',
				city: h.city ?? '',
				rung: Boolean(porte),
				outcome: porte?.status ?? null,
				rungAt: porte?.createdAt ?? null
			};
		});
	}
});

/** Toutes les maisons de toutes les campagnes visibles, avec leur badge réel.
 * Utilisée par la carte Territoire pour afficher directement les points de
 * toutes les campagnes de l'équipe sans attendre un clic sur une zone. */
export const pointsCarte = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const role = String((user as any).role ?? '').toLowerCase();
		const manager = ROLES_GESTION.has(role) || (user as any).isAdmin;
		const agenceUtilisateur = (user as any).agencyId;
		const toutes = (await ctx.db.query('campagnes').collect()) as any[];
		const zones = (await ctx.db.query('zones').collect()) as any[];
		const zonesActives = new Set(zones.map((z) => String(z.externalId ?? '')));
		const visibles = toutes.filter((c) => {
			if ((c.status ?? 'active') === 'archived') return false;
			if (!zonesActives.has(String(c.zoneExternalId ?? ''))) return false;
			if (agenceUtilisateur) {
				return !c.agencyId || String(c.agencyId) === String(agenceUtilisateur);
			}
			return manager || String(c.createdBy) === String(user._id);
		});
		if (!visibles.length) return [];
		const portesParAgence = new Map<string, any[]>();
		const chargerPortes = async (agencyId: any): Promise<any[]> => {
			const key = String(agencyId ?? '');
			const cached = portesParAgence.get(key);
			if (cached) return cached;
			const docs: any[] = agencyId
				? await ctx.db
						.query('portesBeastdoor')
						.withIndex('by_agency', (q: any) => q.eq('agencyId', agencyId))
						.collect()
				: await ctx.db.query('portesBeastdoor').collect();
			portesParAgence.set(key, docs);
			return docs;
		};
		const out: any[] = [];
		for (const campaign of visibles) {
			const houses = (await ctx.db
				.query('campagneMaisons')
				.withIndex('by_campaign', (q) => q.eq('campaignId', campaign.id))
				.collect()) as any[];
			const portes = await chargerPortes(campaign.agencyId);
			const portesParMaison = portesSurMaisonsCampagne(portes, houses);
			for (const h of houses) {
				const porte = portesParMaison.get(h.houseKey);
				out.push({
					campaignId: campaign.id,
					zoneExternalId: campaign.zoneExternalId ?? '',
					houseKey: h.houseKey,
					label: h.label,
					latitude: h.latitude,
					longitude: h.longitude,
					rung: Boolean(porte),
					outcome: porte?.status ?? null,
					rungAt: porte?.createdAt ?? null
				});
			}
		}
		return out;
	}
});

/**
 * Nettoyage unique des sonnages de campagne orphelins : un sonnage dont la
 * porte BeastDoor a été supprimée (ou n'existe plus) ne doit plus compter.
 * Les sonnages manuels sans porte d'origine sont conservés.
 */
export const reconcilierSonnagesOrphelins = internalMutation({
	args: {},
	handler: async (ctx) => {
		const rings = (await ctx.db.query('campagneSonnages').collect()) as any[];
		const portes = (await ctx.db.query('portesBeastdoor').collect()) as any[];
		const now = Date.now();
		let supprimes = 0;
		for (const ring of rings) {
			if (ring.deletedAt) continue;
			let orphelin = false;
			if (ring.addressId) {
				const porte = portes.find((p) => p.id === ring.addressId);
				orphelin = !porte || Boolean(porte.deletedAt);
			} else {
				// Ancien format sans addressId : on cherche la porte du même
				// utilisateur, à moins de 25 m de la maison et créée au même moment.
				const house = (await ctx.db
					.query('campagneMaisons')
					.withIndex('by_campaign_key', (q) =>
						q.eq('campaignId', ring.campaignId).eq('houseKey', ring.houseKey)
					)
					.first()) as any;
				if (house) {
					const ringAt = Number(ring.rungAt ?? ring.createdAt ?? 0);
					const portesCorrespondantes = portes.filter(
						(p) =>
							String(p.userId) === String(ring.userId) &&
							p.latitude != null &&
							p.longitude != null &&
							Math.abs(Number(p.createdAt ?? 0) - ringAt) <= 5 * 60 * 1000 &&
							distanceMetres(
								Number(p.latitude),
								Number(p.longitude),
								Number(house.latitude),
								Number(house.longitude)
							) <= 25
					);
					const porteActive = portesCorrespondantes.some((p) => !p.deletedAt);
					const porteSupprimee = portesCorrespondantes.some((p) => Boolean(p.deletedAt));
					// Un sonnage manuel (« Sonner la prochaine maison ») n'a aucune
					// porte correspondante : on le conserve. Seul un sonnage dont la
					// porte a bien été supprimée est orphelin.
					orphelin = !porteActive && porteSupprimee;
				}
			}
			if (!orphelin) continue;
			await ctx.db.patch(ring._id, { deletedAt: now, updatedAt: now });
			supprimes++;
		}
		return { supprimes };
	}
});

/**
 * Relance une campagne conquise depuis au moins un an : les portes encore au
 * stade « Porte sonnée » ou « Exploré » sont supprimées (ainsi que leurs
 * visites et sonnages), tandis que les portes déjà traitées, questions, RDV,
 * contacts et ventes restent intactes. La campagne redevient active.
 */
export const reactiver = mutation({
	args: { campaignId: v.string() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const role = String((user as any).role ?? '').toLowerCase();
		if (!ROLES_GESTION.has(role) && !(user as any).isAdmin) {
			throw new Error('Seuls les responsables peuvent relancer une campagne.');
		}
		const campaign = (await ctx.db
			.query('campagnes')
			.withIndex('by_doc_id', (q) => q.eq('id', args.campaignId))
			.first()) as any;
		if (!campaign) throw new Error('Campagne introuvable.');
		if (
			campaign.agencyId &&
			(user as any).agencyId &&
			String(campaign.agencyId) !== String((user as any).agencyId)
		) {
			throw new Error('Non autorisé pour cette agence.');
		}
		const maintenant = Date.now();
		if (campaign.status !== 'conquered') {
			throw new Error('Cette campagne est déjà active ou supprimée.');
		}
		const conquiseAt = Number(campaign.conqueredAt ?? 0);
		if (!conquiseAt || maintenant - conquiseAt < ANNEE_MS) {
			const restant = Math.max(0, conquiseAt + ANNEE_MS - maintenant);
			const jours = Math.ceil(restant / (24 * 60 * 60 * 1000));
			throw new Error(
				`Ce territoire n’est refaisable qu’au bout d’un an. Encore ${jours} jour${jours > 1 ? 's' : ''}.`
			);
		}
		const houses: any[] = await ctx.db
			.query('campagneMaisons')
			.withIndex('by_campaign', (q) => q.eq('campaignId', campaign.id))
			.collect();
		const portes: any[] = await ctx.db
			.query('portesBeastdoor')
			.withIndex('by_agency', (q) => q.eq('agencyId', campaign.agencyId))
			.collect();
		const portesParMaison = portesSurMaisonsCampagne(portes, houses);
		let portesSupprimees = 0;
		let visitesSupprimees = 0;
		let sonnagesSupprimes = 0;
		for (const porte of portesParMaison.values()) {
			if (!STATUTS_REINITIALISES.has(String(porte.status ?? ''))) continue;
			await ctx.db.patch(porte._id, { deletedAt: maintenant, updatedAt: maintenant });
			// QG : les gains de cette porte sont annulés lors de la remise en actif.
			try {
				await revoquerQgPourPorte(ctx, {
					doorId: String(porte.id),
					label: 'Campagne relancée : gains de porte annulés'
				});
			} catch {
				// ignoré
			}
			portesSupprimees++;
			const visites: any[] = await ctx.db
				.query('visitesBeastdoor')
				.withIndex('by_address_status', (q: any) => q.eq('addressId', porte.id))
				.collect();
			for (const visite of visites) {
				if (visite.deletedAt) continue;
				await ctx.db.patch(visite._id, { deletedAt: maintenant, updatedAt: maintenant });
				visitesSupprimees++;
			}
			const sonnagesPorte: any[] = await ctx.db
				.query('campagneSonnages')
				.withIndex('by_address', (q: any) => q.eq('addressId', porte.id))
				.collect();
			for (const sonnage of sonnagesPorte) {
				if (sonnage.deletedAt) continue;
				await ctx.db.patch(sonnage._id, { deletedAt: maintenant, updatedAt: maintenant });
				sonnagesSupprimes++;
			}
		}
		// Les sonnages de maisons devenues vierges (sans porte active) sont aussi
		// retirés pour que le mobile reparte d’une base propre.
		const portesRestantes = await ctx.db
			.query('portesBeastdoor')
			.withIndex('by_agency', (q: any) => q.eq('agencyId', campaign.agencyId))
			.collect();
		const restantesParMaison = portesSurMaisonsCampagne(portesRestantes, houses);
		const rings: any[] = await ctx.db
			.query('campagneSonnages')
			.withIndex('by_campaign', (q: any) => q.eq('campaignId', campaign.id))
			.collect();
		for (const ring of rings) {
			if (ring.deletedAt || restantesParMaison.has(String(ring.houseKey))) continue;
			await ctx.db.patch(ring._id, { deletedAt: maintenant, updatedAt: maintenant });
			sonnagesSupprimes++;
		}
		await ctx.db.patch(campaign._id, {
			status: 'active',
			conqueredAt: undefined,
			updatedAt: maintenant
		});
		return { campaignId: campaign.id, portesSupprimees, visitesSupprimees, sonnagesSupprimes };
	}
});

/** Distance en mètres entre deux points WGS84. */
function distanceMetres(latA: number, lonA: number, latB: number, lonB: number): number {
	const r = 6371000;
	const dLat = ((latB - latA) * Math.PI) / 180;
	const dLon = ((lonB - lonA) * Math.PI) / 180;
	const a =
		Math.sin(dLat / 2) ** 2 +
		Math.cos((latA * Math.PI) / 180) * Math.cos((latB * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
	return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)));
}
