<script lang="ts">
	import { PUCE_FINE } from '$lib/data/vente-suivi';
	import { contactStatusClass, contactStatusLabel, initialsOf } from '$lib/data/contact-ui';
	import { Contact, Search, Undo2, UserPlus } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import { useMutation, useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import type { Id } from '../../convex/_generated/dataModel.js';
	import { authState } from '$lib/auth-state.svelte';
	import { page } from '$app/state';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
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
	import { Tabs, TabsList, TabsTrigger } from '$lib/components/ui/tabs/index.js';
	import {
		Select,
		SelectContent,
		SelectItem,
		SelectTrigger
	} from '$lib/components/ui/select/index.js';
	import { sourceClass, sourceLabel } from '$lib/data/sources';
	import { canWriteCrm } from '$lib/data/roles';
	import ContactDialog, { type ContactRow } from '$lib/components/ContactDialog.svelte';
	import NewContactDialog from '$lib/components/NewContactDialog.svelte';
	import PersonTabs from '$lib/components/PersonTabs.svelte';
	import Avatar from '$lib/components/Avatar.svelte';

	// Onglet « par personne » (réservé aux managers) : undefined = Tout.
	let person = $state<Id<'users'> | undefined>(undefined);
	const contacts = useQuery(api.contacts.list, () =>
		authState.isAuthenticated ? { personId: person } : 'skip'
	);

	// Écriture CRM : les managers écrivent sur leur périmètre ; un commercial peut
	// rouvrir une fiche qu'il a créée ou dont il suit le RDV (même règle serveur).
	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));
	const canWriteAll = $derived(canWriteCrm(profile.data?.role));
	const myId = $derived((profile.data?._id as string | undefined) ?? undefined);
	const myName = $derived(
		`${profile.data?.firstName ?? ''} ${profile.data?.lastName ?? ''}`.trim().toLowerCase()
	);
	function canWriteContact(contact: ContactRow): boolean {
		if (canWriteAll) return true;
		return (
			(!!myId && contact.createdBy === myId) ||
			(!!myId && contact.followUp?.commercialId === myId) ||
			(!!myName && (contact.followUp?.commercial ?? '').trim().toLowerCase() === myName)
		);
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

	let selected = $state<ContactRow | null>(null);
	let dialogOpen = $state(false);
	let newContactOpen = $state(false);

	// Changement d'état direct depuis la liste (RDV uniquement). « Vendu »
	// n'est pas proposé : il découle des ventes actives.
	const NONE = '__none__';
	const setFollowUpFields = useMutation(api.contacts.setFollowUpFields);
	async function changeRdvStatus(contact: ContactRow, value: string) {
		try {
			await setFollowUpFields({
				contactId: contact._id as Id<'contacts'>,
				status: value === NONE ? '' : (value as 'annulé' | 'déballé' | 'à reprogrammer')
			});
		} catch (e) {
			console.error(e);
		}
	}

	// Annulation du marquage « traité » depuis la liste : le contact revient dans
	// son onglet principal (RDV, rappel ou actif).
	const markContactTreated = useMutation(api.contacts.markTreated);
	async function untreatContact(contact: ContactRow, event?: MouseEvent) {
		event?.stopPropagation();
		try {
			await markContactTreated({
				contactId: contact._id as Id<'contacts'>,
				treated: false
			});
		} catch (e) {
			console.error(e);
		}
	}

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
	// Trois onglets de vie du contact : en cours de suivi, à rejouer, ou clos.
	let tab = $state<'actif' | 'encours' | 'traite'>('actif');

	type T = {
		statut?: string | null;
		isClient?: boolean;
		followUp?: { type?: string; date?: string; status?: string | null } | null;
	};
	// Dossier clos : soit marqué « traité », soit vendu (le RDV a abouti).
	const isTraite = (c: T) => c.statut === 'traité' || c.followUp?.status === 'vendu';
	// Actif : un suivi (RDV ou rappel) encore ouvert, ou un contact sans suivi.
	const isActif = (c: T) => !isTraite(c) && !c.followUp?.status;
	// En cours : le RDV a été annulé, déballé, ou doit être replanifié.
	const isEnCours = (c: T) =>
		!isTraite(c) && ['annulé', 'déballé', 'à reprogrammer'].includes(c.followUp?.status ?? '');

	const counts = $derived({
		actif: (contacts.data ?? []).filter(isActif).length,
		encours: (contacts.data ?? []).filter(isEnCours).length,
		traite: (contacts.data ?? []).filter(isTraite).length
	});

	const filtered = $derived(
		(contacts.data ?? [])
			.filter((contact) => {
				if (tab === 'actif') return isActif(contact);
				if (tab === 'encours') return isEnCours(contact);
				if (tab === 'traite') return isTraite(contact);
				return true;
			})
			.filter((contact) => contact.name.toLowerCase().includes(search.trim().toLowerCase()))
	);

	// Retard d'un suivi encore ouvert : nombre de jours dépassés, sinon null.
	function joursDeRetard(c: T): number | null {
		const fu = c.followUp;
		if (!fu?.date || fu.status || isTraite(c)) return null;
		const [y, m, d] = fu.date.split('-').map(Number);
		const aujourdhui = new Date();
		aujourdhui.setHours(0, 0, 0, 0);
		const jours = Math.round((new Date(y, m - 1, d).getTime() - aujourdhui.getTime()) / 86_400_000);
		return jours < 0 ? -jours : null;
	}

	function openContact(contact: ContactRow) {
		selected = contact;
		dialogOpen = true;
	}

	// Ouverture directe d'une fiche depuis une autre page (ex. lead transformé en RDV).
	let contactOuvertDepuisUrl = $state<string | null>(null);
	$effect(() => {
		const id = page.url.searchParams.get('contact');
		if (!id || !contacts.data || contactOuvertDepuisUrl === id) return;
		const found = contacts.data.find((c) => c._id === id);
		if (found) {
			untrack(() => {
				contactOuvertDepuisUrl = id;
				openContact(found);
			});
		}
	});

	// Dernière relance consignée sur la fiche (recontacts les plus récents).
	function derniereRelance(c: { recontacts?: { date: number }[] | null }): number | null {
		const list = c.recontacts ?? [];
		return list.length > 0 ? Math.max(...list.map((r) => r.date)) : null;
	}

	function formatRelance(ts: number | null): string {
		if (!ts) return '—';
		const d = new Date(ts);
		return d.toLocaleDateString('fr-FR', {
			day: 'numeric',
			month: 'short',
			...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' })
		});
	}

	function formatDate(iso: string | null | undefined): string {
		if (!iso) return '—';
		const [y, m, d] = iso.split('-').map(Number);
		return new Date(y, m - 1, d).toLocaleDateString('fr-FR', {
			day: 'numeric',
			month: 'short'
		});
	}

	const HEAD_CELL =
		'h-9 px-3 py-2 text-[10.5px] font-bold tracking-[0.08em] whitespace-nowrap text-muted-foreground uppercase';
	const BODY_CELL = 'px-3 py-3';
</script>

<div class="space-y-5">
	<Card class="gap-0 rounded-[22px] border border-line/70 bg-card py-0 shadow-none">
		<CardHeader
			class="flex flex-wrap items-center justify-between gap-3 border-b border-line/60 bg-card px-5 py-4"
		>
			<div class="flex min-w-0 items-center gap-3">
				<span
					class="grid size-9 shrink-0 place-items-center rounded-[10px] bg-card2 text-foreground"
				>
					<Contact class="size-4" strokeWidth={1.9} />
				</span>
				<div class="min-w-0">
					<CardTitle class="flex items-center gap-2 text-[15px] font-semibold">
						Contacts
						<Badge
							variant="secondary"
							class="rounded-full bg-card2 px-2.5 text-[11px] font-bold tabular-nums"
						>
							{filtered.length}
						</Badge>
					</CardTitle>
					<p class="mt-0.5 truncate text-[11.5px] text-muted-foreground">
						Suivi des prospects, rendez-vous et rappels
					</p>
				</div>
			</div>

			<Button
				size="sm"
				class="h-9 gap-1.5 rounded-[14px] px-4 text-[12px]"
				onclick={() => (newContactOpen = true)}
			>
				<UserPlus class="size-3.5" strokeWidth={1.9} />
				Nouveau contact
			</Button>
		</CardHeader>

		<CardContent class="px-5 pt-4 pb-5">
			<!-- Barre de filtres : statut, commercial, recherche (tous en hauteur 40px / h-10) -->
			<div class="mb-4 flex flex-wrap items-center gap-2.5">
				<Tabs
					value={tab}
					onValueChange={(value) => (tab = value as 'actif' | 'encours' | 'traite')}
					class="w-fit"
				>
					<TabsList class="h-10 flex-wrap rounded-[12px] border border-line/70 bg-card2 p-1">
						<TabsTrigger value="actif" class="group h-8 rounded-[8px] px-3.5 text-[12px] font-bold">
							Programmé
							<span
								class="ml-1.5 rounded-full bg-card px-1.5 py-px text-[10px] font-bold text-muted-foreground tabular-nums group-data-[state=active]:bg-white/20 group-data-[state=active]:text-white"
							>
								{counts.actif}
							</span>
						</TabsTrigger>
						<TabsTrigger
							value="encours"
							class="group h-8 rounded-[8px] px-3.5 text-[12px] font-bold"
						>
							À traiter
							<span
								class="ml-1.5 rounded-full bg-card px-1.5 py-px text-[10px] font-bold text-muted-foreground tabular-nums group-data-[state=active]:bg-white/20 group-data-[state=active]:text-white"
							>
								{counts.encours}
							</span>
						</TabsTrigger>
						<TabsTrigger
							value="traite"
							class="group h-8 rounded-[8px] px-3.5 text-[12px] font-bold"
						>
							Traités
							<span
								class="ml-1.5 rounded-full bg-card px-1.5 py-px text-[10px] font-bold text-muted-foreground tabular-nums group-data-[state=active]:bg-white/20 group-data-[state=active]:text-white"
							>
								{counts.traite}
							</span>
						</TabsTrigger>
					</TabsList>
				</Tabs>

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
						class="h-10 w-full rounded-[10px] border border-line/70 bg-card2 pr-3.5 pl-9 text-[12.5px] shadow-none transition-colors focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-brand/15"
					/>
				</div>
			</div>

			<div class="overflow-x-auto rounded-2xl">
				<Table class="min-w-[680px] border-separate border-spacing-y-1.5">
					<TableHeader>
						<TableRow class="border-transparent bg-transparent hover:bg-transparent">
							<TableHead class={HEAD_CELL}>Statut</TableHead>
							<TableHead class={HEAD_CELL}>Date</TableHead>
							<TableHead class={HEAD_CELL}>Dernière relance</TableHead>
							<TableHead class={HEAD_CELL}>Nom</TableHead>
							<TableHead class={HEAD_CELL}>Commercial</TableHead>
							<TableHead class={HEAD_CELL}>Projet</TableHead>
							<TableHead class={HEAD_CELL}>Source</TableHead>
							<TableHead class={[HEAD_CELL, 'text-right'].join(' ')}>Action</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#if contacts.isLoading && !contacts.data}
							{#each [0, 1, 2, 3, 4] as row (row)}
								<TableRow class="border-0 hover:bg-transparent">
									<TableCell colspan={8} class="px-0 py-0.5">
										<div
											class="skeleton h-12 w-full rounded-xl"
											style={`animation-delay: ${row * 70}ms`}
										></div>
									</TableCell>
								</TableRow>
							{/each}
						{:else}
							{#each filtered as contact (contact._id)}
								{@const retard = joursDeRetard(contact)}
								<TableRow
									class={[
										'cursor-pointer border-0 transition-colors [&>td:first-child]:rounded-l-[10px] [&>td:last-child]:rounded-r-[10px]',
										// Retard : la ligne entière passe en rouge, date et compteur de jours
										// compris.
										retard
											? '[&:hover>td]:bg-destructive/12 [&>td]:bg-destructive/8'
											: '[&:hover>td]:bg-glass-3 [&>td]:bg-card2'
									].join(' ')}
									onclick={() => openContact(contact)}
								>
									<TableCell class={BODY_CELL}>
										{#if contact.followUp?.type === 'rdv' && contact.followUp.status !== 'vendu' && contact.statut !== 'traité' && canWriteContact(contact)}
											<Select
												type="single"
												value={contact.followUp.status ?? NONE}
												onValueChange={(value: string) => changeRdvStatus(contact, value)}
											>
												<SelectTrigger
													size="xs"
													class={[
														'h-7 rounded-full border-0 px-2.5 font-semibold shadow-none focus-visible:ring-2 focus-visible:ring-brand/40 data-[size=xs]:h-7 data-[size=xs]:px-2.5 [&>svg]:size-3 [&>svg]:text-current',
														contactStatusClass(contact)
													].join(' ')}
													onclick={(event) => event.stopPropagation()}
													aria-label="Changer l'état du contact"
												>
													<span data-slot="select-value">{contactStatusLabel(contact)}</span>
												</SelectTrigger>
												<SelectContent>
													<SelectItem value={NONE}>RDV</SelectItem>
													<SelectItem value="déballé">Déballé</SelectItem>
													<SelectItem value="à reprogrammer">À reprogrammer</SelectItem>
													<SelectItem value="annulé">Annulé</SelectItem>
												</SelectContent>
											</Select>
										{:else}
											<span
												class={[
													'inline-flex h-7 items-center rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap',
													contactStatusClass(contact)
												].join(' ')}>{contactStatusLabel(contact)}</span
											>
										{/if}
									</TableCell>
									<TableCell class={BODY_CELL}>
										{#if contact.followUp}
											<span class="inline-flex items-center gap-2 whitespace-nowrap">
												<span
													class={[
														'inline-block min-w-[4.5rem] text-[12.5px] tabular-nums',
														retard ? 'font-semibold text-destructive' : 'text-foreground'
													].join(' ')}
												>
													{formatDate(contact.followUp.date)}
												</span>
												{#if contact.followUp.time}
													<span class="text-[11px] text-muted-foreground tabular-nums">
														{contact.followUp.time}
													</span>
												{/if}
												{#if retard}
													<span
														class="rounded-full bg-destructive/15 px-2 py-0.5 text-[10.5px] font-bold text-destructive tabular-nums"
														title="Suivi en retard"
													>
														{retard} j
													</span>
												{/if}
											</span>
										{:else}
											<span class="text-[12.5px] text-muted-foreground">—</span>
										{/if}
									</TableCell>
									<TableCell
										class={[
											BODY_CELL,
											'text-[12.5px] whitespace-nowrap text-muted-foreground tabular-nums'
										].join(' ')}
									>
										{#if derniereRelance(contact)}
											{formatRelance(derniereRelance(contact))}
										{:else}
											<span class="text-muted-foreground/60">—</span>
										{/if}
									</TableCell>
									<TableCell class={BODY_CELL}>
										<div class="flex items-center gap-2.5">
											<span
												class="grid size-7 shrink-0 place-items-center rounded-full bg-card text-[10px] font-bold text-ink-soft"
											>
												{initialsOf(contact.name)}
											</span>
											<div class="min-w-0">
												<p class="truncate text-[13px] font-semibold text-foreground">
													{contact.name}
												</p>
												{#if contact.addressCity}
													<p class="truncate text-[11px] text-muted-foreground">
														{contact.addressCity}
													</p>
												{/if}
											</div>
										</div>
									</TableCell>
									<TableCell class={[BODY_CELL, 'text-[12.5px] text-muted-foreground'].join(' ')}>
										{#if contact.createdByName}
											<span class="flex items-center gap-2">
												<Avatar
													photo={photoForName(contact.createdByName)}
													label={initialsOf(contact.createdByName)}
													class="size-6 bg-card text-[9px] font-bold text-muted-foreground"
												/>
												<span class="whitespace-nowrap">{contact.createdByName}</span>
											</span>
										{:else}
											—
										{/if}
									</TableCell>
									<TableCell class={[BODY_CELL, 'text-[12.5px] text-muted-foreground'].join(' ')}>
										{contact.projet ?? '—'}
									</TableCell>
									<TableCell class={BODY_CELL}>
										{#if contact.source}
											<span
												class={[PUCE_FINE, 'rounded-full px-2', sourceClass(contact.source)].join(
													' '
												)}
											>
												{sourceLabel(contact.source)}
											</span>
										{:else}
											<span class="text-[12.5px] text-muted-foreground">—</span>
										{/if}
									</TableCell>
									<TableCell class={BODY_CELL}>
										<div class="flex items-center justify-end gap-1.5">
											{#if contact.statut === 'traité' && canWriteContact(contact)}
												<button
													type="button"
													onclick={(event) => untreatContact(contact, event)}
													class="inline-flex h-7 items-center gap-1.5 rounded-full bg-card px-2.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-glass-3 hover:text-foreground"
													title="Annuler le traitement — le contact retrouve son état principal"
												>
													<Undo2 class="size-3.5" strokeWidth={1.7} />
													Annuler
												</button>
											{/if}
										</div>
									</TableCell>
								</TableRow>
							{/each}
							{#if filtered.length === 0}
								<TableRow class="border-0 hover:bg-transparent">
									<TableCell
										colspan={8}
										class="px-3 py-12 text-center text-[12.5px] text-muted-foreground"
									>
										{search.trim()
											? 'Aucun contact ne correspond à la recherche.'
											: 'Aucun contact dans cet onglet pour le moment.'}
									</TableCell>
								</TableRow>
							{/if}
						{/if}
					</TableBody>
				</Table>
			</div>
		</CardContent>
	</Card>
</div>

<ContactDialog bind:contact={selected} bind:open={dialogOpen} />
<NewContactDialog bind:open={newContactOpen} />
