<script lang="ts">
	import {
		AlertTriangle,
		BellRing,
		CalendarClock,
		CalendarDays,
		CalendarPlus,
		ChevronDown,
		FileText,
		LoaderCircle,
		UserPlus,
		UserRound
	} from '@lucide/svelte';
	import { CalendarDate, getLocalTimeZone, type DateValue } from '@internationalized/date';
	import { useMutation, useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Calendar } from '$lib/components/ui/calendar/index.js';
	import {
		Dialog,
		DialogContent,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from '$lib/components/ui/dialog/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import { Popover, PopoverContent, PopoverTrigger } from '$lib/components/ui/popover/index.js';
	import {
		Select,
		SelectContent,
		SelectItem,
		SelectTrigger
	} from '$lib/components/ui/select/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import { FAMILLES } from '$lib/data/catalogue';
	import {
		CIVILITES,
		civiliteChipClass,
		CONTACT_FIELD_CLASS,
		CONTACT_LABEL_CLASS,
		CONTACT_SECTION_CLASS,
		CONTACT_SECTION_TITLE_CLASS,
		SUIVI_TIMES,
		suiviTileClass,
		suiviTileIconClass
	} from '$lib/data/contact-ui';
	import { contactSources, sourceLabel, type ContactSource } from '$lib/data/sources';
	import { formatPhone, onPhoneInput } from '$lib/data/phone';
	import { initialQualification, qualifAnswered, toQualifDoc } from '$lib/data/qualification';
	import AddressInput from './AddressInput.svelte';
	import AgendaApercuDialog from './agenda-apercu-dialog.svelte';
	import QualificationQuestions from './QualificationQuestions.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	const createContact = useMutation(api.contacts.create);

	let name = $state('');
	// Civilités (M. / Mme / Melle) : choix multiple possible (couple), reprises
	// sur la fiche contact imprimable.
	let civilites = $state<string[]>([]);

	function toggleCivilite(value: string) {
		civilites = civilites.includes(value)
			? civilites.filter((c) => c !== value)
			: [...civilites, value];
	}

	let address = $state('');
	// Composantes BAN de l'adresse, pour les zones, la carte et les doublons.
	let addressStreet = $state('');
	let addressPostalCode = $state('');
	let addressCity = $state('');
	let latitude = $state<number | undefined>();
	let longitude = $state<number | undefined>();
	let phone = $state('');
	let projet = $state('');
	let source = $state('');
	let note = $state('');

	// Doublons probables : même téléphone dans l'agence (mise en garde, pas blocage —
	// un couple peut partager une ligne).
	const doublons = useQuery(api.contacts.findDoublons, () =>
		phone.replace(/\D/g, '').length >= 8 || name.trim().length >= 3 ? { phone, name } : 'skip'
	);
	let followUpType = $state<'rappel' | 'rdv'>('rdv');
	let followUpTime = $state('10:00');
	let busy = $state(false);
	let error = $state('');
	let agendaOpen = $state(false);
	// Les informations libres restent fermées : elles ne sont jamais demandées.
	let noteOpen = $state(false);

	// Réponses du questionnaire « Questions découverte » (stockées à part dans qualif).
	let qualif = $state(initialQualification());

	const now = new Date();
	let followUpDate = $state(new CalendarDate(now.getFullYear(), now.getMonth() + 1, now.getDate()));

	// L'agenda (web et mobile) affiche du lundi au samedi : un RDV un dimanche
	// serait invisible. On interdit la saisie d'un dimanche pour un RDV.
	const isSunday = (date: DateValue) => date.toDate(getLocalTimeZone()).getDay() === 0;

	const formattedDate = $derived(
		followUpDate.toDate(getLocalTimeZone()).toLocaleDateString('fr-FR', {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		})
	);

	function reset() {
		name = '';
		civilites = [];
		address = '';
		addressStreet = '';
		addressPostalCode = '';
		addressCity = '';
		latitude = undefined;
		longitude = undefined;
		phone = '';
		projet = '';
		source = '';
		note = '';
		followUpType = 'rdv';
		followUpTime = '10:00';
		qualif = initialQualification();
		noteOpen = false;
		error = '';
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!name.trim()) {
			error = 'Le nom du contact est requis.';
			return;
		}
		if (!source) {
			error = 'La source est requise.';
			return;
		}
		if (!address.trim()) {
			error = "L'adresse est requise.";
			return;
		}
		if (!phone.trim()) {
			error = 'Le numéro de téléphone est requis.';
			return;
		}
		if (!projet) {
			error = 'Le projet est requis.';
			return;
		}
		if (followUpType === 'rdv' && isSunday(followUpDate)) {
			error = 'Les RDV ne peuvent pas être planifiés un dimanche.';
			return;
		}
		busy = true;
		error = '';
		try {
			await createContact({
				name: name.trim(),
				civilites: civilites.length > 0 ? (civilites as ('M.' | 'Mme' | 'Melle')[]) : undefined,
				address: address.trim() || undefined,
				addressStreet: addressStreet || undefined,
				addressPostalCode: addressPostalCode || undefined,
				addressCity: addressCity || undefined,
				latitude,
				longitude,
				phone: phone.trim() || undefined,
				projet: projet || undefined,
				source: (source || undefined) as ContactSource | undefined,
				note: note.trim() || undefined,
				qualif: qualifAnswered(qualif) > 0 ? toQualifDoc(qualif) : undefined,
				followUp: {
					type: followUpType,
					date: followUpDate.toString(),
					time: followUpType === 'rdv' ? followUpTime : undefined
				}
			});
			open = false;
			reset();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Enregistrement impossible.';
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open>
	<DialogContent
		class="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-[22px] border border-line bg-card p-0 shadow-[var(--ombre-forte)] sm:max-w-3xl [&>[data-slot=dialog-close]]:top-3.5 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-card2 [&>[data-slot=dialog-close]]:text-muted-foreground [&>[data-slot=dialog-close]]:hover:bg-ink [&>[data-slot=dialog-close]]:hover:text-background"
	>
		<DialogHeader
			class="shrink-0 border-b border-line/80 bg-gradient-to-r from-brand/[0.06] via-transparent to-transparent px-5 py-3.5 pr-14"
		>
			<DialogTitle class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-xl bg-brand/12 text-brand">
					<UserPlus class="size-4" strokeWidth={1.9} />
				</span>
				<span class="min-w-0">
					<span class="block text-[15px] leading-tight font-semibold text-foreground">
						Nouveau contact
					</span>
					<span class="mt-0.5 block text-[11.5px] font-normal text-muted-foreground">
						Renseigne les coordonnées et planifie le prochain suivi
					</span>
				</span>
			</DialogTitle>
		</DialogHeader>

		<form id="newContactForm" onsubmit={handleSubmit} class="flex min-h-0 flex-1 flex-col">
			<div class="min-h-0 flex-1 [scrollbar-width:thin] space-y-4 overflow-y-auto px-5 py-4">
				<!-- Coordonnées & projet -->
				<section class={[CONTACT_SECTION_CLASS, 'space-y-3.5'].join(' ')}>
					<h3 class={CONTACT_SECTION_TITLE_CLASS}>
						<UserRound class="size-3.5 text-brand" strokeWidth={1.9} />
						Coordonnées & projet
					</h3>

					<div class="grid grid-cols-1 gap-3.5 md:grid-cols-2">
						<div class="space-y-1.5">
							<div class="flex min-h-7 flex-wrap items-center justify-between gap-2">
								<Label for="contactName" class={CONTACT_LABEL_CLASS}>Nom</Label>
								<div class="flex flex-wrap gap-1">
									{#each CIVILITES as c}
										<button
											type="button"
											onclick={() => toggleCivilite(c)}
											class={civiliteChipClass(civilites.includes(c))}
										>
											{c}
										</button>
									{/each}
								</div>
							</div>
							<Input
								id="contactName"
								required
								placeholder="Marie Dupont"
								bind:value={name}
								class={CONTACT_FIELD_CLASS}
							/>
						</div>

						<div class="space-y-1.5">
							<div class="flex min-h-7 items-center justify-between gap-2">
								<Label for="contactAddress" class={CONTACT_LABEL_CLASS}>Adresse</Label>
							</div>
							<AddressInput
								id="contactAddress"
								inputClass={CONTACT_FIELD_CLASS}
								bind:value={address}
								onPickDetails={(d) => {
									addressStreet = d.street ?? '';
									addressPostalCode = d.postalCode ?? '';
									addressCity = d.city ?? '';
									latitude = d.latitude;
									longitude = d.longitude;
								}}
							/>
						</div>

						<div class="space-y-1.5">
							<Label for="contactPhone" class={CONTACT_LABEL_CLASS}>Téléphone</Label>
							<Input
								id="contactPhone"
								type="tel"
								placeholder="06 12 34 56 78"
								value={formatPhone(phone)}
								oninput={(e) => {
									phone = formatPhone(e.currentTarget.value);
									onPhoneInput(e);
								}}
								class={CONTACT_FIELD_CLASS}
							/>
						</div>

						<div class="space-y-1.5">
							<Label for="contactSource" class={CONTACT_LABEL_CLASS}>Source</Label>
							<Select type="single" bind:value={source}>
								<SelectTrigger id="contactSource" class={CONTACT_FIELD_CLASS}>
									<span data-slot="select-value" class={source ? '' : 'text-ink-mute'}>
										{source ? sourceLabel(source) : 'Choisir une source'}
									</span>
								</SelectTrigger>
								<SelectContent>
									{#each contactSources as item}
										<SelectItem value={item}>{sourceLabel(item)}</SelectItem>
									{/each}
								</SelectContent>
							</Select>
						</div>

						{#if (doublons.data?.length ?? 0) > 0}
							<div
								class="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[12px] leading-snug text-amber-800 md:col-span-2 dark:text-amber-200"
							>
								<AlertTriangle class="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
								<div>
									<span class="font-semibold">Doublon probable :</span>
									ce numéro est déjà enregistré sur
									{#each doublons.data ?? [] as d, i}
										{i > 0 ? ', ' : ' '}<strong>{d.name}</strong>
									{/each}. Vérifie qu'il ne s'agit pas du même client.
								</div>
							</div>
						{/if}

						<div class="space-y-1.5 md:col-span-2">
							<Label for="contactProjet" class={CONTACT_LABEL_CLASS}>Projet</Label>
							<Select type="single" bind:value={projet}>
								<SelectTrigger id="contactProjet" class={CONTACT_FIELD_CLASS}>
									<span data-slot="select-value" class={projet ? '' : 'text-ink-mute'}>
										{projet ? projet : 'Choisir un projet'}
									</span>
								</SelectTrigger>
								<SelectContent>
									{#each FAMILLES as item}
										<SelectItem value={item}>{item}</SelectItem>
									{/each}
								</SelectContent>
							</Select>
						</div>
					</div>
				</section>

				<!-- Suivi commercial (RDV / rappel) -->
				<section class={[CONTACT_SECTION_CLASS, 'space-y-3.5'].join(' ')}>
					<div class="flex flex-wrap items-center justify-between gap-2">
						<h3 class={CONTACT_SECTION_TITLE_CLASS}>
							<CalendarClock class="size-3.5 text-brand" strokeWidth={1.9} />
							Suivi commercial
						</h3>
						{#if followUpType === 'rdv'}
							<button
								type="button"
								onclick={() => (agendaOpen = true)}
								class="inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-[11px] font-semibold text-foreground transition-colors hover:border-brand hover:text-brand"
							>
								<CalendarDays class="size-3.5 text-brand" strokeWidth={1.8} />
								Voir l'agenda
							</button>
						{/if}
					</div>

					<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
						<button
							type="button"
							onclick={() => (followUpType = 'rdv')}
							aria-pressed={followUpType === 'rdv'}
							class={suiviTileClass(followUpType === 'rdv', 'rdv')}
						>
							<span class={suiviTileIconClass(followUpType === 'rdv', 'rdv')}>
								<CalendarPlus class="size-3.5" strokeWidth={1.8} />
							</span>
							<span class="text-[12.5px] leading-tight font-semibold">Placer un rendez-vous</span>
						</button>
						<button
							type="button"
							onclick={() => (followUpType = 'rappel')}
							aria-pressed={followUpType === 'rappel'}
							class={suiviTileClass(followUpType === 'rappel', 'rappel')}
						>
							<span class={suiviTileIconClass(followUpType === 'rappel', 'rappel')}>
								<BellRing class="size-3.5" strokeWidth={1.8} />
							</span>
							<span class="text-[12.5px] leading-tight font-semibold">
								Placer une date de rappel
							</span>
						</button>
					</div>

					<div class="flex flex-wrap gap-3">
						<div class="min-w-[12rem] flex-1 space-y-1.5">
							<Label for="contactDate" class={CONTACT_LABEL_CLASS}>Date</Label>
							<Popover>
								<PopoverTrigger
									id="contactDate"
									class={[
										CONTACT_FIELD_CLASS,
										'flex items-center justify-start gap-2 font-medium'
									].join(' ')}
								>
									<CalendarDays class="size-3.5 shrink-0 text-brand" strokeWidth={1.8} />
									{formattedDate}
								</PopoverTrigger>
								<PopoverContent
									class="w-auto rounded-2xl border border-line bg-card p-0 shadow-[var(--ombre-forte)]"
									align="start"
								>
									<Calendar
										locale="fr-FR"
										type="single"
										value={followUpDate}
										isDateDisabled={(date) => followUpType === 'rdv' && isSunday(date)}
										onValueChange={(value: DateValue | undefined) => {
											if (value) followUpDate = value as CalendarDate;
										}}
									/>
								</PopoverContent>
							</Popover>
						</div>
						{#if followUpType === 'rdv'}
							<div class="w-32 space-y-1.5">
								<Label for="contactTime" class={CONTACT_LABEL_CLASS}>Heure</Label>
								<Select type="single" bind:value={followUpTime}>
									<SelectTrigger id="contactTime" class={CONTACT_FIELD_CLASS}>
										<span data-slot="select-value" class="tabular-nums">{followUpTime}</span>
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
				</section>

				<QualificationQuestions bind:answers={qualif} />

				<!-- Informations sur le contact : la note, sous le questionnaire.
				     Facultatives, et fermées tant qu'on ne les ouvre pas. -->
				<div class="overflow-hidden rounded-2xl border border-line/80 bg-card2/45">
					<button
						type="button"
						onclick={() => (noteOpen = !noteOpen)}
						class="flex w-full items-center gap-2.5 px-4 py-3 text-left transition-colors hover:bg-card2/75"
					>
						<span class="grid size-7 shrink-0 place-items-center rounded-lg bg-brand/12 text-brand">
							<FileText class="size-3.5" strokeWidth={1.8} />
						</span>
						<span class="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
							Informations sur le contact
						</span>
						<span
							class="rounded-full bg-card px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"
						>
							facultatif
						</span>
						<ChevronDown
							class={[
								'ml-auto size-4 text-muted-foreground transition-transform',
								noteOpen ? '' : '-rotate-90'
							].join(' ')}
						/>
					</button>
					{#if noteOpen}
						<div class="border-t border-line/80 px-4 py-3.5">
							<Textarea
								id="contactNote"
								rows={4}
								aria-label="Informations sur le contact"
								placeholder="Notes libres sur le contact…"
								bind:value={note}
								class="min-h-24 rounded-xl border-line bg-card shadow-none"
							/>
						</div>
					{/if}
				</div>

				{#if error}
					<p
						class="rounded-xl bg-destructive/10 px-3.5 py-2 text-[12px] font-medium text-destructive"
					>
						{error}
					</p>
				{/if}
			</div>

			<DialogFooter
				class="shrink-0 gap-2 border-t border-line/80 bg-card px-5 py-3.5 sm:items-center sm:justify-end"
			>
				<Button
					variant="ghost"
					size="sm"
					type="button"
					class="h-10 px-4"
					onclick={() => (open = false)}
				>
					Annuler
				</Button>
				<Button type="submit" size="sm" class="h-10 px-5" disabled={busy}>
					{#if busy}
						<LoaderCircle class="size-4 animate-spin" />
					{/if}
					Enregistrer le contact
				</Button>
			</DialogFooter>
		</form>
	</DialogContent>

	<AgendaApercuDialog bind:open={agendaOpen} />
</Dialog>
