<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { Component } from 'svelte';
	import {
		Backpack,
		BarChart3,
		CircleCheck,
		Coins,
		Gift,
		Hourglass,
		Map,
		Medal,
		Network,
		ScrollText,
		Zap
	} from '@lucide/svelte';
	import { useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import type { Id } from '../../convex/_generated/dataModel.js';
	import { authState } from '$lib/auth-state.svelte';
	import { statsPeriod } from '$lib/stats-period.svelte';
	import RpgBadge from '$lib/components/rpg/RpgBadge.svelte';
	import { rpgStore } from '$lib/rpg/rpg-state.svelte';
	import {
		CATEGORY_LABEL,
		CHESTS,
		RARITY_COLOR,
		RARITY_LABEL,
		RPG_GRADES,
		RPG_QUESTS,
		SECTOR_STATE_EMOJI,
		SECTOR_STATE_LABEL,
		TALENT_BRANCHES,
		buildRpgStats,
		careerXpFromMetrics,
		careerView,
		chestDef,
		lootById,
		questProgress,
		questStatus,
		questValue,
		talentPointsForLevel,
		type ChestId,
		type ChestReward,
		type GmsStatLite,
		type LootItem,
		type PorteLite,
		type QuestCategory,
		type RpgQuestDef,
		type VisitLite
	} from '$lib/rpg/engine';

	type TabId = 'quetes' | 'butin' | 'talents' | 'territoire' | 'exploits';

	const TABS: { id: TabId; label: string; icon: Component }[] = [
		{ id: 'quetes', label: 'Quêtes', icon: ScrollText },
		{ id: 'butin', label: 'Butin', icon: Gift },
		{ id: 'talents', label: 'Talents', icon: Network },
		{ id: 'territoire', label: 'Territoire', icon: Map },
		{ id: 'exploits', label: 'Exploits', icon: Medal }
	];

	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));
	const meId = $derived((profile.data?._id ?? null) as Id<'users'> | null);

	const raw = useQuery(api.beastdoor.list, () =>
		authState.isAuthenticated && meId ? { personIds: [meId] } : 'skip'
	);
	const team = useQuery(api.employes.listTeamMembers, () =>
		authState.isAuthenticated ? { period: 'mois' as const, date: statsPeriod.date } : 'skip'
	);
	const training = useQuery(api.progression.getAll, () =>
		authState.isAuthenticated ? {} : 'skip'
	);

	$effect(() => {
		if (meId) rpgStore.load(meId);
	});

	const teamRows = $derived(
		(team.data ?? []) as Array<{ total?: number; ventes?: number; caPeriode?: number }>
	);
	const trainingSteps = $derived(
		((training.data ?? []) as Array<{ validated?: string[] }>).reduce(
			(sum, t) => sum + (t.validated?.length ?? 0),
			0
		)
	);

	const stats = $derived.by(() => {
		const data = raw.data as
			{ portes?: PorteLite[]; visites?: VisitLite[]; gmsStats?: GmsStatLite[] } | undefined;
		return buildRpgStats(data?.visites ?? [], data?.gmsStats ?? [], data?.portes ?? [], {
			trainingSteps,
			teamRdvMonth: teamRows.reduce((sum, m) => sum + (m.total ?? 0), 0),
			teamSalesMonth: teamRows.reduce((sum, m) => sum + (m.ventes ?? 0), 0),
			teamMembers: teamRows.length
		});
	});

	const metrics = $derived(stats.metrics);
	const bonusXp = $derived(rpgStore.state.bonusXp);
	const careerXp = $derived(careerXpFromMetrics(metrics) + bonusXp);
	const career = $derived(careerView(careerXp));
	const totalPoints = $derived(talentPointsForLevel(career.level));
	const usedPoints = $derived(rpgStore.state.talents.length);

	const allQuests = $derived(
		RPG_QUESTS.map((q) => ({
			def: q,
			value: questValue(q, metrics),
			status: questStatus(q, metrics, rpgStore.state.claimed),
			progress: questProgress(q, metrics)
		}))
	);

	let tab = $state<TabId>('quetes');
	let questFilter = $state<'all' | QuestCategory>('all');
	const visibleQuests = $derived(
		questFilter === 'all' ? allQuests : allQuests.filter((q) => q.def.category === questFilter)
	);

	let toast = $state<{ emoji: string; text: string } | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | undefined;
	function notify(emoji: string, text: string) {
		toast = { emoji, text };
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = null), 3200);
	}

	let levelUp = $state<{
		level: number;
		grade: (typeof RPG_GRADES)[number];
		chests: ChestId[];
	} | null>(null);

	function claimQuest(quest: RpgQuestDef) {
		const before = career.level;
		const after = careerView(careerXp + quest.xp).level;
		const result = rpgStore.claimQuest(quest, before, after);
		if (!result.ok) return;
		if (result.levelUp) {
			levelUp = { level: after, grade: careerView(careerXp).grade, chests: result.chests };
		} else {
			notify('🎁', `Quête récupérée : +${quest.xp} XP · +${quest.gold} pièces`);
		}
	}

	type OpeningState = { chest: ChestId; reward: ChestReward; step: 0 | 1 | 2 };
	let opening = $state<OpeningState | null>(null);
	let openingTimers: ReturnType<typeof setTimeout>[] = [];
	function openChest(chest: ChestId) {
		const reward = rpgStore.openChest(chest);
		if (!reward) return;
		opening = { chest, reward, step: 0 };
		openingTimers = [
			setTimeout(() => {
				if (opening) opening.step = 1;
			}, 650),
			setTimeout(() => {
				if (opening) opening.step = 2;
			}, 1250)
		];
	}
	function closeOpening() {
		openingTimers.forEach(clearTimeout);
		openingTimers = [];
		if (opening) {
			const r = opening.reward;
			notify(
				r.item.emoji,
				r.isNew ? `${r.item.name} rejoint ton inventaire` : `Doublon transformé en pièces`
			);
		}
		opening = null;
	}

	function equip(item: LootItem) {
		if (rpgStore.equip(item.id)) notify(item.emoji, `${item.name} équipé`);
	}

	function allocate(branch: (typeof TALENT_BRANCHES)[number], index: number) {
		const res = rpgStore.allocateTalent(branch, index, totalPoints);
		if (!res.ok) return;
		const node = branch.nodes[index];
		notify(
			node.emoji,
			res.unlocked
				? `Talent ${node.label} · objet débloqué : ${res.unlocked.name}`
				: `Talent débloqué : ${node.label}`
		);
	}

	const equippedAvatar = $derived(
		rpgStore.state.avatar && rpgStore.state.inventory.includes(rpgStore.state.avatar)
			? rpgStore.state.avatar
			: null
	);
	const avatarItem = $derived(equippedAvatar ? lootById(equippedAvatar) : undefined);
	const equippedTitle = $derived(
		rpgStore.state.title && rpgStore.state.inventory.includes(rpgStore.state.title)
			? rpgStore.state.title
			: null
	);
	const equippedFrame = $derived(
		rpgStore.state.frame && rpgStore.state.inventory.includes(rpgStore.state.frame)
			? rpgStore.state.frame
			: null
	);
	const frameItem = $derived(equippedFrame ? lootById(equippedFrame) : undefined);
	const frameColor = $derived(frameItem ? RARITY_COLOR[frameItem.rarity] : '#3A3A3A');
	const avatarEmoji = $derived(avatarItem?.emoji ?? '🧑‍💼');
	const titleName = $derived(equippedTitle ? lootById(equippedTitle)?.name : null);
	const inventoryItems = $derived(
		rpgStore.state.inventory.map((id) => lootById(id)).filter((i): i is LootItem => !!i)
	);
	const ownedCount = $derived(rpgStore.ownedCount());
	const totalChests = $derived(rpgStore.totalChests());

	const CATEGORY_COLOR: Record<QuestCategory, string> = {
		daily: '#8AB4F8',
		weekly: '#B7D2FF',
		exceptional: '#A78BFA',
		event: '#FF6B6B'
	};
	const STATUS_LABEL: Record<string, string> = {
		disponible: 'Disponible',
		'en cours': 'En cours',
		terminee: 'Terminée',
		recuperee: 'Récupérée'
	};
	function isEquipped(item: LootItem): boolean {
		if (item.type === 'title') return rpgStore.state.title === item.id;
		if (item.type === 'avatar') return rpgStore.state.avatar === item.id;
		if (item.type === 'frame') return rpgStore.state.frame === item.id;
		if (item.type === 'theme') return rpgStore.state.theme === item.id;
		return false;
	}
	function canEquip(item: LootItem): boolean {
		return ['title', 'avatar', 'frame', 'theme'].includes(item.type);
	}

	onDestroy(() => {
		if (toastTimer) clearTimeout(toastTimer);
		openingTimers.forEach(clearTimeout);
	});
