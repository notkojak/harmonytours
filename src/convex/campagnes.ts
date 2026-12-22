import { action, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { getCurrentUser } from './permissions';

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
		assignedUserId: v.id('users'),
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
		await ctx.db.insert('campagnes', {
			id,
			name: args.name.trim().slice(0, 90),
			zoneExternalId: args.zoneExternalId,
			geometry: args.geometry,
			consigne: args.consigne.trim().slice(0, 600),
			agencyId,
			assignedUserId: args.assignedUserId,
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
			if (batch % 200 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
		}
		return { id, totalHouses: args.houses.length };
	}
});

async function progressionCampagne(ctx: any, campaign: any) {
	const rings = (await ctx.db
		.query('campagneSonnages')
		.withIndex('by_campaign', (q: any) => q.eq('campaignId', campaign.id))
		.collect()) as any[];
	const rungKeys = new Set<string>();
	const byUser = new Map<string, Set<string>>();
	let lastRing: any = null;
	for (const ring of rings) {
		if (ring.deletedAt) continue;
		rungKeys.add(ring.houseKey);
		const set = byUser.get(String(ring.userId)) ?? new Set<string>();
		set.add(ring.houseKey);
		byUser.set(String(ring.userId), set);
		if (!lastRing || ring.rungAt > lastRing.rungAt) lastRing = ring;
	}
	const total = campaign.totalHouses ?? 0;
	const rungCount = rungKeys.size;
	const percent = total > 0 ? Math.min(100, Math.round((rungCount / total) * 1000) / 10) : 0;
	let lastHouseLabel = '';
	if (lastRing) {
		const house = await ctx.db
			.query('campagneMaisons')
			.withIndex('by_campaign_key', (q: any) =>
				q.eq('campaignId', campaign.id).eq('houseKey', lastRing.houseKey)
			)
			.first();
		lastHouseLabel = house?.label ?? '';
	}
	return {
		rungCount,
		remaining: Math.max(0, total - rungCount),
		percent,
		lastRing: lastRing
			? {
					houseKey: lastRing.houseKey,
					houseLabel: lastHouseLabel,
					rungAt: lastRing.rungAt,
					outcome: lastRing.outcome ?? 'porte_sonnee',
					userId: String(lastRing.userId)
				}
			: null,
		byUser: [...byUser.entries()].map(([userId, keys]) => ({
			userId,
			rungCount: keys.size
		}))
	};
}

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
		const visible = all
			.filter((c) => {
				if (c.status === 'archived') return false;
				// Une campagne n'est active que si sa zone existe encore.
				if (!activeZoneIds.has(String(c.zoneExternalId ?? ''))) return false;
				if (manager) {
					const agencyId = (user as any).agencyId;
					return !agencyId || !c.agencyId || String(c.agencyId) === String(agencyId);
				}
				return String(c.assignedUserId) === String(user._id);
			})
			.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
		const out = [];
		for (const campaign of visible) {
			const progress = await progressionCampagne(ctx, campaign);
			out.push({ ...campaign, ...progress });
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
		if (!manager && String(campaign.assignedUserId) !== String(user._id)) return [];
		const houses = (await ctx.db
			.query('campagneMaisons')
			.withIndex('by_campaign', (q) => q.eq('campaignId', args.campaignId))
			.collect()) as any[];
		const rings = (await ctx.db
			.query('campagneSonnages')
			.withIndex('by_campaign', (q) => q.eq('campaignId', args.campaignId))
			.collect()) as any[];
		const rungKeys = new Set(rings.filter((r) => !r.deletedAt).map((r) => r.houseKey));
		return houses.map((h) => ({
			houseKey: h.houseKey,
			label: h.label,
			latitude: h.latitude,
			longitude: h.longitude,
			postalCode: h.postalCode ?? '',
			city: h.city ?? '',
			rung: rungKeys.has(h.houseKey)
		}));
	}
});
