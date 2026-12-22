<script lang="ts">
	import PageGlyph from '$lib/components/brand/PageGlyph.svelte';
	import { useQuery } from 'convex-svelte';
	import { api } from '../../../convex/_generated/api.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import { formatPhone } from '$lib/data/phone';
	import { authState } from '$lib/auth-state.svelte';
	import {
		EVENT_EMOJI,
		EVENT_STYLE,
		EVENT_TYPE_LABEL,
		rdvStatusClass,
		rdvStatusLabel
	} from '$lib/agenda-style';
	import ContactDialog, { type ContactRow } from '$lib/components/ContactDialog.svelte';

	// includeClients : les RDV des clients (vendu) restent visibles dans le planning du jour.
	const contacts = useQuery(api.contacts.list, () =>
		authState.isAuthenticated ? { includeClients: true } : 'skip'
	);

	// Événements de l'agenda (réunion, formation, prospection, gestion) pour
	// afficher aussi les réunions et autres événements dans le planning du jour.
	const evenements = useQuery(api.evenements.list, () => (authState.isAuthenticated ? {} : 'skip'));
	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));
	// La catégorie « Gestion » n'est visible que par l'administrateur et le
	// directeur de zone (comme la page Agenda).
	const canSeeGestion = $derived(
		['administrateur', 'directeur de zone'].includes(profile.data?.role ?? '')
	);

	let { date, embedded = false }: { date?: string; embedded?: boolean } = $props();

	const todayISO = $derived.by(() => {
		const d = new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
			d.getDate()
		).padStart(2, '0')}`;
	});
	const selectedDate = $derived(date ?? todayISO);

	// RDV du jour : suivi courant de type RDV à la date sélectionnée (date du
	// picker du Topbar, ou aujourd'hui par défaut), contacts non traités.
	const todayRdv = $derived.by(() =>
		(contacts.data ?? [])
			.filter(
				(c) =>
					c.followUp?.type === 'rdv' && c.followUp.date === selectedDate && c.statut !== 'traité'
			)
			.sort((a, b) => (a.followUp?.time ?? '').localeCompare(b.followUp?.time ?? ''))
	);

	// Rappels dus à la date affichée : les échéances en retard restent visibles
	// jusqu'à ce qu'elles soient traitées, avec les plus anciennes en premier.
	const dueReminders = $derived.by(() =>
		(contacts.data ?? [])
			.filter(
				(c) =>
					c.followUp?.type === 'rappel' && c.followUp.date <= selectedDate && c.statut !== 'traité'
			)
			.sort(
				(a, b) =>
					(a.followUp?.date ?? '').localeCompare(b.followUp?.date ?? '') ||
					(a.followUp?.time ?? '').localeCompare(b.followUp?.time ?? '')
			)
	);

	// Événements du jour (réunions, formations, prospections…) à la date
	// sélectionnée, triés par heure.
	const todayEvents = $derived.by(() =>
		(evenements.data ?? [])
			.filter((e) => e.date === selectedDate && (canSeeGestion || e.type !== 'gestion'))
			.sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''))
	);

	// Réunion : créneau fixe lundi et vendredi matin 8h30–9h30 (comme l'agenda).
	const isReunionDay = $derived.by(() => {
		const [yy, mm, dd] = selectedDate.split('-').map(Number);
		const dow = new Date(yy, mm - 1, dd).getDay();
		return dow === 1 || dow === 5;
	});

	// Libellé / emoji / couleur d'un type d'événement, repris de la palette
	// partagée de l'agenda (un type inconnu tombe sur « Réunion »).
	const eventMeta = (type: string) => ({
		label: EVENT_TYPE_LABEL[type] ?? EVENT_TYPE_LABEL.réunion,
		emoji: EVENT_EMOJI[type] ?? EVENT_EMOJI.réunion,
		chip: EVENT_STYLE[type] ?? EVENT_STYLE.réunion
	});

	// Lignes du planning : RDV + événements mélangés et triés par heure.
	type DayItem =
		| { kind: 'rdv'; time: string; rdv: ContactRow }
		| {
				kind: 'event';
				time: string;
				type: string;
				titre: string | null | undefined;
				secteur: string | null | undefined;
				membres: string | null;
		  };
	const dayItems = $derived.by(() => {
		const items: DayItem[] = [];
		for (const rdv of todayRdv) {
			items.push({ kind: 'rdv', time: rdv.followUp?.time ?? '', rdv });
		}
		for (const e of todayEvents) {
			items.push({
				kind: 'event',
				time: e.start ?? '',
				type: e.type,
				titre: e.titre,
				secteur: e.secteur,
				membres: (e.membreNames ?? []).join(', ') || null
			});
		}
		// Créneau fixe « Réunion » (lundi et vendredi matin 8h30–9h30).
		if (isReunionDay) {
			items.push({
				kind: 'event',
				time: '08:30',
				type: 'réunion',
				titre: 'Réunion',
				secteur: null,
				membres: null
			});
		}
		return items.sort((a, b) => a.time.localeCompare(b.time));
	});

	// Titre : « Planning du jour » si la date est aujourd'hui, sinon la date choisie.
	const planningTitle = $derived(
		selectedDate === todayISO
			? 'Planning du jour'
			: `Planning du ${new Date(`${selectedDate}T00:00:00`).toLocaleDateString('fr-FR', {
					day: 'numeric',
					month: 'short'
				})}`
	);

	let selected = $state<ContactRow | null>(null);
	let dialogOpen = $state(false);

	function openFiche(contact: ContactRow) {
		selected = contact;
		dialogOpen = true;
	}
</script>

<Card
	class={[
		'flex h-full flex-col gap-0 rounded-[22px] py-0',
		embedded
			? 'border-0 bg-transparent shadow-none'
			: 'border border-line/80 bg-card shadow-sm shadow-black/[0.025]'
	].join(' ')}
>
	<CardHeader class="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-0">
		<div class="min-w-0">
			<CardTitle class="flex items-center gap-2.5 text-[15px] font-semibold">
				<PageGlyph href="/agenda" />
				{planningTitle}
				<Badge variant="secondary" class="rounded-full bg-card2 px-2">
					{dayItems.length + dueReminders.length}
					{dayItems.length + dueReminders.length > 1 ? 'actions' : 'action'}
				</Badge>
			</CardTitle>
			<p class="mt-1 pl-6 text-[11.5px] font-medium text-muted-foreground">
				Rendez-vous, événements et rappels à faire
			</p>
		</div>
	</CardHeader>
	<CardContent class="flex min-h-0 flex-1 flex-col px-5 pt-3 pb-5">
		<div class="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
			<section>
				<div class="mb-1.5 flex items-center justify-between">
					<p class="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
						À l’agenda
					</p>
					<span class="text-[10px] font-medium text-muted-foreground tabular-nums"
						>{dayItems.length}</span
					>
				</div>
				{#if dayItems.length === 0}
					<p class="rounded-xl bg-card2 px-3 py-2.5 text-[11.5px] text-muted-foreground">
						Aucun rendez-vous ni événement prévu.
					</p>
				{:else}
					<ul class="space-y-1.5">
						{#each dayItems as item}
							<li>
								{#if item.kind === 'rdv'}
									<button
										type="button"
										onclick={() => openFiche(item.rdv)}
										class="flex w-full items-center gap-3 rounded-2xl bg-card2 px-3.5 py-2.5 text-left transition-colors hover:bg-glass-3"
									>
										<span class="w-11 shrink-0 font-mono text-[11.5px] font-medium text-foreground">
											{item.time}
										</span>
										<div class="min-w-0 flex-1 leading-tight">
											<p class="truncate text-[12.5px] font-semibold text-foreground">
												{item.rdv.name}
											</p>
											<p class="truncate text-[11px] text-muted-foreground">
												{item.rdv.projet || '—'}
											</p>
										</div>
										<span
											class="hidden shrink-0 font-mono text-[10.5px] text-muted-foreground sm:block"
										>
											{formatPhone(item.rdv.phone) || ''}
										</span>
										<span
											class={[
												'shrink-0 rounded-sm px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider uppercase',
												rdvStatusClass(item.rdv.followUp?.status, item.rdv.followUp?.motif)
											].join(' ')}
										>
											{rdvStatusLabel(item.rdv.followUp?.status, item.rdv.followUp?.motif)}
										</span>
									</button>
								{:else}
									{@const meta = eventMeta(item.type)}
									<div class="flex w-full items-center gap-3 rounded-2xl bg-card2 px-3.5 py-2.5">
										<span class="w-11 shrink-0 font-mono text-[11.5px] font-medium text-foreground">
											{item.time}
										</span>
										<div class="min-w-0 flex-1 leading-tight">
											<p class="truncate text-[12.5px] font-semibold text-foreground">
												{meta.emoji}
												{item.titre || meta.label}
											</p>
											{#if item.secteur || item.membres}
												<p class="truncate text-[11px] text-muted-foreground">
													{item.secteur ? `📍 ${item.secteur}` : `👥 ${item.membres}`}
												</p>
											{/if}
										</div>
										<span
											class={[
												'shrink-0 rounded-sm px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider uppercase',
												meta.chip
											].join(' ')}
										>
											{meta.label}
										</span>
									</div>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<section>
				<div class="mb-1.5 flex items-center justify-between">
					<p class="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
						Rappels à faire
					</p>
					<span class="text-[10px] font-medium text-muted-foreground tabular-nums"
						>{dueReminders.length}</span
					>
				</div>
				{#if dueReminders.length === 0}
					<p class="rounded-xl bg-card2 px-3 py-2.5 text-[11.5px] text-muted-foreground">
						Aucun rappel en retard ou prévu aujourd’hui.
					</p>
				{:else}
					<ul class="max-h-40 space-y-1.5 overflow-y-auto pr-1">
						{#each dueReminders as contact (contact._id)}
							<li>
								<button
									type="button"
									onclick={() => openFiche(contact)}
									class="flex w-full items-center gap-2.5 rounded-xl bg-amber-500/10 px-3 py-2 text-left transition-colors hover:bg-amber-500/15"
								>
									<span
										class="grid size-7 shrink-0 place-items-center rounded-full bg-amber-500/20 text-[10px] font-bold text-amber-700 dark:text-amber-300"
									>
										{contact.name
											.split(/\s+/)
											.map((part) => part[0])
											.join('')
											.slice(0, 2)}
									</span>
									<span class="min-w-0 flex-1">
										<span class="block truncate text-[11.5px] font-semibold text-foreground"
											>{contact.name}</span
										>
										<span class="block truncate text-[10.5px] text-muted-foreground"
											>{contact.projet || 'Rappel à effectuer'}</span
										>
									</span>
									<span
										class="shrink-0 rounded-full bg-amber-500/15 px-2 py-1 text-[9.5px] font-semibold text-amber-800 dark:text-amber-200"
									>
										{contact.followUp?.date === todayISO
											? 'Aujourd’hui'
											: new Date(`${contact.followUp?.date}T00:00:00`).toLocaleDateString('fr-FR', {
													day: 'numeric',
													month: 'short'
												})}
									</span>
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		</div>
	</CardContent>

	<ContactDialog bind:contact={selected} bind:open={dialogOpen} />
</Card>
