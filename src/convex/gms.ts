import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { getCurrentUser } from './permissions';
import { visibleAgencyIds } from './access';
import type { Id } from './_generated/dataModel';

// Pins « GMS » posés sur la carte de prospection : un point (lat/lng) avec un
// intitulé, lié à l'agence du créateur. Même visibilité que les zones : chaque
// agence ne voit que ses pins (les managers multi-agences voient tout leur périmètre).

export const list = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const scope = await visibleAgencyIds(ctx, user);
		if (scope === null) {
			return await ctx.db.query('gms').withIndex('by_createdAt').order('asc').collect();
		}
		const pins = await Promise.all(
			[...scope].map((agencyId) =>
				ctx.db
					.query('gms')
					.withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
					.collect()
			)
		);
		return pins.flat().sort((a, b) => a.createdAt - b.createdAt);
	}
});

export const upsert = mutation({
	args: {
		id: v.string(),
		label: v.string(),
		latitude: v.number(),
		longitude: v.number(),
		createdAt: v.number()
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const label = args.label.trim();
		if (!label) throw new Error("L'intitulé est obligatoire.");
		if (
			!Number.isFinite(args.latitude) ||
			!Number.isFinite(args.longitude) ||
			Math.abs(args.latitude) > 90 ||
			Math.abs(args.longitude) > 180
		) {
			throw new Error('Coordonnées de la GMS invalides.');
		}
		const existing = await ctx.db
			.query('gms')
			.withIndex('by_externalId', (q) => q.eq('externalId', args.id))
			.first();
		if (existing) {
			const scope = await visibleAgencyIds(ctx, user);
			if (!existing.agencyId || (scope !== null && !scope.has(existing.agencyId))) {
				throw new Error('Non autorisé pour cette équipe.');
			}
			await ctx.db.patch(existing._id, { label });
		} else {
			if (!user.agencyId) throw new Error('Ton compte doit être rattaché à une agence.');
			await ctx.db.insert('gms', {
				externalId: args.id,
				label,
				latitude: args.latitude,
				longitude: args.longitude,
				agencyId: user.agencyId ?? undefined,
				createdAt: args.createdAt
			});
		}
	}
});

export const remove = mutation({
	args: { id: v.string() },
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const existing = await ctx.db
			.query('gms')
			.withIndex('by_externalId', (q) => q.eq('externalId', args.id))
			.first();
		if (existing) {
			const scope = await visibleAgencyIds(ctx, user);
			if (
				!existing.agencyId ||
				(scope !== null && !scope.has(existing.agencyId as Id<'agences'>))
			) {
				throw new Error('Non autorisé pour cette équipe.');
			}
			await ctx.db.delete(existing._id);
		}
	}
});
