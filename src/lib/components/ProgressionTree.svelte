<script lang="ts">
	import { ArrowRight, Check, Sparkles } from '@lucide/svelte';
	import type { ProgressionStep } from '$lib/data/progression';

	type Props = {
		steps: readonly ProgressionStep[];
		validated: string[];
		canEdit?: boolean;
		xpParEtape?: number;
		onToggle?: (key: string) => void;
	};
	let { steps, validated, canEdit = false, xpParEtape = 30, onToggle }: Props = $props();

	const validatedSet = $derived(new Set(validated));
	const done = $derived(steps.filter((s) => validatedSet.has(s.key)).length);
	const complete = $derived(steps.length > 0 && done === steps.length);
	const percent = $derived(steps.length ? Math.round((done / steps.length) * 100) : 0);
	const nextKey = $derived(steps.find((s) => !validatedSet.has(s.key))?.key ?? null);
</script>

<div class="w-full">
	<!-- Résumé : un seul coup d'œil sur l'avancement et l'XP en jeu. -->
	<div class="rounded-2xl bg-card2 p-4">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div>
				<p class="text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">
					Avancement du parcours
				</p>
				<p class="mt-1 text-[13px] font-semibold text-foreground">
					{done} / {steps.length} étape{steps.length > 1 ? 's' : ''} validée{done > 1 ? 's' : ''}
					<span class="ml-1.5 font-medium text-muted-foreground"
						>· {done * xpParEtape} XP gagnée{done > 1 ? 's' : ''}</span
					>
				</p>
			</div>
			{#if complete}
				<span
					class="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-300"
				>
					<Check class="size-3.5" strokeWidth={3} /> Parcours complet
				</span>
			{:else}
				<span
					class="inline-flex items-center gap-1.5 rounded-full bg-brand/12 px-2.5 py-1 text-[10.5px] font-semibold text-brand"
				>
					<Sparkles class="size-3.5" strokeWidth={1.8} /> +{xpParEtape} XP par étape
				</span>
			{/if}
		</div>
		<div class="mt-3 h-2 overflow-hidden rounded-full bg-card">
			<div
				class="h-full rounded-full bg-brand transition-all duration-500"
				style={`width:${percent}%`}
			></div>
		</div>
		<p class="mt-2 text-[11px] text-muted-foreground">
			{#if canEdit}
				Clique sur une étape pour la valider — reclique pour la retirer.
			{:else}
				Chaque étape validée par ton manager ajoute {xpParEtape} XP à ton QG du chasseur.
			{/if}
		</p>
	</div>

	<!-- Parcours vertical : les étapes validées forment un chemin continu, la
	     prochaine est mise en avant, les suivantes restent discrètes. -->
	<ol class="mt-5 space-y-0">
		{#each steps as step, i (step.key)}
			{@const active = validatedSet.has(step.key)}
			{@const next = step.key === nextKey}
			<li class="relative flex gap-3.5 pb-3 last:pb-0">
				{#if i < steps.length - 1}
					<span
						class={[
							'absolute top-10 left-[19px] h-[calc(100%-1.75rem)] w-0.5 rounded-full transition-colors',
							active ? 'bg-brand' : 'bg-line'
						].join(' ')}
					></span>
				{/if}
				<button
					type="button"
					disabled={!canEdit}
					onclick={() => onToggle?.(step.key)}
					title={canEdit
						? active
							? `Retirer « ${step.label} »`
							: `Valider « ${step.label} »`
						: step.label}
					class={[
						'relative z-10 grid size-10 shrink-0 place-items-center rounded-full border-2 transition-all duration-200',
						canEdit
							? 'cursor-pointer hover:scale-105 hover:ring-4 hover:ring-brand/20'
							: 'cursor-default',
						active
							? 'border-brand bg-brand text-white'
							: next
								? 'border-brand/60 bg-brand/10'
								: 'border-line bg-card2 opacity-70'
					].join(' ')}
				>
					{#if active}
						<Check class="size-4.5" strokeWidth={3} />
					{:else}
						<span class="text-[18px] leading-none opacity-80">{step.emoji}</span>
					{/if}
				</button>
				<button
					type="button"
					disabled={!canEdit}
					onclick={() => onToggle?.(step.key)}
					title={canEdit
						? active
							? `Retirer « ${step.label} »`
							: `Valider « ${step.label} »`
						: step.label}
					class={[
						'flex min-w-0 flex-1 items-start justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors',
						active
							? 'border-brand/30 bg-brand/10'
							: next
								? 'border-brand/30 bg-card'
								: 'border-transparent bg-card2/60',
						canEdit ? 'cursor-pointer hover:border-brand/40 hover:bg-card' : 'cursor-default'
					].join(' ')}
				>
					<span class="min-w-0">
						<span class="flex flex-wrap items-center gap-2">
							<span
								class={[
									'text-[13px] leading-snug font-semibold',
									active ? 'text-foreground' : next ? 'text-foreground' : 'text-muted-foreground'
								].join(' ')}
							>
								{step.label}
							</span>
							{#if next}
								<span
									class="rounded-full bg-brand/15 px-2 py-0.5 text-[9.5px] font-bold tracking-wide text-brand uppercase"
								>
									Prochaine étape
								</span>
							{/if}
						</span>
						<span class="mt-1 block text-[11px] text-muted-foreground">
							{#if active}
								Étape validée · +{xpParEtape} XP
							{:else if next}
								À valider avec ton manager
							{:else}
								À venir
							{/if}
						</span>
					</span>
					{#if active}
						<span
							class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand text-primary-foreground"
						>
							<Check class="size-3.5" strokeWidth={3} />
						</span>
					{:else if next}
						<span
							class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand/12 text-brand"
						>
							<ArrowRight class="size-3.5" strokeWidth={2} />
						</span>
					{/if}
				</button>
			</li>
		{/each}
	</ol>
</div>