</script>

<svelte:head>
	<title>QG du chasseur · Hunter</title>
</svelte:head>

<div class="rpg-page mx-auto max-w-6xl space-y-4 pb-8">
	<!-- PERSONNAGE -->
	<section class="rpg-hero relative overflow-hidden rounded-[26px] p-5 sm:p-6">
		<div class="rpg-orb rpg-orb-gold" aria-hidden="true"></div>
		<div class="rpg-orb rpg-orb-blue" aria-hidden="true"></div>
		<div class="relative z-10 flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
			<div class="flex min-w-0 items-center gap-4">
				<div class="rpg-avatar" style={`--frame-color:${frameColor}`}>
					<span class="text-[44px] leading-none" aria-hidden="true">{avatarEmoji}</span>
				</div>
				<div class="min-w-0">
					<p class="rpg-eyebrow">Personnage commercial</p>
					<h1
						class="mt-0.5 truncate text-[24px] leading-tight font-extrabold tracking-[-0.03em] sm:text-[28px]"
					>
						{profile.data
							? `${profile.data.firstName ?? ''} ${profile.data.lastName ?? ''}`.trim() ||
								profile.data.email
							: 'Chasseur'}
					</h1>
					<p
						class="mt-1 flex flex-wrap items-center gap-2 text-[13px] font-bold text-[var(--rpg-gold)]"
					>
						<span class="text-[17px] leading-none">{career.grade.emoji}</span>
						<span>{career.grade.title}</span>
						<span class="rpg-level-pill">Niveau {career.level}</span>
					</p>
					{#if titleName}
						<p
							class="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--rpg-gold-line)] bg-[var(--rpg-gold-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--rpg-gold)]"
						>
							🏷️ « {titleName} »
						</p>
					{/if}
				</div>
			</div>
			<div class="flex flex-wrap gap-2">
				<div class="rpg-stat">
					<span class="rpg-stat-icon"><Zap class="size-[15px]" strokeWidth={2} /></span><span
						class="rpg-stat-value">{career.xp.toLocaleString('fr-FR')}</span
					><span class="rpg-stat-label">XP carrière</span>
				</div>
				<div class="rpg-stat">
					<span class="rpg-stat-icon"><Coins class="size-[15px]" strokeWidth={2} /></span><span
						class="rpg-stat-value">{rpgStore.state.gold.toLocaleString('fr-FR')}</span
					><span class="rpg-stat-label">pièces</span>
				</div>
				<div class="rpg-stat">
					<span class="rpg-stat-icon"><Gift class="size-[15px]" strokeWidth={2} /></span><span
						class="rpg-stat-value">{totalChests}</span
					><span class="rpg-stat-label">coffres</span>
				</div>
				<div class="rpg-stat">
					<span class="rpg-stat-icon"><Backpack class="size-[15px]" strokeWidth={2} /></span><span
						class="rpg-stat-value">{ownedCount}</span
					><span class="rpg-stat-label">objets</span>
				</div>
			</div>
		</div>
		<div class="relative z-10 mt-5 grid gap-3 lg:grid-cols-[1fr_auto] lg:items-end">
			<div>
				<div
					class="mb-1.5 flex items-center justify-between gap-2 text-[11.5px] font-semibold text-[var(--rpg-muted)]"
				>
					<span>Progression de carrière</span>
					<span class="text-[var(--rpg-ink)] tabular-nums"
						>{career.xp.toLocaleString('fr-FR')} XP</span
					>
				</div>
				<div class="rpg-progress rpg-progress-lg">
					<div
						class="rpg-progress-fill rpg-progress-gold"
						style={`width:${career.progress * 100}%`}
					></div>
				</div>
				<p class="mt-2 text-[11.5px] font-medium text-[var(--rpg-muted)]">
					{#if career.next}
						Encore <strong class="text-[var(--rpg-ink)]"
							>{career.xpToNext.toLocaleString('fr-FR')} XP</strong
						>
						avant {career.next.emoji}
						{career.next.title}
					{:else}
						Rang maximal atteint · tu es une légende de la rénovation
					{/if}
				</p>
			</div>
			<div
				class="flex items-center gap-2 rounded-2xl border border-[var(--rpg-line)] bg-[var(--rpg-surface)]/80 px-3.5 py-2.5"
			>
				<span class="text-[20px] leading-none">🌳</span>
				<div class="leading-tight">
					<p class="text-[11px] font-semibold text-[var(--rpg-muted)]">Points de talent</p>
					<p class="text-[14px] font-extrabold text-[var(--rpg-ink)]">
						{Math.max(0, totalPoints - usedPoints)}
						<span class="text-[11px] font-semibold text-[var(--rpg-muted)]"
							>disponibles · {usedPoints}/{totalPoints} utilisés</span
						>
					</p>
				</div>
			</div>
		</div>
	</section>

	<!-- ONGLETS -->
	<nav class="rpg-tabs" aria-label="Sections du QG">
		{#each TABS as t (t.id)}
			{@const TabIcon = t.icon}
			<button
				type="button"
				class={['rpg-tab', tab === t.id ? 'rpg-tab-active' : ''].join(' ')}
				onclick={() => (tab = t.id)}
				aria-pressed={tab === t.id}
			>
				<TabIcon class="size-[15px] shrink-0" strokeWidth={1.9} />
				<span>{t.label}</span>
			</button>
		{/each}
	</nav>

	{#if tab === 'quetes'}
		<!-- QUETES -->
		<section class="rpg-panel">
			<div class="rpg-panel-head">
				<div>
					<h2 class="rpg-title">
						<ScrollText class="size-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" /> Journal des
						quêtes
					</h2>
					<p class="rpg-subtitle">
						Accomplis des actions réelles, récupère ta récompense et fais progresser ton personnage.
					</p>
				</div>
				<div class="rpg-ready-count">
					{allQuests.filter((q) => q.status === 'terminee').length} à récupérer
				</div>
			</div>
			<div class="mt-4 flex flex-wrap gap-2">
				<button
					type="button"
					class={['rpg-filter', questFilter === 'all' ? 'rpg-filter-active' : ''].join(' ')}
					onclick={() => (questFilter = 'all')}>Toutes</button
				>
				{#each Object.entries(CATEGORY_LABEL) as [key, label] (key)}
					<button
						type="button"
						class={['rpg-filter', questFilter === key ? 'rpg-filter-active' : ''].join(' ')}
						onclick={() => (questFilter = key as QuestCategory)}>{label}</button
					>
				{/each}
			</div>
			<div class="mt-4 grid gap-3 lg:grid-cols-2">
				{#each visibleQuests as q (q.def.id)}
					{@const color = CATEGORY_COLOR[q.def.category]}
					<article
						class={[
							'rpg-card rpg-quest',
							q.status === 'terminee' ? 'rpg-quest-ready' : '',
							q.status === 'recuperee' ? 'rpg-quest-done' : ''
						].join(' ')}
						style={`--quest-color:${color}`}
					>
						<div class="flex items-start gap-3">
							<RpgBadge
								emoji={q.def.emoji}
								{color}
								size={48}
								earned={q.status !== 'recuperee'}
								label={q.def.name}
							/>
							<div class="min-w-0 flex-1">
								<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
									<h3 class="text-[14px] leading-tight font-extrabold text-[var(--rpg-ink)]">
										{q.def.name}
									</h3>
									<span class="rpg-difficulty" style={`--diff-color:${color}`}
										>{q.def.difficulty}</span
									>
									<span class="rpg-quest-status">{STATUS_LABEL[q.status]}</span>
								</div>
								<p class="mt-1 text-[12px] leading-snug text-[var(--rpg-muted)]">
									{q.def.description}
								</p>
								<div class="rpg-progress mt-2.5">
									<div
										class="rpg-progress-fill"
										style={`width:${q.progress * 100}%;background:${color}`}
									></div>
								</div>
								<div class="mt-2 flex flex-wrap items-center justify-between gap-2">
									<div class="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
										<span class="rpg-reward">+{q.def.xp} XP</span>
										<span class="rpg-reward">+{q.def.gold} 🪙</span>
										{#if q.def.chest}<span class="rpg-reward"
												>{chestDef(q.def.chest).emoji} {chestDef(q.def.chest).label}</span
											>{/if}
									</div>
									<span class="text-[11px] font-bold text-[var(--rpg-muted)] tabular-nums"
										>{q.value}/{q.def.target}</span
									>
								</div>
							</div>
							{#if q.status === 'terminee'}
								<button
									type="button"
									class="rpg-btn-gold shrink-0"
									onclick={() => claimQuest(q.def)}>Récupérer</button
								>
							{:else if q.status === 'recuperee'}
								<span
									class="grid size-8 shrink-0 place-items-center rounded-full bg-brand/15 text-brand"
									title="Quête récupérée"
								>
									<CircleCheck class="size-4" strokeWidth={1.9} aria-hidden="true" />
								</span>
							{:else if q.status === 'en cours'}
								<span
									class="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--rpg-surface)] text-[var(--rpg-muted)]"
									title="Quête en cours"
								>
									<Hourglass class="size-4" strokeWidth={1.8} aria-hidden="true" />
								</span>
							{:else}
								<span
									class="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--rpg-surface)] text-[var(--rpg-muted)] opacity-70"
									title="Quête disponible"
								>
									<Map class="size-4" strokeWidth={1.8} aria-hidden="true" />
								</span>
							{/if}
						</div>
					</article>
				{/each}
			</div>
		</section>
	{:else if tab === 'butin'}
		<!-- BUTIN -->
		<div class="grid gap-4 xl:grid-cols-[1.05fr_1fr]">
			<section class="rpg-panel">
				<div class="rpg-panel-head">
					<div>
						<h2 class="rpg-title">
							<Gift class="size-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" /> Coffres
						</h2>
						<p class="rpg-subtitle">
							Les quêtes, les montées de niveau et les événements remplissent ton sac de butin.
						</p>
					</div>
				</div>
				<div class="mt-4 grid gap-3 sm:grid-cols-2">
					{#each CHESTS as chest (chest.id)}
						{@const count = rpgStore.state.chests[chest.id] ?? 0}
						<div class="rpg-chest-card" style={`--chest-color:${chest.color}`}>
							<div class="flex items-center gap-3">
								<span class="rpg-chest-emoji" aria-hidden="true">{chest.emoji}</span>
								<div class="min-w-0 flex-1">
									<p class="text-[13px] leading-tight font-extrabold">{chest.label}</p>
									<p class="mt-0.5 text-[11px] font-semibold text-[var(--rpg-muted)]">
										{count} disponible{count > 1 ? 's' : ''}
									</p>
								</div>
							</div>
							<button
								type="button"
								class="rpg-btn-gold mt-3 w-full"
								disabled={count <= 0}
								onclick={() => openChest(chest.id)}
							>
								{count > 0 ? 'Ouvrir le coffre' : 'Aucun coffre'}
							</button>
						</div>
					{/each}
				</div>
				<div
					class="mt-4 rounded-2xl border border-[var(--rpg-line)] bg-[var(--rpg-surface)] px-3.5 py-3"
				>
					<p class="text-[11.5px] font-semibold text-[var(--rpg-muted)]">Raretés possibles</p>
					<div class="mt-2 flex flex-wrap gap-2">
						{#each Object.entries(RARITY_LABEL) as [key, label] (key)}
							<span
								class="rpg-rarity-pill"
								style={`--rarity:${RARITY_COLOR[key as keyof typeof RARITY_COLOR]}`}>{label}</span
							>
						{/each}
					</div>
				</div>
			</section>
			<section class="rpg-panel">
				<div class="rpg-panel-head">
					<div>
						<h2 class="rpg-title">
							<Backpack class="size-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" /> Inventaire
						</h2>
						<p class="rpg-subtitle">
							Titres, avatars, cadres et objets de collection gagnés dans tes coffres.
						</p>
					</div>
					<span class="rpg-ready-count">{ownedCount} objet{ownedCount > 1 ? 's' : ''}</span>
				</div>
				{#if inventoryItems.length === 0}
					<div
						class="mt-5 grid place-items-center rounded-2xl border border-dashed border-[var(--rpg-line)] px-4 py-10 text-center"
					>
						<span class="text-[34px]">🎒</span>
						<p class="mt-2 text-[13px] font-bold">Ton sac est encore vide</p>
						<p class="mt-1 max-w-xs text-[11.5px] text-[var(--rpg-muted)]">
							Ouvre ton coffre de bienvenue ou termine une quête pour commencer la collection.
						</p>
					</div>
				{:else}
					<div class="mt-4 grid gap-3 sm:grid-cols-2">
						{#each inventoryItems as item (item.id)}
							{@const color = RARITY_COLOR[item.rarity]}
							<div class="rpg-item" style={`--rarity:${color}`}>
								<div class="flex items-start gap-3">
									<span class="rpg-item-emoji" aria-hidden="true">{item.emoji}</span>
									<div class="min-w-0 flex-1">
										<div class="flex flex-wrap items-center gap-1.5">
											<p class="text-[12.5px] leading-tight font-extrabold">{item.name}</p>
											<span class="rpg-rarity-pill" style={`--rarity:${color}`}
												>{RARITY_LABEL[item.rarity]}</span
											>
										</div>
										<p class="mt-1 text-[11px] leading-snug text-[var(--rpg-muted)]">
											{item.description}
										</p>
									</div>
								</div>
								{#if canEquip(item)}
									<button
										type="button"
										class="rpg-btn-soft mt-2.5 w-full"
										disabled={isEquipped(item)}
										onclick={() => equip(item)}
									>
										{isEquipped(item) ? '✓ Équipé' : 'Équiper'}
									</button>
								{/if}
							</div>
						{/each}
					</div>
				{/if}
			</section>
		</div>
	{:else if tab === 'talents'}
		<!-- TALENTS -->
		<section class="rpg-panel">
			<div class="rpg-panel-head">
				<div>
					<h2 class="rpg-title">
						<Network class="size-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" /> Arbre de talents
					</h2>
					<p class="rpg-subtitle">
						Chaque niveau de carrière donne un point. Les talents débloquent des titres, des cadres
						et des objets cosmétiques — aucun avantage commercial artificiel.
					</p>
				</div>
				<span class="rpg-ready-count"
					>{Math.max(0, totalPoints - usedPoints)} point{totalPoints - usedPoints > 1 ? 's' : ''} disponible{totalPoints -
						usedPoints >
					1
						? 's'
						: ''}</span
				>
			</div>
			<div class="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
				{#each TALENT_BRANCHES as branch (branch.id)}
					<div class="rpg-branch" style={`--branch-color:${branch.color}`}>
						<div class="flex items-start gap-2.5">
							<span
								class="grid size-9 shrink-0 place-items-center rounded-xl text-[19px]"
								style={`background:${branch.color}22`}
								aria-hidden="true">{branch.emoji}</span
							>
							<div>
								<h3 class="text-[13px] leading-tight font-extrabold">{branch.label}</h3>
								<p class="mt-0.5 text-[10.5px] leading-snug text-[var(--rpg-muted)]">
									{branch.description}
								</p>
							</div>
						</div>
						<div class="mt-3 flex flex-col items-stretch">
							{#each branch.nodes as node, i (node.id)}
								{@const allocated = rpgStore.state.talents.includes(node.id)}
								{@const unlocked =
									i === 0 ? true : rpgStore.state.talents.includes(branch.nodes[i - 1].id)}
								{@const canBuy = !allocated && unlocked && usedPoints < totalPoints}
								<button
									type="button"
									class={[
										'rpg-talent-node',
										allocated ? 'rpg-talent-owned' : '',
										!unlocked ? 'rpg-talent-locked' : ''
									].join(' ')}
									disabled={!canBuy}
									onclick={() => allocate(branch, i)}
									style={`--branch-color:${branch.color}`}
								>
									<RpgBadge
										emoji={node.emoji}
										color={branch.color}
										size={38}
										earned={allocated || canBuy}
										label={node.label}
									/>
									<div class="min-w-0 flex-1 text-left">
										<p class="text-[11.5px] leading-tight font-extrabold">{node.label}</p>
										<p class="mt-0.5 text-[10px] leading-snug text-[var(--rpg-muted)]">
											{allocated
												? 'Talent acquis'
												: !unlocked
													? 'Débloque le talent précédent'
													: canBuy
														? 'Cliquer pour apprendre'
														: 'Points insuffisants'}
										</p>
									</div>
								</button>
								{#if i < branch.nodes.length - 1}
									<div
										class="ml-5 h-3 w-px"
										style={`background:${allocated ? branch.color : 'var(--rpg-line)'}`}
									></div>
								{/if}
							{/each}
						</div>
					</div>
				{/each}
			</div>
			<div
				class="mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--rpg-line)] bg-[var(--rpg-surface)] px-3.5 py-3 text-[11.5px] font-medium text-[var(--rpg-muted)]"
			>
				<span class="text-[17px]">🏛️</span>
				Grades de carrière : {#each RPG_GRADES as g, i (g.level)}<span
						class="font-semibold text-[var(--rpg-ink)]">{g.emoji} {g.title}</span
					>{#if i < RPG_GRADES.length - 1}<span>·</span>{/if}{/each}
			</div>
		</section>
	{:else if tab === 'territoire'}
		<!-- TERRITOIRE -->
		<section class="rpg-panel">
			<div class="rpg-panel-head">
				<div>
					<h2 class="rpg-title">
						<Map class="size-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" /> Territoire
					</h2>
					<p class="rpg-subtitle">
						Chaque secteur se colore à mesure que les portes sont travaillées. Les données viennent
						des portes et visites synchronisées depuis l’appli mobile.
					</p>
				</div>
				<span class="rpg-ready-count"
					>{stats.territory.length} secteur{stats.territory.length > 1 ? 's' : ''}</span
				>
			</div>
			{#if stats.territory.length === 0}
				<div
					class="mt-5 grid place-items-center rounded-2xl border border-dashed border-[var(--rpg-line)] px-4 py-10 text-center"
				>
					<span
						class="grid size-14 place-items-center rounded-2xl bg-[var(--rpg-gold-soft)] text-[var(--rpg-gold)]"
					>
						<Map class="size-6" strokeWidth={1.7} aria-hidden="true" />
					</span>
					<p class="mt-3 text-[13px] font-bold">Territoire encore inexploré</p>
					<p class="mt-1 max-w-sm text-[11.5px] text-[var(--rpg-muted)]">
						Dès que des portes et des visites seront synchronisées depuis l’appli mobile, tes
						secteurs apparaîtront ici.
					</p>
				</div>
			{:else}
				<div class="mt-4 grid gap-3 lg:grid-cols-2">
					{#each stats.territory as sector (sector.key)}
						{@const stateColor =
							sector.state === 'conquis'
								? '#8AB4F8'
								: sector.state === 'maitrise'
									? '#B7D2FF'
									: sector.state === 'prospecte'
										? '#A3A3A3'
										: sector.state === 'exploration'
											? '#A78BFA'
											: '#6B7280'}
						<article class="rpg-card" style={`--sector-color:${stateColor}`}>
							<div class="flex items-start justify-between gap-3">
								<div class="min-w-0">
									<h3 class="flex items-center gap-2 text-[14px] leading-tight font-extrabold">
										<span class="text-[17px]">{SECTOR_STATE_EMOJI[sector.state]}</span><span
											class="truncate">{sector.name}</span
										>
									</h3>
									<p class="mt-1 text-[11px] font-semibold" style={`color:${stateColor}`}>
										{SECTOR_STATE_LABEL[sector.state]}
									</p>
								</div>
								<span
									class="rounded-full px-2.5 py-1 text-[11px] font-extrabold tabular-nums"
									style={`background:${stateColor}20;color:${stateColor}`}
									>{Math.round(sector.penetration * 100)} %</span
								>
							</div>
							<div class="rpg-progress mt-3">
								<div
									class="rpg-progress-fill"
									style={`width:${sector.penetration * 100}%;background:${stateColor}`}
								></div>
							</div>
							<div class="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
								<div class="rpg-sector-stat">
									<span class="rpg-sector-value">{sector.total}</span><span class="rpg-sector-label"
										>maisons</span
									>
								</div>
								<div class="rpg-sector-stat">
									<span class="rpg-sector-value">{sector.visited}</span><span
										class="rpg-sector-label">prospectées</span
									>
								</div>
								<div class="rpg-sector-stat">
									<span class="rpg-sector-value">{sector.remaining}</span><span
										class="rpg-sector-label">restantes</span
									>
								</div>
								<div class="rpg-sector-stat">
									<span class="rpg-sector-value">{sector.questions}</span><span
										class="rpg-sector-label">conversations</span
									>
								</div>
								<div class="rpg-sector-stat">
									<span class="rpg-sector-value">{sector.rdv} · {sector.sales}</span><span
										class="rpg-sector-label">RDV · ventes</span
									>
								</div>
							</div>
						</article>
					{/each}
				</div>
			{/if}
		</section>
	{:else}
		<!-- EXPLOITS -->
		<div class="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
			<section class="rpg-panel">
				<div class="rpg-panel-head">
					<div>
						<h2 class="rpg-title">
							<BarChart3 class="size-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" /> Statistiques
							personnelles
						</h2>
						<p class="rpg-subtitle">Tes chiffres réels de terrain, sans majoration.</p>
					</div>
				</div>
				<div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
					<div class="rpg-metric">
						<span class="rpg-metric-emoji">💬</span><span class="rpg-metric-value"
							>{metrics.totalQuestions}</span
						><span class="rpg-metric-label">questions posées</span>
					</div>
					<div class="rpg-metric">
						<span class="rpg-metric-emoji">🤝</span><span class="rpg-metric-value"
							>{metrics.totalContacts}</span
						><span class="rpg-metric-label">contacts obtenus</span>
					</div>
					<div class="rpg-metric">
						<span class="rpg-metric-emoji">📅</span><span class="rpg-metric-value"
							>{metrics.totalRdv}</span
						><span class="rpg-metric-label">RDV décrochés</span>
					</div>
					<div class="rpg-metric">
						<span class="rpg-metric-emoji">💰</span><span class="rpg-metric-value"
							>{metrics.totalSales}</span
						><span class="rpg-metric-label">ventes signées</span>
					</div>
					<div class="rpg-metric">
						<span class="rpg-metric-emoji">🚪</span><span class="rpg-metric-value"
							>{metrics.totalDoors}</span
						><span class="rpg-metric-label">portes travaillées</span>
					</div>
					<div class="rpg-metric">
						<span class="rpg-metric-emoji">🗺️</span><span class="rpg-metric-value"
							>{metrics.totalSectors}</span
						><span class="rpg-metric-label">secteurs explorés</span>
					</div>
					<div class="rpg-metric">
						<span class="rpg-metric-emoji">🔥</span><span class="rpg-metric-value"
							>{metrics.recordQuestionsDay}</span
						><span class="rpg-metric-label">record de questions / jour</span>
					</div>
					<div class="rpg-metric">
						<span class="rpg-metric-emoji">🌱</span><span class="rpg-metric-value"
							>{metrics.trainingSteps}</span
						><span class="rpg-metric-label">étapes de formation validées</span>
					</div>
					<div class="rpg-metric">
						<span class="rpg-metric-emoji">👑</span><span class="rpg-metric-value"
							>{career.level}</span
						><span class="rpg-metric-label">niveau de carrière</span>
					</div>
				</div>
			</section>
			<section class="rpg-panel">
				<div class="rpg-panel-head">
					<div>
						<h2 class="rpg-title">
							<Medal class="size-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" /> Historique des
							exploits
						</h2>
						<p class="rpg-subtitle">
							Chaque quête récupérée, coffre ouvert et talent appris laisse une trace.
						</p>
					</div>
				</div>
				{#if rpgStore.state.history.length === 0}
					<div
						class="mt-5 grid place-items-center rounded-2xl border border-dashed border-[var(--rpg-line)] px-4 py-10 text-center"
					>
						<span class="text-[34px]">📜</span>
						<p class="mt-2 text-[13px] font-bold">Aucun exploit enregistré</p>
						<p class="mt-1 max-w-xs text-[11.5px] text-[var(--rpg-muted)]">
							Récupère une quête ou ouvre ton premier coffre pour écrire le début de ta légende.
						</p>
					</div>
				{:else}
					<ol class="mt-4 space-y-2.5">
						{#each rpgStore.state.history as entry (entry.id)}
							<li
								class="flex items-start gap-3 rounded-2xl border border-[var(--rpg-line)] bg-[var(--rpg-surface)] px-3.5 py-2.5"
							>
								<span
									class="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--rpg-gold-soft)] text-[17px]"
									aria-hidden="true">{entry.emoji}</span
								>
								<div class="min-w-0 flex-1">
									<p class="text-[12px] leading-tight font-extrabold">{entry.title}</p>
									<p class="mt-0.5 text-[11px] text-[var(--rpg-muted)]">{entry.detail}</p>
								</div>
								<time
									class="shrink-0 text-[10px] font-semibold text-[var(--rpg-muted)] tabular-nums"
									>{new Date(entry.ts).toLocaleDateString('fr-FR', {
										day: '2-digit',
										month: 'short'
									})}</time
								>
							</li>
						{/each}
					</ol>
				{/if}
			</section>
		</div>
	{/if}
</div>

{#if toast}
	<div class="rpg-toast" role="status">
		<span class="text-[18px]" aria-hidden="true">{toast.emoji}</span>
		<span>{toast.text}</span>
	</div>
{/if}

{#if levelUp}
	<div class="rpg-overlay" role="dialog" aria-modal="true" aria-label="Montée de niveau">
		<div class="rpg-reveal rpg-levelup-card">
			<p class="rpg-eyebrow text-center">Niveau supérieur</p>
			<div class="mt-3 flex justify-center">
				<RpgBadge
					emoji={levelUp.grade.emoji}
					color="#8AB4F8"
					size={108}
					label={`Grade ${levelUp.grade.title}`}
				/>
			</div>
			<h2 class="mt-4 text-center text-[26px] font-black tracking-[-0.03em]">
				Niveau {levelUp.level}
			</h2>
			<p class="mt-1 text-center text-[15px] font-extrabold text-[var(--rpg-gold)]">
				{levelUp.grade.title}
			</p>
			<p class="mt-2 text-center text-[12px] text-[var(--rpg-muted)]">
				Ta carrière progresse. Un butin de montée rejoint ton sac.
			</p>
			<div class="mt-4 flex flex-wrap justify-center gap-2">
				{#each levelUp.chests as chest (chest)}
					<span class="rpg-reward">{chestDef(chest).emoji} {chestDef(chest).label}</span>
				{/each}
			</div>
			<button type="button" class="rpg-btn-gold mt-5 w-full" onclick={() => (levelUp = null)}
				>Continuer l’aventure</button
			>
		</div>
	</div>
{/if}

{#if opening}
	{@const reward = opening.reward}
	{@const chest = chestDef(opening.chest)}
	{@const rarityColor = RARITY_COLOR[reward.item.rarity]}
	<div
		class="rpg-overlay"
		role="dialog"
		aria-modal="true"
		aria-label={`Ouverture de ${chest.label}`}
	>
		<div
			class="rpg-reveal rpg-chest-modal"
			style={`--chest-color:${chest.color};--rarity:${rarityColor}`}
		>
			<p class="rpg-eyebrow text-center">Ouverture du coffre</p>
			{#if opening.step < 2}
				<div class="mt-5 grid place-items-center">
					<div
						class={[
							'rpg-opening-chest',
							opening.step === 0 ? 'rpg-chest-shake' : 'rpg-chest-burst'
						].join(' ')}
						aria-hidden="true"
					>
						{chest.emoji}
					</div>
					<div class="rpg-opening-rays" aria-hidden="true"></div>
				</div>
				<p class="mt-5 text-center text-[14px] font-bold text-[var(--rpg-gold)]">
					Le coffre s’ouvre…
				</p>
				<p class="mt-1 text-center text-[11.5px] text-[var(--rpg-muted)]">La rareté se révèle</p>
			{:else}
				<div class="mt-4 flex justify-center">
					<RpgBadge
						emoji={reward.item.emoji}
						color={rarityColor}
						size={100}
						label={reward.item.name}
					/>
				</div>
				<p
					class="mt-3 text-center text-[11px] font-black tracking-[0.18em] uppercase"
					style={`color:${rarityColor}`}
				>
					{RARITY_LABEL[reward.item.rarity]}
				</p>
				<h2 class="mt-1 text-center text-[22px] leading-tight font-black tracking-[-0.03em]">
					{reward.item.name}
				</h2>
				<p class="mt-1.5 text-center text-[12px] leading-snug text-[var(--rpg-muted)]">
					{reward.item.description}
				</p>
				<p class="mt-2 text-center text-[11px] font-bold text-[var(--rpg-gold)]">
					{reward.isNew ? '✨ Nouvel objet ajouté au profil' : 'Doublon transformé en pièces'}
				</p>
				<button type="button" class="rpg-btn-gold mt-5 w-full" onclick={closeOpening}
					>Récupérer</button
				>
			{/if}
		</div>
	</div>
{/if}

<style>
	.rpg-page {
		/* Flat Noir : surfaces tonales #0D0D0F / graphite froid, accent bleu doux. */
		--rpg-bg: #131316;
		--rpg-panel: #1b1b20;
		--rpg-surface: #25252c;
		--rpg-line: #25252c;
		--rpg-ink: #f5f5f7;
		--rpg-muted: #a6a6b2;
		--rpg-gold: #8ab4f8;
		--rpg-gold-soft: rgba(138, 180, 248, 0.14);
		--rpg-gold-line: rgba(138, 180, 248, 0.3);
		--rpg-blue: #b7d2ff;
		--rpg-on-gold: #0b1b33;
		color: var(--rpg-ink);
	}
	:global(.light) .rpg-page {
		--rpg-bg: #ffffff;
		--rpg-panel: #f5f7fb;
		--rpg-surface: #eaedf4;
		--rpg-line: #e2e5ee;
		--rpg-ink: #101218;
		--rpg-muted: #545b6c;
		--rpg-gold: #2563eb;
		--rpg-gold-soft: rgba(37, 99, 235, 0.1);
		--rpg-gold-line: rgba(37, 99, 235, 0.25);
		--rpg-blue: #60a5fa;
		--rpg-on-gold: #ffffff;
	}
	.rpg-hero {
		background: var(--rpg-panel);
		color: var(--rpg-ink);
	}
	.rpg-orb,
	.rpg-orb-gold,
	.rpg-orb-blue {
		display: none;
	}
	.rpg-eyebrow {
		font-size: 10.5px;
		font-weight: 800;
		letter-spacing: 0.15em;
		text-transform: uppercase;
		color: var(--rpg-muted);
	}
	.rpg-avatar {
		display: grid;
		place-items: center;
		width: 84px;
		height: 84px;
		flex-shrink: 0;
		border-radius: 24px;
		background: var(--rpg-surface);
	}
	.rpg-level-pill {
		border-radius: 9999px;
		background: var(--rpg-gold-soft);
		padding: 2px 8px;
		font-size: 10.5px;
		font-weight: 800;
	}
	.rpg-stat {
		display: flex;
		min-width: 86px;
		flex-direction: column;
		align-items: flex-start;
		gap: 1px;
		border-radius: 16px;
		background: var(--rpg-surface);
		padding: 8px 11px;
		line-height: 1.15;
	}
	.rpg-stat-icon {
		display: inline-flex;
		align-items: center;
		color: var(--rpg-gold);
	}
	.rpg-stat-value {
		font-size: 16px;
		font-weight: 900;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
	}
	.rpg-stat-label {
		font-size: 9.5px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--rpg-muted);
	}
	.rpg-tabs {
		display: flex;
		gap: 6px;
		overflow-x: auto;
		padding: 4px;
		border-radius: 9999px;
		background: var(--rpg-panel);
		scrollbar-width: none;
	}
	.rpg-tabs::-webkit-scrollbar {
		display: none;
	}
	.rpg-tab {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		flex-shrink: 0;
		border-radius: 9999px;
		padding: 8px 14px;
		font-size: 12px;
		font-weight: 700;
		color: var(--rpg-muted);
		transition:
			background-color 160ms ease,
			color 160ms ease;
	}
	.rpg-tab:hover {
		background: var(--rpg-surface);
		color: var(--rpg-ink);
	}
	.rpg-tab-active,
	.rpg-tab-active:hover {
		background: var(--rpg-gold);
		color: var(--rpg-on-gold);
	}
	.rpg-panel {
		border-radius: 24px;
		background: var(--rpg-panel);
		padding: 18px;
	}
	.rpg-panel-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 10px;
	}
	.rpg-title {
		display: flex;
		align-items: center;
		gap: 8px;
		font-family: var(--font-display);
		font-size: 19px;
		font-weight: 600;
		letter-spacing: -0.025em;
		color: var(--rpg-ink);
	}
	.rpg-title :global(svg) {
		color: var(--rpg-gold);
	}
	.rpg-subtitle {
		margin-top: 3px;
		max-width: 640px;
		font-size: 11.5px;
		font-weight: 500;
		line-height: 1.45;
		color: var(--rpg-muted);
	}
	.rpg-ready-count {
		border-radius: 9999px;
		background: var(--rpg-gold-soft);
		color: var(--rpg-gold);
		padding: 5px 10px;
		font-size: 11px;
		font-weight: 800;
		white-space: nowrap;
	}
	.rpg-filter {
		border-radius: 9999px;
		background: var(--rpg-surface);
		color: var(--rpg-muted);
		padding: 6px 12px;
		font-size: 11.5px;
		font-weight: 700;
		transition:
			background-color 150ms ease,
			color 150ms ease;
	}
	.rpg-filter:hover {
		color: var(--rpg-ink);
	}
	.rpg-filter-active,
	.rpg-filter-active:hover {
		background: var(--rpg-gold);
		color: var(--rpg-on-gold);
	}
	.rpg-card {
		border-radius: 18px;
		background: var(--rpg-surface);
		padding: 13px;
		transition: background-color 180ms ease;
	}
	.rpg-quest:hover {
		background: color-mix(in srgb, var(--quest-color) 10%, var(--rpg-surface));
	}
	.rpg-quest-ready {
		background: color-mix(in srgb, var(--quest-color) 14%, var(--rpg-surface));
	}
	.rpg-quest-done {
		opacity: 0.7;
	}
	.rpg-difficulty {
		border-radius: 9999px;
		background: color-mix(in srgb, var(--diff-color) 18%, transparent);
		color: var(--diff-color);
		padding: 1.5px 7px;
		font-size: 9.5px;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}
	.rpg-quest-status {
		border-radius: 9999px;
		background: color-mix(in srgb, var(--rpg-ink) 8%, transparent);
		color: var(--rpg-muted);
		padding: 1.5px 7px;
		font-size: 9.5px;
		font-weight: 700;
	}
	.rpg-progress {
		height: 6px;
		overflow: hidden;
		border-radius: 9999px;
		background: color-mix(in srgb, var(--rpg-ink) 10%, transparent);
	}
	.rpg-progress-lg {
		height: 10px;
	}
	.rpg-progress-fill {
		height: 100%;
		border-radius: inherit;
		transition: width 500ms cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.rpg-progress-gold {
		background: var(--rpg-gold);
	}
	.rpg-reward {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		border-radius: 9999px;
		background: var(--rpg-gold-soft);
		color: var(--rpg-gold);
		padding: 2px 7px;
		font-size: 10px;
		font-weight: 800;
		white-space: nowrap;
	}
	.rpg-btn-gold {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: 9999px;
		background: var(--rpg-gold);
		color: var(--rpg-on-gold);
		padding: 7px 12px;
		font-size: 11px;
		font-weight: 900;
		line-height: 1.1;
		transition:
			background-color 160ms ease,
			transform 120ms ease;
	}
	.rpg-btn-gold:hover:not(:disabled) {
		background: color-mix(in srgb, var(--rpg-gold) 86%, white);
		transform: translateY(-1px);
	}
	.rpg-btn-gold:active:not(:disabled) {
		transform: scale(0.97);
	}
	.rpg-btn-gold:disabled {
		cursor: not-allowed;
		background: var(--rpg-surface);
		color: var(--rpg-muted);
	}
	.rpg-btn-soft {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: 9999px;
		background: var(--rpg-panel);
		color: var(--rpg-ink);
		padding: 6px 11px;
		font-size: 11px;
		font-weight: 800;
		transition:
			background-color 150ms ease,
			color 150ms ease;
	}
	.rpg-btn-soft:hover:not(:disabled) {
		color: var(--rpg-gold);
	}
	.rpg-btn-soft:disabled {
		cursor: default;
		color: var(--rpg-gold);
		background: var(--rpg-gold-soft);
	}
	.rpg-chest-card {
		border-radius: 18px;
		background: color-mix(in srgb, var(--chest-color) 10%, var(--rpg-surface));
		padding: 13px;
	}
	.rpg-chest-emoji {
		font-size: 34px;
		line-height: 1;
	}
	.rpg-rarity-pill {
		border-radius: 9999px;
		background: color-mix(in srgb, var(--rarity) 18%, transparent);
		color: var(--rarity);
		padding: 1.5px 7px;
		font-size: 9.5px;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		white-space: nowrap;
	}
	.rpg-item {
		border-radius: 18px;
		background: color-mix(in srgb, var(--rarity) 9%, var(--rpg-surface));
		padding: 12px;
	}
	.rpg-item-emoji {
		display: grid;
		place-items: center;
		width: 42px;
		height: 42px;
		flex-shrink: 0;
		border-radius: 14px;
		background: color-mix(in srgb, var(--rarity) 18%, transparent);
		font-size: 23px;
	}
	.rpg-branch {
		border-radius: 20px;
		background: color-mix(in srgb, var(--branch-color) 8%, var(--rpg-surface));
		padding: 12px;
	}
	.rpg-talent-node {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 9px;
		border-radius: 14px;
		background: var(--rpg-panel);
		padding: 7px 8px;
		transition:
			background-color 160ms ease,
			transform 160ms ease;
	}
	.rpg-talent-node:hover:not(:disabled) {
		transform: translateY(-1px);
		background: color-mix(in srgb, var(--branch-color) 12%, var(--rpg-panel));
	}
	.rpg-talent-node:disabled {
		cursor: default;
		opacity: 0.72;
	}
	.rpg-talent-owned {
		background: color-mix(in srgb, var(--branch-color) 12%, var(--rpg-panel));
		opacity: 1 !important;
	}
	.rpg-talent-locked {
		opacity: 0.48 !important;
	}
	.rpg-sector-stat {
		display: flex;
		flex-direction: column;
		gap: 1px;
		border-radius: 12px;
		background: color-mix(in srgb, var(--rpg-ink) 5%, transparent);
		padding: 6px 7px;
	}
	.rpg-sector-value {
		font-size: 13px;
		font-weight: 900;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}
	.rpg-sector-label {
		font-size: 9px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--rpg-muted);
		line-height: 1.2;
	}
	.rpg-metric {
		display: flex;
		flex-direction: column;
		gap: 2px;
		border-radius: 16px;
		background: var(--rpg-surface);
		padding: 11px;
	}
	.rpg-metric-emoji {
		font-size: 17px;
	}
	.rpg-metric-value {
		font-size: 22px;
		font-weight: 900;
		letter-spacing: -0.03em;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}
	.rpg-metric-label {
		font-size: 10px;
		font-weight: 600;
		color: var(--rpg-muted);
		line-height: 1.25;
	}
	.rpg-toast {
		position: fixed;
		right: 20px;
		bottom: 20px;
		z-index: 120;
		display: flex;
		align-items: center;
		gap: 8px;
		border-radius: 9999px;
		background: var(--rpg-panel);
		color: var(--rpg-ink);
		padding: 10px 16px;
		font-size: 12px;
		font-weight: 700;
		animation: rpg-toast-in 240ms cubic-bezier(0.2, 0.9, 0.2, 1);
	}
	.rpg-overlay {
		position: fixed;
		inset: 0;
		z-index: 130;
		display: grid;
		place-items: center;
		padding: 20px;
		background: rgba(0, 0, 0, 0.72);
	}
	.rpg-reveal {
		animation: rpg-pop 300ms cubic-bezier(0.16, 1, 0.3, 1);
	}
	.rpg-levelup-card,
	.rpg-chest-modal {
		width: min(100%, 390px);
		border-radius: 28px;
		background: var(--rpg-panel);
		padding: 22px;
		color: var(--rpg-ink);
	}
	.rpg-chest-modal {
		background: color-mix(in srgb, var(--rarity) 8%, var(--rpg-panel));
	}
	.rpg-opening-chest {
		font-size: 96px;
		line-height: 1;
	}
	.rpg-chest-shake {
		animation: rpg-shake 0.62s ease-in-out infinite;
	}
	.rpg-chest-burst {
		animation: rpg-burst 0.7s cubic-bezier(0.2, 0.9, 0.3, 1) forwards;
	}
	.rpg-opening-rays {
		display: none;
	}
	@keyframes rpg-toast-in {
		from {
			opacity: 0;
			transform: translateY(12px) scale(0.96);
		}
		to {
			opacity: 1;
			transform: translateY(0) scale(1);
		}
	}
	@keyframes rpg-pop {
		from {
			opacity: 0;
			transform: translateY(16px) scale(0.9);
		}
		to {
			opacity: 1;
			transform: translateY(0) scale(1);
		}
	}
	@keyframes rpg-shake {
		0%,
		100% {
			transform: rotate(0deg) scale(1);
		}
		20% {
			transform: rotate(-8deg) scale(1.04);
		}
		40% {
			transform: rotate(8deg) scale(1.04);
		}
		60% {
			transform: rotate(-6deg) scale(1.07);
		}
		80% {
			transform: rotate(6deg) scale(1.07);
		}
	}
	@keyframes rpg-burst {
		0% {
			transform: scale(1.08);
			filter: brightness(1);
		}
		40% {
			transform: scale(1.5);
			filter: brightness(2.4);
		}
		100% {
			transform: scale(0.1);
			opacity: 0;
			filter: brightness(3);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.rpg-reveal,
		.rpg-opening-chest,
		.rpg-toast {
			animation: none !important;
		}
		.rpg-progress-fill {
			transition: none;
		}
	}
</style>
