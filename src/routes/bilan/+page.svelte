<script lang="ts">
	import { pageEmojis } from '$lib/data/dashboard';
	import { env } from '$env/dynamic/public';
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import type { Id } from '../../convex/_generated/dataModel.js';
	import type { Map as MapboxMap, GeoJSONSource } from 'mapbox-gl';
	import type { Feature, Point, Polygon } from 'geojson';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import { authState } from '$lib/auth-state.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import DoorStatusPin from '$lib/components/DoorStatusPin.svelte';
	import {
		appliquerEclairage3D,
		configurerFondMiniature,
		CARTE_3D_PITCH,
		CARTE_3D_STYLE_URL,
		encreLibellesLieux,
		zoneDisplayColor
	} from '$lib/zones/colors.js';
	import { getTheme } from '$lib/theme';
	import {
		PIN_PIXEL_RATIO,
		PIN_STATUSES,
		pinEmoji,
		pinIconExpression,
		pinImageData,
		pinImageId
	} from '$lib/door-pin.js';
	import {
		bilangmsSurPeriode,
		bilanSurPeriode,
		doorStatusLabel,
		firstDayOfMonth,
		normalizeDoorStatus,
		PIPELINE_ORDER,
		type BilanStats,
		type GmsBilan,
		type GmsStatRow,
		type VisiteRow
	} from '$lib/data/beastdoor.js';

	import 'mapbox-gl/dist/mapbox-gl.css';

	// --- Helpers locaux ---
	function isoOf(d: Date): string {
		const y = d.getFullYear();
		const m = String(d.getMonth() + 1).padStart(2, '0');
		const dd = String(d.getDate()).padStart(2, '0');
		return `${y}-${m}-${dd}`;
	}
	function dayAdd(iso: string, days: number): string {
		const d = new Date(iso + 'T12:00:00');
		d.setDate(d.getDate() + days);
		return isoOf(d);
	}
	function weekStartISO(iso: string): string {
		const d = new Date(iso + 'T12:00:00');
		d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
		return isoOf(d);
	}
	// --- Profil (rôle) et membres de l'équipe pour les onglets ---
	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));
	// Les responsables voient les filtres par membre ; tous les profils ont une
	// carte et un bilan terrain partagés à l'échelle de l'agence.
	const isScopeAll = $derived(
		!!profile.data &&
			[
				'administrateur',
				'directeur de zone',
				'animateur de zone',
				'animateur',
				"directeur d'agence"
			].includes(profile.data.role ?? '')
	);
	const people = useQuery(api.access.listPeople, () =>
		authState.isAuthenticated && isScopeAll ? {} : 'skip'
	);

	// Onglet sélectionné : null = « Tous » (toute l'équipe), sinon l'id du membre.
	let memberId = $state<Id<'users'> | null>(null);

	// --- Sélecteur de période ---
	let viewISO = $state(firstDayOfMonth(new Date())); // 'YYYY-MM-DD' (1er du mois)
	type PeriodMode = 'day' | 'week' | 'month';
	let periodMode = $state<PeriodMode>('day');
	const monthLabel = $derived(
		new Date(`${viewISO.slice(0, 7)}-01T12:00:00`).toLocaleDateString('fr-FR', {
			month: 'long',
			year: 'numeric'
		})
	);

	// Jour d'ancrage : jour affiché ou semaine qui le contient.
	let focusDay = $state<string | null>(isoOf(new Date()));
	const weekStart = $derived(weekStartISO(focusDay ?? isoOf(new Date())));
	const weekEndExclusive = $derived(dayAdd(weekStart, 7));

	// Fin du mois (exclusive) : premier jour du mois suivant.
	const monthEndExclusive = $derived(
		(() => {
			const d = new Date(viewISO + 'T12:00:00');
			d.setMonth(d.getMonth() + 1);
			return firstDayOfMonth(d);
		})()
	);

	// Période affichée — utilisée pour le bilan, la carte et la requête Convex.
	const periodStart = $derived(
		periodMode === 'day'
			? (focusDay ?? isoOf(new Date()))
			: periodMode === 'week'
				? weekStart
				: viewISO
	);
	const periodEnd = $derived(
		periodMode === 'day'
			? dayAdd(periodStart, 1)
			: periodMode === 'week'
				? weekEndExclusive
				: monthEndExclusive
	);

	// --- Données importées depuis BeastDoor (portes + visites) ---
	// La carte est partagée sur l'agence par défaut ; les responsables peuvent
	// passer une personne précise depuis les onglets pour consulter son activité.
	// `from`/`to` bornent la lecture côté Convex à la période affichée : cette
	// query est ré-exécutée à CHAQUE écriture de la prospection, donc relire tout
	// l'historique (≈ 2 400 documents) à chaque fois coûtait cher (Database I/O).
	const data = useQuery(api.beastdoor.list, () =>
		authState.isAuthenticated
			? isScopeAll
				? {
						personIds: memberId === null ? (people.data ?? []).map((p) => p._id) : [memberId],
						from: periodStart,
						to: periodEnd
					}
				: { from: periodStart, to: periodEnd }
			: 'skip'
	);
	const zones = useQuery(api.zones.list, () => (authState.isAuthenticated ? {} : 'skip'));
	const portes = $derived(data.data?.portes ?? []);
	const visites = $derived(data.data?.visites ?? []);

	// Libellé de la période affichée.
	const periodLabel = $derived(
		periodMode === 'day'
			? new Date(`${periodStart}T12:00:00`).toLocaleDateString('fr-FR', {
					weekday: 'short',
					day: 'numeric',
					month: 'long',
					year: 'numeric'
				})
			: periodMode === 'week'
				? `${new Date(`${periodStart}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} – ${new Date(`${dayAdd(periodStart, 6)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`
				: monthLabel
	);

	// Les flèches suivent la période active.
	function prevPeriod() {
		const d = new Date(periodStart + 'T12:00:00');
		if (periodMode === 'day' || periodMode === 'week') {
			d.setDate(d.getDate() - (periodMode === 'week' ? 7 : 1));
			focusDay = isoOf(d);
		} else {
			d.setMonth(d.getMonth() - 1);
			viewISO = firstDayOfMonth(d);
			focusDay = null;
		}
	}
	function nextPeriod() {
		const d = new Date(periodStart + 'T12:00:00');
		if (periodMode === 'day' || periodMode === 'week') {
			d.setDate(d.getDate() + (periodMode === 'week' ? 7 : 1));
			focusDay = isoOf(d);
		} else {
			d.setMonth(d.getMonth() + 1);
			viewISO = firstDayOfMonth(d);
			focusDay = null;
		}
	}
	function selectPeriodMode(mode: PeriodMode) {
		if (mode === 'month') {
			viewISO = firstDayOfMonth(new Date(periodStart + 'T12:00:00'));
			focusDay = null;
		} else if (!focusDay) {
			focusDay = isoOf(new Date());
			viewISO = firstDayOfMonth(new Date(focusDay + 'T12:00:00'));
		}
		periodMode = mode;
	}

	// --- Agrégations ---
	const currentBilan = $derived<BilanStats>(bilanSurPeriode(visites, periodStart, periodEnd));

	// --- Bilan GMS (séparé du bilan « portes ») ---
	const gmsStats = $derived(data.data?.gmsStats ?? ([] as GmsStatRow[]));
	const currentGms = $derived<GmsBilan>(
		bilangmsSurPeriode(gmsStats, visites, periodStart, periodEnd)
	);

	// Lignes du Bilan GMS.
	// Chaque ligne porte le statut BeastDoor de son pin : même badge que le
	// Bilan TAP et que la carte de l'appli mobile.
	const gmsRows = $derived([
		{
			label: 'Questions posées',
			value: currentGms.question + currentGms.rdv + currentGms.contact,
			status: 'refus_question'
		},
		{ label: 'RDV', value: currentGms.rdv, status: 'rdv' },
		{ label: 'Contact', value: currentGms.contact, status: 'contact' }
	]);
	// Total GMS : questions posées, rendez-vous et contacts.
	const gmsTotal = $derived(currentGms.question + currentGms.rdv + currentGms.contact);
	const tapTotal = $derived(
		currentBilan.refus + currentBilan.refusQuestion + currentBilan.rdv + currentBilan.contact
	);

	// Statut sélectionné pour filtrer la carte (null = tous).
	let filterStatus = $state<string | null>(null);

	// --- Carte Mapbox : points colorés par statut (comme la carte mobile) ---
	// Fond 3D Standard, exactement comme l'appli mobile : relief, bâtiments en
	// volume et caméra inclinée. L'éclairage suit le thème (jour / nuit), sans
	// changer de style — donc sans perdre les calques des portes et des zones.

	let container: HTMLDivElement | undefined = $state();
	let map = $state<MapboxMap | null>(null);
	let mapboxgl: any = null;
	let noToken = $state(false);

	type PorteFeature = Feature<Point, { status?: string | null; label: string }>;

	// Statut de la porte tel qu'observé dans la période (dernière visite).
	// Utile pour colorer la carte sur le mois / jour affiché.
	const porteStatusInPeriod = $derived.by(() => {
		const map = new Map<string, { visitedAt: number; status: string | null }>();
		const start = Date.parse(periodStart);
		const end = Date.parse(periodEnd);
		for (const v of visites) {
			if (v.deletedAt != null || v.visitedAt < start || v.visitedAt >= end) continue;
			const cur = map.get(v.addressId);
			if (!cur || cur.visitedAt < v.visitedAt) {
				map.set(v.addressId, {
					visitedAt: v.visitedAt,
					status: normalizeDoorStatus(v.status)
				});
			}
		}
		const statusByPorte = new Map<string, string | null>();
		for (const [addr, val] of map) statusByPorte.set(addr, val.status);
		return statusByPorte;
	});

	const porteFeatures = $derived<PorteFeature[]>(
		portes
			.filter((p) => !p.deletedAt)
			.filter((p) => p.latitude != null && p.longitude != null)
			// Seules les portes touchées pendant la période affichée (mois ou jour).
			.filter((p) => porteStatusInPeriod.has(p.id))
			.filter((p) => !filterStatus || porteStatusInPeriod.get(p.id) === filterStatus)
			.map((p) => ({
				type: 'Feature',
				properties: { status: porteStatusInPeriod.get(p.id) ?? null, label: p.label ?? '' },
				geometry: {
					type: 'Point',
					coordinates: [p.longitude as number, p.latitude as number]
				}
			}))
	);
	type TeamZoneFeature = Feature<Polygon, { name: string; color: string }>;
	const teamZoneFeatures = $derived<TeamZoneFeature[]>(
		(zones.data ?? []).map((zone) => ({
			type: 'Feature',
			properties: {
				name: zone.name,
				color: zoneDisplayColor({
					color: zone.color,
					greenWhenOld: zone.greenWhenOld,
					lastProspected: zone.lastProspected ?? null
				})
			},
			geometry: zone.geometry as Polygon
		}))
	);

	function updateMap() {
		if (!map) return;
		const zoneSource = map.getSource('equipe-zones') as GeoJSONSource | undefined;
		zoneSource?.setData({ type: 'FeatureCollection', features: teamZoneFeatures });
		const src = map.getSource('portes') as GeoJSONSource | undefined;
		src?.setData({ type: 'FeatureCollection', features: porteFeatures });
		fitPortes(map);
	}


	$effect(() => {
		// Lecture explicite des dépendances (période / filtre / données) pour que
		// Svelte trace bien le changement de période et mette à jour la carte.
		const n = porteFeatures.length;
		const zn = teamZoneFeatures.length;
		const p = periodStart;
		void n;
		void zn;
		void p;
		if (map) updateMap();
	});

	function fitPortes(m: MapboxMap) {
		if (!mapboxgl) return;
		const coords = porteFeatures
			.map((f: any) => f.geometry.coordinates)
			.filter((c: any) => Array.isArray(c) && c.length === 2);
		if (!coords.length) return;
		const bounds = new mapboxgl.LngLatBounds();
		for (const c of coords) bounds.extend(c);
		try {
			m.fitBounds(bounds, { padding: 46, duration: 200, maxZoom: 14, pitch: CARTE_3D_PITCH });
		} catch {
			// ignoré
		}
	}

	// La carte est montée tardivement (après le chargement de `data`), donc on
	// initialise Mapbox via un `$effect` qui observe `container` plutôt qu'un
	// `onMount` (qui tournerait trop tôt, avant que le conteneur n'existe).
	$effect(() => {
		const el = container;
		if (!el) return;
		let disposed = false;
		let cleanup: (() => void) | null = null;

		(async () => {
			const token = env.PUBLIC_MAPBOX_TOKEN;
			if (!token) {
				noToken = true;
				return;
			}
			const { default: mapboxglModule } = await import('mapbox-gl');
			if (disposed || !el) return;
			mapboxgl = mapboxglModule;
			mapboxgl.accessToken = token;
			const m = new mapboxglModule.Map({
				container: el,
				style: CARTE_3D_STYLE_URL,
				center: [0.7171, 47.2777],
				zoom: 11,
				pitch: CARTE_3D_PITCH,
				attributionControl: false
			});
			map = m;

			// Ré-ajoute la couche « portes » quand elle a été réinitialisée (le
			// changement de style Mapbox la détruit), puis rafraîchit les points.
			function ensureLayers() {
				if (disposed) return;
				try {
					if (!m.getSource('equipe-zones')) {
						m.addSource('equipe-zones', {
							type: 'geojson',
							data: { type: 'FeatureCollection', features: [] }
						});
					}
					if (!m.getLayer('equipe-zones-fill')) {
						m.addLayer({
							id: 'equipe-zones-fill',
							type: 'fill',
							source: 'equipe-zones',
							paint: {
								'fill-color': ['get', 'color'],
								'fill-opacity': 0.1
							}
						});
					}
					if (!m.getLayer('equipe-zones-outline')) {
						m.addLayer({
							id: 'equipe-zones-outline',
							type: 'line',
							source: 'equipe-zones',
							paint: {
								'line-color': ['get', 'color'],
								'line-width': 2,
								'line-opacity': 0.85
							}
						});
					}
					if (!m.getSource('portes')) {
						m.addSource('portes', {
							type: 'geojson',
							data: { type: 'FeatureCollection', features: [] }
						});
					}
					if (!m.getLayer('portes-fill')) {
						// Les badges sont des images : on les pose dans la carte avant
						// la couche, puis chaque porte prend l'image de son statut.
						for (const status of PIN_STATUSES) {
							if (m.hasImage(pinImageId(status))) continue;
							const image = pinImageData(status);
							if (image) {
								m.addImage(pinImageId(status), image, { pixelRatio: PIN_PIXEL_RATIO });
							}
						}
						m.addLayer({
							id: 'portes-fill',
							type: 'symbol',
							source: 'portes',
							layout: {
								'icon-image': pinIconExpression() as any,
								'icon-size': 1,
								'icon-anchor': 'center',
								'icon-allow-overlap': true,
								'icon-ignore-placement': true
							}
						});
					}
					// Light-v11 écrit les villes en gris : en thème clair on les repasse
					// à l'encre, à chaque chargement de style.
					if (getTheme() === 'light') encreLibellesLieux(m);
				} catch (err) {
					console.error('bilan map layers setup failed', err);
				}
				updateMap();
			}

			m.on('load', () => {
				configurerFondMiniature(m);
				appliquerEclairage3D(m);
				// Sans inclinaison, la 3D Standard reste vue du dessus.
				m.easeTo({ pitch: CARTE_3D_PITCH, duration: 0 });
				ensureLayers();
			});

			// Bascule automatique de l'éclairage quand on change de thème. Le fond
			// reste le même : les calques ne sont pas détruits.
			let currentLight = getTheme() === 'light';
			const themeObserver = new MutationObserver(() => {
				const light = getTheme() === 'light';
				if (light === currentLight) return;
				currentLight = light;
				appliquerEclairage3D(m);
			});
			themeObserver.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ['class']
			});

			const ro = new ResizeObserver(() => m.resize());
			ro.observe(el);
			cleanup = () => {
				try {
					themeObserver.disconnect();
				} catch {
					// ignoré
				}
				try {
					ro.disconnect();
				} catch {
					// ignoré
				}
				m.remove();
			};
			// (le cleanup est restitué par le retour de l'effet)
		})();

		return () => {
			disposed = true;
			cleanup?.();
			map = null;
		};
	});

	// Résultats suivis en porte-à-porte.
	const pipelineRows = $derived(
		PIPELINE_ORDER.map((p) => ({
			key: p.key,
			status: p.status,
			label: p.label,
			value:
				p.key === 'refusQuestion'
					? currentBilan.refusQuestion + currentBilan.rdv + currentBilan.contact
					: ((currentBilan as any)[p.key] ?? 0)
		}))
	);

	// Couleurs du filtre de la carte : une teinte par résultat suivi. Au repos la
	// pastille est teintée ; sélectionnée,
	// elle passe en plein.
	const FILTRE_CARTE: Record<string, { repos: string; actif: string; point: string }> = {
		refus: {
			repos: 'bg-red-500/12 text-red-700 hover:bg-red-500/20 dark:text-red-300',
			actif: 'bg-red-600 text-white',
			point: 'bg-red-500'
		},
		refus_question: {
			repos: 'bg-amber-500/12 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300',
			actif: 'bg-amber-600 text-white',
			point: 'bg-amber-500'
		},
		rdv: {
			repos: 'bg-sky-500/12 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300',
			actif: 'bg-sky-600 text-white',
			point: 'bg-sky-500'
		},
		contact: {
			repos: 'bg-violet-500/12 text-violet-700 hover:bg-violet-500/20 dark:text-violet-300',
			actif: 'bg-violet-600 text-white',
			point: 'bg-violet-500'
		}
	};

