<script lang="ts">
	import { ArrowRight, ShieldCheck, Sparkles, Star, Store, Trophy } from '@lucide/svelte';
	import { useQuery } from 'convex-svelte';
	import { api } from '../../../convex/_generated/api.js';
	import { authState } from '$lib/auth-state.svelte';
	import { Card, CardContent } from '$lib/components/ui/card/index.js';
	import QgRankBadge from '$lib/components/qg/QgRankBadge.svelte';
	import HCoin from '$lib/components/qg/HCoin.svelte';
	import MissionsHebdo from '$lib/components/dashboard/missions-hebdo.svelte';
	import { qgRankColor, qgRankLabel } from '$lib/qg-style';

	const profil = useQuery(api.qg.monProfil, () => (authState.isAuthenticated ? {} : 'skip'));
	let periodeRecap = $state<'semaine' | 'mois' | 'tout'>('semaine');
	const classement = useQuery(api.qg.classement, () =>
		authState.isAuthenticated ? { periode: periodeRecap } : 'skip'
	);
	const collectif = useQuery(api.qg.collectif, () => (authState.isAuthenticated ? {} : 'skip'));

	const p = $derived(profil.data);
	const c = $derived(collectif.data);
	const lignes = $derived((classement.data?.classement ?? []) as any[]);
	const maxXp = $derived(lignes[0]?.total ?? 0);
	const podium = $derived([lignes[1], lignes[0], lignes[2]].filter(Boolean));
	const maPosition = $derived(
		p?.userId ? lignes.findIndex((m) => String(m.userId) === String(p.userId)) + 1 : 0
	);
	const niveau = $derived(p?.level ?? 1);
	const teinteRang = $derived(qgRankColor(niveau));
	const pourcentage = $derived(Math.round(Math.max(0, Math.min(1, p?.progress ?? 0)) * 100));

	const libellePeriode = $derived(
		periodeRecap === 'semaine' ? 'semaine' : periodeRecap === 'mois' ? 'ce mois' : 'tout temps'
	);
	function initiales(nom: string): string {
		return nom
			.trim()
			.split(/\s+/)
			.map((mot) => mot[0] ?? '')
			.slice(0, 2)
			.join('')
			.toUpperCase();
	}
	function toneRang(rang: number): 'gold' | 'silver' | 'bronze' {
		return rang === 1 ? 'gold' : rang === 2 ? 'silver' : 'bronze';
	}
</script>

