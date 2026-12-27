<script lang="ts">
	import { useMutation, useQuery } from 'convex-svelte';
	import { api } from '../../../convex/_generated/api.js';
	import { authState } from '$lib/auth-state.svelte';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import { Check, Target } from '@lucide/svelte';

	const missionsQuery = useQuery(api.qg.missionsHebdo, () =>
		authState.isAuthenticated ? {} : 'skip'
	);
	const reclamer = useMutation(api.qg.reclamerMissionsHebdo);

	let reclamationEnCours = $state(false);
	let reclamationErreur = $state(false);

	// Crédite les bonus déjà mérités (idempotent côté backend).
	$effect(() => {
		const data = missionsQuery.data;
		if (!data || reclamationEnCours) return;
		if (data.missions.some((m: any) => m.atteint && !m.bonusAttribue)) {
			reclamationEnCours = true;
			reclamationErreur = false;
			reclamer({})
				.catch(() => {
					reclamationErreur = true;
				})
				.finally(() => {
					reclamationEnCours = false;
				});
		}
	});

	const missions = $derived((missionsQuery.data?.missions ?? []) as any[]);

	const periode = $derived.by(() => {
		const d = missionsQuery.data;
		if (!d?.debut || !d?.fin) return 'Cette semaine';
		const fmt = (iso: string) =>
			new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
		return `${fmt(d.debut)} – ${fmt(d.fin)}`;
	});
</script>

<Card
	class="qg-game-card h-full gap-0 overflow-hidden rounded-[24px] border py-0"
	style="--qg-accent:#2563EB;"
>
	<CardHeader class="flex flex-nowrap items-center justify-between gap-2 px-5 pt-5 pb-0">
		<CardTitle
			class="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap"
		>
			<Target class="size-3.5 shrink-0 text-brand" strokeWidth={1.9} />
			Missions de la semaine
		</CardTitle>
		<span class="shrink-0 text-[10px] font-medium whitespace-nowrap text-muted-foreground"
			>{periode}</span
		>
	</CardHeader>
	<CardContent class="px-5 pt-2 pb-4">
		{#if missions.length === 0}
			<p class="py-4 text-[12px] text-muted-foreground">Chargement des missions…</p>
		{:else}
			<ul class="space-y-2">
				{#each missions as mission (mission.id)}
					{@const atteint = mission.atteint === true}
					{@const reste = Math.max(0, mission.target - mission.progress)}
					{@const pct = Math.round(Math.min(1, mission.progress / mission.target) * 100)}
					<li
						class="relative overflow-hidden rounded-[10px] border border-line/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:bg-card2"
						title={`${mission.description}${reste > 0 ? ` Encore ${reste} ${mission.unit}.` : ''} Bonus : ${mission.bonusXp} XP${mission.bonusCredits > 0 ? ` et ${mission.bonusCredits} crédits` : ''}.`}
					>
						<span
							class="pointer-events-none absolute inset-y-0 left-0 z-0 bg-[#2563EB]/[0.16] transition-[width] duration-500 ease-out dark:bg-[#60A5FA]/[0.20]"
							style={`width:${pct}%`}
							aria-hidden="true"
						></span>
						<div class="relative z-10 flex items-center gap-2.5 px-3 py-2.5">
							<span
								class={[
									'grid size-[18px] shrink-0 place-items-center rounded-[5px] border',
									atteint
										? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
										: 'border-line bg-card'
								].join(' ')}
								aria-hidden="true"
							>
								{#if atteint}<Check class="size-3" strokeWidth={3} />{/if}
							</span>
							<span
								class={[
									'min-w-0 flex-1 truncate text-[12.5px] font-semibold',
									atteint ? 'text-foreground' : 'text-foreground/85'
								].join(' ')}
							>
								{mission.label}
							</span>
							<span
								class={[
									'shrink-0 text-[11px] font-bold tabular-nums',
									atteint ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground'
								].join(' ')}
							>
								{mission.progress}/{mission.target}
							</span>
							<span
								class="shrink-0 text-[10px] font-extrabold whitespace-nowrap text-amber-700 tabular-nums dark:text-amber-300"
							>
								+{mission.bonusXp} XP{#if mission.bonusCredits > 0}<span
										class="text-[9.5px] font-bold"
									>
										· +{mission.bonusCredits} cr.</span
									>{/if}
							</span>
						</div>
					</li>
				{/each}
			</ul>
			{#if reclamationErreur}
				<p class="mt-1 text-[10.5px] font-medium text-destructive">
					Bonus en attente de crédit, nouvel essai automatique.
				</p>
			{/if}
		{/if}
	</CardContent>
</Card>
