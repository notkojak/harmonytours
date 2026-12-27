<script lang="ts">
	import PageGlyph from '$lib/components/brand/PageGlyph.svelte';
	import { Check, Sprout } from '@lucide/svelte';
	import { useMutation, useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import type { Id } from '../../convex/_generated/dataModel.js';
	import { authState } from '$lib/auth-state.svelte';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import Avatar from '$lib/components/Avatar.svelte';
	import ProgressionTree from '$lib/components/ProgressionTree.svelte';
	import { TREES, type TreeKey } from '$lib/data/progression';

	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));
	// Les managers (animateur, directeur d'agence, directeur de zone, admin)
	// voient tous les arbres et peuvent valider les étapes.
	const isManager = $derived(
		!!profile.data &&
			[
				'animateur de zone',
				'animateur',
				"directeur d'agence",
				'directeur de zone',
				'administrateur'
			].includes(profile.data.role ?? '')
	);
	// L'animateur de zone visualise la progression mais ne peut pas valider les
	// étapes (clic désactivé). Les autres managers (admin, zône, agence) valident.
	const canEdit = $derived(
		isManager && !['animateur de zone', 'animateur'].includes(profile.data?.role ?? '')
	);

	const people = useQuery(api.access.listPeople, () => (authState.isAuthenticated ? {} : 'skip'));

	// Pour un manager : on sélectionne le premier employé par défaut.
	// Pour un commercial : undefined = son propre arbre.
	let selectedId = $state<Id<'users'> | undefined>(undefined);
	$effect(() => {
		if (isManager && people.data?.length && selectedId === undefined) {
			selectedId = people.data[0]._id;
		}
	});

	// Arbre affiché : parcours d'intégration (4 étapes) ou tram de prospection (7 étapes).
	let treeKey = $state<TreeKey>('integration');
	const currentTree = $derived(TREES.find((t) => t.key === treeKey) ?? TREES[0]);
	// Les formations (technique / commercial) listent les 14 familles du catalogue :
	// rendues en grille avec un rond par élément (un arbre horizontal de 14 nœuds
	// serait illisible).
	const isGridTree = $derived(
		treeKey === 'formation_technique' || treeKey === 'formation_theorique'
	);

	// Tous les arbres sont chargés en une requête pour afficher l'avancement
	// (et la validation) de chaque catégorie dans les onglets.
	const progression = useQuery(api.progression.getAll, () =>
		authState.isAuthenticated ? { userId: selectedId } : 'skip'
	);
	const qgProfil = useQuery(api.qg.monProfil, () => (authState.isAuthenticated ? {} : 'skip'));
	const validatedByTree = $derived<Record<TreeKey, string[]>>(
		Object.fromEntries((progression.data ?? []).map((p) => [p.tree, p.validated])) as Record<
			TreeKey,
			string[]
		>
	);
	const completeTree = $derived(
		(validatedByTree[treeKey]?.length ?? 0) >= currentTree.steps.length &&
			currentTree.steps.length > 0
	);
	const isLoading = $derived(progression.isLoading);
	const toggle = useMutation(api.progression.toggle);

	// Nombre de parcours terminés, affiché à côté du titre.
	const treesDone = $derived(
		TREES.filter((t) => (validatedByTree[t.key]?.length ?? 0) >= t.steps.length).length
	);

	let toggleError = $state('');
	async function handleToggle(step: string) {
		if (!canEdit || !selectedId) return;
		toggleError = '';
		try {
			await toggle({ userId: selectedId, tree: treeKey, step });
		} catch (e) {
			toggleError = e instanceof Error ? e.message : "Erreur lors de la validation de l'étape.";
		}
	}
</script>

