<script lang="ts">
	import { Flag, MapPin, LoaderCircle, Check, BellRing, X } from '@lucide/svelte';
	import { useAction, useMutation, useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import { env } from '$env/dynamic/public';
	import type { Map as MapboxMap, GeoJSONSource } from 'mapbox-gl';
	import type { Feature, Point, Polygon } from 'geojson';
	import { authState } from '$lib/auth-state.svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import {
		appliquerEclairage3D,
		configurerFondMiniature,
		CARTE_3D_PITCH,
		CARTE_3D_STYLE_URL,
		encreLibellesLieux
	} from '$lib/zones/colors.js';
	import { getTheme } from '$lib/theme';

	import 'mapbox-gl/dist/mapbox-gl.css';

	type House = {
		houseKey: string;
		label: string;
		latitude: number;
		longitude: number;
		postalCode?: string;
		city?: string;
		rung?: boolean;
	};

	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));
	const zones = useQuery(api.zones.list, () => (authState.isAuthenticated ? {} : 'skip'));
	const campagnes = useQuery(api.campagnes.list, () => (authState.isAuthenticated ? {} : 'skip'));
	const assignables = useQuery(api.access.listAssignables, () =>
		authState.isAuthenticated ? {} : 'skip'
	);
	const inventaire = useAction(api.campagnes.inventaire);
	const enregistrer = useMutation(api.campagnes.enregistrer);

	let zoneId = $state('');
	let name = $state('');
	let consigne = $state('');
	let assignedUserId = $state('');
	let houses = $state<House[]>([]);
	let inventoryLoading = $state(false);
	let inventoryError = $state('');
	let saving = $state(false);
	let saveError = $state('');
	let savedMessage = $state('');
	let selectedCampaignId = $state('');
	let createOpen = $state(false);
	let inventoryRequest = 0;

	// `zones.list` renvoie les documents Convex : l'identifiant métier de la zone
	// est `externalId` (pas de champ `id`), comme dans la page Zones.
	const zoneList = $derived(
		((zones.data ?? []) as Array<any>).map((z) => ({
			id: String(z.externalId ?? z._id),
			name: z.name,
			geometry: z.geometry
		}))
	);
	const people = $derived((assignables.data ?? []) as Array<any>);
	const campaigns = $derived((campagnes.data ?? []) as Array<any>);
	const selectedZone = $derived(zoneList.find((z) => z.id === zoneId) ?? null);
	const selectedCampaign = $derived(campaigns.find((c) => c.id === selectedCampaignId) ?? null);
	const selectedHousesQuery = useQuery(api.campagnes.maisons, () =>
		authState.isAuthenticated && selectedCampaignId ? { campaignId: selectedCampaignId } : 'skip'
	);
	const selectedHouses = $derived((selectedHousesQuery.data ?? []) as House[]);

	type HouseFeature = Feature<Point, { rung: boolean; label: string; houseKey: string }>;
	type ZoneFeature = Feature<Polygon, { name: string }>;

	const houseFeatures = $derived<HouseFeature[]>(
		selectedHouses
			.filter((h) => Number.isFinite(h.latitude) && Number.isFinite(h.longitude))
			.map((h) => ({
				type: 'Feature' as const,
				properties: { rung: !!h.rung, label: h.label || h.houseKey, houseKey: h.houseKey },
				geometry: { type: 'Point' as const, coordinates: [h.longitude, h.latitude] }
			}))
	);
	const zoneFeature = $derived<ZoneFeature | null>(
		selectedCampaign?.geometry?.type === 'Polygon'
			? {
					type: 'Feature',
					properties: { name: String(selectedCampaign.name ?? '') },
					geometry: selectedCampaign.geometry as Polygon
				}
			: null
	);

	// --- Carte Mapbox de conquête : fond 3D Standard comme le reste de l'app. ---
	let container: HTMLDivElement | undefined = $state();
	let map = $state<MapboxMap | null>(null);
	let mapboxgl: any = null;
	let noToken = $state(false);
	let fittedCampaignId = '';

	function updateMap() {
		if (!map) return;
		const zoneSource = map.getSource('campagne-zone') as GeoJSONSource | undefined;
		zoneSource?.setData({
			type: 'FeatureCollection',
			features: zoneFeature ? [zoneFeature] : []
		});
		const housesSource = map.getSource('campagne-maisons') as GeoJSONSource | undefined;
		housesSource?.setData({ type: 'FeatureCollection', features: houseFeatures });

		if (selectedCampaignId && zoneFeature && fittedCampaignId !== selectedCampaignId && mapboxgl) {
			fittedCampaignId = selectedCampaignId;
			const bounds = new mapboxgl.LngLatBounds();
			for (const ring of zoneFeature.geometry.coordinates) {
				for (const point of ring) bounds.extend([Number(point[0]), Number(point[1])]);
			}
			try {
				map.fitBounds(bounds, {
					padding: 48,
					duration: 0,
					maxZoom: 15.5,
					pitch: CARTE_3D_PITCH
				});
			} catch {
				// Cadrage ignoré si la carte n'est pas encore prête.
			}
		}
	}

	$effect(() => {
		const houses = houseFeatures;
		const zone = zoneFeature;
		const id = selectedCampaignId;
		void houses;
		void zone;
		void id;
		if (map) updateMap();
	});

	// Le conteneur n'existe qu'une fois une campagne sélectionnée : on monte donc
	// Mapbox dans un `$effect` qui observe `container`, pas dans `onMount`.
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
				center: [2.2137, 46.2276],
				zoom: 5,
				pitch: CARTE_3D_PITCH,
				attributionControl: false
			});
			map = m;
			fittedCampaignId = '';

			function ensureLayers() {
				if (disposed) return;
				try {
					if (!m.getSource('campagne-zone')) {
						m.addSource('campagne-zone', {
							type: 'geojson',
							data: { type: 'FeatureCollection', features: [] }
						});
					}
					if (!m.getLayer('campagne-zone-fill')) {
						m.addLayer({
							id: 'campagne-zone-fill',
							type: 'fill',
							source: 'campagne-zone',
							paint: {
								'fill-color': '#2563eb',
								'fill-opacity': 0.1
							}
						});
					}
					if (!m.getLayer('campagne-zone-outline')) {
						m.addLayer({
							id: 'campagne-zone-outline',
							type: 'line',
							source: 'campagne-zone',
							paint: {
								'line-color': '#2563eb',
								'line-width': 2,
								'line-opacity': 0.9
							}
						});
					}
					if (!m.getSource('campagne-maisons')) {
						m.addSource('campagne-maisons', {
							type: 'geojson',
							data: { type: 'FeatureCollection', features: [] }
						});
					}
					if (!m.getLayer('campagne-maisons-points')) {
						m.addLayer({
							id: 'campagne-maisons-points',
							type: 'circle',
							source: 'campagne-maisons',
							paint: {
								'circle-color': ['case', ['get', 'rung'], '#2563eb', '#e2e8f0'],
								'circle-radius': ['case', ['get', 'rung'], 5.5, 4],
								'circle-stroke-color': ['case', ['get', 'rung'], '#ffffff', '#64748b'],
								'circle-stroke-width': ['case', ['get', 'rung'], 1.5, 0.8],
								'circle-opacity': ['case', ['get', 'rung'], 1, 0.85]
							}
						});
					}
					// Light-v11 écrit les villes en gris : en thème clair on les repasse
					// à l'encre, à chaque chargement de style.
					if (getTheme() === 'light') encreLibellesLieux(m);
				} catch (err) {
					console.error('campagne map layers setup failed', err);
				}
				updateMap();
			}

			m.on('load', () => {
				configurerFondMiniature(m);
				appliquerEclairage3D(m);
				m.easeTo({ pitch: CARTE_3D_PITCH, duration: 0 });
				ensureLayers();
			});

			// Éclairage jour / nuit synchronisé avec le thème, sans recharger le style
			// pour ne pas perdre les calques de la campagne.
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
		})();

		return () => {
			disposed = true;
			cleanup?.();
			map = null;
			mapboxgl = null;
			fittedCampaignId = '';
		};
	});

	function personName(id: string): string {
		return people.find((p) => String(p._id) === String(id))?.name ?? 'Commercial';
	}

	function dateLabel(ms: number): string {
		if (!ms) return '—';
		return new Date(ms).toLocaleString('fr-FR', {
			day: '2-digit',
			month: '2-digit',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	async function choisirZone(id: string) {
		const request = ++inventoryRequest;
		zoneId = id;
		houses = [];
		inventoryError = '';
		savedMessage = '';
		const z = zoneList.find((item) => item.id === id);
		if (!z) {
			inventoryLoading = false;
			return;
		}
		if (!name.trim() || name.startsWith('Campagne ·')) name = `Campagne · ${z.name}`;
		if (!assignedUserId && people.length) {
			assignedUserId = String((people.find((p) => p.isMe) ?? people[0])._id);
		}
		inventoryLoading = true;
		try {
			const result = (await inventaire({ geometry: z.geometry })) as { houses: House[] };
			if (request !== inventoryRequest) return;
			houses = result.houses ?? [];
		} catch (e) {
			if (request !== inventoryRequest) return;
			inventoryError =
				e instanceof Error ? e.message : "Impossible de calculer l'inventaire de la zone.";
			houses = [];
		} finally {
			if (request === inventoryRequest) inventoryLoading = false;
		}
	}

	async function lancerCampagne() {
		if (!zoneId || !selectedZone) {
			saveError = 'Choisis d’abord une zone de prospection dans la liste.';
			return;
		}
		if (inventoryLoading) {
			saveError = 'L’inventaire des maisons est encore en cours de calcul.';
			return;
		}
		if (inventoryError) {
			saveError = inventoryError;
			return;
		}
		if (!houses.length) {
			saveError =
				'Aucune maison individuelle détectée dans cette zone : impossible de créer la campagne.';
			return;
		}
		if (!assignedUserId) {
			saveError = 'Choisis le commercial à qui assigner la campagne.';
			return;
		}
		saving = true;
		saveError = '';
		savedMessage = '';
		try {
			const result = (await enregistrer({
				name: name.trim() || `Campagne · ${selectedZone.name}`,
				zoneExternalId: selectedZone.id,
				geometry: selectedZone.geometry,
				consigne: consigne.trim(),
				assignedUserId: assignedUserId as any,
				houses: houses.map((h) => ({
					houseKey: h.houseKey,
					label: h.label,
					latitude: h.latitude,
					longitude: h.longitude,
					postalCode: h.postalCode ?? '',
					city: h.city ?? ''
				}))
			})) as { id: string; totalHouses: number };
			selectedCampaignId = result.id;
			savedMessage = `Campagne créée : ${result.totalHouses} maisons individuelles inventoriées.`;
			createOpen = false;
			houses = [];
			zoneId = '';
			name = '';
			consigne = '';
		} catch (e) {
			saveError = e instanceof Error ? e.message : "Impossible d'enregistrer la campagne.";
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head><title>Campagnes · Hunter</title></svelte:head>

<div class="mx-auto max-w-6xl space-y-5 pb-10">
	<header class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
		<div class="flex flex-col gap-1">
			<h1 class="font-display text-[25px] font-semibold tracking-[-0.03em]">Campagnes</h1>
			<p class="max-w-3xl text-[13px] text-muted-foreground">
				Conquête de territoire : le système inventorie automatiquement les maisons individuelles de
				la zone. Les immeubles collectifs sont exclus. La progression compte les maisons uniques
				sonnées, sans toucher à la Quête du jour de l’accueil.
			</p>
		</div>
		<Button
			class="shrink-0"
			onclick={() => {
				createOpen = true;
				saveError = '';
				savedMessage = '';
			}}
		>
			<Flag class="size-4" /> Créer une campagne
		</Button>
	</header>

	{#if savedMessage}
		<div
			class="flex items-center gap-2 rounded-xl bg-brand/10 px-4 py-3 text-[13px] font-medium text-brand"
		>
			<Check class="size-4" />
			{savedMessage}
		</div>
	{/if}

	{#if createOpen}
		<div
			class="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/65 p-4 pt-8 backdrop-blur-sm sm:pt-14"
			role="presentation"
			onclick={(e) => {
				if (e.target === e.currentTarget) createOpen = false;
			}}
		>
			<div
				id="nouvelle-campagne"
				class="relative w-full max-w-xl rounded-[22px] border border-line bg-card p-5 shadow-2xl sm:p-6"
				role="dialog"
				aria-modal="true"
				aria-labelledby="titre-nouvelle-campagne"
			>
				<button
					type="button"
					class="absolute top-4 right-4 grid size-8 place-items-center rounded-full bg-card2 text-muted-foreground transition-colors hover:text-foreground"
					aria-label="Fermer"
					onclick={() => (createOpen = false)}
				>
					<X class="size-4" />
				</button>
				<h2
					id="titre-nouvelle-campagne"
					class="flex items-center gap-2 pr-10 text-[15px] font-semibold"
				>
					<Flag class="size-4 text-brand" /> Créer une campagne
				</h2>
				<p class="mt-1 text-[12px] text-muted-foreground">
					Choisis une zone : le nombre de maisons est calculé, jamais saisi.
				</p>

				<div class="mt-4 space-y-3">
					<label class="block text-[12px] font-semibold">
						Zone de prospection
						<select
							class="mt-1.5 h-11 w-full rounded-md border border-input bg-card px-3 text-[13px] font-normal"
							value={zoneId}
							onchange={(e) => choisirZone((e.currentTarget as HTMLSelectElement).value)}
						>
							<option value="">Sélectionner une zone…</option>
							{#each zoneList as zone}
								<option value={zone.id}>{zone.name}</option>
							{/each}
						</select>
					</label>

					{#if inventoryLoading}
						<div
							class="flex items-center gap-2 rounded-xl bg-card2 px-3 py-3 text-[12.5px] text-muted-foreground"
						>
							<LoaderCircle class="size-4 animate-spin" /> Inventaire BD TOPO des maisons individuelles…
						</div>
					{:else if inventoryError}
						<div class="rounded-xl bg-destructive/10 px-3 py-3 text-[12.5px] text-destructive">
							{inventoryError}
						</div>
					{:else if zoneId && !inventoryLoading}
						<div class="rounded-xl bg-brand/10 px-3 py-3 text-[12.5px] font-medium text-brand">
							{houses.length} maison{houses.length > 1 ? 's' : ''} individuelle{houses.length > 1
								? 's'
								: ''} détectée{houses.length > 1 ? 's' : ''} dans cette zone
							<span class="font-normal"> · immeubles collectifs exclus</span>
						</div>
					{/if}

					{#if zoneId && !inventoryLoading && !inventoryError}
						<div class="grid gap-3 sm:grid-cols-2">
							<label class="block text-[12px] font-semibold">
								Nom de la campagne
								<Input class="mt-1.5" bind:value={name} placeholder="Secteur Nord" />
							</label>
							<label class="block text-[12px] font-semibold">
								Commercial assigné
								<select
									class="mt-1.5 h-11 w-full rounded-md border border-input bg-card px-3 text-[13px] font-normal"
									bind:value={assignedUserId}
								>
									{#each people as person}
										<option value={String(person._id)}>{person.name}</option>
									{/each}
								</select>
							</label>
						</div>
						<label class="block text-[12px] font-semibold">
							Consigne (facultative)
							<Textarea
								class="mt-1.5"
								bind:value={consigne}
								placeholder="Ex. Commencer par le centre-bourg. Aucun objectif chiffré : toutes les maisons de la zone."
							/>
						</label>
						<Button class="w-full" disabled={saving} onclick={lancerCampagne}>
							{saving ? 'Enregistrement…' : 'Créer la campagne'}
						</Button>
					{/if}
					{#if saveError}
						<div class="rounded-xl bg-destructive/10 px-3 py-3 text-[12.5px] text-destructive">
							{saveError}
						</div>
					{/if}
				</div>
			</div>
		</div>
	{/if}

	<section class="rounded-[22px] border border-line bg-card p-5 shadow-[var(--ombre)]">
		<h2 class="flex items-center gap-2 text-[15px] font-semibold">
			<MapPin class="size-4 text-brand" /> Carte de conquête
		</h2>
		{#if !selectedCampaign}
			<p class="mt-3 text-[12.5px] text-muted-foreground">
				Lance une campagne ou sélectionne-en une dans la liste pour voir ses maisons et leur
				progression.
			</p>
		{:else}
			<div class="mt-3 flex items-start justify-between gap-3">
				<div>
					<p class="text-[15px] font-semibold">{selectedCampaign.name}</p>
					<p class="text-[12px] text-muted-foreground">
						{personName(selectedCampaign.assignedUserId)}
					</p>
				</div>
				<span class="rounded-full bg-brand/10 px-2.5 py-1 text-[11px] font-bold text-brand">
					{selectedCampaign.percent} %
				</span>
			</div>
			<div
				class="relative mt-3 h-[320px] overflow-hidden rounded-2xl border border-line bg-card2"
				role="img"
				aria-label="Carte des maisons de la campagne"
			>
				{#if noToken}
					<div class="absolute inset-0 z-10 grid place-items-center p-4 text-center">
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
			<div class="mt-2 flex flex-wrap items-center gap-4 text-[11.5px] text-muted-foreground">
				<span class="flex items-center gap-1.5">
					<span class="size-2.5 rounded-full bg-brand ring-1 ring-white/80"></span>
					Maisons sonnées
				</span>
				<span class="flex items-center gap-1.5">
					<span class="size-2.5 rounded-full bg-slate-200 ring-1 ring-slate-500/60"></span>
					Maisons à sonner
				</span>
			</div>
			<div class="mt-3 flex items-center justify-between text-[12.5px]">
				<span class="font-semibold"
					>{selectedCampaign.rungCount} / {selectedCampaign.totalHouses} maisons sonnées</span
				>
				<span class="text-muted-foreground">{selectedCampaign.remaining} restantes</span>
			</div>
			<div class="mt-2 h-2 overflow-hidden rounded-full bg-card2">
				<div
					class="h-full rounded-full bg-brand"
					style={`width:${selectedCampaign.percent}%`}
				></div>
			</div>
			{#if selectedCampaign.lastRing}
				<p class="mt-3 flex items-center gap-2 text-[12px] text-muted-foreground">
					<BellRing class="size-3.5" /> Dernière porte sonnée :
					{selectedCampaign.lastRing.houseLabel || selectedCampaign.lastRing.houseKey} ·
					{dateLabel(selectedCampaign.lastRing.rungAt)} · {selectedCampaign.lastRing.outcome}
				</p>
			{/if}
		{/if}
	</section>

	<section class="space-y-3">
		<h2 class="font-display text-[18px] font-semibold">Campagnes en cours</h2>
		{#if campaigns.length === 0}
			<p class="rounded-[22px] border border-line bg-card p-5 text-[13px] text-muted-foreground">
				Aucune campagne pour le moment.
			</p>
		{/if}
		<div class="grid gap-3 md:grid-cols-2">
			{#each campaigns as campaign}
				{@const state =
					campaign.totalHouses > 0 && campaign.rungCount >= campaign.totalHouses
						? 'Conquis'
						: campaign.percent >= 75
							? 'Territoire maîtrisé'
							: campaign.percent >= 50
								? 'Presque conquis'
								: campaign.percent >= 25
									? 'À portée'
									: campaign.percent > 0
										? 'En progression'
										: 'À ouvrir'}
				<button
					type="button"
					onclick={() => (selectedCampaignId = campaign.id)}
					class={[
						'rounded-[22px] border bg-card p-4 text-left shadow-[var(--ombre)] transition-colors',
						selectedCampaignId === campaign.id
							? 'border-brand'
							: 'border-line hover:border-brand/50'
					].join(' ')}
				>
					<div class="flex items-start justify-between gap-3">
						<div>
							<p class="text-[14.5px] font-semibold">{campaign.name}</p>
							<p class="text-[12px] text-muted-foreground">
								{personName(campaign.assignedUserId)} · {campaign.totalHouses} maisons inventoriées
							</p>
						</div>
						<span class="rounded-full bg-brand/10 px-2.5 py-1 text-[10.5px] font-bold text-brand"
							>{state}</span
						>
					</div>
					{#if campaign.consigne}
						<p class="mt-2 text-[12px] text-muted-foreground">{campaign.consigne}</p>
					{/if}
					<div class="mt-3 flex items-center justify-between text-[12px]">
						<span class="font-semibold text-brand"
							>{campaign.rungCount} / {campaign.totalHouses} maisons sonnées</span
						>
						<span class="text-muted-foreground">{campaign.percent} %</span>
					</div>
					<div class="mt-2 h-2 overflow-hidden rounded-full bg-card2">
						<div class="h-full rounded-full bg-brand" style={`width:${campaign.percent}%`}></div>
					</div>
					{#if campaign.lastRing}
						<p class="mt-2 text-[11.5px] text-muted-foreground">
							Dernière porte : {campaign.lastRing.houseLabel || campaign.lastRing.houseKey} · {dateLabel(
								campaign.lastRing.rungAt
							)}
						</p>
					{/if}
				</button>
			{/each}
		</div>
	</section>
</div>

<style>
	/* Le DOM de Mapbox n'est pas scopable par Svelte : on masque le logo via :global */
	:global(.mapboxgl-ctrl-bottom-left .mapboxgl-ctrl-logo) {
		display: none;
	}
</style>
