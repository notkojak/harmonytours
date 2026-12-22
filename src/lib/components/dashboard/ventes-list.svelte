<script lang="ts">
	import PageGlyph from '$lib/components/brand/PageGlyph.svelte';
	import { useQuery } from 'convex-svelte';
	import { api } from '../../../convex/_generated/api.js';
	import { authState } from '$lib/auth-state.svelte';
	import { statsPeriod } from '$lib/stats-period.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import {
		confortationClass,
		confortationLabel,
		paiementClass,
		PUCE_FINE,
		prenoms
	} from '$lib/data/vente-suivi';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import ContactDialog, { type ContactRow } from '$lib/components/ContactDialog.svelte';
	import VenteParcours from '$lib/components/VenteParcours.svelte';

	const ventes = useQuery(api.ventes.listVentes, () => (authState.isAuthenticated ? {} : 'skip'));

	// Photos des membres (nom complet → photo) pour les avatars des commerciaux.
	const membresPhotos = useQuery(api.evenements.listMembres, () =>
		authState.isAuthenticated ? {} : 'skip'
	);
	const photoByName = $derived.by(() => {
		const map = new Map<string, string>();
		for (const m of membresPhotos.data ?? []) {
			const key = `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim().toLowerCase();
			if (m.photo && key) map.set(key, m.photo);
		}
		return map;
	});
	const photoForName = (name: string | null | undefined): string | undefined =>
		name ? photoByName.get(name.trim().toLowerCase()) : undefined;

	const fmt = (n: number) =>
		n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

	// La carte suit le mois sélectionné dans le filtre du tableau de bord : on ne
	// garde que les ventes datées de ce mois (les autres mois restent hors carte).
	const mois = $derived(statsPeriod.date.slice(0, 7));
	const moisDe = (ts: number) => {
		const d = new Date(ts);
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
	};
	// Toutes les ventes du mois restent affichées dans le tableau, y compris les
	// annulées (badge rouge « Annulée ») ; le total des annulations est rappelé
	// en dessous.
	const duMois = $derived((ventes.data ?? []).filter((v) => moisDe(v.date) === mois));
	const affichees = $derived(duMois);
	const annulations = $derived(duMois.filter((v) => v.statut === 'annulée'));

	const totalHT = $derived(affichees.reduce((sum, v) => sum + v.totalHT, 0));
	const totalTTC = $derived(affichees.reduce((sum, v) => sum + v.totalTTC, 0));

	const totalAnnulationsHT = $derived(annulations.reduce((sum, v) => sum + v.totalHT, 0));
	const totalAnnulationsTTC = $derived(annulations.reduce((sum, v) => sum + v.totalTTC, 0));

	let selected = $state<ContactRow | null>(null);
	let dialogOpen = $state(false);

	function openFiche(vente: { contact?: ContactRow | null }) {
		if (!vente.contact) return;
		selected = vente.contact;
		dialogOpen = true;
	}

	const statutLabel = (s: string | undefined | null): string => {
		if (s === 'erreur') return 'Erreur';
		if (s === 'annulée') return 'Annulée';
		if (s === 'en attente') return 'En attente';
		return 'Valide';
	};
	const statutClass = (s: string | undefined | null): string => {
		if (s === 'erreur') return 'bg-orange-500/15 text-orange-700 dark:text-orange-300';
		if (s === 'annulée') return 'bg-red-500/15 text-red-700 dark:text-red-300';
		if (s === 'en attente') return 'bg-sky-500/15 text-sky-700 dark:text-sky-300';
		return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
	};

	function produitsOf(v: { produits: { produit: string }[] }): string {
		return v.produits
			.map((p) =>
				p.produit.toLocaleLowerCase('fr-FR').includes('photovoltaïque') ? 'PV' : p.produit
			)
			.join(', ');
	}

	function formatDate(ts: number): string {
		return new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
	}

	const paiementCourt = (paiement: string | null | undefined): string =>
		paiement === 'financement' ? 'Financement' : paiement === 'comptant' ? 'Comptant' : '—';
</script>

<Card
	class="gap-0 rounded-[22px] border border-line/80 bg-card py-0 shadow-sm shadow-black/[0.025]"
>
	<CardHeader class="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-0">
		<div class="min-w-0">
			<CardTitle class="flex items-center gap-2.5 text-[15px] font-semibold">
				<PageGlyph href="/ventes" />
				Ventes du mois
				<Badge variant="secondary" class="rounded-full bg-card2 px-2">
					{affichees.length} ventes
				</Badge>
			</CardTitle>
			<p class="mt-1 pl-6 text-[12px] font-medium text-muted-foreground">Suivi des dossiers</p>
		</div>
		<div class="rounded-xl bg-brand/8 px-3 py-2 text-right">
			<p class="text-[9.5px] font-semibold tracking-wider text-muted-foreground uppercase">
				Total TTC
			</p>
			<p class="mt-0.5 text-[14px] font-bold text-foreground tabular-nums">{fmt(totalTTC)} €</p>
		</div>
	</CardHeader>
	<CardContent class="px-5 pt-3 pb-5">
		<div class="space-y-2">
			{#each affichees as vente (vente._id)}
				{@const vendeurLabel = prenoms(vente.vendeurDisplay ?? vente.vendeurName)}
				{@const produits = produitsOf(vente)}
				<button
					type="button"
					class={[
						'grid w-full gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors sm:grid-cols-[minmax(0,1.4fr)_minmax(170px,auto)] sm:items-center sm:px-3.5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(170px,auto)]',
						vente.statut === 'annulée'
							? 'border-red-500/15 bg-red-500/[0.035] hover:bg-red-500/[0.07]'
							: vente.statut === 'en attente'
								? 'border-amber-500/20 bg-amber-500/[0.04] hover:bg-amber-500/[0.08]'
								: 'border-line/70 bg-card2/55 hover:border-brand/25 hover:bg-brand/[0.035]'
					].join(' ')}
					onclick={() => openFiche(vente)}
				>
					<span class="min-w-0">
						<span class="flex flex-wrap items-center gap-x-2 gap-y-1">
							<span class="text-[13.5px] leading-snug font-semibold break-words text-foreground">
								{vente.contactName}
							</span>
							<span class="text-[10.5px] text-muted-foreground tabular-nums">
								{formatDate(vente.date)}
							</span>
						</span>
						<span
							class="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground"
						>
							<Avatar
								photo={photoForName(vente.vendeurName)}
								label={vendeurLabel
									.split(/\s+et\s+/i)
									.map((part) => part[0])
									.join('')}
								class="size-5 shrink-0 bg-muted text-[8px] font-bold text-muted-foreground"
							/>
							<span class="min-w-0 leading-snug break-words whitespace-normal">
								{vendeurLabel}
							</span>
						</span>
					</span>

					<span class="min-w-0 sm:col-span-2 lg:col-span-1">
						<span class="flex flex-wrap items-center gap-1.5">
							<span class={[PUCE_FINE, statutClass(vente.statut)].join(' ')}>
								{statutLabel(vente.statut)}
							</span>
							<span class={[PUCE_FINE, confortationClass(vente.confortee)].join(' ')}>
								{confortationLabel(vente.confortee)}
							</span>
							{#if vente.paiement}
								<span
									class={[
										PUCE_FINE,
										paiementClass(vente.paiement, vente.fiStatut, vente.fiAccepte)
									].join(' ')}
								>
									{paiementCourt(vente.paiement)}
								</span>
							{/if}
						</span>
						{#if produits}
							<span
								class="mt-1.5 block text-[11px] leading-snug break-words whitespace-normal text-muted-foreground"
							>
								{produits}
							</span>
						{/if}
					</span>

					<span
						class="flex min-w-0 items-center justify-between gap-3 sm:col-start-2 sm:row-start-1 sm:flex-col sm:items-end sm:justify-center lg:col-start-auto lg:row-start-auto"
					>
						<span class="min-w-0 flex-1 sm:flex-none">
							<VenteParcours {vente} />
						</span>
						<span class="flex shrink-0 flex-col items-end leading-tight tabular-nums">
							<span class="text-[13.5px] font-bold text-foreground">{fmt(vente.totalTTC)} €</span>
							<span class="mt-0.5 text-[10.5px] text-muted-foreground"
								>{fmt(vente.totalHT)} € HT</span
							>
						</span>
					</span>
				</button>
			{/each}
			{#if affichees.length === 0 && !ventes.isLoading}
				<div class="rounded-2xl border border-dashed border-line-strong px-4 py-10 text-center">
					<p class="text-[13px] font-medium text-foreground">Aucune vente ce mois-ci</p>
					<p class="mt-1 text-[11.5px] text-muted-foreground">
						Les nouveaux dossiers apparaîtront ici.
					</p>
				</div>
			{/if}
		</div>

		<div
			class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 px-1 pt-3"
		>
			<span class="text-[11px] font-medium text-muted-foreground">Cumul du mois · HT</span>
			<span class="text-[12px] font-semibold text-foreground tabular-nums">
				{fmt(totalHT)} € HT
			</span>
		</div>

		{#if annulations.length > 0}
			<div
				class="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-500/[0.06] px-3 py-2.5"
			>
				<span
					class="text-[11px] font-semibold tracking-wider text-red-700 uppercase dark:text-red-300"
				>
					Total annulations ({annulations.length})
				</span>
				<span class="flex items-baseline gap-3 text-[12.5px] tabular-nums">
					<span class="text-red-700 dark:text-red-300">{fmt(totalAnnulationsHT)} € HT</span>
					<span class="font-bold text-red-700 dark:text-red-300">
						{fmt(totalAnnulationsTTC)} € TTC
					</span>
				</span>
			</div>
		{/if}
	</CardContent>
</Card>

<ContactDialog bind:contact={selected} bind:open={dialogOpen} />