<section class="space-y-3" aria-labelledby="recap-chasseur-titre">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1
				id="recap-chasseur-titre"
				class="mt-1 font-display text-[24px] leading-tight font-extrabold tracking-[-0.03em] text-foreground"
			>
				Ton rang de chasseur
			</h1>
			<p class="mt-1 text-[12px] text-muted-foreground">
				Ton rang, tes crédits et la course de l’agence en un coup d’œil.
			</p>
		</div>
		<a
			href="/qg"
			class="qg-chunky-btn qg-chunky-btn-gold inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[12px] font-black"
			>Ouvrir le QG <ArrowRight class="size-3.5" strokeWidth={2.1} /></a
		>
	</div>

	<div class="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.05fr_0.95fr_0.95fr]">
		<Card
			class="qg-game-card relative gap-0 overflow-hidden rounded-[24px] border py-0"
			style={`--qg-accent:${teinteRang};`}
		>
			<CardContent class="relative p-5">
				<div class="flex items-center justify-between gap-2">
					<p
						class="min-w-0 truncate text-[9.5px] font-extrabold tracking-[0.09em] uppercase"
						style={`color:${teinteRang}`}
					>
						{qgRankLabel(niveau)}
					</p>
					{#if maPosition > 0}
						<span
							class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-card2 px-2 py-1 pr-2.5 text-[10.5px] font-bold whitespace-nowrap text-muted-foreground"
						>
							<QgRankBadge
								label={String(maPosition)}
								tone={maPosition <= 3 ? toneRang(maPosition) : 'blue'}
								size={24}
							/>
							{maPosition === 1 ? '1er' : `${maPosition}e`} de l’agence
						</span>
					{/if}
				</div>
				<div class="mt-2 flex min-w-0 items-center gap-3.5">
					<QgRankBadge label={String(niveau)} color={teinteRang} size={72} />
					<div class="min-w-0">
						<h2 class="font-display text-[21px] leading-tight font-extrabold text-foreground">
							{p?.title ?? 'Débutant'}
						</h2>
						<div class="mt-2 flex flex-wrap items-center gap-1.5">
							<span
								class="inline-flex items-center gap-1 rounded-full border border-line/70 bg-card px-2 py-1 text-[10.5px] font-extrabold text-foreground tabular-nums"
								><Star class="size-3 text-amber-500" strokeWidth={2} /> {p?.xpTotal ?? 0} XP</span
							>
							<span
								class="inline-flex items-center gap-1 rounded-full border border-line/70 bg-card px-2 py-1 text-[10.5px] font-bold text-muted-foreground tabular-nums"
								><HCoin size={13} />
								{p?.credits ?? 0} H-Coins</span
							>
						</div>
					</div>
				</div>
				<div class="mt-4">
					<div class="h-2 overflow-hidden rounded-full bg-card2">
						<div
							class="h-full rounded-full transition-[width]"
							style={`width:${pourcentage}%;background:linear-gradient(90deg,color-mix(in srgb, ${teinteRang} 65%, white),${teinteRang});`}
						></div>
					</div>
					<p class="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
						<ShieldCheck class="size-3.5" style={`color:${teinteRang}`} strokeWidth={2} />
						{#if p?.next}Encore <span class="font-bold text-foreground">{p.xpToNext} XP</span> pour
							le palier {p.next.level} · {p.next.title}{:else}Palier maximal atteint{/if}
					</p>
				</div>
				<div class="mt-4 grid grid-cols-3 gap-2">
					<div class="rounded-2xl bg-card2 px-3 py-2.5">
						<p class="text-[10px] font-semibold text-muted-foreground">H-Coins</p>
						<p class="mt-1 text-[19px] leading-none font-extrabold text-foreground tabular-nums">
							{p?.credits ?? 0}
						</p>
					</div>
					<div class="rounded-2xl bg-violet-500/[0.07] px-3 py-2.5">
						<p class="text-[10px] font-semibold text-violet-600 dark:text-violet-300">
							Caisse collective
						</p>
						<p
							class="mt-1 text-[19px] leading-none font-extrabold text-violet-600 tabular-nums dark:text-violet-300"
						>
							{c?.credits ?? 0}
						</p>
					</div>
					<div class="rounded-2xl bg-card2 px-3 py-2.5">
						<p class="text-[10px] font-semibold text-muted-foreground">XP totale</p>
						<p class="mt-1 text-[19px] leading-none font-extrabold text-brand tabular-nums">
							{p?.xpTotal ?? 0}
						</p>
					</div>
				</div>
			</CardContent>
		</Card>

		<Card
			class="qg-game-card gap-0 overflow-hidden rounded-[24px] border py-0"
			style="--qg-accent:#F59E0B;"
		>
			<CardContent class="relative p-5">
				<div class="flex items-start justify-between gap-3">
					<div>
						<p
							class="flex items-center gap-1.5 text-[10px] font-bold tracking-wide whitespace-nowrap text-muted-foreground uppercase"
						>
							<Trophy class="size-3.5 shrink-0 text-amber-500" strokeWidth={2} /> Classement · {libellePeriode}
						</p>
					</div>
					<a
						href="/qg"
						class="shrink-0 text-[10.5px] font-bold whitespace-nowrap text-brand hover:underline"
						>Voir le classement</a
					>
				</div>
				<div class="qg-period-tabs mt-3 flex w-fit items-center gap-1 whitespace-nowrap">
					{#each [{ id: 'semaine', label: 'Semaine' }, { id: 'mois', label: 'Mois' }, { id: 'tout', label: 'Tout' }] as option (option.id)}
						<button
							type="button"
							class={[
								'qg-tab-btn px-2.5 py-1 text-[10.5px] font-black',
								periodeRecap === option.id
									? 'qg-tab-active'
									: 'text-muted-foreground hover:text-foreground'
							].join(' ')}
							onclick={() => (periodeRecap = option.id as 'semaine' | 'mois' | 'tout')}
							>{option.label}</button
						>
					{/each}
				</div>
				{#if maxXp > 0}
					<div class="mt-4 grid grid-cols-3 items-end gap-2 sm:gap-4">
						{#each podium as membre (membre.userId)}
							<div
								class="qg-rarity-card flex min-w-0 flex-col items-center rounded-2xl border px-2 py-3"
								style={`--qg-accent:${membre.rang === 1 ? '#F5C84B' : membre.rang === 2 ? '#9CA9B8' : '#B87333'};`}
							>
								{#if membre.rang === 1}<span class="mb-0.5 text-[18px] leading-none">👑</span
									>{:else}<span class="mb-0.5 h-[18px]"></span>{/if}
								<QgRankBadge
									label={initiales(membre.name)}
									tone={toneRang(membre.rang)}
									size={membre.rang === 1 ? 68 : 54}
								/>
								<p class="mt-2 w-full truncate text-center text-[12px] font-bold text-foreground">
									{membre.name}
								</p>
								<p class="text-[11.5px] font-extrabold text-brand tabular-nums">
									{membre.total} XP
								</p>
							</div>
						{/each}
					</div>
				{:else}
					<div class="mt-5 flex flex-col items-center rounded-2xl bg-card2 px-5 py-8 text-center">
						<div class="flex items-end gap-2 opacity-90">
							<QgRankBadge label="2" tone="silver" size={48} /><QgRankBadge
								label="1"
								tone="gold"
								size={62}
							/><QgRankBadge label="3" tone="bronze" size={48} />
						</div>
						<p class="mt-3 text-[12.5px] font-bold text-foreground">
							À qui le premier rang {libellePeriode === 'semaine'
								? 'cette semaine'
								: libellePeriode === 'ce mois'
									? 'ce mois-ci'
									: 'sur cette période'} ?
						</p>
						<p class="mt-1 max-w-xs text-[11.5px] leading-relaxed text-muted-foreground">
							Chaque porte travaillée, vente ou étape de progression validée fait monter l’équipe.
						</p>
					</div>
				{/if}
			</CardContent>
		</Card>
		<div class="md:col-span-2 xl:col-span-1">
			<MissionsHebdo />
		</div>
	</div>
</section>
