<script lang="ts">
	import { useMutation, useQuery } from 'convex-svelte';
	import { api } from '../../../convex/_generated/api.js';
	import type { Id } from '../../../convex/_generated/dataModel.js';
	import { authState } from '$lib/auth-state.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import QgRankBadge from '$lib/components/qg/QgRankBadge.svelte';
	import { Lock, Sunrise, Sunset, Users, X } from '@lucide/svelte';

	type GmsRole = 'ouverture' | 'fermeture';
	type PlanningJour = { jour: number; ouvertures: string[]; fermetures: string[] };
	type GmsRow = {
		_id: string;
		externalId: string;
		label: string;
		agencyId?: string | null;
		planning?: PlanningJour[];
		createdAt: number;
	};
	type GmsAvecEquipe = Omit<GmsRow, 'planning'> & { planning: PlanningJour[] };
	type MembreGms = {
		_id: string;
		firstName: string;
		lastName: string;
		name: string;
		photo: string | null;
		agencyId: string | null;
		role: string | null;
	};
	type DragState = {
		gmsId: string;
		userId: string;
		fromJour: number | null;
		fromRole: GmsRole | null;
		startX: number;
		startY: number;
		moved: boolean;
		pointerId: number;
	};
	type DropTarget =
		{ gmsId: string; jour: number; role: GmsRole } | { gmsId: string; roster: true };

	const gmsQuery = useQuery(api.gms.list, () => (authState.isAuthenticated ? {} : 'skip'));
	const membresQuery = useQuery(api.gms.listMembres, () =>
		authState.isAuthenticated ? {} : 'skip'
	);
	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));
	const assignGms = useMutation(api.gms.assign);
	const estAdmin = $derived(profile.data?.role === 'administrateur');

	const joursGms = ['L', 'M', 'M', 'J', 'V', 'S'];
	const joursPlanning = [
		{ index: 0, court: 'Lun', nom: 'Lundi' },
		{ index: 1, court: 'Mar', nom: 'Mardi' },
		{ index: 2, court: 'Mer', nom: 'Mercredi' },
		{ index: 3, court: 'Jeu', nom: 'Jeudi' },
		{ index: 4, court: 'Ven', nom: 'Vendredi' },
		{ index: 5, court: 'Sam', nom: 'Samedi' }
	];
	const roles: { key: GmsRole; label: string; horaire: string }[] = [
		{ key: 'ouverture', label: 'Ouverture', horaire: '8:30 – 17:30' },
		{ key: 'fermeture', label: 'Fermeture', horaire: '10:00 – 19:30' }
	];

	let maintenant = $state(new Date());
	$effect(() => {
		const timer = setInterval(() => (maintenant = new Date()), 60000);
		return () => clearInterval(timer);
	});
	const jourParis = $derived(
		new Intl.DateTimeFormat('en-US', {
			timeZone: 'Europe/Paris',
			weekday: 'short'
		}).format(maintenant)
	);
	const jourGms = $derived.by(() => {
		const map: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 6 };
		return map[jourParis] ?? 1;
	});
	const jourActuel = $derived.by(() => {
		const map: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5 };
		return map[jourParis] ?? -1;
	});

	const membres = $derived((membresQuery.data ?? []) as MembreGms[]);
	const membreById = $derived(new Map(membres.map((m) => [String(m._id), m])));

	// Mises à jour optimistes pendant l'enregistrement d'un glisser-déposer.
	let overrides = $state<Record<string, PlanningJour[]>>({});
	let erreur = $state<string | null>(null);
	let drag = $state<DragState | null>(null);
	let dropTarget = $state<DropTarget | null>(null);
	// Position du fantôme suivie séparément : les pointermove ne doivent pas
	// réévaluer toute la carte (seulement le fantôme).
	let ghostPos = $state({ x: 0, y: 0 });

	function normaliserPlanning(planning: PlanningJour[] | undefined): PlanningJour[] {
		return joursPlanning.map(({ index }) => {
			const p = planning?.find((x) => x.jour === index);
			return {
				jour: index,
				ouvertures: [...(p?.ouvertures ?? [])],
				fermetures: [...(p?.fermetures ?? [])]
			};
		});
	}

	const gmsEnCours = $derived.by(() => {
		const rows = (gmsQuery.data ?? []) as GmsRow[];
		return rows.map((g): GmsAvecEquipe => ({
			...g,
			planning: overrides[g.externalId] ?? normaliserPlanning(g.planning)
		}));
	});

	function sameIds(a: string[], b: string[]): boolean {
		if (a.length !== b.length) return false;
		const set = new Set(a);
		return b.every((id) => set.has(id));
	}

	function samePlanning(a: PlanningJour[], b: PlanningJour[]): boolean {
		return joursPlanning.every(({ index }) => {
			const pa = a.find((p) => p.jour === index);
			const pb = b.find((p) => p.jour === index);
			return (
				sameIds(pa?.ouvertures ?? [], pb?.ouvertures ?? []) &&
				sameIds(pa?.fermetures ?? [], pb?.fermetures ?? [])
			);
		});
	}

	// Une fois que la query Convex reflète l'affectation, l'override local
	// n'est plus nécessaire : on le retire pour toujours afficher le serveur.
	$effect(() => {
		const rows = (gmsQuery.data ?? []) as GmsRow[];
		if (Object.keys(overrides).length === 0) return;
		const ids = new Set(rows.map((g) => g.externalId));
		const next = { ...overrides };
		let changed = false;
		for (const key of Object.keys(next)) {
			if (!ids.has(key)) {
				delete next[key];
				changed = true;
			}
		}
		for (const g of rows) {
			const o = next[g.externalId];
			if (!o) continue;
			if (samePlanning(normaliserPlanning(g.planning), o)) {
				delete next[g.externalId];
				changed = true;
			}
		}
		if (changed) overrides = next;
	});

	// Échap annule le glissement en cours.
	$effect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key !== 'Escape') return;
			drag = null;
			dropTarget = null;
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	});

	// Les pointermove/up sont écoutés sur window : le glissement ne se fige
	// jamais même si la puce source est déplacée ou recréée pendant le geste.
	$effect(() => {
		const onMove = (e: PointerEvent) => updateDrag(e);
		const onUp = (e: PointerEvent) => {
			if (drag && e.pointerId === drag.pointerId) endDrag();
		};
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onUp);
		return () => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', onUp);
			window.removeEventListener('pointercancel', onUp);
		};
	});

	function initiales(m: MembreGms | undefined): string {
		const nom = m ? `${m.firstName} ${m.lastName}`.trim() || m.name : '';
		return (
			nom
				.trim()
				.split(/\s+/)
				.map((mot) => mot[0] ?? '')
				.slice(0, 2)
				.join('')
				.toUpperCase() || '·'
		);
	}

	function prenom(m: MembreGms | undefined, fallback = 'Membre'): string {
		if (!m) return fallback;
		return m.firstName || m.name || fallback;
	}

	function equipePour(g: GmsAvecEquipe): MembreGms[] {
		return g.agencyId ? membres.filter((m) => m.agencyId === g.agencyId) : membres;
	}

	function entreeJour(g: GmsAvecEquipe, jour: number): PlanningJour {
		return (
			g.planning.find((p) => p.jour === jour) ?? {
				jour,
				ouvertures: [],
				fermetures: []
			}
		);
	}

	function estCible(gmsId: string, jour: number, role: GmsRole): boolean {
		return (
			!!dropTarget &&
			!('roster' in dropTarget) &&
			dropTarget.gmsId === gmsId &&
			dropTarget.jour === jour &&
			dropTarget.role === role
		);
	}

	function estCibleRoster(gmsId: string): boolean {
		return !!dropTarget && 'roster' in dropTarget && dropTarget.gmsId === gmsId;
	}

	function sameDropTarget(a: DropTarget | null, b: DropTarget | null): boolean {
		if (a === b) return true;
		if (!a || !b || a.gmsId !== b.gmsId) return false;
		if ('roster' in a || 'roster' in b) return 'roster' in a && 'roster' in b;
		return a.jour === b.jour && a.role === b.role;
	}

	function setDropTarget(next: DropTarget | null) {
		if (!sameDropTarget(dropTarget, next)) dropTarget = next;
	}

	async function assigner(
		gmsId: string,
		userId: string,
		jour: number,
		role: GmsRole | null,
		fromJour?: number
	) {
		if (!estAdmin) return;
		const g = gmsEnCours.find((x) => x.externalId === gmsId);
		if (!g) return;
		const avant = normaliserPlanning(g.planning);
		const suivant = avant.map((p) => ({
			jour: p.jour,
			ouvertures: [...p.ouvertures],
			fermetures: [...p.fermetures]
		}));
		const retirer = (jourCible: number) => {
			const entree = suivant.find((p) => p.jour === jourCible);
			if (!entree) return;
			entree.ouvertures = entree.ouvertures.filter((id) => id !== userId);
			entree.fermetures = entree.fermetures.filter((id) => id !== userId);
		};
		if (fromJour !== undefined && fromJour !== jour) retirer(fromJour);
		retirer(jour);
		const cible = suivant.find((p) => p.jour === jour);
		if (cible) {
			if (role === 'ouverture') cible.ouvertures.push(userId);
			if (role === 'fermeture') cible.fermetures.push(userId);
		}
		if (samePlanning(avant, suivant)) return;
		erreur = null;
		overrides = { ...overrides, [gmsId]: suivant };
		try {
			await assignGms({
				id: gmsId,
				userId: userId as Id<'users'>,
				jour,
				role,
				fromJour: fromJour !== undefined && fromJour !== jour ? fromJour : undefined
			});
		} catch (err) {
			// En cas d'échec, on retire l'état optimiste pour revenir au serveur.
			const copie = { ...overrides };
			const courant = copie[gmsId];
			if (courant && samePlanning(courant, suivant)) delete copie[gmsId];
			overrides = copie;
			erreur = err instanceof Error ? err.message : "Impossible d'enregistrer l'affectation.";
		}
	}

	function startDrag(
		e: PointerEvent,
		gmsId: string,
		userId: string,
		fromJour: number | null,
		fromRole: GmsRole | null
	) {
		if (!estAdmin) return;
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		erreur = null;
		ghostPos.x = e.clientX;
		ghostPos.y = e.clientY;
		drag = {
			gmsId,
			userId,
			fromJour,
			fromRole,
			startX: e.clientX,
			startY: e.clientY,
			moved: false,
			pointerId: e.pointerId
		};
		setDropTarget(null);
		(e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId);
		e.preventDefault();
	}

	function updateDrag(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.pointerId) return;
		if (!drag.moved) {
			if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
			drag.moved = true;
		}
		ghostPos.x = e.clientX;
		ghostPos.y = e.clientY;
		const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
		const zone = el?.closest<HTMLElement>('[data-gms-drop]');
		if (zone) {
			const gmsId = zone.dataset.gmsId ?? '';
			const role = zone.dataset.role;
			const jour = zone.dataset.jour !== undefined ? Number(zone.dataset.jour) : NaN;
			if (
				gmsId === drag.gmsId &&
				(role === 'ouverture' || role === 'fermeture') &&
				Number.isInteger(jour)
			) {
				setDropTarget({ gmsId, jour, role });
				return;
			}
		}
		const roster = el?.closest<HTMLElement>('[data-gms-roster]');
		if (roster && roster.dataset.gmsId === drag.gmsId && drag.fromJour !== null) {
			setDropTarget({ gmsId: drag.gmsId, roster: true });
		} else {
			setDropTarget(null);
		}
	}

	function endDrag() {
		const d = drag;
		const target = dropTarget;
		drag = null;
		dropTarget = null;
		if (!estAdmin || !d || !d.moved || !target) return;
		if (target.gmsId !== d.gmsId) return;
		if ('roster' in target) {
			if (d.fromJour === null) return;
			void assigner(d.gmsId, d.userId, d.fromJour, null, d.fromJour);
			return;
		}
		if (d.fromJour === target.jour && d.fromRole === target.role) return;
		void assigner(d.gmsId, d.userId, target.jour, target.role, d.fromJour ?? undefined);
	}
