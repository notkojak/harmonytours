<script lang="ts">
	import { untrack } from 'svelte';
	import { LoaderCircle, ShoppingBag } from '@lucide/svelte';
	import { useMutation, useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import type { Id } from '../../convex/_generated/dataModel.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import {
		Dialog,
		DialogContent,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from '$lib/components/ui/dialog/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import {
		Select,
		SelectContent,
		SelectItem,
		SelectTrigger
	} from '$lib/components/ui/select/index.js';
	import { FAMILLES } from '$lib/data/catalogue';
	import { dateInputToMs, msToDateInput } from '$lib/data/dates';
	import { FI_STATUTS, fiStatutOf, type FiStatut } from '$lib/data/vente-suivi';
	import {
		civiliteChipClass,
		CONTACT_FIELD_CLASS,
		CONTACT_LABEL_CLASS,
		CONTACT_SECTION_CLASS
	} from '$lib/data/contact-ui';

	let {
		open = $bindable(false),
		contactId,
		commercialName,
		contactCreatedById,
		contactCreatedByName,
		venteId,
		initialVente
	}: {
		open?: boolean;
		contactId?: Id<'contacts'> | string;
		commercialName?: string;
		// Créateur du contact : second membre du binôme proposé par défaut.
		contactCreatedById?: string;
		contactCreatedByName?: string;
		venteId?: string;
		initialVente?: {
			produits: { produit: string; montantHT: number }[];
			totalHT?: number;
			totalTTC?: number;
			vendeurId?: string | null;
			binomeIds?: string[] | null;
			binomeNames?: string[] | null;
			// Date de la vente (ms) affichée dans le champ date.
			date?: number | null;
			paiement?: 'comptant' | 'financement' | null;
			fiStatut?: string | null;
			fiAccepte?: boolean | null;
		} | null;
	} = $props();

	const addVente = useMutation(api.ventes.addVente);
	const updateVente = useMutation(api.ventes.updateVente);
	// Le binôme est choisi à la vente (deux personnes maximum) : la première est
	// le vendeur. Par défaut, on propose le commercial du RDV et le créateur du
	// contact.
	const vendeurs = useQuery(api.employes.listVendeurs, () => (open ? {} : 'skip'));
	let binomeIds = $state<string[]>([]);
	const vendeurId = $derived(binomeIds[0]);
	let venteDate = $state(msToDateInput(Date.now()));

	// Options du binôme : les vendeurs disponibles, plus les membres déjà
	// enregistrés sur la vente (même s'ils ne sont plus proposés par la liste).
	const binomeOptions = $derived.by(() => {
		const list = (vendeurs.data ?? []).map((v) => ({
			_id: v._id as string,
			name: v.name,
			isMe: v.isMe
		}));
		const ajoute = (id: string, name: string) => {
			if (!list.some((o) => o._id === id)) list.push({ _id: id, name, isMe: false });
		};
		if (contactCreatedById) {
			ajoute(contactCreatedById, contactCreatedByName ?? 'Commercial');
		}
		const initialIds = initialVente?.binomeIds ?? [];
		initialIds.forEach((id, i) => {
			ajoute(id, initialVente?.binomeNames?.[i] ?? 'Commercial');
		});
		return list;
	});

	function toggleBinome(id: string) {
		if (binomeIds.includes(id)) {
			binomeIds = binomeIds.filter((x) => x !== id);
		} else if (binomeIds.length < 2) {
			binomeIds = [...binomeIds, id];
		}
	}
	// Paiement comptant / financement, et acceptation du dossier de financement
	// (FI) le cas échéant. Le suivi du dossier (confortation, métrage, pose) se
	// règle après coup, depuis la fiche client/vente.

	let paiement = $state<'comptant' | 'financement'>('comptant');
	let fiStatut = $state<FiStatut>('en attente');

	const isEdit = $derived(!!venteId);
	const titre = $derived(isEdit ? 'Modifier la vente' : 'Ajouter une vente');

	let famille = $state('');
	let prixHT = $state('');
	let prixTTC = $state('');
	let busy = $state(false);
	let error = $state('');

	const num = (v: string) => parseFloat(String(v ?? '').replace(',', '.')) || 0;

	const totalHT = $derived(num(prixHT));
	const totalTTC = $derived(num(prixTTC));

	const fmt = (n: number) =>
		n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

	// À chaque ouverture, le formulaire repart de la vente éditée ou d'une page blanche.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			error = '';
			if (isEdit && initialVente && initialVente.produits.length > 0) {
				const p = initialVente.produits;
				famille = p[0].produit;
				prixHT = String(Math.round(p.reduce((s, x) => s + x.montantHT, 0) * 100) / 100);
				const montantHT = p.reduce((s, ligne) => s + ligne.montantHT, 0);
				const montantTTC =
				initialVente.totalTTC ?? montantHT;
				prixTTC = String(Math.round(montantTTC * 100) / 100);
				const binomeEnregistre = (initialVente.binomeIds ?? []).filter(Boolean);
				binomeIds = (
					binomeEnregistre.length > 0
						? binomeEnregistre
						: initialVente.vendeurId
							? [initialVente.vendeurId]
							: []
				).slice(0, 2);
				venteDate = msToDateInput(initialVente.date ?? Date.now());
				paiement = initialVente.paiement ?? 'comptant';
				fiStatut = fiStatutOf(initialVente.fiStatut, initialVente.fiAccepte);
			} else {
				famille = '';
				prixHT = '';
				prixTTC = '';
				binomeIds = [];
				venteDate = msToDateInput(Date.now());
				paiement = 'comptant';
				fiStatut = 'en attente';
			}
		});
	});

	// Binôme proposé à la création : le commercial du RDV (sinon l'utilisateur
	// connecté), accompagné du créateur du contact s'il est différent.
	$effect(() => {
		if (!open || isEdit) return;
		const list = binomeOptions;
		if (list.length === 0 || binomeIds.length > 0) return;
		untrack(() => {
			const match = commercialName
				? list.find((v) => v.name.toLowerCase() === commercialName.toLowerCase())
				: undefined;
			const principal = match ?? list.find((v) => v.isMe) ?? list[0];
			const partenaire =
				contactCreatedById && contactCreatedById !== principal._id
					? list.find((v) => v._id === contactCreatedById)
					: undefined;
			binomeIds = [principal._id, ...(partenaire ? [partenaire._id] : [])];
		});
	});

	function close() {
		open = false;
	}

	async function save() {
		if (!contactId) return;
		if (!famille) {
			error = 'Choisis une famille de produit.';
			return;
		}
		if (binomeIds.length === 0) {
			error = 'Choisis au moins un commercial.';
			return;
		}
		if (totalHT <= 0) {
			error = 'Renseigne un prix HT.';
			return;
		}
		if (totalTTC < totalHT) {
			error = 'Le total TTC doit être supérieur ou égal au total HT.';
			return;
		}
		// HT et TTC sont les valeurs métier saisies ; Convex les conserve telles
		// quelles et ne demande plus de ventilation TVA au formulaire.
		const date = dateInputToMs(venteDate);
		busy = true;
		error = '';
		try {
			if (isEdit && venteId) {
				await updateVente({
					venteId: venteId as Id<'ventes'>,
					produit: famille,
					totalHT,
					totalTTC,
					paiement,
					...(paiement === 'financement' ? { fiStatut, fiAccepte: fiStatut === 'accepté' } : {}),
					...(vendeurId ? { vendeurId: vendeurId as Id<'users'> } : {}),
					binomeIds: binomeIds as Id<'users'>[],
					...(date ? { date } : {})
				});
			} else {
				await addVente({
					contactId: contactId as Id<'contacts'>,
					produit: famille,
					totalHT,
					totalTTC,
					...(vendeurId ? { vendeurId: vendeurId as Id<'users'> } : {}),
					paiement,
					...(paiement === 'financement' ? { fiStatut, fiAccepte: fiStatut === 'accepté' } : {}),
					...(vendeurId ? { vendeurId: vendeurId as Id<'users'> } : {}),
					binomeIds: binomeIds as Id<'users'>[],
					...(date ? { date } : {})
				});
			}
			famille = '';
			prixHT = '';
			prixTTC = '';
			close();
		} catch (e) {
			error = e instanceof Error ? e.message : "Erreur lors de l'enregistrement de la vente.";
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open>
	<DialogContent
		class="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-[22px] border border-line bg-card p-0 shadow-[var(--ombre-forte)] sm:max-w-lg [&>[data-slot=dialog-close]]:top-3.5 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-card2 [&>[data-slot=dialog-close]]:text-muted-foreground [&>[data-slot=dialog-close]]:hover:bg-ink [&>[data-slot=dialog-close]]:hover:text-background"
	>
		<DialogHeader
			class="shrink-0 border-b border-line/80 bg-gradient-to-r from-brand/[0.06] via-transparent to-transparent px-5 py-3.5 pr-14"
		>
			<DialogTitle class="flex items-center gap-3">
				<span class="grid size-9 shrink-0 place-items-center rounded-xl bg-brand/12 text-brand">
					<ShoppingBag class="size-4" strokeWidth={1.9} />
				</span>
				<span class="min-w-0">
					<span class="block text-[15px] leading-tight font-semibold text-foreground">
						{titre}
					</span>
					<span class="mt-0.5 block text-[11.5px] font-normal text-muted-foreground">
						Produit, binôme, totaux HT/TTC et mode de paiement
					</span>
				</span>
			</DialogTitle>
		</DialogHeader>

		<div class="min-h-0 flex-1 [scrollbar-width:thin] space-y-3.5 overflow-y-auto px-5 py-4">
			<section class={[CONTACT_SECTION_CLASS, 'space-y-3.5'].join(' ')}>
				<div class="space-y-1.5">
					<Label for="famille" class={CONTACT_LABEL_CLASS}>Famille de produit</Label>
					<Select type="single" value={famille} onValueChange={(v) => (famille = v as string)}>
						<SelectTrigger id="famille" class={CONTACT_FIELD_CLASS}>
							<span data-slot="select-value" class={famille ? '' : 'text-ink-mute'}>
								{famille || 'Choisir une famille'}
							</span>
						</SelectTrigger>
						<SelectContent class="max-h-64 overflow-y-auto">
							{#each FAMILLES as f (f)}
								<SelectItem value={f}>{f}</SelectItem>
							{/each}
						</SelectContent>
					</Select>
				</div>

				<!-- Vendeurs de la vente : deux personnes maximum, la première est le vendeur principal. -->
				<div class="space-y-1.5">
					<div class="flex items-center justify-between gap-2">
						<Label class={CONTACT_LABEL_CLASS}>Vendeurs</Label>
						<span class="text-[11px] font-medium text-muted-foreground">2 vendeurs max.</span>
					</div>
					<div class="flex flex-wrap gap-1.5">
						{#each binomeOptions as option (option._id)}
							{@const actif = binomeIds.includes(option._id)}
							{@const principal = binomeIds[0] === option._id}
							<button
								type="button"
								onclick={() => toggleBinome(option._id)}
								aria-pressed={actif}
								disabled={!actif && binomeIds.length >= 2}
								class={[civiliteChipClass(actif), 'disabled:opacity-40'].join(' ')}
							>
								{option.name}{principal ? ' · vendeur' : ''}
							</button>
						{/each}
					</div>
				</div>
			</section>

			<section class={[CONTACT_SECTION_CLASS, 'space-y-3.5'].join(' ')}>
				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1.5">
						<Label for="prixHT" class={CONTACT_LABEL_CLASS}>Total HT (€)</Label>
						<Input
							id="prixHT"
							type="number"
							min="0"
							step="0.01"
							inputmode="decimal"
							placeholder="0,00"
							bind:value={prixHT}
							class={[CONTACT_FIELD_CLASS, 'tabular-nums'].join(' ')}
						/>
					</div>
					<div class="space-y-1.5">
						<Label for="prixTTC" class={CONTACT_LABEL_CLASS}>Total TTC (€)</Label>
						<Input
							id="prixTTC"
							type="number"
							min="0"
							step="0.01"
							inputmode="decimal"
							placeholder="0,00"
							bind:value={prixTTC}
							class={[CONTACT_FIELD_CLASS, 'tabular-nums'].join(' ')}
						/>
					</div>
				</div>
			</section>

			<section class={[CONTACT_SECTION_CLASS, 'space-y-3'].join(' ')}>
				<!-- Paiement : comptant, ou financement avec suivi du dossier FI. -->
				<div class="space-y-1.5">
					<Label class={CONTACT_LABEL_CLASS}>Paiement</Label>
					<div class="grid h-10 grid-cols-2 gap-1 rounded-full border border-line/70 bg-card p-1">
						<button
							type="button"
							onclick={() => (paiement = 'comptant')}
							class="h-full rounded-full text-[12px] font-semibold transition-all {paiement ===
							'comptant'
								? 'bg-primary text-primary-foreground shadow-xs'
								: 'text-muted-foreground hover:text-foreground'}"
						>
							Comptant
						</button>
						<button
							type="button"
							onclick={() => (paiement = 'financement')}
							class="h-full rounded-full text-[12px] font-semibold transition-all {paiement ===
							'financement'
								? 'bg-primary text-primary-foreground shadow-xs'
								: 'text-muted-foreground hover:text-foreground'}"
						>
							Financement
						</button>
					</div>
				</div>

				{#if paiement === 'financement'}
					<div class="space-y-1.5">
						<Label class={CONTACT_LABEL_CLASS}>Dossier de financement</Label>
						<div class="grid h-10 grid-cols-3 gap-1 rounded-full border border-line/70 bg-card p-1">
							{#each FI_STATUTS as etat (etat)}
								<button
									type="button"
									onclick={() => (fiStatut = etat)}
									class="h-full rounded-full text-[12px] font-semibold transition-all {fiStatut ===
									etat
										? etat === 'refusé'
											? 'bg-red-500/15 text-red-700 dark:text-red-300'
											: etat === 'accepté'
												? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
												: 'bg-orange-500/15 text-orange-700 dark:text-orange-300'
										: 'text-muted-foreground hover:text-foreground'}"
								>
									{etat === 'en attente' ? 'En attente' : etat === 'accepté' ? 'Accepté' : 'Refusé'}
								</button>
							{/each}
						</div>
					</div>
				{/if}
			</section>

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
			<Button variant="ghost" size="sm" class="h-10 px-4" onclick={close}>Annuler</Button>
			<Button size="sm" class="h-10 px-5" onclick={save} disabled={busy || totalTTC <= 0}>
				{#if busy}
					<LoaderCircle class="size-4 animate-spin" />
				{/if}
				{isEdit ? 'Enregistrer' : 'Enregistrer la vente'}
			</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>
