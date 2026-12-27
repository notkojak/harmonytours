<script lang="ts">
	import { goto } from '$app/navigation';
	import { CalendarDate, getLocalTimeZone, type DateValue } from '@internationalized/date';
	import { useMutation, useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import type { Id } from '../../convex/_generated/dataModel.js';
	import { authState } from '$lib/auth-state.svelte';
	import AddressInput from '$lib/components/AddressInput.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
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
	import { Dialog, DialogContent, DialogTitle } from '$lib/components/ui/dialog/index.js';
	import { Calendar } from '$lib/components/ui/calendar/index.js';
	import { Popover, PopoverContent, PopoverTrigger } from '$lib/components/ui/popover/index.js';
	import { sourceClass, sourceLabel } from '$lib/data/sources';
	import {
		CONTACT_LABEL_CLASS,
		CONTACT_SECTION_TITLE_CLASS,
		CONTACT_VIEW_CARD_CLASS,
		initialsOf,
		SUIVI_TIMES,
		suiviTileClass,
		suiviTileIconClass
	} from '$lib/data/contact-ui';
	import {
		BellRing,
		CalendarClock,
		CalendarDays,
		CalendarPlus,
		Check,
		CheckCircle2,
		Copy,
		ExternalLink,
		FileText,
		Inbox,
		LoaderCircle,
		MapPin,
		Megaphone,
		PhoneCall,
		Search,
		Sparkles,
		Trash2,
		Undo2,
		X
	} from '@lucide/svelte';

	type Lead = {
		_id: string;
		_creationTime: number;
		nom: string;
		telephone: string;
		codePostal: string;
		offre: string;
		reponses?: Record<string, unknown> | null;
		resultat?: string | null;
		creneau?: string | null;
		source?: string | null;
		statut?: string | null;
		note?: string | null;
		utmSource?: string | null;
		utmMedium?: string | null;
		utmCampaign?: string | null;
		utmContent?: string | null;
		fbclid?: string | null;
		pagePath?: string | null;
		contactId?: string | null;
		createdAt?: number;
		updatedAt?: number;
	};

	const STATUTS = [
		{
			value: 'nouveau',
			label: 'Nouveau',
			pill: 'bg-blue-500/15 text-blue-800 dark:bg-[#8AB4F8]/15 dark:text-[#8AB4F8]'
		},
		{
			value: 'rdv',
			label: 'Rendez-vous',
			pill: 'bg-violet-500/15 text-violet-800 dark:text-violet-300'
		},
		{
			value: 'rappel',
			label: 'Rappel',
			pill: 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
		},
		{
			value: 'traite',
			label: 'Traité',
			pill: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
		}
	] as const;

	type StatutLead = (typeof STATUTS)[number]['value'];

	/** Un lead est « Nouveau » tant qu'il n'a pas été transformé en suivi. */
	function statutLead(lead: Pick<Lead, 'statut' | 'contactId'>): StatutLead {
		if (lead.statut === 'traite') return 'traite';
		if (!lead.contactId) return 'nouveau';
		if (lead.statut === 'rdv') return 'rdv';
		if (lead.statut === 'a_rappeler') return 'rappel';
		return 'nouveau';
	}

	const OFFRES: Record<string, { label: string; pill: string }> = {
		solaire: {
			label: 'Solaire',
			pill: 'bg-orange-500/15 text-orange-900 dark:bg-orange-400/15 dark:text-orange-200'
		},
		clim: {
			label: 'Climatisation',
			pill: 'bg-sky-500/15 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200'
		},
		'pompe-a-chaleur-air-eau': {
			label: 'PAC air/eau',
			pill: 'bg-teal-500/15 text-teal-800 dark:bg-teal-400/15 dark:text-teal-200'
		}
	};

	const LABELS_REPONSES: Record<string, string> = {
		statut: 'Statut',
		logement: 'Logement',
		pose: 'Type de pose',
		conso: 'Consommation',
		toiture: 'Exposition',
		horizon: 'Horizon',
		chauffage: 'Chauffage remplacé',
		surface: 'Surface',
		foyer: 'Foyer fiscal',
		categorie: 'Revenus',
		pieces: 'Pièces à climatiser',
		resultat: 'Résultat',
		creneau: 'Créneau de rappel souhaité'
	};

	const HEAD_CELL =
		'h-9 px-3 py-2 text-[10.5px] font-bold tracking-[0.08em] whitespace-nowrap text-muted-foreground uppercase';
	const BODY_CELL = 'px-3 py-3';
	const SUIVI_INPUT_CLASS =
		'h-10 w-full rounded-xl border border-zinc-200 bg-white px-3.5 text-[13px] text-zinc-900 shadow-none transition-colors hover:bg-zinc-50 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 data-[size=default]:h-10';

	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));
	const isAdmin = $derived(profile.data?.role === 'administrateur');
	const leads = useQuery(api.leads.list, () =>
		authState.isAuthenticated && isAdmin ? {} : 'skip'
	);
	const updateLead = useMutation(api.leads.update);
	const removeLead = useMutation(api.leads.remove);
	const convertirLead = useMutation(api.leads.convertir);
	const marquerTraite = useMutation(api.leads.marquerTraite);

	let tab = $state<'tous' | StatutLead>('tous');
	let search = $state('');
	let selectedId = $state<string | null>(null);
	let dialogOpen = $state(false);
	let noteDraft = $state('');
	let saving = $state(false);
	let traitementEnCours = $state(false);
	let confirmDelete = $state(false);
	let actionError = $state('');

	// Transformation du lead en suivi (rappel ou rendez-vous) : crée un vrai
	// contact au nom de l'administrateur qui transforme le lead.
	const now = new Date();
	let suiviType = $state<'rappel' | 'rdv'>('rdv');
	let suiviTime = $state('10:00');
	let suiviDate = $state(new CalendarDate(now.getFullYear(), now.getMonth() + 1, now.getDate()));
	let conversionEnCours = $state(false);
	let conversionErreur = $state('');
	let conversionReussie = $state<string | null>(null);
	let copied = $state<string | null>(null);
	let adresseConversion = $state('');
	let adresseStreet = $state('');
	let adressePostalCode = $state('');
	let adresseCity = $state('');
	let adresseLatitude = $state<number | undefined>();
	let adresseLongitude = $state<number | undefined>();

	const isSunday = (date: DateValue) => date.toDate(getLocalTimeZone()).getDay() === 0;
	const formattedSuiviDate = $derived(
		suiviDate.toDate(getLocalTimeZone()).toLocaleDateString('fr-FR', {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		})
	);

	const selected = $derived((leads.data ?? []).find((l) => l._id === selectedId) ?? null);
	const contactLieData = useQuery(api.contacts.getById, () =>
		authState.isAuthenticated && isAdmin && selected?.contactId
			? { contactId: selected.contactId as Id<'contacts'> }
			: 'skip'
	);

	const counts = $derived.by(() => {
		const base: Record<string, number> = {
			tous: 0,
			nouveau: 0,
			rdv: 0,
			rappel: 0,
			traite: 0
		};
		for (const lead of leads.data ?? []) {
			base.tous++;
			const s = statutLead(lead);
			base[s] = (base[s] ?? 0) + 1;
		}
		return base;
	});

	const filtered = $derived(
		(leads.data ?? []).filter((lead) => {
			const statut = statutLead(lead);
			if (tab !== 'tous' && statut !== tab) return false;
			const q = search.trim().toLowerCase();
			if (!q) return true;
			const hay = [
				lead.nom,
				lead.telephone,
				lead.codePostal,
				OFFRES[lead.offre]?.label ?? lead.offre
			]
				.join(' ')
				.toLowerCase();
			return hay.includes(q);
		})
	);

	const infosSimulateur = $derived.by(() => {
		if (!selected) return [] as [string, string][];
		const r = selected.reponses;
		const entrees: [string, string][] = [];
		const reponses = r && typeof r === 'object' ? Object.entries(r) : [];
		const creneau = selected.creneau ?? reponses.find(([cle]) => cle === 'creneau')?.[1];
		if (selected.resultat) entrees.push(['resultat', selected.resultat]);
		if (creneau !== null && creneau !== undefined && creneau !== '') {
			entrees.push(['creneau', String(creneau)]);
		}
		for (const [cle, valeur] of reponses) {
			if (cle === 'creneau') continue;
			if (valeur === null || valeur === undefined || valeur === '') continue;
			entrees.push([cle, String(valeur)]);
		}
		return entrees;
	});

	function statutMeta(value?: string | null) {
		return STATUTS.find((s) => s.value === value) ?? STATUTS[0];
	}

	function formatIsoDate(iso?: string | null) {
		if (!iso) return '—';
		const [y, m, d] = iso.split('-').map(Number);
		return new Date(y, m - 1, d).toLocaleDateString('fr-FR', {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			year: 'numeric'
		});
	}

	async function copyValue(key: string, value: string) {
		try {
			await navigator.clipboard.writeText(value);
			copied = key;
			setTimeout(() => {
				if (copied === key) copied = null;
			}, 1500);
		} catch {
			// presse-papiers indisponible : on ignore
		}
	}

	function formatDate(ts?: number) {
		if (!ts) return '—';
		const d = new Date(ts);
		return `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })} · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
	}

	function origineLead(lead: Lead): string {
		const parts = [lead.utmSource, lead.utmMedium, lead.utmCampaign].filter(Boolean);
		return parts.length > 0 ? parts.join(' · ') : 'Formulaire simulateur';
	}

	function openLead(lead: Lead) {
		selectedId = lead._id;
		noteDraft = lead.note ?? '';
		confirmDelete = false;
		actionError = '';
		conversionErreur = '';
		conversionReussie = null;
		suiviType = 'rdv';
		suiviTime = '10:00';
		suiviDate = new CalendarDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
		adresseConversion = '';
		adresseStreet = '';
		adressePostalCode = '';
		adresseCity = '';
		adresseLatitude = undefined;
		adresseLongitude = undefined;
		dialogOpen = true;
	}

	async function convertir() {
		if (!selected) return;
		if (suiviType === 'rdv' && isSunday(suiviDate)) {
			conversionErreur = 'Les RDV ne peuvent pas être planifiés un dimanche.';
			return;
		}
		conversionEnCours = true;
		conversionErreur = '';
		try {
			const contactId = await convertirLead({
				leadId: selected._id as Id<'leads'>,
				type: suiviType,
				date: suiviDate.toString(),
				...(suiviType === 'rdv' ? { time: suiviTime } : {}),
				...(adresseConversion.trim() ? { address: adresseConversion.trim() } : {}),
				...(adresseStreet ? { addressStreet: adresseStreet } : {}),
				...(adressePostalCode ? { addressPostalCode: adressePostalCode } : {}),
				...(adresseCity ? { addressCity: adresseCity } : {}),
				...(adresseLatitude !== undefined ? { latitude: adresseLatitude } : {}),
				...(adresseLongitude !== undefined ? { longitude: adresseLongitude } : {})
			});
			conversionReussie = contactId as string;
		} catch (e) {
			console.error(e);
			conversionErreur = e instanceof Error ? e.message : 'Transformation impossible.';
		} finally {
			conversionEnCours = false;
		}
	}

	async function ouvrirContact(contactId: string) {
		dialogOpen = false;
		await goto(`/contacts?contact=${contactId}`);
	}

	async function basculerTraite() {
		if (!selected) return;
		traitementEnCours = true;
		actionError = '';
		try {
			await marquerTraite({
				leadId: selected._id as Id<'leads'>,
				traite: selected.statut !== 'traite'
			});
		} catch (e) {
			console.error(e);
			actionError = 'Impossible de mettre à jour le statut.';
		} finally {
			traitementEnCours = false;
		}
	}

	async function enregistrerNote() {
		if (!selected) return;
		saving = true;
		actionError = '';
		try {
			await updateLead({ leadId: selected._id as Id<'leads'>, note: noteDraft });
		} catch (e) {
			console.error(e);
			actionError = 'Impossible d’enregistrer la note.';
		} finally {
			saving = false;
		}
	}

	async function supprimerLead() {
		if (!selected) return;
		saving = true;
		actionError = '';
		try {
			await removeLead({ leadId: selected._id as Id<'leads'> });
			dialogOpen = false;
			selectedId = null;
		} catch (e) {
			console.error(e);
			actionError = 'Impossible de supprimer ce lead.';
		} finally {
			saving = false;
		}
	}
</script>

<div class="space-y-5">
	{#if profile.data && !isAdmin}
		<Card class="rounded-[22px] border border-line/70 bg-card py-0 shadow-none">
			<CardContent class="flex items-center gap-3 px-5 py-6">
				<span class="grid size-9 place-items-center rounded-[10px] bg-card2 text-muted-foreground">
					<Inbox class="size-4" strokeWidth={1.9} />
				</span>
				<div>
					<p class="text-[14px] font-semibold text-foreground">Accès réservé à l’administrateur</p>
					<p class="mt-0.5 text-[12px] text-muted-foreground">
						La page Leads n’est visible que par le compte administrateur.
					</p>
				</div>
			</CardContent>
		</Card>
	{:else}
		<Card class="gap-0 rounded-[22px] border border-line/70 bg-card py-0 shadow-none">
			<CardHeader
				class="flex flex-wrap items-center justify-between gap-3 border-b border-line/60 bg-card px-5 py-4"
			>
				<div class="flex min-w-0 items-center gap-3">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-[10px] bg-card2 text-foreground"
					>
						<Inbox class="size-4" strokeWidth={1.9} />
					</span>
					<div class="min-w-0">
						<CardTitle class="flex items-center gap-2 text-[15px] font-semibold">
							Leads
							<Badge
								variant="secondary"
								class="rounded-full bg-card2 px-2.5 text-[11px] font-bold tabular-nums"
							>
								{counts.tous}
							</Badge>
						</CardTitle>
						<p class="mt-0.5 truncate text-[11.5px] text-muted-foreground">
							Demandes reçues depuis les landing pages — Agence de Tours
						</p>
					</div>
				</div>
			</CardHeader>

			<CardContent class="px-5 pt-4 pb-5">
				<div class="mb-4 flex flex-wrap items-center gap-2.5">
					<Tabs
						value={tab}
						onValueChange={(value) => (tab = value as 'tous' | StatutLead)}
						class="w-fit"
					>
						<TabsList class="h-10 flex-wrap rounded-[12px] border border-line/70 bg-card2 p-1">
							<TabsTrigger
								value="tous"
								class="group h-8 rounded-[8px] px-3.5 text-[12px] font-bold"
							>
								Tous
								<span
									class="ml-1.5 rounded-full bg-card px-1.5 py-px text-[10px] font-bold text-muted-foreground tabular-nums group-data-[state=active]:bg-white/20 group-data-[state=active]:text-white"
								>
									{counts.tous}
								</span>
							</TabsTrigger>
							{#each STATUTS as s (s.value)}
								<TabsTrigger
									value={s.value}
									class="group h-8 rounded-[8px] px-3.5 text-[12px] font-bold"
								>
									{s.label}
									<span
										class="ml-1.5 rounded-full bg-card px-1.5 py-px text-[10px] font-bold text-muted-foreground tabular-nums group-data-[state=active]:bg-white/20 group-data-[state=active]:text-white"
									>
										{counts[s.value] ?? 0}
									</span>
								</TabsTrigger>
							{/each}
						</TabsList>
					</Tabs>

					<div class="relative ml-auto w-full sm:w-64">
						<Search
							class="pointer-events-none absolute top-1/2 left-3.5 size-3.5 -translate-y-1/2 text-muted-foreground"
							strokeWidth={1.8}
						/>
						<Input
							type="search"
							placeholder="Nom, téléphone, code postal…"
							bind:value={search}
							class="h-10 w-full rounded-[10px] border border-line/70 bg-card2 pr-3.5 pl-9 text-[12.5px] shadow-none transition-colors focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-brand/15"
						/>
					</div>
				</div>

				{#if actionError && !dialogOpen}
					<p class="mb-3 text-[12px] font-medium text-destructive">{actionError}</p>
				{/if}

				<div class="overflow-x-auto rounded-2xl">
					<Table class="min-w-[760px] border-separate border-spacing-y-1.5">
						<TableHeader>
							<TableRow class="border-transparent bg-transparent hover:bg-transparent">
								<TableHead class={HEAD_CELL}>Statut</TableHead>
								<TableHead class={HEAD_CELL}>Date</TableHead>
								<TableHead class={HEAD_CELL}>Nom</TableHead>
								<TableHead class={HEAD_CELL}>Offre</TableHead>
								<TableHead class={HEAD_CELL}>Téléphone</TableHead>
								<TableHead class={HEAD_CELL}>CP</TableHead>
								<TableHead class={HEAD_CELL}>Résultat</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#if leads.isLoading && !leads.data}
								{#each [0, 1, 2, 3] as row (row)}
									<TableRow class="border-0 hover:bg-transparent">
										<TableCell colspan={7} class="px-0 py-0.5">
											<div
												class="skeleton h-12 w-full rounded-xl"
												style={`animation-delay: ${row * 70}ms`}
											></div>
										</TableCell>
									</TableRow>
								{/each}
							{:else if filtered.length === 0}
								<TableRow class="border-0 hover:bg-transparent">
									<TableCell
										colspan={7}
										class="px-3 py-10 text-center text-[13px] text-muted-foreground"
									>
										{counts.tous === 0
											? 'Aucun lead reçu pour le moment.'
											: 'Aucun lead ne correspond à ce filtre.'}
									</TableCell>
								</TableRow>
							{:else}
								{#each filtered as lead (lead._id)}
									{@const statut = statutMeta(statutLead(lead))}
									{@const offre = OFFRES[lead.offre] ?? {
										label: lead.offre,
										pill: 'bg-card2 text-muted-foreground'
									}}
									<TableRow
										class="cursor-pointer border-0 transition-colors [&:hover>td]:bg-glass-3 [&>td]:bg-card2 [&>td:first-child]:rounded-l-[10px] [&>td:last-child]:rounded-r-[10px]"
										onclick={() => openLead(lead as Lead)}
									>
										<TableCell class={BODY_CELL}>
											<span
												class={[
													'inline-flex h-7 items-center rounded-full px-2.5 text-[11px] font-semibold',
													statut.pill
												].join(' ')}
											>
												{statut.label}
											</span>
										</TableCell>
										<TableCell
											class={[BODY_CELL, 'text-[12px] whitespace-nowrap text-muted-foreground']}
										>
											{formatDate(lead._creationTime)}
										</TableCell>
										<TableCell class={[BODY_CELL, 'text-[13px] font-semibold text-foreground']}>
											{lead.nom}
										</TableCell>
										<TableCell class={BODY_CELL}>
											<Badge
												variant="secondary"
												class={[
													'rounded-full border-0 px-2.5 py-0.5 text-[11px] font-bold',
													offre.pill
												].join(' ')}
											>
												{offre.label}
											</Badge>
										</TableCell>
										<TableCell
											class={[
												BODY_CELL,
												'text-[13px] font-semibold whitespace-nowrap text-foreground tabular-nums'
											]}
										>
											<a
												href={`tel:${lead.telephone.replace(/\s/g, '')}`}
												class="hover:underline"
												onclick={(e) => e.stopPropagation()}
											>
												{lead.telephone}
											</a>
										</TableCell>
										<TableCell
											class={[BODY_CELL, 'text-[13px] text-muted-foreground tabular-nums']}
										>
											{lead.codePostal}
										</TableCell>
										<TableCell
											class={[
												BODY_CELL,
												'max-w-[180px] truncate text-[12.5px] font-semibold text-foreground'
											]}
										>
											{lead.resultat ?? '—'}
										</TableCell>
									</TableRow>
								{/each}
							{/if}
						</TableBody>
					</Table>
				</div>
			</CardContent>
		</Card>
	{/if}
</div>

<Dialog bind:open={dialogOpen}>
	<DialogContent
		class="flex h-[90dvh] max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-[22px] border border-line bg-card p-0 shadow-[var(--ombre-forte)] sm:max-w-lg md:max-w-4xl lg:max-w-5xl [&>[data-slot=dialog-close]]:top-3.5 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-card2 [&>[data-slot=dialog-close]]:text-muted-foreground [&>[data-slot=dialog-close]]:hover:bg-ink [&>[data-slot=dialog-close]]:hover:text-background"
		showCloseButton={false}
		onOpenAutoFocus={(event) => event.preventDefault()}
	>
		<DialogTitle class="sr-only">
			{selected ? `Lead ${selected.nom}` : 'Fiche lead'}
		</DialogTitle>

		{#if selected}
			{@const offre = OFFRES[selected.offre] ?? {
				label: selected.offre,
				pill: 'bg-card2 text-muted-foreground'
			}}
			{@const statut = statutMeta(statutLead(selected))}
			{@const contactLie = conversionReussie ?? selected.contactId ?? null}
			<div class="flex min-h-0 flex-1 flex-col lg:h-full">
				<!-- Bandeau haut : même langage visuel que la fiche contact -->
				<div
					class="flex shrink-0 items-center gap-2.5 border-b border-line/80 bg-gradient-to-r from-brand/[0.05] via-transparent to-transparent px-5 py-3.5"
				>
					<div
						class="flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-xl border border-line/70 bg-card2/75 px-3 py-2"
					>
						<span class="grid size-7 shrink-0 place-items-center rounded-lg bg-brand/15 text-brand">
							{#if contactLie || statut.value === 'traite'}
								<CheckCircle2 class="size-3.5" strokeWidth={1.9} />
							{:else}
								<Inbox class="size-3.5" strokeWidth={1.9} />
							{/if}
						</span>
						<p class="min-w-0 flex-1 text-[12px] text-muted-foreground">
							<span class="font-semibold text-foreground">
								{statut.value === 'traite'
									? 'Lead traité'
									: contactLie
										? 'Lead transformé en suivi'
										: 'Nouveau lead'}
							</span>
							<span class="mx-1 text-line-strong">·</span>
							Reçu le
							<span class="font-semibold text-foreground">{formatDate(selected._creationTime)}</span
							>
						</p>
						<span
							class={[
								'inline-flex h-7 items-center rounded-full px-2.5 text-[11px] font-semibold',
								statut.pill
							].join(' ')}
						>
							{statut.label}
						</span>
					</div>
					<button
						type="button"
						onclick={() => (dialogOpen = false)}
						class="ml-auto grid size-8 shrink-0 place-items-center rounded-full bg-card2 text-muted-foreground transition-colors hover:bg-ink hover:text-background"
						title="Fermer"
						aria-label="Fermer"
					>
						<X class="size-3.5" strokeWidth={2.2} />
					</button>
				</div>

				<div class="min-h-0 flex-1 [scrollbar-width:thin] overflow-y-auto lg:overflow-hidden">
					<div class="grid gap-4 px-5 py-4 lg:h-full lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)]">
						<!-- Colonne gauche : les informations du lead -->
						<div class="space-y-3.5 lg:col-span-6 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
							<section class={CONTACT_VIEW_CARD_CLASS}>
								<div class="flex items-center gap-3">
									<Avatar
										label={initialsOf(selected.nom)}
										alt={selected.nom}
										class="size-10 shrink-0 border border-line/80 bg-card text-[12px] font-bold text-ink-soft"
									/>
									<div class="min-w-0 flex-1">
										<div class="flex flex-wrap items-center gap-2">
											<p
												class="truncate text-[17px] leading-tight font-bold tracking-[-0.02em] text-foreground"
											>
												{selected.nom}
											</p>
											<span
												class="inline-flex h-5 items-center rounded-full border border-line/70 bg-card px-2 text-[10px] font-bold tracking-[0.08em] text-muted-foreground uppercase"
											>
												Lead
											</span>
											<span
												class={[
													'inline-flex h-5 items-center rounded-full px-2 text-[10px] font-bold',
													offre.pill
												].join(' ')}
											>
												{offre.label}
											</span>
										</div>
										<p class="mt-0.5 text-[11px] font-medium text-muted-foreground">
											Reçu le {formatDate(selected._creationTime)}
										</p>
									</div>
								</div>

								<div class="mt-3 grid gap-2">
									<div
										class="relative flex min-h-10 items-center justify-start gap-2.5 rounded-xl border border-line/60 bg-card py-1.5 pr-9 pl-2.5"
									>
										<span
											class="grid size-7 shrink-0 place-items-center rounded-lg bg-brand/12 text-brand"
										>
											<PhoneCall class="size-3.5" strokeWidth={1.8} />
										</span>
										<a
											href="tel:{selected.telephone.replace(/\s/g, '')}"
											class="min-w-0 truncate rounded-sm py-0.5 font-mono text-[13px] leading-snug font-semibold text-foreground outline-none hover:text-brand focus:outline-none focus-visible:ring-1 focus-visible:ring-brand/40"
											>{selected.telephone}</a
										>
										<Button
											variant="ghost"
											size="icon-sm"
											onclick={() => copyValue('phone', selected.telephone.replace(/\s/g, ''))}
											aria-label="Copier le téléphone"
											class="absolute top-1/2 right-1.5 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
										>
											{#if copied === 'phone'}
												<Check class="size-3.5 text-emerald-600 dark:text-emerald-400" />
											{:else}
												<Copy class="size-3.5" />
											{/if}
										</Button>
									</div>
									<div
										class="relative flex min-h-10 items-center justify-start gap-2.5 rounded-xl border border-line/60 bg-card py-1.5 pr-9 pl-2.5"
									>
										<span
											class="grid size-7 shrink-0 place-items-center rounded-lg bg-card2 text-muted-foreground"
										>
											<MapPin class="size-3.5" strokeWidth={1.8} />
										</span>
										<p class="min-w-0 truncate py-0.5 text-[12px] leading-snug text-foreground">
											Code postal {selected.codePostal}
										</p>
										<Button
											variant="ghost"
											size="icon-sm"
											onclick={() => copyValue('cp', selected.codePostal)}
											aria-label="Copier le code postal"
											class="absolute top-1/2 right-1.5 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
										>
											{#if copied === 'cp'}
												<Check class="size-3.5 text-emerald-600 dark:text-emerald-400" />
											{:else}
												<Copy class="size-3.5" />
											{/if}
										</Button>
									</div>
								</div>

								<dl class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
									<div class="rounded-xl border border-line/60 bg-card px-2.5 py-2">
										<dt
											class="text-[9.5px] font-bold tracking-wider text-muted-foreground uppercase"
										>
											Projet
										</dt>
										<dd
											class="mt-0.5 text-[12px] leading-snug font-semibold break-words whitespace-normal text-foreground"
										>
											{offre.label}
										</dd>
									</div>
									<div class="rounded-xl border border-line/60 bg-card px-2.5 py-2">
										<dt
											class="text-[9.5px] font-bold tracking-wider text-muted-foreground uppercase"
										>
											Source
										</dt>
										<dd class="mt-0.5">
											<span
												class={[
													'inline-flex rounded-full px-2 py-px text-[10.5px] leading-snug font-semibold',
													sourceClass('LEAD')
												].join(' ')}>{sourceLabel('LEAD')}</span
											>
										</dd>
									</div>
									<div class="rounded-xl border border-line/60 bg-card px-2.5 py-2">
										<dt
											class="text-[9.5px] font-bold tracking-wider text-muted-foreground uppercase"
										>
											Contact pris
										</dt>
										<dd class="mt-0.5 text-[12px] font-semibold text-foreground tabular-nums">
											{formatDate(selected._creationTime)}
										</dd>
									</div>
								</dl>
							</section>

							{#if infosSimulateur.length > 0}
								<section class={CONTACT_VIEW_CARD_CLASS}>
									<h3 class={CONTACT_SECTION_TITLE_CLASS}>
										<Sparkles class="size-3.5 text-brand" strokeWidth={1.9} />
										Infos du simulateur
									</h3>
									<ul class="mt-2.5 grid gap-1.5 sm:grid-cols-2">
										{#each infosSimulateur as [cle, valeur] (cle)}
											<li
												class="flex items-baseline justify-between gap-3 rounded-xl border border-line/60 bg-card px-3 py-2"
											>
												<span class="text-[11.5px] text-muted-foreground"
													>{LABELS_REPONSES[cle] ?? cle}</span
												>
												<span class="text-right text-[12px] font-semibold text-foreground"
													>{valeur}</span
												>
											</li>
										{/each}
									</ul>
								</section>
							{/if}

							<section class={CONTACT_VIEW_CARD_CLASS}>
								<h3 class={CONTACT_SECTION_TITLE_CLASS}>
									<FileText class="size-3.5 text-brand" strokeWidth={1.9} />
									Informations
								</h3>
								<Textarea
									bind:value={noteDraft}
									rows={3}
									placeholder="Compte-rendu du rappel, prochaine étape…"
									class="mt-2.5 min-h-[84px] rounded-xl border border-line/60 bg-card text-[13px]"
								/>
							</section>
						</div>

						<!-- Colonne droite : suivi commercial et origine -->
						<div class="space-y-3.5 lg:col-span-6 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
							<section class={CONTACT_VIEW_CARD_CLASS}>
								<h3 class={CONTACT_SECTION_TITLE_CLASS}>
									<CalendarClock class="size-3.5 text-brand" strokeWidth={1.9} />
									Suivi commercial
								</h3>
								<p class="mt-1 text-[11.5px] text-muted-foreground">
									{contactLie
										? 'Ce lead a été transformé en contact à ton nom.'
										: 'Transforme ce lead en rendez-vous ou en rappel : il s’ajoute à l’agenda et aux statistiques.'}
								</p>

								{#if contactLie}
									<div class="mt-3 space-y-3 rounded-xl border border-line/60 bg-card px-3.5 py-3">
										<div class="flex items-center gap-2.5">
											<span
												class="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
											>
												<CheckCircle2 class="size-4" strokeWidth={1.9} />
											</span>
											<div class="min-w-0 flex-1">
												<p class="text-[12.5px] font-semibold text-foreground">Suivi créé</p>
												{#if contactLieData.data?.followUp}
													{@const fu = contactLieData.data.followUp}
													<p class="mt-0.5 text-[11.5px] text-muted-foreground">
														{fu.type === 'rdv' ? 'Rendez-vous' : 'Rappel'} le
														<span class="font-semibold text-foreground"
															>{formatIsoDate(fu.date)}</span
														>{fu.time ? ` à ${fu.time}` : ''}
														{#if fu.commercial}
															· {fu.commercial}
														{/if}
													</p>
												{/if}
											</div>
										</div>
										<Button
											size="sm"
											type="button"
											class="h-9 w-full gap-1.5 rounded-xl px-4 text-[12px]"
											onclick={() => ouvrirContact(contactLie)}
										>
											<ExternalLink class="size-3.5" />
											Ouvrir la fiche contact
										</Button>
									</div>
								{:else}
									<div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
										<button
											type="button"
											onclick={() => (suiviType = 'rdv')}
											aria-pressed={suiviType === 'rdv'}
											class={suiviTileClass(suiviType === 'rdv', 'rdv')}
										>
											<span class={suiviTileIconClass(suiviType === 'rdv', 'rdv')}>
												<CalendarPlus class="size-3.5" strokeWidth={1.8} />
											</span>
											<span class="text-[12.5px] leading-tight font-semibold">Rendez-vous</span>
										</button>
										<button
											type="button"
											onclick={() => (suiviType = 'rappel')}
											aria-pressed={suiviType === 'rappel'}
											class={suiviTileClass(suiviType === 'rappel', 'rappel')}
										>
											<span class={suiviTileIconClass(suiviType === 'rappel', 'rappel')}>
												<BellRing class="size-3.5" strokeWidth={1.8} />
											</span>
											<span class="text-[12.5px] leading-tight font-semibold">Rappel</span>
										</button>
									</div>

									<div class="mt-3 space-y-1.5">
										<p class={CONTACT_LABEL_CLASS}>Adresse</p>
										<AddressInput
											id="leadConvertAddress"
											inputClass={SUIVI_INPUT_CLASS}
											placeholder={`Rechercher une adresse… (CP ${selected.codePostal})`}
											bind:value={adresseConversion}
											onPickDetails={(d) => {
												adresseStreet = d.street ?? '';
												adressePostalCode = d.postalCode ?? '';
												adresseCity = d.city ?? '';
												adresseLatitude = d.latitude;
												adresseLongitude = d.longitude;
											}}
										/>
										{#if adresseConversion.trim() === ''}
											<p class="text-[11px] text-muted-foreground">
												Si tu ne la renseignes pas, le code postal {selected.codePostal} est utilisé.
											</p>
										{/if}
									</div>

									<div class="mt-3 flex flex-wrap items-end gap-3">
										<div class="min-w-[12rem] flex-1 space-y-1.5">
											<p class={CONTACT_LABEL_CLASS}>Date</p>
											<Popover>
												<PopoverTrigger
													class={[
														SUIVI_INPUT_CLASS,
														'flex items-center justify-start gap-2 font-medium'
													].join(' ')}
												>
													<CalendarDays class="size-3.5 shrink-0 text-blue-600" strokeWidth={1.8} />
													{formattedSuiviDate}
												</PopoverTrigger>
												<PopoverContent
													class="w-auto rounded-2xl border border-line bg-card p-0 shadow-[var(--ombre-forte)]"
													align="start"
												>
													<Calendar
														locale="fr-FR"
														type="single"
														value={suiviDate}
														isDateDisabled={(date) => suiviType === 'rdv' && isSunday(date)}
														onValueChange={(value: DateValue | undefined) => {
															if (value) suiviDate = value as CalendarDate;
														}}
													/>
												</PopoverContent>
											</Popover>
										</div>
										{#if suiviType === 'rdv'}
											<div class="w-32 space-y-1.5">
												<p class={CONTACT_LABEL_CLASS}>Heure</p>
												<Select type="single" bind:value={suiviTime}>
													<SelectTrigger
														class={[SUIVI_INPUT_CLASS, '[&>svg]:text-zinc-500'].join(' ')}
													>
														<span data-slot="select-value" class="tabular-nums">{suiviTime}</span>
													</SelectTrigger>
													<SelectContent>
														{#each SUIVI_TIMES as time}
															<SelectItem value={time}>{time}</SelectItem>
														{/each}
													</SelectContent>
												</Select>
											</div>
										{/if}
									</div>
									<Button
										size="sm"
										type="button"
										class="mt-3 h-10 w-full gap-1.5 rounded-xl px-4 text-[12px]"
										onclick={convertir}
										disabled={conversionEnCours}
									>
										{#if conversionEnCours}
											<LoaderCircle class="size-3.5 animate-spin" />
										{:else}
											<Check class="size-3.5" />
										{/if}
										{suiviType === 'rdv' ? 'Créer le rendez-vous' : 'Créer le rappel'}
									</Button>
									{#if conversionErreur}
										<p class="mt-2 text-[12px] font-medium text-destructive">{conversionErreur}</p>
									{/if}
								{/if}
							</section>

							<section class={CONTACT_VIEW_CARD_CLASS}>
								<h3 class={CONTACT_SECTION_TITLE_CLASS}>
									<Megaphone class="size-3.5 text-brand" strokeWidth={1.9} />
									Origine
								</h3>
								<div class="mt-2.5 flex flex-wrap items-center gap-2">
									<span
										class={[
											'inline-flex rounded-full px-2 py-px text-[10.5px] leading-snug font-semibold',
											sourceClass('LEAD')
										].join(' ')}>{sourceLabel('LEAD')}</span
									>
									<span class="text-[12px] text-muted-foreground">{origineLead(selected)}</span>
								</div>
							</section>
						</div>
					</div>
				</div>
				<!-- HUD bas fixe : les actions restent toujours accessibles -->
				<div
					class="flex shrink-0 flex-wrap items-center gap-2 border-t border-line/80 bg-card px-5 py-3.5"
				>
					{#if actionError}
						<p class="mr-auto text-[12px] font-medium text-destructive">{actionError}</p>
					{/if}
					<div class="ml-auto flex flex-wrap items-center gap-2">
						{#if confirmDelete}
							<Button
								size="sm"
								variant="destructive"
								class="h-9 rounded-[12px] px-3.5 text-[12px]"
								onclick={supprimerLead}
								disabled={saving}
							>
								Confirmer la suppression
							</Button>
							<Button
								size="sm"
								variant="outline"
								class="h-9 rounded-[12px] px-3.5 text-[12px]"
								onclick={() => (confirmDelete = false)}
							>
								Annuler
							</Button>
						{:else}
							<Button
								size="sm"
								variant="outline"
								type="button"
								class="h-9 gap-1.5 rounded-[12px] border-line/70 px-3.5 text-[12px] text-muted-foreground"
								onclick={() => (confirmDelete = true)}
								disabled={saving || traitementEnCours}
							>
								<Trash2 class="size-3.5" />
								Supprimer
							</Button>
						{/if}
						<Button
							size="sm"
							variant="outline"
							type="button"
							class="h-9 gap-1.5 rounded-[12px] border-line/70 px-3.5 text-[12px]"
							onclick={basculerTraite}
							disabled={saving || traitementEnCours}
						>
							{#if traitementEnCours}
								<LoaderCircle class="size-3.5 animate-spin" />
							{:else if selected.statut === 'traite'}
								<Undo2 class="size-3.5" />
							{:else}
								<CheckCircle2 class="size-3.5" />
							{/if}
							{selected.statut === 'traite' ? 'Retirer de traité' : 'Mettre en traité'}
						</Button>
						<Button
							size="sm"
							type="button"
							class="h-9 gap-1.5 rounded-[12px] px-4 text-[12px]"
							onclick={enregistrerNote}
							disabled={saving || traitementEnCours}
						>
							{#if saving}
								<LoaderCircle class="size-3.5 animate-spin" />
							{:else}
								<Check class="size-3.5" />
							{/if}
							Enregistrer
						</Button>
					</div>
				</div>
			</div>
		{/if}
	</DialogContent>
</Dialog>