</script>

{#if gmsEnCours.length > 0}
	<div
		class="qg-quest-card flex flex-col gap-3 rounded-2xl px-3.5 py-3"
		style="--qg-accent:#F5B942;"
	>
		<div class="flex flex-wrap items-center gap-2.5">
			<QgRankBadge label="🏪" color="#F5B942" size={34} />
			<span
				class="text-[10px] font-extrabold tracking-[0.08em] text-amber-700 uppercase dark:text-amber-300"
				>GMS en cours</span
			>
			<span class="min-w-0 flex-1 truncate text-[12.5px] font-extrabold text-foreground"
				>{gmsEnCours.map((g) => g.label).join(' · ')}</span
			>
			<div class="flex items-center gap-1">
				{#each joursGms as j, i (i)}
					<span
						class={[
							'grid size-4 place-items-center rounded-md text-[8px] font-extrabold',
							i < jourGms ? 'bg-amber-400 text-amber-950' : 'bg-card2 text-muted-foreground/50'
						].join(' ')}>{j}</span
					>
				{/each}
			</div>
			<span class="text-[9.5px] font-extrabold tracking-wide text-amber-700 dark:text-amber-300"
				>JOUR {jourGms}/6</span
			>
		</div>

		<div class="space-y-2.5">
			{#each gmsEnCours as g (g.externalId)}
				{@const equipe = equipePour(g)}
				<div class="rounded-xl border border-line/70 bg-card2 p-2.5">
					<div class="mb-2 flex flex-wrap items-center justify-between gap-2">
						<p class="min-w-0 truncate text-[13px] font-extrabold text-foreground">{g.label}</p>
						<span
							class="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground"
						>
							{#if !estAdmin}
								<Lock class="size-3" strokeWidth={2.1} /> Lecture seule ·
							{/if}
							Planning de la semaine · lundi → samedi
						</span>
					</div>

					<div
						data-gms-roster={g.externalId}
						class={[
							'rounded-xl border border-line/60 bg-card p-2 transition-colors',
							estCibleRoster(g.externalId) ? 'border-amber-400 bg-amber-400/10' : ''
						].join(' ')}
					>
						<div
							class="mb-1.5 flex flex-wrap items-center gap-1.5 text-[9.5px] font-extrabold tracking-wide text-muted-foreground uppercase"
						>
							<Users class="size-3" strokeWidth={2.1} />
							Équipe
							<span class="font-semibold tracking-normal normal-case">
								{#if estAdmin}
									— glisse un membre sur un jour, ou dépose ici pour retirer
								{:else}
									— seul un administrateur peut modifier le planning
								{/if}
							</span>
						</div>
						{#if equipe.length === 0}
							{#if membresQuery.error}
								<p class="text-[11px] font-medium text-destructive">
									Impossible de charger l’équipe : {membresQuery.error.message}
								</p>
							{:else if membresQuery.isLoading}
								<p class="text-[11px] text-muted-foreground">Chargement de l’équipe…</p>
							{:else}
								<p class="text-[11px] text-muted-foreground">
									Aucun membre actif dans cette agence.
								</p>
							{/if}
						{:else}
							<div class="flex flex-wrap gap-1.5">
								{#each equipe as m (m._id)}
									{@const affecteUnJour = g.planning.some(
										(p) =>
											p.ouvertures.includes(String(m._id)) || p.fermetures.includes(String(m._id))
									)}
									<button
										type="button"
										disabled={!estAdmin}
										class={[
											'flex items-center gap-1.5 rounded-full border px-1.5 py-1 text-left transition-colors select-none disabled:opacity-100',
											estAdmin ? 'cursor-grab touch-none active:cursor-grabbing' : 'cursor-default',
											affecteUnJour
												? 'border-amber-400/60 bg-amber-400/10'
												: estAdmin
													? 'border-line/70 bg-card hover:border-amber-400/60 hover:bg-amber-400/5'
													: 'border-line/70 bg-card',
											drag?.moved && drag.userId === String(m._id) && drag.gmsId === g.externalId
												? 'opacity-40'
												: ''
										].join(' ')}
										title={estAdmin
											? `Glisser ${m.name} sur un jour (ouverture ou fermeture)`
											: m.name}
										onpointerdown={(e) => startDrag(e, g.externalId, String(m._id), null, null)}
									>
										<Avatar
											photo={m.photo}
											label={initiales(m)}
											class="size-5 rounded-full bg-brand/10 text-[9px] font-bold text-brand"
										/>
										<span class="max-w-[110px] truncate text-[11px] font-bold text-foreground"
											>{prenom(m)}</span
										>
										{#if affecteUnJour}
											<span class="size-1.5 rounded-full bg-amber-500" aria-hidden="true"></span>
										{/if}
									</button>
								{/each}
							</div>
						{/if}
					</div>

					<div class="mt-2.5 overflow-hidden rounded-xl border border-line/60">
						<div
							class="grid grid-cols-[52px_minmax(0,1fr)_minmax(0,1fr)] gap-px bg-line/50 sm:grid-cols-[76px_minmax(0,1fr)_minmax(0,1fr)]"
						>
							<div
								class="bg-card2 px-2 py-1.5 text-[9px] font-extrabold tracking-wide text-muted-foreground uppercase"
							>
								Jour
							</div>
							{#each roles as role (role.key)}
								{@const Icon = role.key === 'ouverture' ? Sunrise : Sunset}
								<div
									class={[
										'flex flex-col justify-center gap-0.5 bg-card2 px-2 py-1.5',
										role.key === 'ouverture'
											? 'text-amber-700 dark:text-amber-300'
											: 'text-indigo-700 dark:text-indigo-300'
									].join(' ')}
								>
									<span
										class="flex items-center gap-1 text-[9.5px] font-extrabold tracking-wide uppercase"
									>
										<Icon class="size-3" strokeWidth={2.1} />
										{role.label}
									</span>
									<span class="text-[9px] font-semibold tracking-normal text-muted-foreground">
										{role.horaire}
									</span>
								</div>
							{/each}
						</div>

						<div class="grid gap-px bg-line/50">
							{#each joursPlanning as jour (jour.index)}
								{@const entree = entreeJour(g, jour.index)}
								{@const estAujourdhui = jour.index === jourActuel}
								<div
									class="grid grid-cols-[52px_minmax(0,1fr)_minmax(0,1fr)] gap-px sm:grid-cols-[76px_minmax(0,1fr)_minmax(0,1fr)]"
								>
									<div
										class={[
											'flex flex-col justify-center px-2 py-2',
											estAujourdhui ? 'bg-amber-400/15' : 'bg-card'
										].join(' ')}
									>
										<span
											class={[
												'text-[11px] font-extrabold tracking-wide uppercase',
												estAujourdhui ? 'text-amber-700 dark:text-amber-300' : 'text-foreground'
											].join(' ')}
											title={jour.nom}>{jour.court}</span
										>
										<span class="hidden text-[9px] font-medium text-muted-foreground sm:block"
											>{jour.nom}</span
										>
										{#if estAujourdhui}
											<span class="mt-0.5 size-1.5 rounded-full bg-amber-500" aria-hidden="true"
											></span>
										{/if}
									</div>

									{#each roles as role (role.key)}
										{@const affectes =
											role.key === 'ouverture' ? entree.ouvertures : entree.fermetures}
										{@const cible = estCible(g.externalId, jour.index, role.key)}
										{@const classeSlot = cible
											? role.key === 'ouverture'
												? 'border-amber-500 bg-amber-400/20'
												: 'border-indigo-500 bg-indigo-400/20'
											: drag?.moved && drag.gmsId === g.externalId
												? 'border-dashed border-amber-400/35 bg-card'
												: estAujourdhui
													? 'border-transparent bg-amber-400/[0.05]'
													: 'border-transparent bg-card'}
										<div
											data-gms-drop
											data-gms-id={g.externalId}
											data-jour={jour.index}
											data-role={role.key}
											title={`${role.label} ${jour.nom.toLowerCase()} · ${role.horaire}`}
											class={[
												'flex min-h-[58px] min-w-0 flex-wrap content-center items-center gap-1 border-2 p-1.5 transition-colors',
												classeSlot
											].join(' ')}
										>
											{#if affectes.length === 0}
												<span class="text-[10px] font-medium text-muted-foreground/60">—</span>
											{/if}
											{#each affectes as uid (uid)}
												{@const m = membreById.get(String(uid))}
												<div
													class="flex items-center gap-0.5 rounded-full border border-line/70 bg-card py-0.5 pr-1 pl-0.5 shadow-sm"
												>
													<button
														type="button"
														disabled={!estAdmin}
														class={[
															'flex items-center gap-1.5 rounded-full text-left select-none disabled:opacity-100',
															estAdmin
																? 'cursor-grab touch-none pr-1 active:cursor-grabbing'
																: 'cursor-default pr-0.5'
														].join(' ')}
														title={estAdmin
															? `Glisser ${m?.name ?? 'ce membre'} vers un autre jour ou un autre créneau`
															: (m?.name ?? 'Membre')}
														onpointerdown={(e) =>
															startDrag(e, g.externalId, String(uid), jour.index, role.key)}
													>
														<Avatar
															photo={m?.photo ?? null}
															label={initiales(m)}
															class="size-5 rounded-full bg-brand/10 text-[9px] font-bold text-brand"
														/>
														<span
															class="max-w-[84px] truncate text-[11px] font-bold text-foreground"
															>{prenom(m)}</span
														>
													</button>
													{#if estAdmin}
														<button
															type="button"
															class="grid size-4 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
															title={`Retirer ${m?.name ?? 'ce membre'} de ${jour.nom.toLowerCase()}`}
															aria-label={`Retirer ${m?.name ?? 'ce membre'} de ${role.label.toLowerCase()} ${jour.nom.toLowerCase()}`}
															onpointerdown={(e) => e.stopPropagation()}
															onclick={() =>
																void assigner(g.externalId, String(uid), jour.index, null)}
														>
															<X class="size-3" strokeWidth={2.4} />
														</button>
													{/if}
												</div>
											{/each}
										</div>
									{/each}
								</div>
							{/each}
						</div>
					</div>
				</div>
			{/each}
		</div>

		{#if erreur}
			<p class="text-[11px] font-semibold text-destructive" role="alert">{erreur}</p>
		{/if}
	</div>

	{#if drag?.moved}
		{@const m = membreById.get(drag.userId)}
		<div
			class="pointer-events-none fixed z-[120] -translate-x-1/2 -translate-y-1/2"
			style={`left:${ghostPos.x}px;top:${ghostPos.y}px;`}
		>
			<span
				class="flex items-center gap-1.5 rounded-full border border-amber-400/70 bg-card px-2.5 py-1.5 text-[11px] font-bold text-foreground shadow-xl"
			>
				<Avatar
					photo={m?.photo ?? null}
					label={initiales(m)}
					class="size-5 rounded-full bg-brand/10 text-[9px] font-bold text-brand"
				/>
				{prenom(m)}
			</span>
		</div>
	{/if}
{/if}
