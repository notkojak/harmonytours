<script lang="ts">
	import { Check, LoaderCircle, PhoneCall, Plus, TrendingUp, Trash2 } from '@lucide/svelte';
	import { useMutation } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import type { Id } from '../../convex/_generated/dataModel.js';

	// Tracking des relances : chaque échange reste supprimable, et la saisie
	// est immédiate.
	let {
		contactId,
		recontacts = [],
		followUp = null,
		onAdded,
		onRemoved
	}: {
		contactId?: string;
		recontacts?: { date: number; response: string }[] | null;
		followUp?: {
			type: 'rappel' | 'rdv';
			date: string;
			time?: string | null;
			status?: string | null;
		} | null;
		onAdded?: (entry: { date: number; response: string }) => void;
		onRemoved?: (date: number) => void;
	} = $props();

	const addRecontact = useMutation(api.contacts.recontact);
	const deleteRecontact = useMutation(api.contacts.removeRecontact);

	let draft = $state('');
	let busy = $state(false);
	let removing = $state<number | null>(null);
	let error = $state('');
	let expanded = $state(false);

	const relances = $derived([...(recontacts ?? [])].sort((a, b) => b.date - a.date));
	const visibles = $derived(expanded ? relances : relances.slice(0, 4));

	// Vignette date du fil : numéro du jour et mois abrégé.
	function badge(ts: number): { jour: string; mois: string } {
		const d = new Date(ts);
		return {
			jour: d.toLocaleDateString('fr-FR', { day: 'numeric' }),
			mois: d.toLocaleDateString('fr-FR', { month: 'short' })
		};
	}

	// Ancienneté lisible : aujourd'hui, hier, puis « il y a X jours ». Au-delà
	// d'un mois, la date reprend le dessus.
	function jourLisible(ts: number): string {
		const jour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
		const jours = Math.round((jour(new Date()) - jour(new Date(ts))) / 86_400_000);
		if (jours <= 0) return "aujourd'hui";
		if (jours === 1) return 'hier';
		if (jours < 30) return `il y a ${jours} j`;
		return new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
	}

	async function ajouter() {
		const response = draft.trim();
		if (!response || !contactId || busy) return;
		busy = true;
		error = '';
		try {
			// La date renvoyée par le serveur est celle enregistrée : elle sert de
			// clé pour la suppression de la ligne.
			const entry = await addRecontact({ contactId: contactId as Id<'contacts'>, response });
			onAdded?.(entry ?? { date: Date.now(), response });
			draft = '';
		} catch (e) {
			error = e instanceof Error ? e.message : 'Relance impossible.';
		} finally {
			busy = false;
		}
	}

	async function supprimer(date: number) {
		if (!contactId || removing !== null) return;
		removing = date;
		error = '';
		try {
			await deleteRecontact({ contactId: contactId as Id<'contacts'>, date });
			onRemoved?.(date);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Suppression impossible.';
		} finally {
			removing = null;
		}
	}
</script>

<section class="rounded-2xl bg-card2/70 p-4">
	<div class="flex items-center justify-between gap-3">
		<div class="flex items-center gap-2.5">
			<span
				class="grid size-7 shrink-0 place-items-center rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-400"
			>
				<PhoneCall class="size-3.5" strokeWidth={1.8} />
			</span>
			<div>
				<h3 class="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
					Relances
				</h3>
				<p class="text-[11px] text-muted-foreground">Tracking des échanges</p>
			</div>
		</div>
		<span
			class="rounded-full bg-card px-2.5 py-0.5 text-[10.5px] font-bold text-foreground tabular-nums"
		>
			{relances.length}
		</span>
	</div>

	{#if relances.length === 0}
		<div class="mt-3 rounded-xl bg-card/60 px-3 py-3.5 text-center">
			<p class="text-[12px] font-medium text-foreground">Aucune relance consignée</p>
			<p class="mt-0.5 text-[11px] text-muted-foreground">
				Chaque appel ou message garde une trace ici.
			</p>
		</div>
	{:else}
		<ol
			class="relative mt-3 space-y-2 before:absolute before:top-1 before:bottom-1 before:left-[13px] before:w-px before:bg-line-strong/70"
		>
			{#each visibles as relance, i (relance.date + '-' + i)}
				{@const d = badge(relance.date)}
				<li class="group relative flex items-start gap-2.5">
					<span
						class="relative z-10 flex size-7 shrink-0 flex-col items-center justify-center rounded-lg bg-card text-center ring-2 ring-card2"
					>
						<span class="text-[11px] leading-none font-bold text-foreground tabular-nums"
							>{d.jour}</span
						>
						<span
							class="text-[7px] leading-none font-bold tracking-wide text-muted-foreground uppercase"
						>
							{d.mois}
						</span>
					</span>
					<div class="min-w-0 flex-1 rounded-xl bg-card px-3 py-2">
						<div class="flex items-center justify-between gap-2">
							<p
								class="flex items-center gap-1 text-[9.5px] font-bold tracking-wider text-amber-600 uppercase dark:text-amber-400"
							>
								<Check class="size-2.5" strokeWidth={3.5} />
								Relance
							</p>
							<div class="flex items-center gap-1">
								<span class="text-[10px] whitespace-nowrap text-muted-foreground tabular-nums">
									{jourLisible(relance.date)}
								</span>
								<button
									type="button"
									onclick={() => supprimer(relance.date)}
									disabled={removing !== null}
									class="shrink-0 rounded-md p-0.5 text-muted-foreground/60 transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
									title="Supprimer cette relance"
								>
									{#if removing === relance.date}
										<LoaderCircle class="size-3 animate-spin" />
									{:else}
										<Trash2 class="size-3" strokeWidth={1.8} />
									{/if}
								</button>
							</div>
						</div>
						<p class="mt-0.5 text-[12px] leading-snug whitespace-pre-wrap text-foreground">
							{relance.response}
						</p>
					</div>
				</li>
			{/each}
		</ol>
		{#if relances.length > 4}
			<button
				type="button"
				onclick={() => (expanded = !expanded)}
				class="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
			>
				<TrendingUp class="size-3" />
				{expanded ? 'Réduire le fil' : `Voir les ${relances.length} relances`}
			</button>
		{/if}
	{/if}

	<form class="mt-3" onsubmit={(e) => (e.preventDefault(), ajouter())}>
		<div
			class="flex h-10 items-center gap-2 rounded-xl bg-card pr-1 pl-3 transition-shadow focus-within:ring-2 focus-within:ring-brand/30"
		>
			<PhoneCall class="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.8} />
			<input
				bind:value={draft}
				placeholder="Décrire un rappel…"
				class="h-full min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground"
			/>
			<button
				type="submit"
				disabled={busy || !draft.trim() || !contactId}
				class="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-30"
				title="Enregistrer le rappel"
			>
				{#if busy}
					<LoaderCircle class="size-3.5 animate-spin" />
				{:else}
					<Plus class="size-3.5" strokeWidth={2.4} />
				{/if}
			</button>
		</div>
	</form>
	{#if error}
		<p class="mt-1.5 text-[11px] text-destructive">{error}</p>
	{/if}
</section>
