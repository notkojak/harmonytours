<script lang="ts">
	import PageGlyph from '$lib/components/brand/PageGlyph.svelte';
	import { useMutation, useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import { authState } from '$lib/auth-state.svelte';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import QgRankBadge from '$lib/components/qg/QgRankBadge.svelte';
	import HCoin from '$lib/components/qg/HCoin.svelte';
	import QgOrganigramme from '$lib/components/qg/QgOrganigramme.svelte';
	import { qgRankColor, qgRankLabel, qgRankLight, qgRewardColor, qgRuleStyle } from '$lib/qg-style';
	import {
		Check,
		Clock,
		GraduationCap,
		Gift,
		Lock,
		RotateCcw,
		ShieldCheck,
		Sparkles,
		Star,
		Trophy,
		Users,
		X,
		Zap
	} from '@lucide/svelte';

	const profil = useQuery(api.qg.monProfil, () => (authState.isAuthenticated ? {} : 'skip'));
	const boutique = useQuery(api.qg.boutique, () => (authState.isAuthenticated ? {} : 'skip'));
	const equipe = useQuery(api.qg.demandesEquipe, () => (authState.isAuthenticated ? {} : 'skip'));
	const collectif = useQuery(api.qg.collectif, () => (authState.isAuthenticated ? {} : 'skip'));
	const parcours = useQuery(api.qg.parcoursNiveaux, () =>
		authState.isAuthenticated ? {} : 'skip'
	);
	const promotions = useQuery(api.qg.promotionsAValider, () =>
		authState.isAuthenticated ? {} : 'skip'
	);
	const organigrammeQuery = useQuery(api.qg.organigramme, () =>
		authState.isAuthenticated ? {} : 'skip'
	);
	let periodeClassement = $state<'semaine' | 'mois' | 'tout'>('mois');
	let onglet = $state<
		'niveau' | 'classement' | 'organisation' | 'boutique' | 'collectif' | 'equipe'
	>('niveau');
	let choixManager = $state<Record<string, string>>({});
	const classement = useQuery(api.qg.classement, () =>
		authState.isAuthenticated ? { periode: periodeClassement } : 'skip'
	);
	const demander = useMutation(api.qg.demander);
	const annuler = useMutation(api.qg.annulerDemande);
	const decider = useMutation(api.qg.decider);
	const demanderCollectif = useMutation(api.qg.demanderCollectif);
	const annulerCollectif = useMutation(api.qg.annulerDemandeCollectif);
	const deciderCollectif = useMutation(api.qg.deciderCollectif);
	const validerNiveau = useMutation(api.qg.validerNiveau);
	const assignerProspecteur = useMutation(api.qg.assignerProspecteur);
	const retirerProspecteur = useMutation(api.qg.retirerProspecteur);
	const resetCreditsMensuels = useMutation(api.qg.reinitialiserCreditsMensuels);
	const basculerDoubleXp = useMutation(api.qg.basculerDoubleXp);
	const etatDoubleXp = useQuery(api.qg.etatDoubleXp, () =>
		authState.isAuthenticated ? {} : 'skip'
	);

	let message = $state('');
	let erreur = $state('');
	let busy = $state('');
	let resetConfirmOpen = $state(false);

	const p = $derived(profil.data);
	const doubleXpActif = $derived(etatDoubleXp.data?.actif === true);
	const b = $derived(boutique.data);
	const onglets = $derived([
		{ id: 'niveau' as const, label: 'Niveau' },
		{ id: 'classement' as const, label: 'Classement' },
		{ id: 'organisation' as const, label: 'Organisation' },
		{ id: 'boutique' as const, label: 'Boutique' },
		{ id: 'collectif' as const, label: 'Collectif' },
		...(b?.manager ? [{ id: 'equipe' as const, label: 'Équipe' }] : [])
	]);
	const rewards = $derived(b?.rewards ?? []);
	const demandes = $derived(b?.demandes ?? []);
	const categories = $derived([...new Set(rewards.map((r: any) => r.category))]);
	const enAttente = $derived(
		new Map<string, any>(
			demandes.filter((d: any) => d.status === 'en_attente').map((d: any) => [d.rewardId, d])
		)
	);
	const pendingEquipe = $derived((equipe.data ?? []) as any[]);
	const classementData = $derived(classement.data);
	const lignesClassement = $derived((classementData?.classement ?? []) as any[]);
	const maxXp = $derived(lignesClassement[0]?.total ?? 0);
	const niveaux = $derived((parcours.data?.levels ?? []) as any[]);
	const promotionsListe = $derived((promotions.data ?? []) as any[]);
	const orgMembres = $derived((organigrammeQuery.data?.membres ?? []) as any[]);
	const orgAffectations = $derived((organigrammeQuery.data?.affectations ?? []) as any[]);
	const estEncadrantOrg = (m: any) =>
		Number(m.level) >= 6 || String(m.role ?? '').toLowerCase() === 'administrateur';
	const managersOrg = $derived(orgMembres.filter((m: any) => estEncadrantOrg(m)));
	const prospectsOrg = $derived(orgMembres.filter((m: any) => !estEncadrantOrg(m)));
	const affectationParProspecteur = $derived(
		new Map<string, string>(
			orgAffectations.map((a: any) => [String(a.prospecteurId), String(a.managerId)])
		)
	);
	const tonsMembres = [
		'blue',
		'teal',
		'violet',
		'gold',
		'green',
		'violet',
		'teal',
		'gold',
		'green'
	] as const;
	function toneMembre(level: number): (typeof tonsMembres)[number] {
		return tonsMembres[level - 1] ?? 'blue';
	}
	function nomManager(id: string | undefined): string {
		return orgMembres.find((m: any) => String(m.userId) === String(id))?.name ?? 'Manager';
	}
	function rattachesA(managerId: string): any[] {
		return orgMembres.filter(
			(m: any) =>
				String(affectationParProspecteur.get(String(m.userId)) ?? '') === String(managerId)
		);
	}
	const branchesOrganigramme = $derived.by(() => {
		if (!managersOrg.length) {
			return [
				{
					userId: '__equipe__',
					name: 'Équipe de l’agence',
					title: 'Sans animateur d’équipe commerciale',
					level: 0,
					photo: '',
					pseudo: true,
					enfants: prospectsOrg
				}
			];
		}
		const branches: any[] = managersOrg.map((m: any) => ({
			...m,
			title:
				String(m.role ?? '').toLowerCase() === 'administrateur'
					? 'Administrateur · encadrement par défaut'
					: m.title,
			pseudo: false,
			enfants: rattachesA(m.userId)
		}));
		const nonAssignes = prospectsOrg.filter(
			(m: any) => !affectationParProspecteur.has(String(m.userId))
		);
		if (nonAssignes.length) {
			branches.push({
				userId: '__non_assignes__',
				name: 'Sans manager',
				title: 'À rattacher',
				level: 0,
				photo: '',
				pseudo: true,
				enfants: nonAssignes
			});
		}
		return branches;
	});
	const libellePeriode = $derived(
		periodeClassement === 'semaine'
			? 'sur la semaine en cours'
			: periodeClassement === 'mois'
				? 'sur le mois en cours'
				: 'depuis toujours'
	);
	const libelleVide = $derived(
		periodeClassement === 'semaine'
			? 'cette semaine'
			: periodeClassement === 'mois'
				? 'ce mois-ci'
				: 'pour le moment'
	);
	const podium = $derived(
		[lignesClassement[1], lignesClassement[0], lignesClassement[2]].filter(Boolean)
	);
	const categoriesClassement = [
		{
			key: 'prospection',
			label: 'Prospection',
			emoji: '🚪',
			tone: 'blue' as const,
			detail: 'Portes explorées, questions, catalogue'
		},
		{
			key: 'rendezVous',
			label: 'Rendez-vous',
			emoji: '📅',
			tone: 'violet' as const,
			detail: 'Contacts, déballe catalogue, RDV obtenus'
		},
		{
			key: 'vente',
			label: 'Vente',
			emoji: '💰',
			tone: 'gold' as const,
			detail: 'Ventes signées'
		},
		{
			key: 'progression',
			label: 'Progression',
			emoji: '🌱',
			tone: 'teal' as const,
			detail: 'Étapes validées par le manager'
		}
	];
	function initiales(nom: string): string {
		return nom
			.trim()
			.split(/\s+/)
			.map((mot) => mot[0] ?? '')
			.slice(0, 2)
			.join('')
			.toUpperCase();
	}
	function toneRang(rang: number): 'gold' | 'silver' | 'bronze' {
		return rang === 1 ? 'gold' : rang === 2 ? 'silver' : 'bronze';
	}
	function couleurRang(rang: number): string {
		return rang === 1 ? '#D97706' : rang === 2 ? '#64748B' : rang === 3 ? '#C2410C' : '#2563EB';
	}
	function classePourCat(key: string): any[] {
		return [...lignesClassement]
			.filter((m) => Number(m[key] ?? 0) > 0)
			.sort(
				(a, b) =>
					Number(b[key]) - Number(a[key]) || String(a.name).localeCompare(String(b.name), 'fr')
			);
	}
	const co = $derived(collectif.data);
	const recompensesCollectives = $derived(co?.rewards ?? []);
	const demandesCollectives = $derived(co?.demandes ?? []);
	const collectifEnAttente = $derived(
		new Map<string, any>(
			demandesCollectives
				.filter((d: any) => d.status === 'en_attente')
				.map((d: any) => [d.rewardId, d])
		)
	);

	const niveauActuel = $derived(p?.level ?? 1);
	const teinteRang = $derived(qgRankColor(niveauActuel));
	const teinteRangClaire = $derived(qgRankLight(niveauActuel));
	const pourcentage = $derived(Math.round(Math.max(0, Math.min(1, p?.progress ?? 0)) * 100));
	const ringCircumference = 2 * Math.PI * 42;
	const ringOffset = $derived(ringCircumference * (1 - Math.max(0, Math.min(1, p?.progress ?? 0))));
	const monIndex = $derived(
		p?.userId ? lignesClassement.findIndex((m) => String(m.userId) === String(p.userId)) : -1
	);
	const monRang = $derived(monIndex >= 0 ? Number(lignesClassement[monIndex].rang) : 0);
	const membreCourant = $derived(monIndex >= 0 ? lignesClassement[monIndex] : null);
	const autresClassement = $derived(
		lignesClassement.filter((m) => String(m.userId) !== String(p?.userId ?? ''))
	);
	const xpGapPrecedent = $derived(
		monIndex > 0
			? Number(lignesClassement[monIndex - 1].total) - Number(lignesClassement[monIndex].total)
			: 0
	);

	function dateCourte(ms: number): string {
		return new Date(ms).toLocaleDateString('fr-FR', {
			day: '2-digit',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function statutLabel(status: string): string {
		switch (status) {
			case 'en_attente':
				return 'En attente de validation';
			case 'validee':
				return 'Validée';
			case 'refusee':
				return 'Refusée';
			case 'annulee':
				return 'Annulée';
			default:
				return status;
		}
	}

	function statutClass(status: string): string {
		switch (status) {
			case 'en_attente':
				return 'bg-amber-500/15 text-amber-600 dark:text-amber-300';
			case 'validee':
				return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300';
			case 'refusee':
				return 'bg-rose-500/15 text-rose-500';
			default:
				return 'bg-card2 text-muted-foreground';
		}
	}

	async function acheter(reward: any) {
		busy = reward.id;
		message = '';
		erreur = '';
		try {
			await demander({ rewardId: reward.id });
			message = `Demande envoyée pour « ${reward.title} ». Tes crédits sont réservés jusqu’à la validation.`;
		} catch (e) {
			erreur = e instanceof Error ? e.message : 'Impossible de créer la demande.';
		} finally {
			busy = '';
		}
	}

	async function annulerDemande(d: any) {
		busy = d.id;
		message = '';
		erreur = '';
		try {
			await annuler({ demandeId: d.id });
			message = `Demande annulée : ${d.cost} crédits restitués.`;
		} catch (e) {
			erreur = e instanceof Error ? e.message : 'Impossible d’annuler la demande.';
		} finally {
			busy = '';
		}
	}

	async function traiter(d: any, accepter: boolean) {
		busy = d.id;
		message = '';
		erreur = '';
		try {
			await decider({ demandeId: d.id, accepter });
			message = accepter
				? `Demande de ${d.userName} validée : ${d.rewardTitle}.`
				: `Demande de ${d.userName} refusée : crédits restitués.`;
		} catch (e) {
			erreur = e instanceof Error ? e.message : 'Impossible de traiter la demande.';
		} finally {
			busy = '';
		}
	}
	async function proposerCollectif(reward: any) {
		busy = `co-${reward.id}`;
		message = '';
		erreur = '';
		try {
			await demanderCollectif({ rewardId: reward.id });
			message = `Proposition envoyée : « ${reward.title} ». Les crédits collectifs sont réservés jusqu’à validation.`;
		} catch (e) {
			erreur = e instanceof Error ? e.message : 'Impossible de proposer cet avantage collectif.';
		} finally {
			busy = '';
		}
	}

	async function annulerDemandeCollective(d: any) {
		busy = `co-${d.id}`;
		message = '';
		erreur = '';
		try {
			await annulerCollectif({ demandeId: d.id });
			message = `Proposition annulée : ${d.cost} crédits collectifs restitués.`;
		} catch (e) {
			erreur = e instanceof Error ? e.message : 'Impossible d’annuler cette proposition.';
		} finally {
			busy = '';
		}
	}

	async function traiterCollectif(d: any, accepter: boolean) {
		busy = `co-${d.id}`;
		message = '';
		erreur = '';
		try {
			await deciderCollectif({ demandeId: d.id, accepter });
			message = accepter
				? `Sortie collective validée : ${d.rewardTitle}.`
				: `Proposition collective refusée : crédits collectifs restitués.`;
		} catch (e) {
			erreur = e instanceof Error ? e.message : 'Impossible de traiter cette proposition.';
		} finally {
			busy = '';
		}
	}
	async function basculerDoubleXpDuJour() {
		busy = 'double-xp';
		message = '';
		erreur = '';
		try {
			const actif = !doubleXpActif;
			await basculerDoubleXp({ actif });
			message = actif
				? 'Double XP activé : XP et crédits comptent double pour le reste de la journée (heure de Paris).'
				: 'Double XP désactivé pour aujourd’hui.';
		} catch (e) {
			erreur = e instanceof Error ? e.message : 'Impossible de modifier le Double XP.';
		} finally {
			busy = '';
		}
	}

	async function reinitialiserCreditsDuMois() {
		busy = 'reset-credits';
		message = '';
		erreur = '';
		try {
			const res: any = await resetCreditsMensuels({});
			message = `Crédits réinitialisés : ${res.creditsPersonnels ?? 0} crédits personnels et ${res.creditsCollectifs ?? 0} crédits collectifs remis à zéro${res.demandesAnnulees ? ` · ${res.demandesAnnulees} demande(s) en attente annulée(s)` : ''}.`;
			resetConfirmOpen = false;
		} catch (e) {
			erreur = e instanceof Error ? e.message : 'Impossible de réinitialiser les crédits.';
		} finally {
			busy = '';
		}
	}

	async function validerPromotion(promo: any) {
		busy = `promo-${promo.userId}-${promo.niveauSuivant}`;
		message = '';
		erreur = '';
		try {
			await validerNiveau({ userId: promo.userId, niveau: promo.niveauSuivant });
			message = `Palier ${promo.niveauSuivant} · ${promo.niveauSuivantTitre} validé pour ${promo.name}.`;
		} catch (e) {
			erreur = e instanceof Error ? e.message : 'Impossible de valider ce palier.';
		} finally {
			busy = '';
		}
	}
	async function assignerAuManager(prospecteurId: string) {
		const managerId = choixManager[prospecteurId];
		if (!managerId) {
			erreur = 'Choisis d’abord un animateur d’équipe commerciale.';
			return;
		}
		busy = `org-${prospecteurId}`;
		message = '';
		erreur = '';
		try {
			await assignerProspecteur({
				managerId: managerId as any,
				prospecteurId: prospecteurId as any
			});
			message = 'Prospecteur affecté à l’animateur d’équipe commerciale.';
		} catch (e) {
			erreur = e instanceof Error ? e.message : 'Impossible d’affecter ce prospecteur.';
		} finally {
			busy = '';
		}
	}

	async function retirerDuManager(prospecteurId: string) {
		busy = `org-${prospecteurId}`;
		message = '';
		erreur = '';
		try {
			await retirerProspecteur({ prospecteurId: prospecteurId as any });
			message = 'Prospecteur retiré de son manager.';
		} catch (e) {
			erreur = e instanceof Error ? e.message : 'Impossible de retirer ce prospecteur.';
		} finally {
			busy = '';
		}
	}
</script>

<svelte:head><title>QG du chasseur · Hunter</title></svelte:head>

<div class="mx-auto max-w-6xl space-y-4">
	<!-- En-tête compact -->
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h1
				class="flex items-center gap-2.5 font-display text-[24px] font-semibold tracking-[-0.03em]"
			>
				<PageGlyph href="/qg" />
				QG du chasseur
			</h1>
			<p class="mt-1 text-[12px] text-muted-foreground">
				Ta carrière, ton équipe et tes avantages.
			</p>
		</div>
		<div class="flex items-center gap-2">
			<span
				class="inline-flex items-center gap-1.5 rounded-full bg-violet-500/12 px-3 py-1.5 text-[11.5px] font-semibold text-violet-600 tabular-nums dark:text-violet-300"
			>
				<Users class="size-3.5" strokeWidth={1.8} />
				{co?.credits ?? 0} collectifs
			</span>
			<span
				class="inline-flex items-center gap-1.5 rounded-full bg-card2 px-3 py-1.5 text-[12px] font-bold tabular-nums"
			>
				<HCoin size={16} />
				{p?.credits ?? 0} H-Coins
			</span>
		</div>
	</div>

	<!-- Carte héros : thème clair Harmony, pin mobile à la couleur du rang -->
	<Card
		class="qg-game-card relative gap-0 overflow-hidden rounded-[24px] border py-0"
		style={`--qg-accent:${teinteRang};border-color:${teinteRang}55;background:linear-gradient(135deg,color-mix(in srgb, ${teinteRang} 8%, var(--card)),var(--card) 55%);`}
	>
		<CardContent class="relative p-4 sm:p-5">
			<div class="flex flex-wrap items-center gap-4">
				<QgRankBadge label={String(niveauActuel)} color={teinteRang} size={74} />
				<div class="min-w-0 flex-1">
					<p
						class="text-[9.5px] font-extrabold tracking-[0.10em] uppercase"
						style={`color:${teinteRang}`}
					>
						{qgRankLabel(niveauActuel)}
					</p>
					<div class="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
						<h2
							class="font-display text-[23px] leading-tight font-extrabold tracking-[-0.02em] text-foreground"
						>
							{p?.title ?? 'Débutant'}
						</h2>
						<span
							class="inline-flex items-center gap-1 rounded-full border border-line/70 bg-card2 px-2 py-1 text-[10.5px] font-extrabold text-foreground tabular-nums"
						>
							<Star class="size-3 text-amber-500" strokeWidth={2} />
							{p?.xpTotal ?? 0} XP
						</span>
					</div>
					<div class="qg-progress mt-3" style={`--qg-accent:${teinteRang};`}>
						<div
							class="h-full rounded-full transition-[width]"
							style={`width:${pourcentage}%;background:linear-gradient(90deg,color-mix(in srgb, ${teinteRang} 70%, white),${teinteRang});`}
						></div>
					</div>
					<p class="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
						<ShieldCheck class="size-3.5" style={`color:${teinteRang}`} strokeWidth={2} />
						{#if p?.next}
							Encore <span class="font-bold text-foreground">{p.xpToNext} XP</span> pour le palier
							{p.next.level} · {p.next.title}
						{:else}
							Palier maximal atteint
						{/if}
					</p>
				</div>
				<div class="flex shrink-0 flex-wrap items-center gap-1.5">
					<span
						class="inline-flex items-center gap-1 rounded-full border border-line/70 bg-card px-2.5 py-1 text-[11px] font-bold text-foreground tabular-nums"
					>
						<HCoin size={14} />
						{p?.credits ?? 0} H-Coins
					</span>
					<span
						class="inline-flex items-center gap-1 rounded-full bg-violet-500/10 px-2.5 py-1 text-[11px] font-bold text-violet-600 tabular-nums dark:text-violet-300"
					>
						<Users class="size-3.5" strokeWidth={2} />
						{co?.credits ?? 0} collectifs
					</span>
				</div>
			</div>
		</CardContent>
	</Card>

	<!-- Navigation par onglets : une seule section à la fois -->
	<nav
		class="flex max-w-full items-center gap-1 overflow-x-auto rounded-[12px] border border-line/70 bg-card2 p-1"
		aria-label="Sections du QG"
	>
		{#each onglets as o (o.id)}
			<button
				type="button"
				class={[
					'qg-tab-btn px-4 py-2 text-[12px] font-black whitespace-nowrap',
					onglet === o.id
						? 'qg-tab-active'
						: 'qg-tab-idle text-muted-foreground hover:text-foreground'
				].join(' ')}
				aria-current={onglet === o.id ? 'page' : undefined}
				onclick={() => (onglet = o.id)}
			>
				{o.label}
			</button>
		{/each}
	</nav>

	{#if message}
		<div
			class="flex items-start justify-between gap-3 rounded-2xl bg-emerald-500/10 px-4 py-3 text-[12.5px] text-emerald-700 dark:text-emerald-300"
		>
			<span>{message}</span>
			<button
				type="button"
				class="shrink-0 opacity-70 hover:opacity-100"
				onclick={() => (message = '')}
				aria-label="Fermer"
			>
				<X class="size-4" />
			</button>
		</div>
	{/if}
	{#if erreur}
		<div
			class="flex items-start justify-between gap-3 rounded-2xl bg-destructive/10 px-4 py-3 text-[12.5px] text-destructive"
		>
			<span>{erreur}</span>
			<button
				type="button"
				class="shrink-0 opacity-70 hover:opacity-100"
				onclick={() => (erreur = '')}
				aria-label="Fermer"
			>
				<X class="size-4" />
			</button>
		</div>
	{/if}

	{#if onglet === 'niveau'}
		<section class="space-y-3">
			<div class="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h2 class="flex items-center gap-2 font-display text-[18px] font-semibold">
						<Trophy class="size-4 text-brand" strokeWidth={1.8} />
						Parcours des rangs
					</h2>
					<p class="mt-0.5 text-[12px] text-muted-foreground">
						De Initié à Légende : chaque rang monte en prestige et en couleur. Les paliers 6 à 9
						sont validés par l’administration.
					</p>
				</div>
				<span class="rounded-full bg-card2 px-3 py-1.5 text-[12px] font-semibold tabular-nums">
					{p?.xpTotal ?? 0} XP · Palier {parcours.data?.level ?? 1}
				</span>
			</div>
			{#if p?.awaitingAdminValidation && p?.next}
				<p
					class="rounded-2xl bg-amber-500/10 px-4 py-3 text-[12px] font-medium text-amber-700 dark:text-amber-300"
				>
					Tu as atteint l’XP requise pour le palier {p.next.level} · {p.next.title}. La promotion
					est en attente de validation administrative.
				</p>
			{/if}
			{#if (p?.responsibilities?.length ?? 0) > 0}
				<div
					class="rounded-[20px] border border-line/80 bg-card p-4 shadow-sm shadow-black/[0.025]"
				>
					<div class="flex items-center justify-between gap-2">
						<p
							class="flex items-center gap-1.5 text-[10.5px] font-extrabold tracking-[0.08em] text-foreground uppercase"
						>
							<ShieldCheck class="size-4 text-brand" strokeWidth={2} /> Cadre de ton niveau
						</p>
						<span class="text-[8.5px] font-bold tracking-[0.07em] text-muted-foreground uppercase"
							>Règles du rang</span
						>
					</div>
					<div class="mt-3 flex flex-wrap gap-2">
						{#each p?.responsibilities ?? [] as item}
							{@const regle = qgRuleStyle(item)}
							<span
								class="qg-rule-chip inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[10.5px] leading-snug font-semibold text-foreground"
								style={`--qg-accent:${regle.accent};`}
							>
								{#if regle.icon === 'block'}
									<Lock class="size-3 shrink-0" style={`color:${regle.accent}`} strokeWidth={2.4} />
								{:else if regle.icon === 'shield'}
									<ShieldCheck
										class="size-3 shrink-0"
										style={`color:${regle.accent}`}
										strokeWidth={2.1}
									/>
								{:else}
									<Check
										class="size-3 shrink-0"
										style={`color:${regle.accent}`}
										strokeWidth={2.8}
									/>
								{/if}
								{item}
							</span>
						{/each}
					</div>
				</div>
			{/if}
			<QgOrganigramme {niveaux} />
		</section>
		<!-- Barème compact des gains -->
		<Card class="qg-game-card gap-0 rounded-[22px] border py-0" style="--qg-accent:#F6C453;">
			<CardContent class="p-4 sm:p-5">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<p class="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
						Comment gagner de l’XP et des crédits
					</p>
					<span class="text-[10.5px] text-muted-foreground"
						>Gains automatiques · chaque action une seule fois</span
					>
				</div>
				<div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
					{#each [['Porte sonnée / explorée / traitée', '1 XP', '2 crédits'], ['Question posée', '5 XP', '3 crédits'], ['Contact (rappel)', '25 XP', '8 crédits'], ['Déballe catalogue', '50 XP', '10 crédits'], ['RDV obtenu', '300 XP', '25 crédits'], ['Vente signée', '500 XP', '100 crédits'], ['Vente annulée', '−300 XP', '—'], ['RDV annulé', '−200 XP', '—'], ['Étape de progression', '30 XP', '—']] as row}
						<div class="rounded-xl bg-card2 px-3 py-2">
							<p class="text-[10.5px] leading-snug text-muted-foreground">{row[0]}</p>
							<p class="mt-1 flex items-center gap-1.5 text-[11.5px] font-bold text-foreground">
								<span>{row[1]}</span>
								<span class="text-brand">{row[2]}</span>
							</p>
						</div>
					{/each}
				</div>
			</CardContent>
		</Card>
	{:else if onglet === 'classement'}
		<section class="space-y-3">
			<div class="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h2 class="flex items-center gap-2 font-display text-[19px] font-extrabold">
						<Trophy class="size-5 text-amber-500" strokeWidth={2} />
						Classement de l’agence
					</h2>
					<p class="mt-0.5 text-[12px] text-muted-foreground">
						Les chasseurs qui font avancer le terrain.
					</p>
				</div>
				<div class="flex items-center gap-1 rounded-full bg-card2 p-1">
					{#each [{ id: 'semaine', label: 'Cette semaine' }, { id: 'mois', label: 'Ce mois' }, { id: 'tout', label: 'Tout temps' }] as option (option.id)}
						<button
							type="button"
							class={[
								'rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors',
								periodeClassement === option.id
									? 'bg-ink text-white shadow-sm'
									: 'text-muted-foreground hover:text-foreground'
							].join(' ')}
							onclick={() => (periodeClassement = option.id as 'semaine' | 'mois' | 'tout')}
							>{option.label}</button
						>
					{/each}
				</div>
			</div>
			<div class="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
				<Card
					class="qg-game-card gap-0 overflow-hidden rounded-[22px] border py-0"
					style="--qg-accent:#F59E0B;"
				>
					<CardContent class="relative p-5">
						<div
							class="pointer-events-none absolute -top-24 -right-20 size-64 rounded-full bg-brand/10 blur-3xl"
						></div>
						<div class="relative flex items-start justify-between gap-3">
							<div>
								<p class="text-[10.5px] font-bold tracking-wider text-muted-foreground uppercase">
									Podium général
								</p>
								<p class="mt-1 text-[12px] text-muted-foreground">XP totale {libellePeriode}</p>
							</div>
							<span
								class="rounded-full bg-brand/10 px-2.5 py-1 text-[10.5px] font-extrabold text-brand tabular-nums"
								>{classementData?.totalAgence ?? 0} XP équipe</span
							>
						</div>
						{#if maxXp > 0 && monRang > 0}
							<p
								class="relative mt-3 inline-flex items-center gap-1.5 rounded-full bg-card2 px-2.5 py-1 text-[10.5px] font-semibold text-muted-foreground"
							>
								<Trophy class="size-3 text-amber-500" strokeWidth={2} />
								{#if monIndex > 0}Tu es #{monRang} · encore {xpGapPrecedent} XP pour dépasser #{monIndex}{:else}Tu
									es #{monRang} de l’agence{/if}
							</p>
						{/if}
						{#if maxXp > 0}
							<div class="relative mt-5 grid grid-cols-3 items-end gap-2 sm:gap-4">
								{#each podium as membre (membre.userId)}
									{@const moi = String(membre.userId) === String(p?.userId ?? '')}
									<div
										class={[
											'flex min-w-0 flex-col items-center rounded-2xl border px-2 py-3',
											membre.rang === 1
												? 'border-amber-400/50 bg-amber-400/[0.07] shadow-[0_5px_14px_rgba(245,158,11,.10)]'
												: membre.rang === 2
													? 'border-slate-400/30 bg-card2/60'
													: 'border-orange-400/30 bg-orange-400/[0.04]',
											moi ? 'ring-2 ring-brand/25' : ''
										].join(' ')}
									>
										{#if membre.rang === 1}<span class="mb-1 text-[18px] leading-none">👑</span
											>{:else}<span class="mb-1 h-[18px]"></span>{/if}
										<QgRankBadge
											label={initiales(membre.name)}
											tone={toneRang(membre.rang)}
											size={membre.rang === 1 ? 76 : 58}
										/>
										<p
											class="mt-2 w-full truncate text-center text-[12px] font-extrabold text-foreground"
										>
											{membre.name}{#if moi}<span class="text-[10px] font-bold text-brand">
													· Moi</span
												>{/if}
										</p>
										<p class="text-[12px] font-extrabold text-brand tabular-nums">
											{membre.total} XP
										</p>
									</div>
								{/each}
							</div>
							{#if membreCourant}
								<div
									class="relative mt-4 flex items-center gap-3 rounded-2xl border border-brand/25 bg-brand/[0.07] px-3 py-2.5 text-[12px]"
								>
									<QgRankBadge
										label={String(membreCourant.rang)}
										color={couleurRang(membreCourant.rang)}
										size={38}
									/>
									<span
										class="grid size-7 shrink-0 place-items-center rounded-full bg-brand/15 text-[9.5px] font-extrabold text-brand"
										>{initiales(membreCourant.name)}</span
									>
									<span class="min-w-0 flex-1 truncate font-bold text-foreground"
										>{membreCourant.name}<span
											class="ml-1 rounded-full bg-brand/15 px-1.5 py-0.5 text-[9px] font-extrabold text-brand"
											>Moi</span
										></span
									>
									<span class="shrink-0 font-extrabold text-foreground tabular-nums"
										>{membreCourant.total} XP</span
									>
								</div>
							{/if}
							{#if autresClassement.length}
								<div class="relative mt-3 space-y-1.5">
									{#each autresClassement as membre (membre.userId)}
										<div
											class="flex items-center gap-2.5 rounded-2xl border border-line/70 bg-card2/60 px-3 py-2 text-[12px]"
										>
											<QgRankBadge
												label={String(membre.rang)}
												color={membre.rang <= 3 ? couleurRang(membre.rang) : '#7B8CE8'}
												size={34}
											/>
											<span class="min-w-0 flex-1 truncate font-semibold text-foreground"
												>{membre.name}</span
											>
											<span class="shrink-0 font-extrabold text-foreground tabular-nums"
												>{membre.total} XP</span
											>
										</div>
									{/each}
								</div>
							{/if}
						{:else}
							<div
								class="relative mt-6 flex flex-col items-center justify-center rounded-2xl bg-card2 px-5 py-8 text-center"
							>
								<div class="flex items-end gap-2 opacity-90">
									<QgRankBadge label="2" tone="silver" size={46} /><QgRankBadge
										label="1"
										tone="gold"
										size={60}
									/><QgRankBadge label="3" tone="bronze" size={46} />
								</div>
								<p class="mt-3 text-[13px] font-extrabold text-foreground">
									Le podium attend son premier chasseur
								</p>
								<p class="mt-1 max-w-xs text-[11.5px] leading-relaxed text-muted-foreground">
									Les XP apparaissent ici dès les premières portes travaillées, ventes ou étapes
									validées.
								</p>
							</div>
						{/if}
					</CardContent>
				</Card>
				<div class="grid gap-3 sm:grid-cols-2">
					{#each categoriesClassement as cat (cat.key)}
						{@const classe = classePourCat(cat.key)}
						{@const leader = classe[0]}
						<div
							class="flex flex-col rounded-2xl border border-line/70 bg-card p-4 shadow-sm shadow-black/[0.02]"
						>
							<div class="flex items-center gap-2.5">
								<QgRankBadge label={cat.emoji} tone={cat.tone} size={40} />
								<div class="min-w-0">
									<p class="text-[13px] font-extrabold text-foreground">{cat.label}</p>
									<p class="mt-0.5 text-[10px] leading-snug text-muted-foreground">{cat.detail}</p>
								</div>
							</div>
							{#if leader}
								<div class="mt-3 flex items-center gap-2.5 rounded-xl bg-card2 p-2.5">
									<span
										class="grid size-8 shrink-0 place-items-center rounded-full bg-brand/10 text-[10px] font-extrabold text-brand"
										>{initiales(leader.name)}</span
									>
									<div class="min-w-0 flex-1">
										<p class="truncate text-[12px] font-bold text-foreground">{leader.name}</p>
										<p class="text-[10px] text-muted-foreground">
											Leader {cat.label.toLowerCase()}
										</p>
									</div>
									<span class="shrink-0 text-[12px] font-extrabold text-brand tabular-nums"
										>{leader[cat.key]} XP</span
									>
								</div>
								{#if classe.length > 1}
									<div class="mt-2 space-y-1.5">
										{#each classe.slice(1, 3) as membre, i (membre.userId)}
											<div class="flex items-center justify-between gap-2 px-1 text-[11px]">
												<span class="min-w-0 truncate text-muted-foreground"
													><span class="mr-1.5 font-bold" style={`color:${couleurRang(i + 2)}`}
														>#{i + 2}</span
													>{membre.name}</span
												>
												<span class="shrink-0 font-semibold text-foreground tabular-nums"
													>{membre[cat.key]} XP</span
												>
											</div>
										{/each}
									</div>
								{/if}
							{:else}
								<p class="mt-3 rounded-xl bg-card2 px-3 py-2.5 text-[11.5px] text-muted-foreground">
									Aucun XP {cat.label.toLowerCase()}
									{libelleVide}.
								</p>
							{/if}
						</div>
					{/each}
				</div>
			</div>
		</section>
	{:else if onglet === 'boutique'}
		<section class="space-y-3">
			<div class="flex flex-wrap items-end justify-between gap-2">
				<div>
					<h2 class="flex items-center gap-2 font-display text-[18px] font-semibold">
						<Gift class="size-4 text-brand" strokeWidth={1.8} />
						Boutique QG
					</h2>
					<p class="mt-0.5 text-[12px] text-muted-foreground">
						Échange tes crédits contre des avantages, validés par un responsable.
					</p>
				</div>
				<span
					class="inline-flex items-center gap-1.5 rounded-full bg-card2 px-3 py-1.5 text-[12px] font-semibold tabular-nums"
				>
					<HCoin size={14} />
					{p?.credits ?? 0} H-Coins disponibles
				</span>
			</div>
			{#each categories as categorie (categorie)}
				<div class="space-y-2">
					<p class="text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">
						{categorie}
					</p>
					<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
						{#each rewards.filter((r: any) => r.category === categorie) as reward (reward.id)}
							{@const attente = enAttente.get(reward.id)}
							{@const accent = qgRewardColor(reward.category)}
							{@const dispo = reward.levelOk && reward.affordable && !attente && busy !== reward.id}
							<div
								class="qg-rarity-card flex flex-col rounded-[20px] border p-4"
								style={`--qg-accent:${accent};`}
							>
								<div class="flex items-start justify-between gap-2">
									<QgRankBadge
										label={reward.category === 'Temps'
											? '⏳'
											: reward.category === 'Mobilité'
												? '🚗'
												: reward.category === 'Bons d’achat'
													? '🎁'
													: '🎓'}
										color={accent}
										size={46}
									/>
									<span
										class="rounded-full border px-2 py-0.5 text-[9.5px] font-bold tracking-wide uppercase"
										style={`background:${accent}12;border-color:${accent}30;color:${accent};`}
										>{reward.category}</span
									>
								</div>
								<h3 class="mt-3 text-[13.5px] leading-snug font-extrabold text-foreground">
									{reward.title}
								</h3>
								<p class="mt-1 flex-1 text-[11.5px] leading-relaxed text-muted-foreground">
									{reward.description}
								</p>
								<div class="mt-3 flex items-center justify-between gap-2">
									<span
										class="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-400/10 px-2 py-1 text-[11px] font-extrabold text-amber-700 tabular-nums dark:text-amber-300"
									>
										<HCoin size={12} />
										{reward.cost} H-Coins
									</span>
									<span class="text-[9.5px] font-semibold text-muted-foreground"
										>Niveau {reward.minLevel}+</span
									>
								</div>
								{#if attente}
									<div
										class="mt-2 flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300"
									>
										<Clock class="size-3.5" /> En attente
									</div>
								{:else}
									<button
										type="button"
										class={[
											'qg-chunky-btn mt-2 inline-flex h-8 w-full items-center justify-center gap-1.5 text-[10px] font-black tracking-wide uppercase',
											dispo
												? 'qg-chunky-btn-gold'
												: 'cursor-not-allowed border-line/70 bg-card2 text-muted-foreground'
										].join(' ')}
										disabled={busy === reward.id || !reward.levelOk || !reward.affordable}
										onclick={() => acheter(reward)}
									>
										{#if busy === reward.id}Envoi…{:else if !reward.levelOk}<Lock class="size-3" /> Niveau
											{reward.minLevel} requis{:else if !reward.affordable}<Lock class="size-3" /> Crédits
											insuffisants{:else}<Sparkles class="size-3" /> Débloquer{/if}
									</button>
								{/if}
							</div>
						{/each}
					</div>
				</div>
			{/each}
		</section>
		<Card class="qg-game-card gap-0 rounded-[22px] border py-0" style="--qg-accent:#F5C84B;">
			<CardHeader class="px-5 pt-5 pb-0">
				<CardTitle class="text-[15px] font-semibold">Mes demandes</CardTitle>
			</CardHeader>
			<CardContent class="px-5 pt-3 pb-5">
				{#if demandes.length === 0}
					<p class="text-[12.5px] text-muted-foreground">Aucune demande pour le moment.</p>
				{:else}
					<div class="divide-y divide-line rounded-xl bg-card2 px-3">
						{#each demandes as d (d.id)}
							<div class="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12px]">
								<div class="min-w-0">
									<p class="truncate font-semibold text-foreground">{d.rewardTitle}</p>
									<p class="mt-0.5 text-[11px] text-muted-foreground">
										{dateCourte(d.createdAt)} · {d.cost} crédits{#if d.note}
											· {d.note}{/if}
									</p>
								</div>
								<div class="flex items-center gap-2">
									<span
										class={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${statutClass(d.status)}`}
										>{statutLabel(d.status)}</span
									>
									{#if d.status === 'en_attente'}
										<Button
											variant="outline"
											size="sm"
											class="h-7 px-2 text-[11px]"
											disabled={busy === d.id}
											onclick={() => annulerDemande(d)}>Annuler</Button
										>
									{/if}
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</CardContent>
		</Card>
	{:else if onglet === 'collectif'}
		<section class="space-y-3">
			<div class="flex flex-wrap items-end justify-between gap-2">
				<div>
					<h2 class="flex items-center gap-2 font-display text-[18px] font-semibold">
						<Users class="size-4 text-violet-600 dark:text-violet-300" strokeWidth={1.8} />
						Boutique collective
					</h2>
					<p class="mt-0.5 text-[12px] text-muted-foreground">
						Chaque gain terrain alimente aussi la caisse de l’équipe.
					</p>
				</div>
				<span
					class="inline-flex items-center gap-1.5 rounded-full bg-card2 px-3 py-1.5 text-[12px] font-semibold tabular-nums"
				>
					<HCoin size={14} />
					{co?.credits ?? 0} H-Coins collectifs
				</span>
			</div>
			{#if doubleXpActif}
				<div
					class="flex flex-wrap items-center gap-2 rounded-[14px] border border-[#2563EB]/25 bg-[#EFF6FF] px-3.5 py-2.5 text-[12px] font-bold text-[#1D4ED8] dark:bg-[#2563EB]/15 dark:text-[#93C5FD]"
				>
					<Zap class="size-4" strokeWidth={2.1} />
					Double XP actif aujourd’hui · XP et crédits comptent double jusqu’à minuit (heure de Paris)
				</div>
			{/if}
			{#if p?.isAdmin}
				<div class="qg-game-card rounded-[18px] border border-line/70 bg-card2/50 p-4">
					<div class="flex flex-wrap items-center justify-between gap-3">
						<div class="flex min-w-0 items-start gap-3">
							<span
								class="grid size-9 shrink-0 place-items-center rounded-[11px] border border-line/70 bg-card text-foreground"
							>
								<Zap class="size-4" strokeWidth={1.9} />
							</span>
							<div class="min-w-0">
								<p class="text-[13px] font-bold text-foreground">Double XP du jour</p>
								<p class="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
									Active le doublement de l’XP et des crédits pour toute l’agence, y compris la
									cagnotte collective. L’effet s’applique aux gains à venir et expire
									automatiquement à minuit (heure de Paris).
								</p>
							</div>
						</div>
						<button
							type="button"
							class={doubleXpActif
								? 'ui-btn-soft rounded-[12px] px-3 py-2 text-[11px] font-bold'
								: 'ui-btn rounded-[12px] px-3 py-2 text-[11px] font-bold'}
							onclick={basculerDoubleXpDuJour}
							disabled={busy === 'double-xp'}
						>
							<Zap class="mr-1.5 inline size-3.5" strokeWidth={1.9} />
							{busy === 'double-xp'
								? 'Mise à jour…'
								: doubleXpActif
									? 'Désactiver pour aujourd’hui'
									: 'Activer pour aujourd’hui'}
						</button>
					</div>
				</div>
			{/if}
			{#if p?.isAdmin}
				<div class="qg-game-card rounded-[18px] border border-line/70 bg-card2/50 p-4">
					<div class="flex flex-wrap items-center justify-between gap-3">
						<div class="flex min-w-0 items-start gap-3">
							<span
								class="grid size-9 shrink-0 place-items-center rounded-[11px] border border-line/70 bg-card text-foreground"
							>
								<RotateCcw class="size-4" strokeWidth={1.9} />
							</span>
							<div class="min-w-0">
								<p class="text-[13px] font-bold text-foreground">
									Réinitialisation mensuelle des crédits
								</p>
								<p class="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
									Remet à zéro les crédits personnels et la caisse collective de l’agence. L’XP, les
									rangs et l’historique sont conservés ; les demandes en attente sont annulées.
								</p>
							</div>
						</div>
						{#if resetConfirmOpen}
							<div class="flex flex-wrap items-center gap-2">
								<button
									type="button"
									class="ui-btn-soft rounded-[12px] px-3 py-2 text-[11px] font-bold"
									onclick={() => (resetConfirmOpen = false)}
									disabled={busy === 'reset-credits'}>Annuler</button
								>
								<button
									type="button"
									class="ui-btn rounded-[12px] px-3 py-2 text-[11px] font-bold"
									onclick={reinitialiserCreditsDuMois}
									disabled={busy === 'reset-credits'}
								>
									{busy === 'reset-credits' ? 'Réinitialisation…' : 'Confirmer le reset'}
								</button>
							</div>
						{:else}
							<button
								type="button"
								class="ui-btn-soft rounded-[12px] px-3 py-2 text-[11px] font-bold"
								onclick={() => (resetConfirmOpen = true)}
							>
								<RotateCcw class="mr-1.5 inline size-3.5" strokeWidth={1.9} /> Réinitialiser les crédits
							</button>
						{/if}
					</div>
				</div>
			{/if}
			<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
				{#each recompensesCollectives as reward (reward.id)}
					{@const attente = collectifEnAttente.get(reward.id)}
					{@const accent = qgRewardColor(reward.category)}
					{@const dispo = reward.affordable && !attente && busy !== `co-${reward.id}`}
					<div
						class="qg-rarity-card flex flex-col rounded-[20px] border p-4"
						style={`--qg-accent:${accent};`}
					>
						<div class="flex items-start justify-between gap-2">
							<QgRankBadge
								label={reward.category === 'Convivialité' ? '☕' : '🎉'}
								color={accent}
								size={46}
							/>
							<span
								class="rounded-full border px-2 py-0.5 text-[9.5px] font-bold tracking-wide uppercase"
								style={`background:${accent}12;border-color:${accent}30;color:${accent};`}
								>{reward.category}</span
							>
						</div>
						<h3 class="mt-3 text-[13.5px] leading-snug font-extrabold text-foreground">
							{reward.title}
						</h3>
						<p class="mt-1 flex-1 text-[11.5px] leading-relaxed text-muted-foreground">
							{reward.description}
						</p>
						<div class="mt-3 flex items-center justify-between gap-2">
							<span
								class="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-400/10 px-2 py-1 text-[11px] font-extrabold text-amber-700 tabular-nums dark:text-amber-300"
							>
								<HCoin size={12} />
								{reward.cost} H-Coins
							</span>
							<span class="text-[9.5px] font-semibold text-muted-foreground">Caisse collective</span
							>
						</div>
						{#if attente}
							<div
								class="mt-2 flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300"
							>
								<Clock class="size-3.5" /> En attente
							</div>
						{:else}
							<button
								type="button"
								class={[
									'qg-chunky-btn mt-2 inline-flex h-8 w-full items-center justify-center gap-1.5 text-[10px] font-black tracking-wide uppercase',
									dispo
										? 'qg-chunky-btn-gold'
										: 'cursor-not-allowed border-line/70 bg-card2 text-muted-foreground'
								].join(' ')}
								disabled={busy === `co-${reward.id}` || !reward.affordable}
								onclick={() => proposerCollectif(reward)}
							>
								{#if busy === `co-${reward.id}`}Envoi…{:else if !reward.affordable}<Lock
										class="size-3"
									/> Crédits insuffisants{:else}<Sparkles class="size-3" /> Proposer{/if}
							</button>
						{/if}
					</div>
				{/each}
			</div>
			{#if demandesCollectives.length}
				<Card class="qg-game-card gap-0 rounded-[22px] border py-0" style="--qg-accent:#F5C84B;">
					<CardHeader class="px-5 pt-5 pb-0">
						<CardTitle class="text-[15px] font-semibold">Propositions collectives</CardTitle>
					</CardHeader>
					<CardContent class="px-5 pt-3 pb-5">
						<div class="divide-y divide-line rounded-xl bg-card2 px-3">
							{#each demandesCollectives as d (d.id)}
								<div class="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12px]">
									<div class="min-w-0">
										<p class="truncate font-semibold text-foreground">
											{d.rewardTitle}
											<span class="font-normal text-muted-foreground"
												>· proposé par {d.userName}</span
											>
										</p>
										<p class="mt-0.5 text-[11px] text-muted-foreground">
											{dateCourte(d.createdAt)} · {d.cost} crédits collectifs{#if d.note}
												· {d.note}{/if}
										</p>
									</div>
									<div class="flex flex-wrap items-center gap-2">
										<span
											class={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${statutClass(d.status)}`}
											>{statutLabel(d.status)}</span
										>
										{#if d.status === 'en_attente' && d.mine}
											<Button
												variant="outline"
												size="sm"
												class="h-7 px-2 text-[11px]"
												disabled={busy === `co-${d.id}`}
												onclick={() => annulerDemandeCollective(d)}>Annuler</Button
											>
										{/if}
										{#if d.status === 'en_attente' && co?.manager}
											<Button
												size="sm"
												class="h-7 gap-1 px-2 text-[11px]"
												disabled={busy === `co-${d.id}`}
												onclick={() => traiterCollectif(d, true)}
												><Check class="size-3" /> Valider</Button
											>
											<Button
												variant="outline"
												size="sm"
												class="h-7 gap-1 px-2 text-[11px] text-rose-500"
												disabled={busy === `co-${d.id}`}
												onclick={() => traiterCollectif(d, false)}
												><X class="size-3" /> Refuser</Button
											>
										{/if}
									</div>
								</div>
							{/each}
						</div>
					</CardContent>
				</Card>
			{/if}
		</section>
	{:else if onglet === 'organisation'}
		<section class="space-y-4">
			<div class="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h2 class="flex items-center gap-2 font-display text-[18px] font-semibold">
						<Users class="size-4 text-brand" strokeWidth={1.8} />
						Organigramme de l’agence
					</h2>
					<p class="mt-0.5 text-[12px] text-muted-foreground">
						L’arbre de l’agence : direction et managers commerciaux, avec leurs prospecteurs
						rattachés.
					</p>
				</div>
			</div>

			{#if managersOrg.length === 0}
				<div
					class="rounded-2xl bg-card2 px-4 py-4 text-[12px] leading-relaxed text-muted-foreground"
				>
					Aucun animateur d’équipe commerciale validé pour le moment. Un employé devient animateur
					d’équipe commerciale au palier 6, après validation de l’administration dans l’onglet
					Équipe. L’arbre affiche quand même toute l’équipe de l’agence.
				</div>
			{/if}

			<div class="overflow-x-auto rounded-[24px] border border-line/70 bg-card p-5 sm:p-7">
				<div class="mx-auto flex min-w-max flex-col items-center">
					<!-- Racine de l'arbre -->
					<div
						class="flex flex-col items-center rounded-2xl border border-brand/40 bg-brand/10 px-5 py-3"
					>
						<span class="grid size-9 place-items-center rounded-xl bg-brand/15 text-brand">
							<Users class="size-4" strokeWidth={1.8} />
						</span>
						<p class="mt-1.5 text-[12.5px] font-bold text-foreground">Agence de Tours</p>
						<p class="text-[10px] text-muted-foreground">
							{orgMembres.length} membre{orgMembres.length > 1 ? 's' : ''}
						</p>
					</div>
					<span class="h-6 w-0.5 bg-line"></span>

					<!-- Branches : managers (ou équipe entière s'il n'y a pas de manager) -->
					<div
						class="relative flex items-start justify-center gap-5"
						style={`width:${Math.max(260, branchesOrganigramme.length * 280 - 20)}px`}
					>
						{#if branchesOrganigramme.length > 1}
							<span class="absolute top-0 right-[130px] left-[130px] h-0.5 bg-line"></span>
						{/if}
						{#each branchesOrganigramme as branche (branche.userId)}
							<div class="flex w-[260px] shrink-0 flex-col items-center">
								<span class="h-5 w-0.5 bg-line"></span>

								<!-- Nœud manager / équipe -->
								{#if branche.pseudo}
									<div
										class="flex w-full flex-col items-center rounded-2xl border border-dashed border-line/80 bg-card2 px-4 py-3 text-center"
									>
										<p class="text-[12.5px] font-semibold text-foreground">{branche.name}</p>
										<p class="mt-0.5 text-[10.5px] text-muted-foreground">{branche.title}</p>
										<span
											class="mt-2 rounded-full bg-card px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground"
										>
											{branche.enfants.length} membre{branche.enfants.length > 1 ? 's' : ''}
										</span>
									</div>
								{:else}
									<div
										class="w-full rounded-2xl border border-brand/25 bg-card px-3.5 py-3 shadow-sm"
									>
										<div class="flex items-center gap-2.5">
											<QgRankBadge
												label={initiales(branche.name)}
												tone={toneMembre(branche.level)}
												size={44}
												photo={branche.photo || null}
											/>
											<div class="min-w-0 flex-1">
												<p class="truncate text-[12.5px] font-semibold text-foreground">
													{branche.name}
												</p>
												<p class="mt-0.5 text-[10.5px] text-muted-foreground">
													Palier {branche.level} · {branche.title}
												</p>
											</div>
										</div>
										<div
											class="mt-2.5 flex items-center justify-between border-t border-line/60 pt-2 text-[10px] text-muted-foreground"
										>
											<span>Animateur d’équipe commerciale</span>
											<span class="rounded-full bg-brand/10 px-2 py-0.5 font-semibold text-brand"
												>{branche.enfants.length} prospecteur{branche.enfants.length > 1
													? 's'
													: ''}</span
											>
										</div>
									</div>
								{/if}

								<!-- Descendance -->
								{#if branche.enfants.length}
									<span class="h-4 w-0.5 bg-line"></span>
									<div class="relative flex w-full flex-col items-center gap-2">
										{#each branche.enfants as prospect (prospect.userId)}
											{@const managerId = branche.pseudo
												? undefined
												: affectationParProspecteur.get(String(prospect.userId))}
											<div class="relative w-full rounded-xl border border-line/70 bg-card2 p-2.5">
												<div class="flex items-center justify-between gap-2">
													<div class="flex min-w-0 items-center gap-2">
														<QgRankBadge
															label={initiales(prospect.name)}
															tone={toneMembre(prospect.level)}
															size={30}
															photo={prospect.photo || null}
														/>
														<div class="min-w-0">
															<p class="truncate text-[11.5px] font-semibold text-foreground">
																{prospect.name}
															</p>
															<p class="text-[9.5px] text-muted-foreground">
																Palier {prospect.level} · {prospect.title}
															</p>
														</div>
													</div>
													{#if p?.isAdmin && managerId}
														<button
															type="button"
															class="h-7 shrink-0 rounded-full px-2 text-[10px] font-semibold text-rose-500 transition-colors hover:bg-rose-500/10"
															disabled={busy === `org-${prospect.userId}`}
															onclick={() => retirerDuManager(prospect.userId)}
														>
															Retirer
														</button>
													{/if}
												</div>
												{#if p?.isAdmin}
													<div class="mt-2 flex items-center gap-1.5">
														<select
															class="h-8 min-w-0 flex-1 rounded-full border border-line bg-card px-2.5 text-[10.5px] font-medium text-foreground outline-none focus:border-brand"
															bind:value={choixManager[prospect.userId]}
															aria-label={`Animateur d’équipe commerciale pour ${prospect.name}`}
														>
															<option value="">Choisir un manager…</option>
															{#each managersOrg as manager (manager.userId)}
																<option value={manager.userId}>{manager.name}</option>
															{/each}
														</select>
														<Button
															size="sm"
															class="h-8 shrink-0 px-2.5 text-[10.5px]"
															disabled={busy === `org-${prospect.userId}` ||
																!choixManager[prospect.userId]}
															onclick={() => assignerAuManager(prospect.userId)}
														>
															{managerId ? 'Réaffecter' : 'Assigner'}
														</Button>
													</div>
												{/if}
											</div>
										{/each}
									</div>
								{:else}
									<span class="h-4 w-0.5 bg-line"></span>
									<p class="rounded-full bg-card2 px-2.5 py-1 text-[10px] text-muted-foreground">
										Aucun prospecteur rattaché
									</p>
								{/if}
							</div>
						{/each}
					</div>
				</div>
			</div>
		</section>
	{:else if onglet === 'equipe' && b?.manager}
		{#if p?.isAdmin}
			<Card
				class="gap-0 rounded-[22px] border border-violet-500/25 bg-violet-500/[0.035] py-0 shadow-sm"
			>
				<CardHeader class="px-5 pt-5 pb-0">
					<CardTitle class="flex items-center gap-2 text-[15px] font-semibold">
						<ShieldCheck class="size-4 text-violet-500 dark:text-violet-300" strokeWidth={1.8} />
						Promotions à valider par l’administration
						{#if promotionsListe.length}
							<span
								class="rounded-full bg-violet-500/15 px-2 py-0.5 text-[11px] font-bold text-violet-600 dark:text-violet-300"
								>{promotionsListe.length}</span
							>
						{/if}
					</CardTitle>
				</CardHeader>
				<CardContent class="px-5 pt-3 pb-5">
					{#if promotionsListe.length === 0}
						<p class="text-[12.5px] text-muted-foreground">
							Aucune promotion en attente : les employés n’ont pas encore atteint l’XP d’un palier 6
							à 9.
						</p>
					{:else}
						<div class="divide-y divide-line rounded-xl bg-card2 px-3">
							{#each promotionsListe as promo (promo.userId)}
								<div class="flex flex-wrap items-center justify-between gap-3 py-3 text-[12px]">
									<div class="flex min-w-0 items-center gap-3">
										<QgRankBadge
											label={initiales(promo.name)}
											tone="violet"
											size={38}
											photo={promo.photo || null}
										/>
										<div class="min-w-0">
											<p class="font-semibold text-foreground">{promo.name}</p>
											<p class="mt-0.5 text-[11px] text-muted-foreground">
												{promo.xpTotal} XP · Palier {promo.niveauActuel}
												{promo.niveauActuelTitre} → Palier {promo.niveauSuivant}
												{promo.niveauSuivantTitre}
											</p>
										</div>
									</div>
									<Button
										size="sm"
										class="h-8 gap-1.5 px-3 text-[11px]"
										disabled={busy === `promo-${promo.userId}-${promo.niveauSuivant}`}
										onclick={() => validerPromotion(promo)}
									>
										<Check class="size-3.5" /> Valider le palier {promo.niveauSuivant}
									</Button>
								</div>
							{/each}
						</div>
					{/if}
				</CardContent>
			</Card>
		{/if}
		<Card
			class="gap-0 rounded-[22px] border border-line/80 bg-card py-0 shadow-sm shadow-black/[0.025]"
		>
			<CardHeader class="px-5 pt-5 pb-0">
				<CardTitle class="flex items-center gap-2 text-[15px] font-semibold">
					Demandes individuelles à valider
					{#if pendingEquipe.length}<span
							class="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-300"
							>{pendingEquipe.length}</span
						>{/if}
				</CardTitle>
			</CardHeader>
			<CardContent class="px-5 pt-3 pb-5">
				{#if pendingEquipe.length === 0}
					<p class="text-[12.5px] text-muted-foreground">Aucune demande individuelle en attente.</p>
				{:else}
					<div class="divide-y divide-line rounded-xl bg-card2 px-3">
						{#each pendingEquipe as d (d.id)}
							<div class="flex flex-wrap items-center justify-between gap-3 py-3 text-[12px]">
								<div class="min-w-0">
									<p class="font-semibold text-foreground">{d.userName} · {d.rewardTitle}</p>
									<p class="mt-0.5 text-[11px] text-muted-foreground">
										{dateCourte(d.createdAt)} · {d.cost} crédits réservés
									</p>
								</div>
								<div class="flex items-center gap-2">
									<Button
										size="sm"
										class="h-8 gap-1.5 px-3 text-[11px]"
										disabled={busy === d.id}
										onclick={() => traiter(d, true)}><Check class="size-3.5" /> Valider</Button
									>
									<Button
										variant="outline"
										size="sm"
										class="h-8 gap-1.5 px-3 text-[11px] text-rose-500"
										disabled={busy === d.id}
										onclick={() => traiter(d, false)}><X class="size-3.5" /> Refuser</Button
									>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</CardContent>
		</Card>
	{/if}
</div>