<div class="mx-auto max-w-6xl space-y-4">
	<Card
		class="gap-0 rounded-[22px] border border-line/80 bg-card py-0 shadow-sm shadow-black/[0.025]"
	>
		<CardHeader class="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-0">
			<div class="min-w-0">
				<CardTitle class="flex items-center gap-2.5 text-[15px] font-semibold">
					<PageGlyph href="/progression" />
					{isManager ? 'Parcours de progression' : 'Mon parcours de progression'}
					<span
						class="rounded-full bg-card2 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums"
					>
						{treesDone}/{TREES.length} terminés
					</span>
				</CardTitle>
				<p class="mt-1 pl-6 text-[12px] font-medium text-muted-foreground">
					Compétences validées par ton manager · chaque étape rapporte 30 XP au QG
				</p>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				{#if qgProfil.data}
					<a
						href="/qg"
						class="inline-flex items-center gap-1.5 rounded-full bg-brand/12 px-3 py-1.5 text-[11.5px] font-semibold text-brand transition-colors hover:bg-brand/20"
						title="Voir mon QG du chasseur"
					>
						Niveau {qgProfil.data.level} · {qgProfil.data.xpTotal} XP
					</a>
				{/if}
				{#if isManager && (people.data?.length ?? 0) > 1}
					<div
						class="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full bg-card2 p-1"
					>
						{#each people.data ?? [] as p (p._id)}
							<button
								type="button"
								onclick={() => (selectedId = p._id)}
								class={[
									'flex shrink-0 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] whitespace-nowrap transition-colors',
									selectedId === p._id
										? 'bg-primary font-semibold text-primary-foreground shadow-sm'
										: 'font-medium text-muted-foreground hover:bg-card hover:text-foreground'
								].join(' ')}
							>
								<Avatar
									photo={p.photo}
									label={p.name
										.trim()
										.split(/\s+/)
										.map((w) => w[0] ?? '')
										.slice(0, 2)
										.join('')
										.toUpperCase()}
									class="size-6 rounded-full bg-muted text-[9px] font-bold text-muted-foreground"
								/>
								{p.name}
							</button>
						{/each}
					</div>
				{/if}
			</div>
		</CardHeader>

		<CardContent class="px-5 pt-4 pb-5">
			<div class="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
				<!-- Liste des parcours : progression lisible sur chaque catégorie -->
				<aside class="space-y-2">
					<div class="flex items-center justify-between px-1">
						<p class="text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">
							Les parcours
						</p>
						<span class="text-[10.5px] font-medium text-muted-foreground">
							{treesDone}/{TREES.length} complets
						</span>
					</div>
					<div class="flex flex-col gap-1.5">
						{#each TREES as t (t.key)}
							{@const done = validatedByTree[t.key]?.length ?? 0}
							{@const complete = done >= t.steps.length}
							{@const active = treeKey === t.key}
							<button
								type="button"
								onclick={() => (treeKey = t.key)}
								class={[
									'group flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors',
									active
										? 'border-brand/35 bg-brand/10'
										: 'border-transparent bg-card2/60 hover:border-line hover:bg-card2'
								].join(' ')}
							>
								<span
									class={[
										'grid size-9 shrink-0 place-items-center rounded-xl text-[17px] transition-colors',
										active ? 'bg-brand/15' : 'bg-card'
									].join(' ')}
								>
									{t.emoji}
								</span>
								<span class="min-w-0 flex-1">
									<span class="flex items-center justify-between gap-2">
										<span
											class={[
												'truncate text-[12.5px] font-semibold',
												active
													? 'text-foreground'
													: 'text-muted-foreground group-hover:text-foreground'
											].join(' ')}
										>
											{t.label}
										</span>
										{#if complete}
											<Check
												class="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
												strokeWidth={3}
											/>
										{/if}
									</span>
									<span class="mt-1.5 flex items-center gap-2">
										<span class="h-1 flex-1 overflow-hidden rounded-full bg-card">
											<span
												class={[
													'block h-full rounded-full transition-all duration-500',
													complete ? 'bg-emerald-500' : 'bg-brand'
												].join(' ')}
												style={`width:${Math.round((done / t.steps.length) * 100)}%`}
											></span>
										</span>
										<span
											class="shrink-0 text-[10px] font-medium text-muted-foreground tabular-nums"
										>
											{done}/{t.steps.length}
										</span>
									</span>
								</span>
							</button>
						{/each}
					</div>
					<div class="rounded-2xl bg-card2 p-3 text-[11px] leading-relaxed text-muted-foreground">
						Les étapes sont validées par ton manager. Une étape validée ajoute <strong
							class="font-semibold text-foreground">30 XP</strong
						> à ton QG du chasseur ; la retirer annule cette XP.
					</div>
				</aside>

				<!-- Parcours sélectionné -->
				<section class="min-w-0 rounded-2xl border border-line/70 bg-card2/30 p-4 sm:p-5">
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="min-w-0">
							<p class="text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">
								Parcours sélectionné
							</p>
							<h2
								class="mt-1 flex items-center gap-2 font-display text-[19px] font-semibold tracking-[-0.02em]"
							>
								<span class="text-[18px]">{currentTree.emoji}</span>
								{currentTree.label}
							</h2>
						</div>
						{#if completeTree}
							<span
								class="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-300"
							>
								<Check class="size-3.5" strokeWidth={3} /> Terminé
							</span>
						{/if}
					</div>

					{#if isLoading}
						<div class="space-y-3 py-8">
							<div class="skeleton h-3 w-56 rounded-full"></div>
							<div class="skeleton h-40 w-full rounded-2xl"></div>
						</div>
					{:else}
						{#if toggleError}
							<p
								class="mt-4 rounded-2xl bg-destructive/10 px-3.5 py-2.5 text-[12px] text-destructive"
							>
								{toggleError}
							</p>
						{/if}

						{#if completeTree}
							<div class="mt-4 flex items-center gap-3 rounded-2xl bg-emerald-500/10 px-4 py-3">
								<span
									class="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-600 text-white"
								>
									<Check class="size-4.5" strokeWidth={3} />
								</span>
								<div class="min-w-0 leading-tight">
									<p class="text-[13px] font-semibold text-emerald-700 dark:text-emerald-300">
										Parcours validé
									</p>
									<p class="mt-0.5 text-[11.5px] text-emerald-700/80 dark:text-emerald-300/80">
										Toutes les étapes de « {currentTree.label} » sont complètes.
									</p>
								</div>
							</div>
						{/if}

						{#if isGridTree}
							{@const done = validatedByTree[treeKey]?.length ?? 0}
							{@const nextStep = currentTree.steps.find(
								(s) => !(validatedByTree[treeKey] ?? []).includes(s.key)
							)}
							<div class="mt-4 rounded-2xl bg-card2 p-4">
								<div class="flex flex-wrap items-start justify-between gap-3">
									<div>
										<p
											class="text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase"
										>
											Avancement du parcours
										</p>
										<p class="mt-1 text-[13px] font-semibold text-foreground">
											{done} / {currentTree.steps.length} élément{done > 1 ? 's' : ''} validé{done >
											1
												? 's'
												: ''}
											<span class="ml-1.5 font-medium text-muted-foreground"
												>· {done * 30} XP gagnée{done > 1 ? 's' : ''}</span
											>
										</p>
									</div>
									<span
										class="inline-flex items-center gap-1.5 rounded-full bg-brand/12 px-2.5 py-1 text-[10.5px] font-semibold text-brand"
									>
										+30 XP par élément
									</span>
								</div>
								<div class="mt-3 h-2 overflow-hidden rounded-full bg-card">
									<div
										class="h-full rounded-full bg-brand transition-all duration-500"
										style={`width:${(done / currentTree.steps.length) * 100}%`}
									></div>
								</div>
								{#if canEdit}
									<p class="mt-2 text-[11px] text-muted-foreground">
										Clique sur un élément pour le valider — reclique pour le retirer.
									</p>
								{:else}
									<p class="mt-2 text-[11px] text-muted-foreground">
										Chaque élément validé par ton manager ajoute 30 XP à ton QG du chasseur.
									</p>
								{/if}
							</div>

							<div class="mt-4 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
								{#each currentTree.steps as step (step.key)}
									{@const active = (validatedByTree[treeKey] ?? []).includes(step.key)}
									{@const next = step.key === nextStep?.key}
									<button
										type="button"
										disabled={!canEdit}
										onclick={() => handleToggle(step.key)}
										title={canEdit
											? active
												? `Retirer « ${step.label} »`
												: `Valider « ${step.label} »`
											: step.label}
										class={[
											'flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors',
											active
												? 'border-brand/30 bg-brand/10'
												: next
													? 'border-brand/30 bg-card'
													: 'border-transparent bg-card2/70',
											canEdit
												? 'cursor-pointer hover:border-brand/40 hover:bg-card'
												: 'cursor-default'
										].join(' ')}
									>
										<span
											class={[
												'grid size-6 shrink-0 place-items-center rounded-full transition-colors',
												active ? 'bg-brand text-primary-foreground' : 'bg-card'
											].join(' ')}
										>
											{#if active}
												<Check class="size-3.5" strokeWidth={3.5} />
											{:else if next}
												<span class="size-1.5 rounded-full bg-brand"></span>
											{/if}
										</span>
										<span class="min-w-0">
											<span
												class={[
													'block text-[12.5px] leading-snug',
													active
														? 'font-semibold text-foreground'
														: next
															? 'font-semibold text-foreground'
															: 'font-medium text-muted-foreground'
												].join(' ')}
											>
												<span class="mr-1.5 text-[13px]">{step.emoji}</span>
												{step.label}
											</span>
											{#if next}
												<span class="mt-0.5 block text-[10.5px] font-medium text-brand"
													>Prochaine étape</span
												>
											{/if}
										</span>
									</button>
								{/each}
							</div>
						{:else}
							<div class="mt-4">
								<ProgressionTree
									steps={currentTree.steps}
									validated={validatedByTree[treeKey] ?? []}
									{canEdit}
									onToggle={handleToggle}
								/>
							</div>
						{/if}
					{/if}
				</section>
			</div>
		</CardContent>
	</Card>
</div>
