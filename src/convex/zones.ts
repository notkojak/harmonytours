import { internalMutation, mutation, query, type MutationCtx } from './_generated/server';
import { v } from 'convex/values';
import { canManageAgency, getCurrentUser } from './permissions';
import { visibleAgencyIds } from './access';
import type { Doc, Id } from './_generated/dataModel';

type ZoneCtx = MutationCtx;

async function canManageZoneInScope(
	ctx: ZoneCtx,
	user: Doc<'users'>,
	agencyId: Id<'agences'>
): Promise<boolean> {
	const agency = await ctx.db.get(agencyId);
	if (!agency || !canManageAgency(user, agency)) return false;
	const scope = await visibleAgencyIds(ctx, user);
	return scope === null || scope.has(agencyId);
}

function assertZoneFields(name: string, lastProspected?: string, color?: string) {
	if (!name.trim()) throw new Error('Donne un nom à ce secteur.');
	if (name.trim().length > 80) throw new Error('Le nom du secteur est trop long.');
	if (lastProspected !== undefined) {
		const parsed = new Date(`${lastProspected}T12:00:00`);
		if (
			!/^\d{4}-\d{2}-\d{2}$/.test(lastProspected) ||
			Number.isNaN(parsed.getTime()) ||
			parsed.toISOString().slice(0, 10) !== lastProspected
		) {
			throw new Error('Date de prospection invalide.');
		}
	}
	if (color !== undefined && !/^#[\da-fA-F]{6}$/.test(color)) {
		throw new Error('Couleur de secteur invalide.');
	}
}

function assertPolygon(geometry: unknown) {
	if (!geometry || typeof geometry !== 'object') throw new Error('Tracé de secteur invalide.');
	const polygon = geometry as { type?: unknown; coordinates?: unknown };
	if (
		polygon.type !== 'Polygon' ||
		!Array.isArray(polygon.coordinates) ||
		!polygon.coordinates.length
	) {
		throw new Error('Le secteur doit être un polygone.');
	}
	for (const ring of polygon.coordinates) {
		if (!Array.isArray(ring) || ring.length < 4) throw new Error('Tracé de secteur incomplet.');
		for (const point of ring) {
			if (
				!Array.isArray(point) ||
				point.length < 2 ||
				typeof point[0] !== 'number' ||
				typeof point[1] !== 'number' ||
				!Number.isFinite(point[0]) ||
				!Number.isFinite(point[1]) ||
				Math.abs(point[0]) > 180 ||
				Math.abs(point[1]) > 90
			) {
				throw new Error('Coordonnées de secteur invalides.');
			}
		}
	}
}

// Chaque secteur appartient à une agence et devient le territoire partagé de
// toute cette équipe. Les managers multi-agences gardent leur périmètre propre.
export const list = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const scope = await visibleAgencyIds(ctx, user);
		if (scope === null) {
			return await ctx.db.query('zones').withIndex('by_createdAt').order('asc').collect();
		}
		const rows = await Promise.all(
			[...scope].map((agencyId) =>
				ctx.db
					.query('zones')
					.withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
					.collect()
			)
		);
		return rows.flat().sort((a, b) => a.createdAt - b.createdAt);
	}
});

export const upsert = mutation({
	args: {
		id: v.string(),
		name: v.string(),
		lastProspected: v.optional(v.string()),
		createdAt: v.number(),
		geometry: v.any(),
		color: v.optional(v.string()),
		greenWhenOld: v.optional(v.boolean())
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		assertZoneFields(args.name, args.lastProspected, args.color);
		assertPolygon(args.geometry);
		if (!Number.isFinite(args.createdAt) || args.createdAt <= 0) {
			throw new Error('Date de création invalide.');
		}

		const existing = await ctx.db
			.query('zones')
			.withIndex('by_externalId', (q) => q.eq('externalId', args.id))
			.first();
		if (existing) {
			if (!existing.agencyId || !(await canManageZoneInScope(ctx, user, existing.agencyId))) {
				throw new Error('Non autorisé pour cette équipe.');
			}
			await ctx.db.patch(existing._id, {
				name: args.name.trim(),
				lastProspected: args.lastProspected,
				geometry: args.geometry,
				color: args.color,
				greenWhenOld: args.greenWhenOld,
				// Retire les anciennes affectations individuelles dès qu'un secteur
				// est repris dans le nouveau modèle partagé.
				commercialIds: undefined,
				commercialId: undefined
			});
			return;
		}

		const agencyId = user.agencyId;
		if (!agencyId || !(await canManageZoneInScope(ctx, user, agencyId))) {
			throw new Error('Ton compte doit être rattaché à une agence pour créer un secteur.');
		}
		await ctx.db.insert('zones', {
			externalId: args.id,
			name: args.name.trim(),
			lastProspected: args.lastProspected,
			createdAt: args.createdAt,
			color: args.color,
			greenWhenOld: args.greenWhenOld,
			agencyId,
			geometry: args.geometry
		});
	}
});

export const remove = mutation({
	args: { id: v.string() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const existing = await ctx.db
			.query('zones')
			.withIndex('by_externalId', (q) => q.eq('externalId', args.id))
			.first();
		if (!existing) return;
		if (!existing.agencyId || !(await canManageZoneInScope(ctx, user, existing.agencyId))) {
			throw new Error('Non autorisé pour cette équipe.');
		}
		// Une zone liée à une campagne ne peut pas être supprimée seule : cela
		// ferait disparaître la campagne et son avancement de l'interface.
		const campagnes = (await ctx.db.query('campagnes').collect()) as any[];
		const campagneLiee = campagnes.find(
			(c: any) =>
				String(c.zoneExternalId) === String(existing.externalId) && c.status !== 'archived'
		);
		if (campagneLiee) {
			throw new Error('Cette zone a une campagne : supprime d’abord la campagne.');
		}
		await ctx.db.delete(existing._id);
	}
});

// Reprend les anciennes zones nominatives comme secteurs partagés. Les anciens
// champs d'affectation restent dans le schéma le temps de ce nettoyage.
export const migrateLegacyZonesToTeam = internalMutation({
	args: {},
	handler: async (ctx) => {
		const zones = (await ctx.db.query('zones').collect()).sort(
			(a, b) =>
				String(a.agencyId ?? '').localeCompare(String(b.agencyId ?? '')) ||
				a.createdAt - b.createdAt
		);
		const counters = new Map<string, number>();
		let updated = 0;
		for (const zone of zones) {
			if (!zone.commercialId && !(zone.commercialIds?.length ?? 0)) continue;
			const assignedId = zone.commercialIds?.[0] ?? zone.commercialId;
			const assignedUser = assignedId ? await ctx.db.get(assignedId) : null;
			const agencyId = zone.agencyId ?? assignedUser?.agencyId;
			const key = String(agencyId ?? 'sans-agence');
			const number = (counters.get(key) ?? 0) + 1;
			counters.set(key, number);
			await ctx.db.patch(zone._id, {
				name: `Secteur partagé ${String(number).padStart(2, '0')}`,
				agencyId,
				commercialId: undefined,
				commercialIds: undefined
			});
			updated++;
		}
		return { updated };
	}
});
