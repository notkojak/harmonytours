<script lang="ts">
	import PageGlyph from '$lib/components/brand/PageGlyph.svelte';
	import { useQuery } from 'convex-svelte';
	import { api } from '../../../convex/_generated/api.js';
	import { authState } from '$lib/auth-state.svelte';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import CampagneMiniCarte from '$lib/components/dashboard/campagne-mini-carte.svelte';
	import { ArrowRight, Flag, Map as MapIcon } from '@lucide/svelte';

	const campagnesQuery = useQuery(api.campagnes.list, () =>
		authState.isAuthenticated ? {} : 'skip'
	);
	const conquetes = $derived(
		((campagnesQuery.data ?? []) as any[]).filter(
			(c) =>
				c.status === 'active' &&
				Number(c.totalHouses ?? 0) > 0 &&
				Number(c.exploredCount ?? 0) < Number(c.totalHouses ?? 0)
		)
	);

	function melange(a: string, b: string, t: number): string {
		const ca = a.replace('#', '');
		const cb = b.replace('#', '');
		const mix = (i: number) => {
			const va = parseInt(ca.slice(i, i + 2), 16);
			const vb = parseInt(cb.slice(i, i + 2), 16);
			return Math.round(va + (vb - va) * Math.max(0, Math.min(1, t)))
				.toString(16)
				.padStart(2, '0');
		};
		return `#${mix(0)}${mix(2)}${mix(4)}`;
	}
	function couleurConquete(c: any): string {
		const pct = Math.max(0, Math.min(100, Number(c.percent ?? 0)));
		return melange('#93C5FD', '#1D4ED8', pct / 100);
	}
</script>

<Card
	class="gap-0 rounded-[22px] border border-line/80 bg-card py-0 shadow-sm shadow-black/[0.025]"
>
	<CardHeader class="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-0">
		<div class="min-w-0">
			<CardTitle class="flex items-center gap-2.5 text-[15px] font-semibold">
				<PageGlyph href="/zones" />
				Conquêtes en cours
				{#if conquetes.length}
					<span
						class="rounded-full bg-brand/12 px-2 py-0.5 text-[11px] font-bold text-brand tabular-nums"
					>
						{conquetes.length}
					</span>
				{/if}
			</CardTitle>
			<p class="mt-1 pl-6 text-[12px] font-medium text-muted-foreground">
				L’avancée de chaque territoire en conquête.
			</p>
		</div>
		<a
			href="/zones"
			class="ui-btn btn-subtle btn-brand-color inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-semibold"
		>
			Ouvrir la carte
			<ArrowRight class="size-3.5" strokeWidth={2.1} />
		</a>
	</CardHeader>

	<CardContent class="px-5 pt-4 pb-5">
		{#if conquetes.length === 0}
			<div class="flex flex-col items-center rounded-2xl bg-card2 px-5 py-8 text-center">
				<span class="grid size-11 place-items-center rounded-2xl bg-brand/12 text-brand">
					<Flag class="size-5" strokeWidth={1.8} />
				</span>
				<p class="mt-3 text-[13px] font-semibold text-foreground">Aucune conquête en cours</p>
				<p class="mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted-foreground">
					Lance une campagne sur un nouveau territoire : son avancement et sa carte apparaîtront
					ici.
				</p>
				<a
					href="/zones"
					class="ui-btn btn-subtle btn-brand-color mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-[11.5px] font-semibold"
				>
					Ouvrir le Territoire
				</a>
			</div>
		{:else}
			<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
				{#each conquetes as c (c.id)}
					{@const pct = Math.max(0, Math.min(100, Number(c.percent ?? 0)))}
					{@const teinte = couleurConquete(c)}
					{@const total = Number(c.totalHouses ?? 0)}
					{@const explored = Number(c.exploredCount ?? 0)}
					{@const restantes = Math.max(0, total - explored)}
					{@const etat = explored <= 0 ? 'À débuter' : 'En cours'}
					<a
						href={`/zones?campagne=${encodeURIComponent(String(c.id))}`}
						class="group flex flex-col overflow-hidden rounded-[18px] border border-line/70 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-line-strong dark:bg-card"
						title={`Ouvrir la conquête ${c.name}`}
					>
						<div class="relative">
							<CampagneMiniCarte campagne={c} />
							<span
								class="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full border border-line/60 bg-card/95 px-2.5 py-1 text-[10px] font-extrabold text-foreground shadow-sm backdrop-blur"
							>
								<MapIcon class="size-3" style={`color:${teinte}`} strokeWidth={2.2} />
								{etat}
							</span>
							<span
								class="absolute top-2.5 right-2.5 rounded-full bg-card/95 px-2 py-0.5 text-[9.5px] font-extrabold text-muted-foreground tabular-nums shadow-sm backdrop-blur"
							>
								{pct} %
							</span>
						</div>
						<div class="flex flex-1 flex-col p-3.5">
							<p class="truncate text-[14.5px] leading-snug font-extrabold text-foreground">
								{c.name}
							</p>
							<p class="mt-0.5 text-[11px] font-medium text-muted-foreground">
								{explored} / {total} maisons explorées · {pct} %
							</p>
							<div class="mt-3 h-1.5 overflow-hidden rounded-full bg-card2">
								<div
									class="h-full rounded-full transition-[width]"
									style={`width:${pct}%;background:${teinte}`}
								></div>
							</div>
							<div class="mt-2.5 flex items-center justify-between gap-2">
								<span class="text-[10.5px] font-semibold text-muted-foreground"
									>{restantes} restante{restantes > 1 ? 's' : ''}</span
								>
								<span
									class="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-2.5 py-1 text-[10.5px] font-extrabold text-brand"
								>
									<MapIcon class="size-3" strokeWidth={2.2} /> Ouvrir
								</span>
							</div>
						</div>
					</a>
				{/each}
			</div>
		{/if}
	</CardContent>
</Card>
