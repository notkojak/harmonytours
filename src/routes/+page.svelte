<script lang="ts">
	import { ArrowRight, SlidersHorizontal, Trophy } from '@lucide/svelte';
	import { useQuery } from 'convex-svelte';
	import { api } from '../convex/_generated/api.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import BlockingDossiers from '$lib/components/dashboard/blocking-dossiers.svelte';
	import DashboardHero from '$lib/components/dashboard/dashboard-hero.svelte';
	import ObjectivesDialog from '$lib/components/ObjectivesDialog.svelte';
	import TeamMembersTable from '$lib/components/dashboard/team-members-table.svelte';
	import type { TeamMember } from '$lib/data/dashboard';
	import PageGlyph from '$lib/components/brand/PageGlyph.svelte';
	import VentesList from '$lib/components/dashboard/ventes-list.svelte';
	import ZonePreview from '$lib/components/dashboard/zone-preview.svelte';
	import { statsPeriod } from '$lib/stats-period.svelte';
	import { authState } from '$lib/auth-state.svelte';

	const statsTitle = $derived(
		statsPeriod.period === 'mois'
			? 'Statistiques du mois'
			: statsPeriod.period === 'semaine'
				? 'Statistiques de la semaine'
				: 'Statistiques du jour'
	);

	// Membres visibles : actifs + virés pendant la période choisie (jour / semaine
	// / mois autour de la date sélectionnée dans le Topbar).
	const team = useQuery(api.employes.listTeamMembers, () =>
		authState.isAuthenticated ? { period: statsPeriod.period, date: statsPeriod.date } : 'skip'
	);
	const teamLoading = $derived(authState.isAuthenticated && team.isLoading);
	// On garde les dernières données (pas de « Aucun membre » clignotant au
	// changement de période).
	let teamMembers = $state<TeamMember[]>([]);
	$effect(() => {
		if (team.data) teamMembers = team.data;
	});
	const members = $derived(teamMembers);

	// Objectifs mensuels : réservés au directeur d'agence.
	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));
	const canEditObjectifs = $derived(
		['administrateur', 'directeur de zone', "directeur d'agence"].includes(profile.data?.role ?? '')
	);
	const statsMonth = $derived(statsPeriod.date.slice(0, 7));
	let objectifsOpen = $state(false);
</script>

<div class="space-y-4">
	<!-- Accueil du jour : présentation + météo horaire -->
	<DashboardHero date={statsPeriod.date} />

	<!-- Entrée dans l’univers RPG : le QG du chasseur -->
	<a
		href="/rpg"
		class="group relative flex flex-col gap-4 overflow-hidden rounded-[24px] bg-card px-5 py-4 no-underline transition-colors duration-200 hover:bg-card2 sm:flex-row sm:items-center"
	>
		<div class="relative flex min-w-0 flex-1 items-center gap-4">
			<span
				class="grid size-[52px] shrink-0 place-items-center rounded-[16px] bg-[#8AB4F8] text-[#0B1B33]"
			>
				<Trophy class="size-6" strokeWidth={1.9} />
			</span>
			<div class="min-w-0 flex-1">
				<p class="text-[9.5px] font-bold tracking-[0.2em] text-brand uppercase">
					Aventure & progression
				</p>
				<p
					class="mt-1 font-display text-[18px] leading-tight font-semibold tracking-[-0.025em] text-foreground"
				>
					QG du chasseur
				</p>
				<p class="mt-1 text-[12px] leading-snug font-medium text-muted-foreground">
					Quêtes, butin, talents et territoire : transforme ta prospection en aventure.
				</p>
			</div>
		</div>
		<span
			class="relative inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-full bg-brand px-4 py-2.5 text-[12px] font-bold tracking-[0.01em] text-primary-foreground transition-colors group-hover:bg-brand-strong sm:w-auto"
		>
			Ouvrir le QG
			<ArrowRight
				class="size-3.5 transition-transform group-hover:translate-x-0.5"
				strokeWidth={2.1}
			/>
		</span>
	</a>

	<!-- Dossiers bloquants (carte masquée si aucun dossier en erreur) -->
	<BlockingDossiers />

	<!-- Statistiques : pleine largeur -->
	<Card
		class="gap-0 rounded-[22px] border border-line/80 bg-card py-0 shadow-sm shadow-black/[0.025]"
	>
		<CardHeader class="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-0">
			<div class="min-w-0">
				<CardTitle class="flex items-center gap-2.5 text-[15px] font-semibold">
					<PageGlyph href="/" />
					Tableau de bord
				</CardTitle>
				<p class="mt-1 pl-6 text-[12px] font-medium text-muted-foreground">
					{statsTitle}
				</p>
			</div>
			{#if canEditObjectifs}
				<Button
					variant="outline"
					size="sm"
					class="border-0 bg-card2 text-brand shadow-none hover:bg-brand/10 hover:text-brand"
					onclick={() => (objectifsOpen = true)}
				>
					<SlidersHorizontal class="size-3.5" />
					Objectifs
				</Button>
			{/if}
		</CardHeader>
		<CardContent class="px-5 pt-3 pb-5">
			<TeamMembersTable {members} period={statsPeriod.period} />
		</CardContent>
	</Card>

	<!-- Zone de prospection en cours : mini carte pleine largeur -->
	<ZonePreview />

	<!-- Ventes du mois : pleine largeur -->
	<VentesList />
</div>

<ObjectivesDialog bind:open={objectifsOpen} initialMonth={statsMonth} />
