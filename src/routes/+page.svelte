<script lang="ts">
	import { SlidersHorizontal } from '@lucide/svelte';
	import { useQuery } from 'convex-svelte';
	import { api } from '../convex/_generated/api.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import BlockingDossiers from '$lib/components/dashboard/blocking-dossiers.svelte';
	import DashboardHunterRecap from '$lib/components/dashboard/dashboard-hunter-recap.svelte';
	import GmsEnCours from '$lib/components/dashboard/gms-en-cours.svelte';
	import ObjectivesDialog from '$lib/components/ObjectivesDialog.svelte';
	import TeamMembersTable from '$lib/components/dashboard/team-members-table.svelte';
	import type { TeamMember } from '$lib/data/dashboard';
	import PageGlyph from '$lib/components/brand/PageGlyph.svelte';
	import VentesList from '$lib/components/dashboard/ventes-list.svelte';
	import ConquetesEnCours from '$lib/components/dashboard/conquetes-en-cours.svelte';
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
	<!-- Récap du chasseur : niveau, crédits, caisse collective et classement de l’agence -->
	<DashboardHunterRecap />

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

	<!-- GMS en cours : ligne compacte juste au-dessus des conquêtes -->
	<GmsEnCours />

	<!-- Conquêtes en cours : progression et mini carte pour chaque campagne -->
	<ConquetesEnCours />

	<!-- Ventes du mois : pleine largeur -->
	<VentesList />
</div>

<ObjectivesDialog bind:open={objectifsOpen} initialMonth={statsMonth} />
