import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { getCurrentUser, ROLE_ADMIN } from './permissions';
import { visibleAgencyIds } from './access';
import type { Doc, Id } from './_generated/dataModel';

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

// Membres actifs que l'on peut affecter à une GMS (périmètre d'agences visible).
export const listMembres = query({
	args: {},
	handler: async (ctx) => {
		const user = await getCurrentUser(ctx);
		const scope = await visibleAgencyIds(ctx, user);
		const users = await ctx.db.query('users').collect();
		return users
			.filter((u) => {
				if (u.statut === 'viré' || !u.agencyId) return false;
				return scope === null || scope.has(u.agencyId);
			})
			.map((u) => ({
				_id: u._id,
				firstName: u.firstName ?? '',
				lastName: u.lastName ?? '',
				name: `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email || 'Commercial',
				photo: u.photo ?? null,
				agencyId: u.agencyId ?? null,
				role: u.role ?? null
			}))
			.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
	}
});

type PlanningJour = {
	jour: number;
	ouvertures: Id<'users'>[];
	fermetures: Id<'users'>[];
};

// Toujours six entrées (lundi = 0 … samedi = 5), même si le document est
// ancien ou n'a encore aucune affectation.
function normaliserPlanning(planning: Doc<'gms'>['planning']): PlanningJour[] {
	return Array.from({ length: 6 }, (_, jour) => {
		const p = planning?.find((x) => x.jour === jour);
		return {
			jour,
			ouvertures: [...(p?.ouvertures ?? [])],
			fermetures: [...(p?.fermetures ?? [])]
		};
	});
}

// Affecte un membre à l'ouverture ou à la fermeture d'une GMS pour un jour
// donné. `role: null` retire le membre de ce jour (retour dans l'équipe).
// `fromJour` permet de déplacer une affectation d'un jour à un autre.
export const assign = mutation({
	args: {
		id: v.string(),
		userId: v.id('users'),
		jour: v.number(),
		role: v.union(v.literal('ouverture'), v.literal('fermeture'), v.null()),
		fromJour: v.optional(v.number())
	},
	handler: async (ctx, args) => {
		const user = await getCurrentUser(ctx);
		if (user.role !== ROLE_ADMIN) {
			throw new Error('Seul un administrateur peut modifier le planning de la GMS.');
		}
		const existing = await ctx.db
			.query('gms')
			.withIndex('by_externalId', (q) => q.eq('externalId', args.id))
			.first();
		if (!existing) throw new Error('GMS introuvable.');
		const scope = await visibleAgencyIds(ctx, user);
		if (!existing.agencyId || (scope !== null && !scope.has(existing.agencyId))) {
			throw new Error('Non autorisé pour cette équipe.');
		}
		if (
			!Number.isInteger(args.jour) ||
			args.jour < 0 ||
			args.jour > 5 ||
			(args.fromJour !== undefined &&
				(!Number.isInteger(args.fromJour) || args.fromJour < 0 || args.fromJour > 5))
		) {
			throw new Error('Jour de planning invalide.');
		}
		const membre = await ctx.db.get(args.userId);
		if (!membre || membre.statut === 'viré') {
			throw new Error('Membre introuvable.');
		}
		if (existing.agencyId && membre.agencyId !== existing.agencyId) {
			throw new Error("Ce membre n'appartient pas à l'agence de cette GMS.");
		}
		const planning = normaliserPlanning(existing.planning);
		const retirer = (jour: number) => {
			const entree = planning.find((p) => p.jour === jour);
			if (!entree) return;
			entree.ouvertures = entree.ouvertures.filter((id) => id !== args.userId);
			entree.fermetures = entree.fermetures.filter((id) => id !== args.userId);
		};
		if (args.fromJour !== undefined && args.fromJour !== args.jour) retirer(args.fromJour);
		retirer(args.jour);
		const cible = planning.find((p) => p.jour === args.jour);
		if (cible) {
			if (args.role === 'ouverture') cible.ouvertures.push(args.userId);
			if (args.role === 'fermeture') cible.fermetures.push(args.userId);
		}
		await ctx.db.patch(existing._id, { planning });
		return planning;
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