</script>

<div class="space-y-5">
	<Card class="gap-0 rounded-2xl border-0 py-0 shadow-none">
		<CardHeader class="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-0">
			<div class="min-w-0">
				<CardTitle class="flex items-center gap-2.5 text-[14px] font-semibold">
					<span class="text-[15px] leading-none" aria-hidden="true">{pageEmojis['/bilan']}</span>
					Bilan
				</CardTitle>
				<p class="mt-1 pl-6 text-[11.5px] font-medium text-muted-foreground">
					Traitées, questions posées, rendez-vous et contacts
				</p>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<!-- Navigation dans la période -->
				<div class="flex items-center gap-0.5 rounded-full bg-card2 p-1">
					<button
						type="button"
						class="grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
						onclick={prevPeriod}
						aria-label="Période précédente"
						title="Période précédente"
					>
						<ChevronLeft class="size-3.5" strokeWidth={2} />
					</button>
					<span
						class="min-w-36 px-1 text-center text-[12px] font-medium whitespace-nowrap text-foreground capitalize"
					>
						{periodLabel}
					</span>
					<button
						type="button"
						class="grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
						onclick={nextPeriod}
						aria-label="Période suivante"
						title="Période suivante"
					>
						<ChevronRight class="size-3.5" strokeWidth={2} />
					</button>
				</div>

				<!-- Vue jour / semaine / mois -->
				<div class="flex items-center gap-1 rounded-full bg-card2 p-1">
					<button
						type="button"
						class={[
							'rounded-full px-3 py-1 text-[11.5px] font-medium transition-all duration-150',
							periodMode === 'day'
								? 'bg-primary text-primary-foreground shadow-sm'
								: 'text-muted-foreground hover:bg-card hover:text-ink'
						].join(' ')}
						onclick={() => selectPeriodMode('day')}
					>
						Jour
					</button>
					<button
						type="button"
						class={[
							'rounded-full px-3 py-1 text-[11.5px] font-medium transition-all duration-150',
							periodMode === 'week'
								? 'bg-primary text-primary-foreground shadow-sm'
								: 'text-muted-foreground hover:bg-card hover:text-ink'
						].join(' ')}
						onclick={() => selectPeriodMode('week')}
					>
						Semaine
					</button>
					<button
						type="button"
						class={[
							'rounded-full px-3 py-1 text-[11.5px] font-medium transition-all duration-150',
							periodMode === 'month'
								? 'bg-primary text-primary-foreground shadow-sm'
								: 'text-muted-foreground hover:bg-card hover:text-ink'
						].join(' ')}
						onclick={() => selectPeriodMode('month')}
					>
						Mois
					</button>
				</div>
			</div>
		</CardHeader>

		<CardContent class="px-5 pt-4 pb-5">
			<!-- Onglets équipe (admin / directeur de zone) : « Tous » ou un membre -->
			{#if isScopeAll && (people.data?.length ?? 0) > 0}
				<div class="mb-4 flex max-w-full flex-wrap items-center gap-1 rounded-full bg-card2 p-1">
					<button
						type="button"
						onclick={() => (memberId = null)}
						class={[
							'flex items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-medium whitespace-nowrap transition-all duration-150',
							memberId === null
								? 'bg-primary text-primary-foreground shadow-sm'
								: 'text-muted-foreground hover:bg-card hover:text-ink'
						].join(' ')}
					>
						Tous
					</button>
					{#each people.data ?? [] as p}
						<button
							type="button"
							onclick={() => (memberId = p._id)}
							class={[
								'flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium whitespace-nowrap transition-all duration-150',
								memberId === p._id
									? 'bg-primary text-primary-foreground shadow-sm'
									: 'text-muted-foreground hover:bg-card hover:text-ink'
							].join(' ')}
						>
							<Avatar
								photo={p.photo}
								label={p.name
									.trim()
									.split(/\s+/)
									.map((w) => w[0] ?? '')
									.slice(0, 2)
									.join('')
									.toUpperCase()}
								class="size-6 rounded-full bg-muted text-[9px] font-bold text-muted-foreground"
							/>
							{p.name}
						</button>
					{/each}
				</div>
			{/if}

			{#if data.isLoading}
				<div class="space-y-3 py-10">
					<div class="skeleton h-3 w-56 rounded-full"></div>
					<div class="skeleton h-64 w-full rounded-2xl"></div>
				</div>
			{:else}
				<!-- Bilan TAP -->
				<section>
					<header class="mb-2 flex items-baseline justify-between gap-3">
						<p class="flex items-center gap-2 text-[13px] font-semibold text-foreground">
							🚪 Bilan TAP
						</p>
						<span class="text-[11.5px] font-medium text-muted-foreground">
							{tapTotal} résultat{tapTotal > 1 ? 's' : ''}
						</span>
					</header>
					<div class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
						{#each pipelineRows as row}
							<div class="rounded-2xl bg-card2 px-3 py-2.5">
								<div class="flex items-center gap-2">
									<DoorStatusPin
										status={row.status ?? row.key}
										emoji={pinEmoji(row.status ?? row.key)}
									/>
									<span class="truncate text-[11.5px] font-medium text-muted-foreground">
										{row.label}
									</span>
								</div>
								<p class="mt-1.5 text-[19px] leading-none font-bold text-foreground tabular-nums">
									{row.value}
								</p>
							</div>
						{/each}
					</div>
				</section>

				<!-- Bilan GMS (même design que le bilan TAP) -->
				<section class="mt-4 border-t border-line pt-4">
					<header class="mb-2 flex items-baseline justify-between gap-3">
						<p class="flex items-center gap-2 text-[13px] font-semibold text-foreground">
							🏪 Bilan GMS
						</p>
						<span class="text-[11.5px] font-medium text-muted-foreground">
							{gmsTotal} résultat{gmsTotal > 1 ? 's' : ''}
						</span>
					</header>
					<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
						{#each gmsRows as row}
							<div class="rounded-2xl bg-card2 px-3 py-2.5">
								<div class="flex items-center gap-2">
									<DoorStatusPin status={row.status} emoji={pinEmoji(row.status)} />
									<span class="truncate text-[11.5px] font-medium text-muted-foreground">
										{row.label}
									</span>
								</div>
								<p class="mt-1.5 text-[19px] leading-none font-bold text-foreground tabular-nums">
									{row.value}
								</p>
							</div>
						{/each}
					</div>
				</section>

				<!-- Carte des portes -->
				<section class="mt-4 border-t border-line pt-4">
					<header class="mb-2 flex items-baseline justify-between gap-3">
						<p class="flex items-center gap-2 text-[13px] font-semibold text-foreground">
							🗺️ Carte de prospection d’équipe
						</p>
						<span class="text-[11.5px] font-medium text-muted-foreground">
							{teamZoneFeatures.length} secteur{teamZoneFeatures.length > 1 ? 's' : ''} partagé{teamZoneFeatures.length >
							1
								? 's'
								: ''} · {porteFeatures.length} portes
						</span>
					</header>
					<p class="mb-2.5 text-[11px] text-muted-foreground">
						Contours colorés : secteurs communs à l’agence · points : portes visitées sur la période
					</p>

					<!-- Filtre carte -->
					<div class="mb-2.5 flex flex-wrap items-center gap-1.5">
						<button
							type="button"
							onclick={() => (filterStatus = null)}
							class={[
								'rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors',
								filterStatus === null
									? 'bg-primary text-primary-foreground shadow-sm'
									: 'bg-card2 text-muted-foreground hover:bg-glass-3 hover:text-ink'
							].join(' ')}
						>
							Tous
						</button>
						{#each PIPELINE_ORDER as s}
							{@const teinte = FILTRE_CARTE[s.status ?? '']}
							{@const actif = filterStatus === s.status}
							<button
								type="button"
								onclick={() => (filterStatus = actif ? null : s.status)}
								class={[
									'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors',
									actif ? teinte?.actif : teinte?.repos
								].join(' ')}
							>
								<span
									class={['size-2 rounded-full', actif ? 'bg-white/80' : teinte?.point].join(' ')}
								></span>
								{doorStatusLabel(s.status)}
							</button>
						{/each}
					</div>

					<!-- Carte -->
					<div class="relative h-[30rem] overflow-hidden rounded-2xl bg-card2">
						{#if noToken}
							<div class="absolute inset-0 grid place-items-center p-4 text-center">
								<p class="text-[12px] leading-relaxed text-muted-foreground">
									Token Mapbox manquant — ajoute
									<code class="rounded bg-muted px-1 py-0.5 text-ink">PUBLIC_MAPBOX_TOKEN</code>
									dans <code class="rounded bg-muted px-1 py-0.5 text-ink">.env</code>.
								</p>
							</div>
						{/if}
						<div class="absolute inset-0">
							<div class="h-full w-full" bind:this={container}></div>
						</div>
					</div>
				</section>
			{/if}
		</CardContent>
	</Card>
</div>

<style>
	/* Le DOM de Mapbox n'est pas scopable par Svelte : on masque le logo via :global */
	:global(.mapboxgl-ctrl-bottom-left .mapboxgl-ctrl-logo) {
		display: none;
	}
</style>
