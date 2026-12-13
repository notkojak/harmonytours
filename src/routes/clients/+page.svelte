<script lang="ts">
	import { initialsOf } from '$lib/data/contact-ui';
	import { Download, Search, Users } from '@lucide/svelte';
	import { useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import type { Id } from '../../convex/_generated/dataModel.js';
	import { authState } from '$lib/auth-state.svelte';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import {
		Table,
		TableBody,
		TableCell,
		TableHead,
		TableHeader,
		TableRow
	} from '$lib/components/ui/table/index.js';
	import { formatPhone } from '$lib/data/phone';
	import { binomeClient } from '$lib/data/commercial';
	import ContactDialog, { type ContactRow } from '$lib/components/ContactDialog.svelte';
	import PersonTabs from '$lib/components/PersonTabs.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { datedName, downloadCsv } from '$lib/csv';

	// Onglet « par personne » (réservé aux managers) : undefined = Tout.
	let person = $state<Id<'users'> | undefined>(undefined);
	const clients = useQuery(api.ventes.listClients, () =>
		authState.isAuthenticated ? { personId: person } : 'skip'
	);

	let selected = $state<ContactRow | null>(null);
	let dialogOpen = $state(false);
	let search = $state(page.url.searchParams.get('q') ?? '');

	// Recherche globale : la page peut être ouverte avec ?q=… pour préremplir.
	$effect(() => {
		const q = page.url.searchParams.get('q');
		if (q !== null) {
			untrack(() => {
				if (search !== q) search = q;
			});
		}
	});

	const fmt = (n: number) =>
		n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

	// Produits additionnés sur toutes les ventes du client (sans doublons).
	function produitsOf(client: {
		contact: ContactRow;
		ventes: { produits: { produit: string }[] }[];
	}) {
		const set = new Set<string>();
		for (const v of client.ventes) for (const p of v.produits) set.add(p.produit);
		return [...set].join(', ');
	}

	// Commerciaux liés au client (sans doublons) : le binôme de sa vente la plus
	// récente (deux personnes maximum), à défaut le créateur du contact et le
	// commercial rattaché au RDV.
	function vendeurNamesOf(client: {
		contact: ContactRow;
		ventes: { date?: number | null; binomeNames?: (string | null)[] | null }[];
	}) {
		return binomeClient(client.contact.createdByName, client.contact, client.ventes);
	}
	function vendeursOf(client: {
		contact: ContactRow;
		ventes: { date?: number | null; binomeNames?: (string | null)[] | null }[];
	}) {
		return vendeurNamesOf(client).join(', ');
	}

	// Photos des commerciaux (nom complet → photo) pour les avatars.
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

	const filtered = $derived(
		(clients.data ?? []).filter((client) =>
			client.contact.name.toLowerCase().includes(search.trim().toLowerCase())
		)
	);
	const totalClientsTTC = $derived(filtered.reduce((s, c) => s + c.totalTTC, 0));

	function formatDate(iso: string | null | undefined): string {
		if (!iso) return '—';
		const [y, m, d] = iso.split('-').map(Number);
		return new Date(y, m - 1, d).toLocaleDateString('fr-FR', {
			day: 'numeric',
			month: 'short'
		});
	}

	function openFiche(client: { contact: ContactRow; ventes: unknown[]; totalTTC: number }) {
		selected = client.contact;
		dialogOpen = true;
	}

	// Export comptable / paie : un CSV des clients affichés (filtre et recherche
	// compris), lisible directement dans Excel.
	function exporter() {
		const rows: (string | number)[][] = [
			['Nom', 'Téléphone', 'Adresse', 'Commercial', 'Produits', 'Total HT', 'Total TTC']
		];
		for (const client of filtered) {
			const totalHT = client.ventes.reduce((s, v) => s + v.totalHT, 0);
			rows.push([
				client.contact.name,
				client.contact.phone ?? '',
				client.contact.address ?? '',
				vendeursOf(client),
				produitsOf(client),
				Math.round(totalHT * 100) / 100,
				Math.round(client.totalTTC * 100) / 100
			]);
		}
		downloadCsv(datedName('harmony-clients'), rows);
	}

	const HEAD_CELL =
		'h-9 px-3 py-2 text-[10.5px] font-bold tracking-[0.08em] whitespace-nowrap text-muted-foreground uppercase';
	const BODY_CELL = 'px-3 py-3';
</script>

<div class="space-y-5">
	<Card class="gap-0 rounded-[22px] border-0 bg-card py-0 shadow-none">
		<CardHeader
			class="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-brand/[0.06] via-transparent to-transparent px-5 py-4"
		>
			<div class="flex min-w-0 items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-xl bg-brand/12 text-brand">
					<Users class="size-4" strokeWidth={1.9} />
				</span>
				<div class="min-w-0">
					<CardTitle class="flex items-center gap-2 text-[15px] font-semibold">
						Clients
						<Badge
							variant="secondary"
							class="rounded-full bg-card2 px-2.5 text-[11px] font-bold tabular-nums"
						>
							{filtered.length}
						</Badge>
					</CardTitle>
					<p class="mt-0.5 truncate text-[11.5px] text-muted-foreground">
						Portefeuille clients, produits signés et encours TTC
					</p>
				</div>
			</div>
			<div class="flex items-center gap-2">
				{#if filtered.length > 0}
					<div
						class="hidden h-9 items-center gap-2 rounded-full bg-card2 px-3.5 text-[12px] tabular-nums sm:flex"
					>
						<span class="text-[10.5px] font-bold tracking-wider text-muted-foreground uppercase">
							Total TTC
						</span>
						<span class="font-bold text-foreground">{fmt(totalClientsTTC)} €</span>
					</div>
				{/if}
				<Button variant="outline" size="sm" class="hidden gap-1.5" onclick={exporter}>
					<Download class="size-3.5" /> CSV
				</Button>
			</div>
		</CardHeader>

		<CardContent class="px-5 pt-4 pb-5">
			<div class="mb-4 flex flex-wrap items-center gap-2.5">
				<PersonTabs bind:value={person} />
				<div class="relative ml-auto w-full sm:w-64">
					<Search
						class="pointer-events-none absolute top-1/2 left-3.5 size-3.5 -translate-y-1/2 text-muted-foreground"
						strokeWidth={1.8}
					/>
					<Input
						type="search"
						placeholder="Rechercher par nom…"
						bind:value={search}
						class="h-10 w-full rounded-full border-0 bg-card2 pr-3.5 pl-9 text-[12.5px] shadow-none transition-colors focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-brand/15"
					/>
				</div>
			</div>

			{#if !clients.isLoading && (clients.data?.length ?? 0) === 0}
				<div
					class="flex flex-col items-center justify-center gap-2 rounded-2xl bg-card2/50 py-14 text-center"
				>
					<span class="grid size-10 place-items-center rounded-xl bg-brand/12 text-brand">
						<Users class="size-5" strokeWidth={1.8} />
					</span>
					<p class="text-[13px] font-semibold text-foreground">Aucun client pour le moment.</p>
					<p class="max-w-sm text-[12.5px] text-muted-foreground">
						Les clients apparaissent ici dès qu'une vente est ajoutée à un contact depuis sa fiche.
					</p>
				</div>
			{:else}
				<div class="overflow-x-auto rounded-2xl">
					<Table class="min-w-[680px] border-separate border-spacing-y-1.5">
						<TableHeader>
							<TableRow class="border-transparent bg-transparent hover:bg-transparent">
								<TableHead class={HEAD_CELL}>Statut</TableHead>
								<TableHead class={HEAD_CELL}>Date</TableHead>
								<TableHead class={HEAD_CELL}>Nom</TableHead>
								<TableHead class={HEAD_CELL}>Commercial</TableHead>
								<TableHead class={HEAD_CELL}>Téléphone</TableHead>
								<TableHead class={HEAD_CELL}>Produits</TableHead>
								<TableHead class={[HEAD_CELL, 'text-right'].join(' ')}>Total TTC</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#if clients.isLoading && !clients.data}
								{#each [0, 1, 2, 3, 4] as row (row)}
									<TableRow class="border-0 hover:bg-transparent">
										<TableCell colspan={7} class="px-0 py-0.5">
											<div
												class="skeleton h-12 w-full rounded-xl"
												style={`animation-delay: ${row * 70}ms`}
											></div>
										</TableCell>
									</TableRow>
								{/each}
							{:else}
								{#each filtered as client (client.contact._id)}
									<TableRow
										class="cursor-pointer border-0 transition-colors [&:hover>td]:bg-glass-3 [&>td]:bg-card2 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl"
										onclick={() => openFiche(client)}
									>
										<TableCell class={BODY_CELL}>
											<span
												class="inline-flex h-7 items-center rounded-full bg-brand/15 px-2.5 text-[11.5px] font-semibold whitespace-nowrap text-brand"
											>
												Client
											</span>
										</TableCell>
										<TableCell class={BODY_CELL}>
											{#if client.contact.followUp}
												<span class="inline-flex items-center gap-2 whitespace-nowrap">
													<span
														class="inline-block min-w-[4.5rem] text-[12.5px] text-foreground tabular-nums"
													>
														{formatDate(client.contact.followUp.date)}
													</span>
													{#if client.contact.followUp.time}
														<span class="text-[11px] text-muted-foreground tabular-nums">
															{client.contact.followUp.time}
														</span>
													{/if}
												</span>
											{:else}
												<span class="text-[12.5px] text-muted-foreground">—</span>
											{/if}
										</TableCell>
										<TableCell class={BODY_CELL}>
											<div class="flex items-center gap-2.5">
												<span
													class="grid size-7 shrink-0 place-items-center rounded-full bg-card text-[10px] font-bold text-ink-soft"
												>
													{initialsOf(client.contact.name)}
												</span>
												<div class="min-w-0">
													<p class="truncate text-[13px] font-semibold text-foreground">
														{client.contact.name}
													</p>
													{#if client.contact.addressCity}
														<p class="truncate text-[11px] text-muted-foreground">
															{client.contact.addressCity}
														</p>
													{/if}
												</div>
											</div>
										</TableCell>
										<TableCell class={[BODY_CELL, 'text-[12.5px] text-muted-foreground'].join(' ')}>
											{#if vendeurNamesOf(client).length > 0}
												<span class="flex flex-wrap items-center gap-x-3 gap-y-1">
													{#each vendeurNamesOf(client) as vendeur (vendeur)}
														<span class="flex items-center gap-1.5">
															<Avatar
																photo={photoForName(vendeur)}
																label={initialsOf(vendeur)}
																class="size-6 bg-card text-[9px] font-bold text-muted-foreground"
															/>
															<span class="whitespace-nowrap">{vendeur}</span>
														</span>
													{/each}
												</span>
											{:else}
												—
											{/if}
										</TableCell>
										<TableCell
											class={[
												BODY_CELL,
												'font-mono text-[12.5px] text-muted-foreground tabular-nums'
											].join(' ')}
										>
											{formatPhone(client.contact.phone) || '—'}
										</TableCell>
										<TableCell
											class={[
												BODY_CELL,
												'w-[200px] max-w-[200px] text-[12.5px] text-muted-foreground'
											].join(' ')}
										>
											<span class="block truncate" title={produitsOf(client)}>
												{produitsOf(client) || '—'}
											</span>
										</TableCell>
										<TableCell
											class={[
												BODY_CELL,
												'text-right text-[13px] font-bold text-foreground tabular-nums'
											].join(' ')}
										>
											{fmt(client.totalTTC)} €
										</TableCell>
									</TableRow>
								{/each}
								{#if filtered.length === 0}
									<TableRow class="border-0 hover:bg-transparent">
										<TableCell
											colspan={7}
											class="px-3 py-12 text-center text-[12.5px] text-muted-foreground"
										>
											Aucun client ne correspond à la recherche.
										</TableCell>
									</TableRow>
								{/if}
							{/if}
						</TableBody>
					</Table>
				</div>
			{/if}
		</CardContent>
	</Card>
</div>

<ContactDialog bind:contact={selected} bind:open={dialogOpen} />
