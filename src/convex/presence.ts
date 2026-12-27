import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { getCurrentUser } from './permissions';

/** Durée de validité d'un heartbeat : au-delà, l'utilisateur est considéré absent. */
export const PRESENCE_TTL_MS = 30_000;

/**
 * Heartbeat de présence : enregistre la position de l'utilisateur connecté
 * pendant que l'application est ouverte. `actif: false` le retire aussitôt.
 */
export const heartbeat = mutation({
	args: {
		latitude: v.number(),
		longitude: v.number(),
		actif: v.boolean()
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		const existantes: any[] = await ctx.db
			.query('beastdoorPresences')
			.withIndex('by_user', (q) => q.eq('userId', user._id))
			.collect();
		if (
			!args.actif ||
			!Number.isFinite(args.latitude) ||
			!Number.isFinite(args.longitude) ||
			args.latitude < -90 ||
			args.latitude > 90 ||
			args.longitude < -180 ||
			args.longitude > 180
		) {
			for (const ligne of existantes) await ctx.db.delete(ligne._id);
			return { ok: true, actif: false };
		}
		const agencyId = (user as any).agencyId;
		if (!agencyId) {
			for (const ligne of existantes) await ctx.db.delete(ligne._id);
			return { ok: true, actif: false };
		}
		const maintenant = Date.now();
		const donnees = {
			userId: user._id,
			agencyId,
			latitude: args.latitude,
			longitude: args.longitude,
			updatedAt: maintenant
		};
		if (existantes.length > 0) {
			await ctx.db.patch(existantes[0]._id, donnees);
			for (const extra of existantes.slice(1)) await ctx.db.delete(extra._id);
		} else {
			await ctx.db.insert('beastdoorPresences', donnees);
		}
		return { ok: true, actif: true };
	}
});

/**
 * Positions des autres commerciaux de la même agence, visibles uniquement
 * s'ils ont envoyé un heartbeat récent. L'utilisateur courant est exclu.
 */
export const equipe = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const agencyId = (user as any).agencyId;
		if (!agencyId) return [];
		const lignes: any[] = await ctx.db
			.query('beastdoorPresences')
			.withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
			.collect();
		const maintenant = Date.now();
		const out = [];
		for (const ligne of lignes) {
			if (String(ligne.userId) === String(user._id)) continue;
			if (maintenant - Number(ligne.updatedAt ?? 0) > PRESENCE_TTL_MS) continue;
			const u: any = await ctx.db.get(ligne.userId);
			if (!u) continue;
			const role = String(u.role ?? '').toLowerCase();
			if (role === 'administrateur' && u.isAdmin === false) continue;
			const name =
				[u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.email || 'Collègue';
			out.push({
				userId: String(ligne.userId),
				name,
				firstName: u.firstName ?? '',
				lastName: u.lastName ?? '',
				photo: u.photo ?? '',
				latitude: ligne.latitude,
				longitude: ligne.longitude,
				updatedAt: ligne.updatedAt
			});
		}
		return out;
	}
});
