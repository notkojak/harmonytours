<script lang="ts">
	import PageGlyph from '$lib/components/brand/PageGlyph.svelte';
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { env } from '$env/dynamic/public';
	import {
		Camera,
		Check,
		Maximize,
		Minimize,
		Flag,
		Pencil,
		Plus,
		RotateCcw,
		Search,
		Trash2,
		TriangleAlert,
		X
	} from '@lucide/svelte';
	import { useQuery, useMutation, useAction } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import { authState } from '$lib/auth-state.svelte';
	import { canAccessAdministration } from '$lib/data/roles';
	import type { Map as MapboxMap, MapMouseEvent, GeoJSONSource, Marker } from 'mapbox-gl';
	import type MapboxDraw from '@mapbox/mapbox-gl-draw';
	import type { Feature, FeatureCollection } from 'geojson';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card/index.js';
	import {
		Dialog,
		DialogContent,
		DialogDescription,
		DialogFooter,
		DialogHeader,
		DialogTitle
	} from '$lib/components/ui/dialog/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import type { Zone } from '$lib/zones/types.js';
	import { todayISO } from '$lib/zones/dates.js';
	import { getDrawStyles, getZoneFillExpression } from '$lib/zones/drawStyles.js';
	import {
		DEFAULT_ZONE_COLOR,
		ZONE_PALETTE,
		SATELLITE_STYLE_URL,
		FILL_OPACITY
	} from '$lib/zones/colors.js';
	import { drawing, editing, selectedZoneId } from '$lib/zones/ui.js';
	import { pointInPolygon } from '$lib/zones/geometry.js';
	import { doorStatusLabel } from '$lib/data/beastdoor.js';
	import {
		PIN_A_SONNER,
		PIN_PIXEL_RATIO,
		PIN_STATUSES,
		normalizePinStatus,
		pinIconExpression,
		pinImageData,
		pinImageId,
		pinPalette
	} from '$lib/door-pin.js';

	import 'mapbox-gl/dist/mapbox-gl.css';
	import '@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css';

	// La gestion des secteurs est réservée aux responsables du périmètre, côté UI
	// comme côté Convex.
	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));

	$effect(() => {
		if (!authState.isAuthenticated) editing.set(false);
		else if (profile.data) editing.set(canAccessAdministration(profile.data.role));
	});

	// Zones stockées dans Convex (table `zones`).
	const zonesQuery = useQuery(api.zones.list, () => (authState.isAuthenticated ? {} : 'skip'));
	const upsertZone = useMutation(api.zones.upsert);
	const removeZone = useMutation(api.zones.remove);

	// Campagnes de conquête : une campagne active par zone, rattachée à toute
	// l'équipe. La carte Territoire affiche leur état et leur avancement.
	const campagnesQuery = useQuery(api.campagnes.list, () =>
		authState.isAuthenticated ? {} : 'skip'
	);
	const inventaire = useAction(api.campagnes.inventaire);
	const enregistrerCampagne = useMutation(api.campagnes.enregistrer);
	const reactiverCampagne = useMutation(api.campagnes.reactiver);
	const supprimerCampagne = useMutation(api.campagnes.supprimer);

	// Pins « GMS » (grandes surfaces en cours).
	const gmsQuery = useQuery(api.gms.list, () => (authState.isAuthenticated ? {} : 'skip'));
	const upsertGms = useMutation(api.gms.upsert);
	const removeGms = useMutation(api.gms.remove);
	let actionError = $state('');

	const zoneList = $derived(
		(zonesQuery.data ?? []).map((z) => ({
			id: z.externalId,
			name: z.commercialId || (z.commercialIds?.length ?? 0) > 0 ? 'Secteur partagé' : z.name,
			lastProspected: z.lastProspected ?? null,
			createdAt: z.createdAt,
			geometry: z.geometry,
			color: z.color ?? null,
			greenWhenOld: z.greenWhenOld ?? false
		}))
	);
	let selectedId = $state<string | null>(null);
	let focusCampagneTraitee = '';
	let filtreCampagne = $state<'toutes' | 'actives' | 'terminees' | 'disponibles'>('toutes');
	let reactivationCampagneId = $state<string | null>(null);
	let suppressionCampagneId = $state<string | null>(null);
	const filtresCampagne: Array<{
		id: 'toutes' | 'actives' | 'terminees' | 'disponibles';
		label: string;
		point: string;
	}> = [
		{ id: 'toutes', label: 'Toutes', point: '#64748b' },
		{ id: 'actives', label: 'Actives', point: '#2563EB' },
		{ id: 'terminees', label: 'Terminées', point: '#16A34A' },
		{ id: 'disponibles', label: 'Disponibles', point: '#D97706' }
	];
	const campagnes = $derived((campagnesQuery.data ?? []) as any[]);
	const campagneParZone = $derived(
		new Map<string, any>(campagnes.map((c) => [String(c.zoneExternalId ?? ''), c]))
	);
	const selectedCampagne = $derived(selectedId ? (campagneParZone.get(selectedId) ?? null) : null);
	// Lien profond depuis l'accueil (/zones?campagne=ID) : sélectionne la
	// campagne et zoome immédiatement la carte sur son territoire.
	$effect(() => {
		const id = page.url.searchParams.get('campagne');
		if (!id || focusCampagneTraitee === id) return;
		if (!map || !mapboxglCtor || !zoneList.length || !campagnes.length) return;
		const campagne = campagnes.find((c) => String(c.id) === id);
		if (!campagne) return;
		const zone = zoneList.find((z) => z.id === String(campagne.zoneExternalId ?? ''));
		if (!zone) return;
		focusCampagneTraitee = id;
		selectedId = zone.id;
		const appliquerCadrage = () => {
			if (!map) return;
			const bounds = new mapboxglCtor.LngLatBounds();
			for (const ring of zone.geometry.coordinates ?? []) {
				for (const point of ring) bounds.extend([Number(point[0]), Number(point[1])]);
			}
			try {
				map.fitBounds(bounds, {
					padding: 64,
					duration: 650,
					maxZoom: 15.5,
					pitch: 0,
					bearing: 0
				});
			} catch {
				// Cadrage ignoré si la carte n'est pas encore prête.
			}
		};
		if (map.isStyleLoaded()) appliquerCadrage();
		else map.once('load', appliquerCadrage);
	});

	function categorieCampagne(c: any): 'actives' | 'terminees' | 'disponibles' {
		if (c.status === 'a_refaire') return 'disponibles';
		if (c.status === 'conquered') return 'terminees';
		const total = Number(c.totalHouses ?? 0);
		const explored = Number(c.exploredCount ?? 0);
		if (total > 0 && explored >= total) return 'terminees';
		return 'actives';
	}
	const campagnesDisponibles = $derived(
		campagnes.filter((c) => categorieCampagne(c) === 'disponibles')
	);
	const compteCampagnes = $derived({
		toutes: campagnes.length,
		actives: campagnes.filter((c) => categorieCampagne(c) === 'actives').length,
		terminees: campagnes.filter((c) => categorieCampagne(c) === 'terminees').length,
		disponibles: campagnesDisponibles.length
	});
	const zonesAffichees = $derived(
		zoneList.filter((z) => {
			// La carte ne montre que des campagnes de conquête : une ancienne zone
			// sans campagne n'apparaît plus.
			const c = campagneParZone.get(z.id);
			if (!c) return false;
			if (filtreCampagne === 'toutes') return true;
			return categorieCampagne(c) === filtreCampagne;
		})
	);

	// Tous les points de toutes les campagnes visibles sont affichés d'emblée
	// sur la carte, avec leur badge réel, sans devoir cliquer sur une zone.
	const pointsCarteQuery = useQuery(api.campagnes.pointsCarte, () =>
		authState.isAuthenticated ? {} : 'skip'
	);
	const pointsCarte = $derived((pointsCarteQuery.data ?? []) as any[]);
	const idsCampagnesAffichees = $derived(
		new Set(
			zonesAffichees
				.map((z) => String(campagneParZone.get(z.id)?.id ?? ''))
				.filter((id) => id.length > 0)
		)
	);
	const maisonFeatures = $derived(
		pointsCarte
			.filter(
				(h) =>
					idsCampagnesAffichees.has(String(h.campaignId ?? '')) &&
					Number.isFinite(h.latitude) &&
					Number.isFinite(h.longitude)
			)
			.map((h) => ({
				type: 'Feature' as const,
				properties: {
					campaignId: h.campaignId,
					rung: !!h.rung,
					status: h.rung ? normalizePinStatus(h.outcome ?? 'porte_sonnee') : PIN_A_SONNER,
					label: h.label || h.houseKey,
					houseKey: h.houseKey
				},
				geometry: { type: 'Point' as const, coordinates: [h.longitude, h.latitude] }
			}))
	);

	// Couleurs de conquête : bleu de plus en plus profond selon l'exploration,
	// vert pour un territoire acquis, ambre lorsqu'il redevient refaisable.
	const COULEUR_ACQUIS = '#16A34A';
	const COULEUR_A_REFAIRE = '#D97706';
	function melangeHex(a: string, b: string, t: number): string {
		const clean = (h: string) => h.replace('#', '');
		const ca = clean(a);
		const cb = clean(b);
		const mix = (i: number) => {
			const va = parseInt(ca.slice(i, i + 2), 16);
			const vb = parseInt(cb.slice(i, i + 2), 16);
			return Math.round(va + (vb - va) * Math.max(0, Math.min(1, t)))
				.toString(16)
				.padStart(2, '0');
		};
		return `#${mix(0)}${mix(2)}${mix(4)}`;
	}
	function couleurCampagne(c: any | null | undefined): string | null {
		if (!c) return null;
		if (c.status === 'conquered') return COULEUR_ACQUIS;
		if (c.status === 'a_refaire') return COULEUR_A_REFAIRE;
		const pct = Math.max(0, Math.min(100, Number(c.percent ?? 0)));
		return melangeHex('#93C5FD', '#1D4ED8', pct / 100);
	}
	function zoneRenderColor(z: Zone): string {
		return couleurCampagne(campagneParZone.get(z.id)) ?? z.color ?? DEFAULT_ZONE_COLOR;
	}
	function campagneStatutLabel(c: any): string {
		if (c.status === 'conquered') return 'Territoire acquis';
		if (c.status === 'a_refaire') return 'À refaire';
		return 'Conquête en cours';
	}
	function campagneTag(c: any | null | undefined): string {
		if (!c) return '';
		if (c.status === 'conquered') return 'Acquis';
		if (c.status === 'a_refaire') return 'À refaire';
		return `${Number(c.percent ?? 0)} %`;
	}
	function dateCourte(ms: number | undefined | null): string {
		if (!ms) return '—';
		return new Date(ms).toLocaleDateString('fr-FR', {
			day: '2-digit',
			month: '2-digit',
			year: 'numeric'
		});
	}

	function dateHeureCourte(ms: number | undefined | null): string {
		if (!ms) return '—';
		return new Date(ms).toLocaleString('fr-FR', {
			day: '2-digit',
			month: '2-digit',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	const zonesErrorMessage = $derived(zonesQuery.error?.message ?? actionError ?? '');

	let container: HTMLDivElement | undefined = $state();
	let wrapper: HTMLDivElement | undefined = $state();
	let map = $state<MapboxMap | null>(null);
	let draw: MapboxDraw | null = null;
	let drawReady = $state(false);
	let syncing = false;
	let noToken = $state(false);

	// --- Mode capture : carte seule en plein écran, pour photographier les
	// zones sans aucun élément d'interface par-dessus ---
	let captureMode = $state(false);
	let captureUiVisible = $state(true);
	let captureUiTimer: ReturnType<typeof setTimeout> | undefined;
	// Pendant l'export PNG, une seconde capture est ignorée.
	let exporting = false;

	// État des pins GMS.
	let placingGms = $state(false);
	let gmsDialogOpen = $state(false);
	let gmsLabel = $state('');
	let gmsCoords = $state<[number, number] | null>(null);
	let gmsSelected = $state<string | null>(null);
	let gmsMarkers: any[] = [];
	let mapboxglCtor: any = null;

	// --- Création / édition d'une zone (nom + couleur + option « 6 mois ») ---
	let zoneDialogOpen = $state(false);
	let zoneFormId = $state<string | null>(null);
	let zoneFormColor = $state(DEFAULT_ZONE_COLOR);
	let zoneFormName = $state('');
	// Feature Mapbox Draw d'une nouvelle zone, en attente de validation (nom +
	// couleur) avant enregistrement dans Convex.
	let pendingDraw = $state<{ drawId: string; geometry: Zone['geometry'] } | null>(null);

	// --- Création / relance d'une campagne de conquête depuis la zone ---
	let campagneDialogOpen = $state(false);
	let campagneFormZoneId = $state<string | null>(null);
	let campagneFormName = $state('');
	let campagneFormConsigne = $state('');
	let campagneSaving = $state(false);
	let campagneError = $state('');
	let reactivationOpen = $state(false);
	let reactivationBusy = $state(false);
	let reactivationError = $state('');
	let suppressionCampagneOpen = $state(false);
	let suppressionCampagneBusy = $state(false);

	// --- Recherche de ville (géocodage Mapbox) qui cadre la carte ---
	let cityQuery = $state('');
	let citySuggestions = $state<
		{ label: string; center: [number, number]; bbox: [number, number, number, number] | null }[]
	>([]);
	let cityOpen = $state(false);
	let cityTimer: ReturnType<typeof setTimeout> | undefined;
	let citySearching = $state(false);

	const gmsList = $derived(gmsQuery.data ?? []);
	const zoneCount = $derived(zoneList.length);
	const selectedZone = $derived(zoneList.find((z) => z.id === selectedId) ?? null);
	// GMS situées dans la zone sélectionnée.
	const selectedZoneGms = $derived(
		selectedZone
			? gmsList.filter((g) => pointInPolygon(g.longitude, g.latitude, selectedZone.geometry))
			: []
	);

	// Synchronise la carte avec les zones chargées depuis Convex : dès que la
	// liste change (ou que la carte/dessin est prêt), on met à jour le rendu.
	$effect(() => {
		const liste = zonesAffichees;
		if (map && drawReady) syncStoreToDraw(liste);
		updateRenderAndLabels(liste);
		if (selectedId && !liste.some((z) => z.id === selectedId)) selectedId = null;
	});

	// Met à jour les pins GMS dès que la liste change (ou que la carte est prête).
	$effect(() => {
		if (map && mapboxglCtor) updateGmsMarkers();
	});

	// Si le formulaire se ferme sans enregistrement (croix, clic extérieur…), on
	// supprime le tracé non validé pour ne pas laisser de polygone orphelin.
	$effect(() => {
		if (!zoneDialogOpen && pendingDraw) {
			const { drawId } = pendingDraw;
			pendingDraw = null;
			syncing = true;
			draw?.delete(drawId);
			setTimeout(() => {
				syncing = false;
			}, 0);
		}
	});

	function zoneToFeature(z: Zone): Feature {
		return {
			type: 'Feature',
			id: z.id,
			properties: {
				name: z.name,
				color: z.color ?? DEFAULT_ZONE_COLOR
			},
			geometry: z.geometry
		};
	}

	function toFeatureCollection(features: Feature[]): FeatureCollection {
		return { type: 'FeatureCollection', features };
	}

	// --- Ancrage d'une zone ---
	// Le milieu d'un tracé n'est pas la moyenne de ses sommets : un côté
	// densément pointé (côte, tracé à main levée, reprise au lasso) attire la
	// moyenne et décentre le tag. On prend donc le vrai centre de gravité du
	// polygone (formule de l'aire) et, s'il tombe hors d'un tracé concave, le
	// point le plus « profond » à l'intérieur du tracé.
	// Cache volontairement non réactif : ce n'est pas un état d'interface, il ne
	// doit jamais déclencher de re-rendu (d'où le Map natif et non SvelteMap).
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const anchorCache = new Map<string, { geometry: Zone['geometry']; point: [number, number] }>();

	function zoneAnchor(z: Zone): [number, number] {
		const cached = anchorCache.get(z.id);
		if (cached && cached.geometry === z.geometry) return cached.point;
		const point = computeZoneAnchor(z.geometry);
		anchorCache.set(z.id, { geometry: z.geometry, point });
		return point;
	}

	function computeZoneAnchor(geometry: Zone['geometry']): [number, number] {
		const ring = geometry.coordinates[0];
		if (!ring || ring.length < 3) return [0, 0];
		const centroid = ringCentroid(ring);
		if (centroid && pointInPolygon(centroid[0], centroid[1], geometry)) return centroid;
		return deepestPoint(geometry, ring);
	}

	// Centre de gravité d'un anneau (formule du lacet).
	function ringCentroid(ring: number[][]): [number, number] | null {
		let twiceArea = 0;
		let x = 0;
		let y = 0;
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			const [x0, y0] = ring[j];
			const [x1, y1] = ring[i];
			const cross = x0 * y1 - x1 * y0;
			twiceArea += cross;
			x += (x0 + x1) * cross;
			y += (y0 + y1) * cross;
		}
		if (Math.abs(twiceArea) < 1e-12) return null;
		return [x / (3 * twiceArea), y / (3 * twiceArea)];
	}

	// Distance d'un point au segment [a, b].
	function distanceToSegment(point: number[], a: number[], b: number[]): number {
		const dx = b[0] - a[0];
		const dy = b[1] - a[1];
		const lengthSq = dx * dx + dy * dy;
		let t = lengthSq === 0 ? 0 : ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSq;
		t = clampNumber(t, 0, 1);
		return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy));
	}

	function distanceToRing(point: number[], ring: number[][]): number {
		let best = Infinity;
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			const distance = distanceToSegment(point, ring[j], ring[i]);
			if (distance < best) best = distance;
		}
		return best;
	}

	// Point le plus éloigné des bords (approximation par grille resserrée) :
	// l'ancre reste ainsi à l'intérieur même pour un tracé concave.
	function deepestPoint(geometry: Zone['geometry'], ring: number[][]): [number, number] {
		let minX = Infinity;
		let minY = Infinity;
		let maxX = -Infinity;
		let maxY = -Infinity;
		for (const [x, y] of ring) {
			if (x < minX) minX = x;
			if (x > maxX) maxX = x;
			if (y < minY) minY = y;
			if (y > maxY) maxY = y;
		}
		let centerX = (minX + maxX) / 2;
		let centerY = (minY + maxY) / 2;
		// Centre du cadre : départage plusieurs points à égale distance des bords
		// (forme en « C » par exemple) pour rester au milieu de la zone.
		const midX = centerX;
		const midY = centerY;
		let halfWidth = Math.max((maxX - minX) / 2, 1e-9);
		let halfHeight = Math.max((maxY - minY) / 2, 1e-9);
		let best: [number, number] = [centerX, centerY];
		let bestDistance = -1;
		let bestCenterDistance = Infinity;
		for (let iteration = 0; iteration < 5; iteration++) {
			const stepX = halfWidth / 4;
			const stepY = halfHeight / 4;
			for (let ix = -4; ix <= 4; ix++) {
				for (let iy = -4; iy <= 4; iy++) {
					const candidate: [number, number] = [centerX + ix * stepX, centerY + iy * stepY];
					if (!pointInPolygon(candidate[0], candidate[1], geometry)) continue;
					const distance = distanceToRing(candidate, ring);
					const centerDistance = Math.hypot(candidate[0] - midX, candidate[1] - midY);
					const better =
						distance > bestDistance + 1e-12 ||
						(Math.abs(distance - bestDistance) <= 1e-12 && centerDistance < bestCenterDistance);
					if (better) {
						bestDistance = distance;
						bestCenterDistance = centerDistance;
						best = candidate;
					}
				}
			}
			centerX = best[0];
			centerY = best[1];
			halfWidth = stepX;
			halfHeight = stepY;
		}
		return best;
	}

	function clampNumber(value: number, min: number, max: number) {
		return Math.min(max, Math.max(min, value));
	}

	function zoneScreenBounds(z: Zone) {
		if (!map) return { width: 0, height: 0 };
		let minX = Infinity;
		let minY = Infinity;
		let maxX = -Infinity;
		let maxY = -Infinity;
		for (const ring of z.geometry.coordinates) {
			for (const point of ring) {
				const p = map.project(point as [number, number]);
				if (p.x < minX) minX = p.x;
				if (p.x > maxX) maxX = p.x;
				if (p.y < minY) minY = p.y;
				if (p.y > maxY) maxY = p.y;
			}
		}
		return { width: maxX - minX, height: maxY - minY };
	}

	// En dessous de cette largeur/hauteur à l'écran, la zone est trop petite pour
	// porter un tag : on le masque plutôt que de le faire déborder sur les zones
	// voisines.
	const TAG_MIN_ZONE_PX = 34;

	function zoneTagVisible(bounds: { width: number; height: number }): boolean {
		if (!map) return true;
		return Math.max(bounds.width, bounds.height) >= TAG_MIN_ZONE_PX;
	}

	// --- Tags de zone ---
	// Un badge HTML (photo + nom du commercial, ou « X J » pour les zones
	// rouges) posé au centre du tracé, avec un contour épais de la couleur de
	// la zone. Les tags suivent la carte tout seuls : on ne les reconstruit que
	// quand l'ensemble des zones visibles ou leur contenu change.
	// Registre interne des tags posés sur la carte (non réactif : la carte les
	// gère elle-même, on ne veut pas de re-rendu Svelte à chaque déplacement).
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	let zoneMarkers = new Map<string, { marker: Marker; signature: string }>();

	function makeZoneTagElement(z: Zone, scale = 1): HTMLElement {
		// Ancre extérieure = élément positionné par Mapbox ; le tag intérieur est
		// réduit autour de son centre quand la zone est petite à l'écran.
		const anchor = document.createElement('div');
		anchor.className = 'zone-tag-anchor';
		const el = document.createElement('div');
		el.className = 'zone-tag';
		el.style.setProperty('--zone-tag-color', zoneRenderColor(z));
		el.style.setProperty('--zone-tag-scale', String(scale));
		anchor.append(el);

		const label = document.createElement('span');
		label.className = 'zone-tag__name';
		label.textContent = z.name || 'Secteur partagé';
		el.append(label);
		const campagne = campagneParZone.get(z.id);
		const repere = campagneTag(campagne);
		if (repere) {
			const badge = document.createElement('span');
			badge.className = 'zone-tag__campagne';
			badge.textContent = repere;
			el.append(badge);
		}
		return anchor;
	}

	// Taille du tag proportionnelle à l'emprise de la zone à l'écran : un petit
	// secteur dézoomé garde un libellé discret au lieu d'une énorme étiquette.
	function echelleTagPourBounds(bounds: { width: number; height: number }): number {
		const emprise = Math.max(bounds.width, bounds.height);
		return Math.max(0.48, Math.min(1, emprise / 230));
	}

	// Signature d'un tag : identifie les changements de nom, couleur et échéance.
	function zoneTagSignature(z: Zone): string {
		const campagne = campagneParZone.get(z.id);
		const repere = campagne
			? `${campagne.status}:${campagne.percent}:${campagne.exploredCount}`
			: '';
		return `${z.id}:${zoneRenderColor(z)}:${z.name}:${repere}`;
	}

	function updateZoneMarkers() {
		if (!map || !mapboxglCtor) return;
		// Purge les ancres des zones supprimées depuis le dernier rendu.
		if (anchorCache.size > zoneList.length) {
			const known = new Set(zoneList.map((z) => z.id));
			for (const id of anchorCache.keys()) {
				if (!known.has(id)) anchorCache.delete(id);
			}
		}
		const boundsParZone = new Map<string, { width: number; height: number }>();
		const visible = zoneList.filter((z) => {
			if (!z.geometry || z.geometry.type !== 'Polygon') return false;
			const bounds = zoneScreenBounds(z);
			boundsParZone.set(z.id, bounds);
			return zoneTagVisible(bounds);
		});

		// Retire les tags sortis de l'écran ou dont le contenu a changé (jours,
		// nom, couleur) : les autres sont conservés tels quels,
		// ce qui évite de recharger les photos à chaque déplacement.
		const wanted = new Map(visible.map((z) => [z.id, zoneTagSignature(z)]));
		for (const [id, entry] of [...zoneMarkers]) {
			if (wanted.get(id) === entry.signature) continue;
			entry.marker.remove();
			zoneMarkers.delete(id);
		}

		for (const z of visible) {
			const bounds = boundsParZone.get(z.id) ?? { width: 0, height: 0 };
			const scale = echelleTagPourBounds(bounds);
			const existing = zoneMarkers.get(z.id);
			if (existing) {
				const inner = existing.marker.getElement()?.querySelector<HTMLElement>('.zone-tag');
				inner?.style.setProperty('--zone-tag-scale', String(scale));
				continue;
			}
			const marker = new mapboxglCtor.Marker({
				element: makeZoneTagElement(z, scale),
				anchor: 'center'
			})
				.setLngLat(zoneAnchor(z))
				.addTo(map);
			zoneMarkers.set(z.id, { marker, signature: wanted.get(z.id) ?? '' });
		}
	}

	let visibilityTimer: ReturnType<typeof setTimeout> | undefined;
	function onMapMove() {
		if (visibilityTimer) return;
		visibilityTimer = setTimeout(() => {
			visibilityTimer = undefined;
			updateZoneMarkers();
		}, 120);
	}

	async function saveZone(zone: Parameters<typeof upsertZone>[0]): Promise<boolean> {
		try {
			await upsertZone(zone);
			actionError = '';
			return true;
		} catch (err) {
			actionError =
				err instanceof Error ? err.message : "Erreur lors de l'enregistrement de la zone.";
			return false;
		}
	}

	async function creerCampagnePourZone(
		zoneId: string,
		name: string,
		consigne = '',
		geometryOverride?: Zone['geometry'],
		nomZone?: string
	): Promise<boolean> {
		const z = zoneList.find((item) => item.id === zoneId);
		const geometry = geometryOverride ?? z?.geometry;
		const nom = nomZone ?? z?.name ?? 'Secteur';
		if (!geometry) {
			campagneError = 'Zone introuvable.';
			return false;
		}
		campagneSaving = true;
		campagneError = '';
		try {
			const result = (await inventaire({ geometry })) as { houses: any[] };
			const houses = result.houses ?? [];
			if (!houses.length) {
				throw new Error(
					'Aucune maison individuelle détectée dans cette zone : impossible de créer la campagne.'
				);
			}
			await enregistrerCampagne({
				name: name.trim() || `Campagne · ${nom}`,
				zoneExternalId: zoneId,
				geometry,
				consigne: consigne.trim(),
				houses
			});
			return true;
		} catch (e) {
			campagneError = e instanceof Error ? e.message : 'Impossible de créer la campagne.';
			return false;
		} finally {
			campagneSaving = false;
		}
	}

	function openCampagneCreate() {
		if (!selectedZone) return;
		campagneFormZoneId = selectedZone.id;
		campagneFormName = `Campagne · ${selectedZone.name}`;
		campagneFormConsigne = '';
		campagneError = '';
		campagneDialogOpen = true;
	}

	async function submitCampagneForm() {
		if (!campagneFormZoneId) return;
		const ok = await creerCampagnePourZone(
			campagneFormZoneId,
			campagneFormName,
			campagneFormConsigne
		);
		if (ok) campagneDialogOpen = false;
	}

	function demanderReactivation(c: any) {
		reactivationCampagneId = String(c.id);
		reactivationError = '';
		reactivationOpen = true;
	}

	async function confirmerReactivation() {
		const campagneId = reactivationCampagneId;
		if (!campagneId) return;
		reactivationBusy = true;
		reactivationError = '';
		try {
			await reactiverCampagne({ campaignId: campagneId });
			reactivationOpen = false;
			reactivationCampagneId = null;
		} catch (e) {
			reactivationError = e instanceof Error ? e.message : 'Impossible de relancer la campagne.';
		} finally {
			reactivationBusy = false;
		}
	}

	async function confirmerSuppressionCampagne() {
		const campagneId = suppressionCampagneId;
		if (!campagneId) return;
		suppressionCampagneBusy = true;
		try {
			await supprimerCampagne({ campaignId: campagneId });
			suppressionCampagneOpen = false;
			suppressionCampagneId = null;
		} catch (e) {
			actionError = e instanceof Error ? e.message : 'Impossible de supprimer la campagne.';
		} finally {
			suppressionCampagneBusy = false;
		}
	}

	function deleteZone(id: string) {
		removeZone({ id }).catch((err) => {
			actionError =
				err instanceof Error ? err.message : 'Erreur lors de la suppression de la zone.';
		});
	}

	function handleCreate(e: { features: any[] }) {
		const f = e.features[0];
		if (!f) return;
		// Le tracé reste en attente le temps de nommer le secteur partagé.
		pendingDraw = { drawId: String(f.id), geometry: f.geometry };
		zoneFormId = null;
		zoneFormName = '';
		zoneFormColor = DEFAULT_ZONE_COLOR;
		zoneDialogOpen = true;
	}

	function handleUpdate(e: { features: any[] }) {
		const f = e.features[0];
		if (!f) return;
		const existing = zoneList.find((z) => z.id === String(f.id)) ?? null;
		if (!existing) return;
		// Un territoire qui a déjà sa campagne ne s'élargit plus : on recrée
		// une nouvelle zone. On remet le tracé à sa géométrie d'origine.
		if (campagneParZone.has(existing.id)) {
			actionError =
				'Ce territoire a déjà une campagne : son périmètre est verrouillé. Crée une nouvelle zone pour conquérir un autre secteur.';
			syncing = true;
			draw?.delete(existing.id);
			draw?.add(zoneToFeature(existing));
			setTimeout(() => {
				syncing = false;
			}, 0);
			return;
		}
		syncing = true;
		saveZone({
			id: existing.id,
			name: existing.name,
			createdAt: existing.createdAt,
			geometry: f.geometry,
			color: existing.color ?? undefined
		});
		setTimeout(() => {
			syncing = false;
		}, 0);
	}

	// Ouvre le formulaire d'édition d'une zone existante.
	function openZoneEdit(z: Zone) {
		pendingDraw = null;
		zoneFormId = z.id;
		zoneFormName = z.name;
		zoneFormColor = z.color ?? DEFAULT_ZONE_COLOR;
		zoneDialogOpen = true;
	}

	// Un secteur représente une zone commune, avec un nom géographique lisible.
	// À la création, on peut lancer immédiatement sa campagne de conquête.
	async function submitZoneForm() {
		const name = zoneFormName.trim();
		if (!name) return;
		if (zoneFormId) {
			const z = zoneList.find((x) => x.id === zoneFormId);
			if (z) {
				await saveZone({
					id: z.id,
					name,
					createdAt: z.createdAt,
					geometry: z.geometry,
					color: zoneFormColor
				});
			}
			zoneDialogOpen = false;
			return;
		}
		if (!pendingDraw) return;
		const geometry = pendingDraw.geometry;
		const id = crypto.randomUUID();
		syncing = true;
		draw?.delete(pendingDraw.drawId);
		draw?.add({
			type: 'Feature',
			id,
			properties: {
				name,
				color: zoneFormColor
			},
			geometry
		} as Feature);
		const ok = await saveZone({
			id,
			name,
			createdAt: Date.now(),
			geometry,
			color: zoneFormColor
		});
		pendingDraw = null;
		setTimeout(() => {
			syncing = false;
		}, 0);
		zoneDialogOpen = false;
		if (ok) {
			// Toute nouvelle zone est une campagne de conquête : pas de zone sans campagne.
			await tick();
			const okCampagne = await creerCampagnePourZone(id, `Campagne · ${name}`, '', geometry, name);
			if (!okCampagne) {
				// Inventaire impossible : on annule la zone pour ne pas laisser un
				// territoire sans campagne sur la carte.
				actionError = campagneError || 'Impossible de créer la campagne.';
				await removeZone({ id }).catch(() => {});
			}
		}
	}

	// Annule le formulaire : la fermeture déclenche le nettoyage du tracé.
	function cancelZoneForm() {
		zoneDialogOpen = false;
	}

	// --- Recherche de ville (géocodage Mapbox) et cadrage de la carte ---
	async function fetchCitySuggestions(query: string) {
		if (!env.PUBLIC_MAPBOX_TOKEN) return;
		citySearching = true;
		try {
			const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
				query
			)}.json?types=place&country=fr&limit=5&language=fr&access_token=${env.PUBLIC_MAPBOX_TOKEN}`;
			const res = await fetch(url);
			if (!res.ok) throw new Error('geocoding failed');
			const data = (await res.json()) as {
				features?: { place_name?: string; center?: [number, number]; bbox?: number[] }[];
			};
			citySuggestions = (data.features ?? [])
				.filter((f) => f.center)
				.map((f) => ({
					label: (f.place_name ?? '').replace(/, France$/, ''),
					center: f.center as [number, number],
					bbox: f.bbox && f.bbox.length === 4 ? (f.bbox as [number, number, number, number]) : null
				}));
			cityOpen = citySuggestions.length > 0;
		} catch {
			citySuggestions = [];
			cityOpen = false;
		} finally {
			citySearching = false;
		}
	}

	function onCityInput(e: Event) {
		cityQuery = (e.currentTarget as HTMLInputElement).value;
		clearTimeout(cityTimer);
		citySuggestions = [];
		cityOpen = false;
		const q = cityQuery.trim();
		if (q.length < 2) return;
		cityTimer = setTimeout(() => fetchCitySuggestions(q), 300);
	}

	// Centre la carte sur la ville choisie (zoom adapté à sa taille).
	function pickCity(s: {
		center: [number, number];
		bbox: [number, number, number, number] | null;
	}) {
		if (!map) return;
		if (s.bbox) {
			map.fitBounds(
				[
					[s.bbox[0], s.bbox[1]],
					[s.bbox[2], s.bbox[3]]
				],
				{ padding: 60, duration: 900, maxZoom: 13 }
			);
		} else {
			map.flyTo({ center: s.center, zoom: 11, duration: 900 });
		}
		citySuggestions = [];
		cityOpen = false;
		cityQuery = '';
	}

	function handleDelete(e: { features: any[] }) {
		syncing = true;
		for (const f of e.features) {
			const id = String(f.id);
			// On ignore le tracé en attente de validation (pas encore créé).
			if (zoneList.some((z) => z.id === id)) deleteZone(id);
			if (selectedId === f.id) selectedId = null;
		}
		setTimeout(() => {
			syncing = false;
		}, 0);
	}

	function handleModeChange(e: { mode: string }) {
		drawing.set(e.mode === 'draw_polygon');
	}

	function handleSelection(e: { features: any[] }) {
		const id = e.features.length ? e.features[0].id : null;
		selectedZoneId.set(id ? String(id) : null);
		selectedId = id ? String(id) : null;
	}

	function syncStoreToDraw(list: Zone[]) {
		if (!drawReady || syncing || !draw) return;
		const inDraw = new Map<string, any>(draw.getAll().features.map((f) => [String(f.id), f]));
		for (const z of list) {
			const f = inDraw.get(z.id);
			if (!f) {
				draw.add(zoneToFeature(z));
				continue;
			}
			if (f.properties.name !== z.name) {
				draw.setFeatureProperty(z.id, 'name', z.name);
			}
			const displayColor = z.color ?? DEFAULT_ZONE_COLOR;
			if (f.properties.color !== displayColor) {
				draw.setFeatureProperty(z.id, 'color', displayColor);
			}
		}
		for (const [id] of inDraw) {
			if (!list.some((z) => z.id === id)) draw.delete(id);
		}
	}

	function updateRenderAndLabels(list: Zone[]) {
		if (!map) return;
		const renderSrc = map.getSource('zones-render') as GeoJSONSource | undefined;
		if (renderSrc) {
			renderSrc.setData(
				toFeatureCollection(
					list
						.filter((z) => z.geometry && z.geometry.type === 'Polygon')
						.map((z): Feature => ({
							type: 'Feature',
							id: z.id,
							properties: {
								id: z.id,
								name: z.name,
								color: zoneRenderColor(z),
								campagne: campagneParZone.has(z.id)
							},
							geometry: z.geometry
						}))
				)
			);
		}
		updateZoneMarkers();
		updateCampagneMaisons();
	}

	function updateCampagneMaisons() {
		if (!map) return;
		const source = map.getSource('territoire-maisons') as GeoJSONSource | undefined;
		source?.setData({ type: 'FeatureCollection', features: maisonFeatures } as any);
	}

	// Les badges des maisons de la campagne sélectionnée suivent la zone choisie.
	$effect(() => {
		const features = maisonFeatures;
		void features;
		if (map) updateCampagneMaisons();
	});

	// Les couleurs de conquête et les tags se rafraîchissent dès que la
	// progression d'une campagne change.
	$effect(() => {
		const liste = campagnes;
		void liste;
		if (map) {
			updateRenderAndLabels(zonesAffichees);
		}
	});

	function focusSelectedZone() {
		const z = selectedZone;
		if (!z || !map || !mapboxglCtor) return;
		const bounds = new mapboxglCtor.LngLatBounds();
		for (const ring of z.geometry.coordinates ?? []) {
			for (const point of ring) bounds.extend([Number(point[0]), Number(point[1])]);
		}
		try {
			map.fitBounds(bounds, {
				padding: 64,
				duration: 650,
				maxZoom: 15.5,
				pitch: 0,
				bearing: 0
			});
		} catch {
			// Cadrage ignoré si la carte n'est pas encore prête.
		}
	}

	function ensureDraw(isEditing: boolean) {
		if (!map || !draw) return;
		if (isEditing) {
			if (!drawReady) {
				map.addControl(draw, 'top-right');
				drawReady = true;
				if (zoneList.length) {
					draw.add(toFeatureCollection(zoneList.map(zoneToFeature)));
				}
			}
			draw.changeMode('simple_select');
		} else {
			if (drawReady) {
				map.removeControl(draw);
				drawReady = false;
				drawing.set(false);
			}
			selectedId = null;
			placingGms = false;
			if (map) map.getCanvas().style.cursor = '';
		}
	}

	function handleMapClick(e: MapMouseEvent) {
		if (placingGms) {
			placingGms = false;
			if (map) map.getCanvas().style.cursor = '';
			gmsCoords = [e.lngLat.lng, e.lngLat.lat];
			gmsLabel = '';
			gmsDialogOpen = true;
			return;
		}
		if ($drawing) {
			selectedId = null;
			return;
		}
		const layers = drawReady
			? ['zones-fill', 'gl-draw-polygon-fill.cold', 'gl-draw-polygon-fill.hot']
			: ['zones-fill'];
		const features = map?.queryRenderedFeatures(e.point, { layers }) ?? [];
		const f = features.find((x) => x.properties && x.properties.id);
		selectedId = f ? String(f.properties?.id) : null;
	}

	function zoneColor(z: Zone): string {
		return z.color ?? DEFAULT_ZONE_COLOR;
	}

	function startDrawing() {
		draw?.changeMode('draw_polygon');
	}

	// --- Pins GMS (grandes surfaces en cours) ---

	function makeGmsElement(g: { externalId: string; label: string }): HTMLElement {
		const el = document.createElement('div');
		el.className = 'gms-pin';
		el.textContent = '🏪';
		el.title = g.label;
		el.addEventListener('click', (ev) => {
			ev.stopPropagation();
			openGmsEdit(g.externalId);
		});
		return el;
	}

	function updateGmsMarkers() {
		if (!map || !mapboxglCtor) return;
		for (const m of gmsMarkers) m.remove();
		gmsMarkers = [];
		for (const g of gmsList) {
			const marker = new mapboxglCtor.Marker({ element: makeGmsElement(g), anchor: 'bottom' })
				.setLngLat([g.longitude, g.latitude])
				.addTo(map);
			gmsMarkers.push(marker);
		}
	}

	function startPlacingGms() {
		placingGms = !placingGms;
		if (map) map.getCanvas().style.cursor = placingGms ? 'crosshair' : '';
	}

	function openGmsEdit(id: string) {
		const g = gmsList.find((x) => x.externalId === id);
		if (!g) return;
		gmsSelected = id;
		gmsLabel = g.label;
		gmsCoords = null;
		gmsDialogOpen = true;
	}

	function saveGms() {
		const label = gmsLabel.trim();
		if (!label) return;
		if (gmsSelected) {
			const g = gmsList.find((x) => x.externalId === gmsSelected);
			if (g) {
				upsertGms({
					id: g.externalId,
					label,
					latitude: g.latitude,
					longitude: g.longitude,
					createdAt: g.createdAt
				});
			}
		} else if (gmsCoords) {
			upsertGms({
				id: crypto.randomUUID(),
				label,
				latitude: gmsCoords[1],
				longitude: gmsCoords[0],
				createdAt: Date.now()
			});
		}
		gmsDialogOpen = false;
		gmsSelected = null;
		gmsCoords = null;
		gmsLabel = '';
	}

	function deleteGms() {
		if (!gmsSelected) return;
		removeGms({ id: gmsSelected });
		gmsDialogOpen = false;
		gmsSelected = null;
	}

	// --- Mode capture : carte seule, en plein écran, pour photographier les
	// zones proprement (aucun panneau, aucun contrôle par-dessus) ---

	// La barre d'outils du mode capture s'efface après quelques secondes sans
	// souris : l'écran reste alors parfaitement net pour une capture d'écran.
	let captureUiStamp = 0;
	function revealCaptureUi() {
		if (!captureMode) return;
		const now = Date.now();
		// Réarmer le minuteur au plus toutes les 400 ms : on évite de créer un
		// timer à chaque événement mousemove tout en gardant la barre affichée
		// tant que la souris bouge.
		if (captureUiVisible && now - captureUiStamp < 400) return;
		captureUiStamp = now;
		captureUiVisible = true;
		clearTimeout(captureUiTimer);
		captureUiTimer = setTimeout(() => {
			captureUiVisible = false;
		}, 3500);
	}

	function resizeMapSoon(delay = 80) {
		setTimeout(() => {
			map?.resize();
			updateZoneMarkers();
		}, delay);
	}

	function enterCaptureMode() {
		captureMode = true;
		captureUiVisible = true;
		captureUiStamp = Date.now();
		selectedId = null;
		placingGms = false;
		if (map) map.getCanvas().style.cursor = '';
		// Le plein écran natif (qui masque aussi la barre du navigateur) est
		// demandé immédiatement : il exige l'activation utilisateur du clic.
		// S'il est refusé (iOS par ex.), la superposition CSS fixed inset-0 suffit.
		try {
			const request = wrapper?.requestFullscreen?.();
			if (request && typeof request.catch === 'function') request.catch(() => {});
		} catch {
			// ignore : le mode capture CSS prend le relais
		}
		tick().then(() => {
			revealCaptureUi();
			resizeMapSoon();
		});
	}

	async function exitCaptureMode() {
		captureMode = false;
		clearTimeout(captureUiTimer);
		if (document.fullscreenElement) {
			try {
				await document.exitFullscreen();
			} catch {
				// ignore
			}
		}
		resizeMapSoon();
	}

	function handleFullscreenChange() {
		// Sortie du plein écran natif (Échap, geste système…) : on quitte aussi
		// le mode capture pour retrouver l'interface.
		if (!document.fullscreenElement && captureMode) {
			void exitCaptureMode();
			return;
		}
		resizeMapSoon(60);
	}

	// --- Export PNG ---
	// Les tags (et les pins GMS) sont des éléments HTML, donc absents du canvas
	// Mapbox. On compose donc l'image : la carte, puis chaque tag redessiné
	// dans le canvas à partir de sa position et de son style réels à l'écran.
	// C'est ce qui garantit un export identique à ce qui est affiché.

	function roundedRectPath(
		ctx: CanvasRenderingContext2D,
		x: number,
		y: number,
		w: number,
		h: number,
		radius: number
	) {
		const r = Math.max(0, Math.min(radius, w / 2, h / 2));
		ctx.beginPath();
		ctx.moveTo(x + r, y);
		ctx.arcTo(x + w, y, x + w, y + h, r);
		ctx.arcTo(x + w, y + h, x, y + h, r);
		ctx.arcTo(x, y + h, x, y, r);
		ctx.arcTo(x, y, x + w, y, r);
		ctx.closePath();
	}

	// Récupère les photos des commerciaux sous forme d'images « propres » pour le
	// canvas (via fetch CORS) : dessiner directement une <img> distante
	// « souillerait » le canvas et interdirait l'export. Si une photo n'est pas
	// récupérable, l'initiale est dessinée à la place.
	async function loadTagPhotos(root: HTMLElement): Promise<{
		photos: Map<string, HTMLImageElement>;
		objectUrls: string[];
	}> {
		const urls = new SvelteSet<string>();
		for (const img of root.querySelectorAll<HTMLImageElement>('img.zone-tag__photo')) {
			if (img.src) urls.add(img.src);
		}
		const photos = new SvelteMap<string, HTMLImageElement>();
		const objectUrls: string[] = [];
		await Promise.all(
			[...urls].map(async (url) => {
				try {
					const response = await fetch(url, { mode: 'cors' });
					if (!response.ok) return;
					const objectUrl = URL.createObjectURL(await response.blob());
					const image = new Image();
					await new Promise<void>((resolve, reject) => {
						image.onload = () => resolve();
						image.onerror = () => reject(new Error('photo illisible'));
						image.src = objectUrl;
					});
					objectUrls.push(objectUrl);
					photos.set(url, image);
				} catch {
					// Photo non récupérable : l'initiale sera dessinée.
				}
			})
		);
		return { photos, objectUrls };
	}

	type ExportScale = { ratio: number; rect: DOMRect };

	function toCanvasX(scale: ExportScale, clientX: number) {
		return (clientX - scale.rect.left) * scale.ratio;
	}

	function toCanvasY(scale: ExportScale, clientY: number) {
		return (clientY - scale.rect.top) * scale.ratio;
	}

	function drawTagText(
		ctx: CanvasRenderingContext2D,
		node: HTMLElement | null,
		scale: ExportScale
	) {
		const text = node?.textContent ?? '';
		if (!node || !text) return;
		const rect = node.getBoundingClientRect();
		const style = getComputedStyle(node);
		// La taille de police doit suivre le ratio de l'écran (canvas en pixels
		// physiques, DOM en pixels CSS) : sinon le texte sort deux fois trop
		// petit sur un écran Retina.
		const fontSize = (parseFloat(style.fontSize) || 13) * scale.ratio;
		ctx.save();
		ctx.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
		ctx.fillStyle = style.color;
		ctx.textAlign = 'left';
		ctx.textBaseline = 'middle';
		ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
		ctx.shadowBlur = 3 * scale.ratio;
		ctx.shadowOffsetY = 1 * scale.ratio;
		ctx.fillText(text, toCanvasX(scale, rect.left), toCanvasY(scale, rect.top + rect.height / 2));
		ctx.restore();
	}

	function drawTagPhoto(
		ctx: CanvasRenderingContext2D,
		row: HTMLElement,
		scale: ExportScale,
		photos: Map<string, HTMLImageElement>
	) {
		const image = row.querySelector<HTMLImageElement>('img.zone-tag__photo');
		const fallback = row.querySelector<HTMLElement>('.zone-tag__photo--fallback');
		const node = image ?? fallback;
		if (!node) return;

		const rect = node.getBoundingClientRect();
		const size = rect.width * scale.ratio;
		if (size <= 0) return;
		const centerX = toCanvasX(scale, rect.left + rect.width / 2);
		const centerY = toCanvasY(scale, rect.top + rect.height / 2);
		const radius = size / 2;
		const bitmap = image ? photos.get(image.src) : null;
		// Une image cassée ferait échouer drawImage : on vérifie qu'elle est
		// réellement exploitable, sinon on dessine l'initiale.
		const usable = bitmap && bitmap.complete && bitmap.naturalWidth > 0;

		ctx.save();
		ctx.beginPath();
		ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
		ctx.closePath();
		ctx.clip();
		if (usable) {
			ctx.drawImage(bitmap, toCanvasX(scale, rect.left), toCanvasY(scale, rect.top), size, size);
		} else {
			ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
			ctx.fillRect(toCanvasX(scale, rect.left), toCanvasY(scale, rect.top), size, size);
			ctx.fillStyle = '#ffffff';
			ctx.font = `800 ${(size * 0.44).toFixed(1)}px ${getComputedStyle(node).fontFamily}`;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillText(image?.dataset.initial ?? node.textContent ?? '·', centerX, centerY);
		}
		ctx.restore();

		// Anneau blanc autour de la photo (la bordure CSS est interne).
		const ring = Math.max(1, size * 0.065);
		ctx.save();
		ctx.beginPath();
		ctx.arc(centerX, centerY, radius - ring / 2, 0, Math.PI * 2);
		ctx.lineWidth = ring;
		ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
		ctx.stroke();
		ctx.restore();
	}

	function drawZoneTag(
		ctx: CanvasRenderingContext2D,
		el: HTMLElement,
		scale: ExportScale,
		photos: Map<string, HTMLImageElement>
	) {
		const rect = el.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return;
		const x = toCanvasX(scale, rect.left);
		const y = toCanvasY(scale, rect.top);
		const w = rect.width * scale.ratio;
		const h = rect.height * scale.ratio;
		const style = getComputedStyle(el);
		const border = (parseFloat(style.borderTopWidth) || 0) * scale.ratio;
		const radius = (parseFloat(style.borderTopLeftRadius) || 0) * scale.ratio;

		// Ombre portée puis fond.
		ctx.save();
		ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
		ctx.shadowBlur = 9 * scale.ratio;
		ctx.shadowOffsetY = 2 * scale.ratio;
		roundedRectPath(ctx, x, y, w, h, radius);
		ctx.fillStyle = style.backgroundColor;
		ctx.fill();
		ctx.restore();

		// Liseré clair extérieur (box-shadow 0 0 0 1.5px).
		ctx.save();
		const ring = 1.5 * scale.ratio;
		ctx.lineWidth = ring;
		ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
		roundedRectPath(ctx, x - ring / 2, y - ring / 2, w + ring, h + ring, radius + ring / 2);
		ctx.stroke();
		ctx.restore();

		// Contour épais de la couleur de la zone.
		if (border > 0) {
			ctx.save();
			ctx.lineWidth = border;
			ctx.strokeStyle = style.borderTopColor;
			roundedRectPath(
				ctx,
				x + border / 2,
				y + border / 2,
				w - border,
				h - border,
				Math.max(0, radius - border / 2)
			);
			ctx.stroke();
			ctx.restore();
		}

		// Contenu : une ligne photo + nom par commercial, ou « X J ».
		for (const row of el.querySelectorAll<HTMLElement>('.zone-tag__row')) {
			drawTagPhoto(ctx, row, scale, photos);
			drawTagText(ctx, row.querySelector<HTMLElement>('.zone-tag__name'), scale);
		}
		drawTagText(ctx, el.querySelector<HTMLElement>('.zone-tag__days'), scale);
		drawTagText(ctx, el.querySelector<HTMLElement>('.zone-tag__campagne'), scale);
	}

	// Pin GMS 🏪 : pastille ambre avec sa pointe et l'émoji.
	const GMS_EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

	function drawGmsPin(ctx: CanvasRenderingContext2D, el: HTMLElement, scale: ExportScale) {
		const rect = el.getBoundingClientRect();
		if (rect.width <= 0) return;
		const size = rect.width * scale.ratio;
		const cx = toCanvasX(scale, rect.left + rect.width / 2);
		const cy = toCanvasY(scale, rect.top + rect.height / 2);
		// Même écusson hexagonal bombé que les pins de la carte mobile.
		ctx.save();
		ctx.translate(cx, cy);
		ctx.rotate(-0.075);
		ctx.translate(-cx, -cy);
		const s = size;
		const center = { x: cx, y: cy - s * 0.02 };
		const raw = [
			[0.5, 0.015],
			[0.925, 0.245],
			[0.925, 0.655],
			[0.5, 0.985],
			[0.075, 0.655],
			[0.075, 0.245]
		];
		const pts = raw.map(([x, y]) => ({
			x: cx + (cx + (x - 0.5) * s - cx) * 0.94,
			y: center.y + (y - 0.5) * s * 0.94
		}));
		// Recentre verticalement sur le centre du badge.
		for (const pt of pts) pt.y += s * 0.02;
		const radius = s * 0.115;
		const path = new Path2D();
		for (let i = 0; i < pts.length; i++) {
			const prev = pts[(i - 1 + pts.length) % pts.length];
			const cur = pts[i];
			const next = pts[(i + 1) % pts.length];
			const dp = Math.hypot(prev.x - cur.x, prev.y - cur.y);
			const dn = Math.hypot(next.x - cur.x, next.y - cur.y);
			const rp = Math.min(radius, dp / 2);
			const rn = Math.min(radius, dn / 2);
			const sx = cur.x + ((prev.x - cur.x) / dp) * rp;
			const sy = cur.y + ((prev.y - cur.y) / dp) * rp;
			const ex = cur.x + ((next.x - cur.x) / dn) * rn;
			const ey = cur.y + ((next.y - cur.y) / dn) * rn;
			if (i === 0) path.moveTo(sx, sy);
			else path.lineTo(sx, sy);
			path.quadraticCurveTo(cur.x, cur.y, ex, ey);
		}
		path.closePath();
		const bodyGrad = ctx.createLinearGradient(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2);
		bodyGrad.addColorStop(0, '#FCC163');
		bodyGrad.addColorStop(1, '#F59E0B');
		ctx.fillStyle = bodyGrad;
		ctx.fill(path);
		const edgeGrad = ctx.createLinearGradient(0, center.y - s / 2, 0, center.y + s / 2);
		edgeGrad.addColorStop(0, '#E6950A');
		edgeGrad.addColorStop(1, '#BF7C09');
		ctx.strokeStyle = edgeGrad;
		ctx.lineWidth = s * 0.032;
		ctx.lineJoin = 'round';
		ctx.stroke(path);
		// Reflet supérieur + ombre inférieure.
		ctx.save();
		ctx.clip(path);
		const shine = ctx.createLinearGradient(0, center.y - s * 0.5, 0, center.y + s * 0.08);
		shine.addColorStop(0, 'rgba(255,255,255,0.38)');
		shine.addColorStop(1, 'rgba(255,255,255,0)');
		ctx.fillStyle = shine;
		ctx.fillRect(cx - s, center.y - s * 0.5, s * 2, s * 0.58);
		const shade = ctx.createLinearGradient(0, center.y + s * 0.05, 0, center.y + s * 0.5);
		shade.addColorStop(0, 'rgba(191,124,9,0)');
		shade.addColorStop(1, 'rgba(191,124,9,0.34)');
		ctx.fillStyle = shade;
		ctx.fillRect(cx - s, center.y + s * 0.05, s * 2, s * 0.45);
		ctx.restore();
		// Médaillon blanc en relief + emoji GMS.
		const mx = cx;
		const my = center.y - s * 0.01;
		const mr = s * 0.205;
		ctx.beginPath();
		ctx.arc(mx, my, mr, 0, Math.PI * 2);
		ctx.fillStyle = '#FFFFFF';
		ctx.fill();
		ctx.lineWidth = s * 0.011;
		ctx.strokeStyle = 'rgba(154,168,188,0.85)';
		ctx.stroke();
		ctx.font = `${(s * 0.28).toFixed(1)}px ${GMS_EMOJI_FONT}`;
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText(el.textContent ?? '🏪', mx, my + s * 0.01);
		ctx.restore();
	}

	// Compose l'image finale : carte + tags + pins.
	async function renderMapImage(canvasMap: MapboxMap): Promise<HTMLCanvasElement> {
		const source = canvasMap.getCanvas();
		const container = canvasMap.getContainer();
		const output = document.createElement('canvas');
		output.width = source.width;
		output.height = source.height;
		const ctx = output.getContext('2d');
		if (!ctx) throw new Error('canvas 2D indisponible');
		ctx.drawImage(source, 0, 0);

		const containerRect = container.getBoundingClientRect();
		const scale: ExportScale = {
			ratio: containerRect.width > 0 ? source.width / containerRect.width : 1,
			rect: containerRect
		};

		const { photos, objectUrls } = await loadTagPhotos(container);
		try {
			// Un tag récalcitrant ne doit pas faire échouer tout l'export.
			for (const el of container.querySelectorAll<HTMLElement>('.zone-tag')) {
				try {
					drawZoneTag(ctx, el, scale, photos);
				} catch (err) {
					console.error('zone tag export failed', err);
				}
			}
			for (const el of container.querySelectorAll<HTMLElement>('.gms-pin')) {
				try {
					drawGmsPin(ctx, el, scale);
				} catch (err) {
					console.error('gms pin export failed', err);
				}
			}
		} finally {
			for (const url of objectUrls) URL.revokeObjectURL(url);
		}
		return output;
	}

	// Télécharge la carte (tags et pins compris) en PNG.
	async function downloadMapImage() {
		revealCaptureUi();
		if (!map || exporting) return;
		const canvasMap = map;
		exporting = true;
		try {
			// Garantit que toutes les zones visibles ont bien leur tag à l'écran.
			updateZoneMarkers();
			const image = await renderMapImage(canvasMap);
			if (map !== canvasMap) return;
			const link = document.createElement('a');
			link.href = image.toDataURL('image/png');
			link.download = `zones-${todayISO()}.png`;
			link.click();
		} catch {
			actionError = "Impossible d'enregistrer l'image de la carte.";
		} finally {
			exporting = false;
		}
	}

	onMount(() => {
		let disposed = false;
		// Modules Mapbox chargés une seule fois (réutilisés à chaque remontage de
		// la carte au changement de thème) et observer de thème partagé.
		let mapboxglMod: any = null;
		let mapboxDrawMod: any = null;

		// Le bouton « édition » ajoute / retire le contrôle draw sur la carte
		// courante ; un seul abonnement survit aux remontages de la carte.
		editing.subscribe(ensureDraw);

		// Sortie du plein écran natif (touche Échap, geste système…) : on
		// resynchronise le mode capture et la taille de la carte.
		document.addEventListener('fullscreenchange', handleFullscreenChange);

		// En mode capture, tout mouvement de souris fait réapparaître la barre
		// d'outils ; elle s'efface ensuite toute seule.
		const wrapperEl = wrapper;
		const onWrapperMouseMove = () => {
			if (captureMode) revealCaptureUi();
		};
		wrapperEl?.addEventListener('mousemove', onWrapperMouseMove);

		// Monte la carte Mapbox (fond + draw + couches) et renvoie l'instance.
		// Rejouée à chaque changement de thème pour appliquer le style clair / sombre.
		function mountMap(): MapboxMap | null {
			if (disposed || !container) return null;
			const isMobile = window.matchMedia('(max-width: 768px)').matches;
			const m = new mapboxglMod.Map({
				container,
				// Vue satellite plate : on voit le terrain réel sous les campagnes.
				style: SATELLITE_STYLE_URL,
				center: [0.6886, 47.3941],
				zoom: isMobile ? 7 : 9,
				pitch: 0,
				bearing: 0,
				// Nécessaire pour pouvoir exporter la carte en PNG (toDataURL).
				preserveDrawingBuffer: true
			});
			map = m;
			// La carte est recréée (thème) : les anciens tags HTML ont disparu
			// avec elle, on force leur reconstruction au prochain rendu.
			zoneMarkers.clear();

			m.on('load', () => {
				// Fond satellite, sans relief ni bâtiments extrudés.
				const d = new mapboxDrawMod({
					displayControlsDefault: false,
					controls: { polygon: true, trash: true },
					defaultMode: 'simple_select',
					userProperties: true,
					styles: getDrawStyles()
				});
				draw = d;

				m.on('draw.create', handleCreate);
				m.on('draw.update', handleUpdate);
				m.on('draw.delete', handleDelete);
				m.on('draw.modechange', handleModeChange);
				m.on('draw.selectionchange', handleSelection);
				m.on('move', onMapMove);
				m.on('moveend', updateZoneMarkers);
				m.on('click', handleMapClick);

				ensureDraw($editing);

				m.addControl(new mapboxglMod.NavigationControl({ visualizePitch: false }), 'bottom-right');

				try {
					m.addSource('zones-render', {
						type: 'geojson',
						data: { type: 'FeatureCollection', features: [] }
					});
					m.addLayer({
						id: 'zones-fill',
						type: 'fill',
						source: 'zones-render',
						paint: {
							'fill-color': getZoneFillExpression(),
							'fill-outline-color': 'rgba(255, 255, 255, 0.85)',
							'fill-opacity': ['case', ['==', ['get', 'campagne'], true], 0.34, FILL_OPACITY] as any
						}
					});
					m.addLayer({
						id: 'zones-outline',
						type: 'line',
						source: 'zones-render',
						paint: {
							'line-color': '#ffffff',
							'line-width': 2
						}
					});
				} catch (err) {
					console.error('zone layers setup failed', err);
				}

				// Maisons de la campagne sélectionnée : mêmes badges hexagonaux que
				// le mobile, avec leur statut réel ou la maison grise à sonner.
				try {
					m.addSource('territoire-maisons', {
						type: 'geojson',
						data: { type: 'FeatureCollection', features: [] }
					});
					for (const status of [...PIN_STATUSES, PIN_A_SONNER]) {
						if (m.hasImage(pinImageId(status))) continue;
						const image = pinImageData(status);
						if (image) m.addImage(pinImageId(status), image, { pixelRatio: PIN_PIXEL_RATIO });
					}
					m.addLayer({
						id: 'territoire-maisons-badges',
						type: 'symbol',
						source: 'territoire-maisons',
						// Les badges apparaissent dès qu'on zoome un peu sur un secteur.
						minzoom: 12,
						layout: {
							'icon-image': pinIconExpression() as any,
							'icon-size': [
								'interpolate',
								['linear'],
								['zoom'],
								11,
								0.55,
								14,
								0.75,
								17,
								0.95
							] as any,
							'icon-allow-overlap': true,
							'icon-ignore-placement': true,
							'icon-anchor': 'center'
						},
						paint: {
							'icon-opacity': ['case', ['==', ['get', 'rung'], true], 1, 0.8] as any
						}
					});
				} catch (err) {
					console.error('territoire houses layers setup failed', err);
				}

				// Premier rendu des zones et des maisons une fois les sources prêtes.
				updateRenderAndLabels(zonesAffichees);
				updateCampagneMaisons();
			});

			return m;
		}

		(async () => {
			const token = env.PUBLIC_MAPBOX_TOKEN;
			if (!token) {
				noToken = true;
				return;
			}

			// Import dynamique : mapbox-gl n'est pas compatible avec le rendu SSR.
			const [{ default: mapboxgl }, { default: MapboxDrawCtor }] = await Promise.all([
				import('mapbox-gl'),
				import('@mapbox/mapbox-gl-draw')
			]);
			if (disposed || !container) return;
			mapboxglMod = mapboxgl;
			mapboxDrawMod = MapboxDrawCtor;
			mapboxglCtor = mapboxgl;
			mapboxgl.accessToken = token;

			mountMap();

			// Le fond Territoire reste toujours clair et plat, quel que soit le thème de l'interface.
		})();

		return () => {
			disposed = true;
			document.removeEventListener('fullscreenchange', handleFullscreenChange);
			wrapperEl?.removeEventListener('mousemove', onWrapperMouseMove);
			map?.remove();
			map = null;
			draw = null;
			drawReady = false;
		};
	});
</script>

<div class="space-y-4">
	<Card class="gap-0 rounded-[22px] border border-line/70 bg-card py-0 shadow-none">
		<CardHeader class="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-0">
			<div class="min-w-0">
				<CardTitle class="flex items-center gap-2.5 text-[15px] font-semibold">
					<PageGlyph href="/zones" />
					Campagnes de conquête
				</CardTitle>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<!-- Recherche d'une ville : la carte se cale dessus -->
				<div class="relative">
					<Search
						class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
						strokeWidth={1.7}
					/>
					<input
						type="search"
						value={cityQuery}
						oninput={onCityInput}
						onfocus={() => (cityOpen = citySuggestions.length > 0)}
						placeholder="Chercher une ville…"
						class="h-9 w-56 rounded-[10px] border border-line/70 bg-card2 pr-3 pl-8 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/20"
					/>
					{#if citySearching}
						<p class="absolute top-full left-0 mt-1 px-1 text-[11px] text-muted-foreground">
							Recherche…
						</p>
					{/if}
					{#if cityOpen}
						<div
							class="absolute z-30 mt-1 flex w-full flex-col overflow-hidden rounded-xl bg-card py-1 shadow-[0_18px_50px_-24px_rgba(0,0,0,0.5)] ring-1 ring-black/5"
						>
							{#each citySuggestions as s (s.label)}
								<button
									type="button"
									class="truncate px-3 py-2 text-left text-[12px] text-foreground transition-colors hover:bg-card2"
									onclick={() => pickCity(s)}
								>
									{s.label}
								</button>
							{/each}
						</div>
					{/if}
				</div>

				<Button variant="outline" size="sm" class="h-9 gap-1.5 px-3.5" onclick={enterCaptureMode}>
					<Maximize class="size-3.5" strokeWidth={1.7} />
					Plein écran
				</Button>

				{#if $editing}
					<Button size="sm" class="h-9 gap-1.5 px-3.5" onclick={startDrawing}>
						<Plus class="size-3.5" strokeWidth={2} />
						Nouvelle campagne
					</Button>
					<Button variant="outline" size="sm" class="h-9 gap-1.5 px-3.5" onclick={startPlacingGms}>
						<span class="text-[13px] leading-none">🏪</span>
						GMS
					</Button>
				{/if}
			</div>
		</CardHeader>

		<!-- Filtre principal des campagnes : actives, terminées (conquises) ou disponibles (à refaire). -->
		<div class="flex flex-wrap items-center justify-between gap-2 px-5 pt-3">
			<div
				class="flex flex-wrap items-center gap-1 rounded-[12px] border border-line/70 bg-card2 p-1"
				role="tablist"
				aria-label="Filtrer les campagnes"
			>
				{#each filtresCampagne as f (f.id)}
					<button
						type="button"
						role="tab"
						aria-selected={filtreCampagne === f.id}
						class={[
							'flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-bold transition-colors',
							filtreCampagne === f.id ? 'territoire-tab-active' : 'territoire-tab-idle'
						].join(' ')}
						onclick={() => (filtreCampagne = f.id)}
					>
						<span
							class="size-2 rounded-full"
							style={`background:${filtreCampagne === f.id ? '#ffffff' : f.point}`}
						></span>
						{f.label}
						<span
							class={[
								'rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold',
								filtreCampagne === f.id ? 'bg-white/20 text-white' : 'bg-card text-muted-foreground'
							].join(' ')}
						>
							{compteCampagnes[f.id]}
						</span>
					</button>
				{/each}
			</div>
			<p class="text-[11px] text-muted-foreground">
				{filtreCampagne === 'toutes'
					? 'Toutes les campagnes de conquête'
					: filtreCampagne === 'actives'
						? 'Campagnes en cours, pas encore à 100 %'
						: filtreCampagne === 'terminees'
							? 'Campagnes à 100 % · territoire acquis'
							: 'Territoires acquis depuis un an · à refaire'}
			</p>
		</div>

		{#if filtreCampagne === 'disponibles' && campagnesDisponibles.length}
			<div class="mx-5 mt-3 flex flex-wrap gap-2 rounded-2xl bg-amber-500/10 p-3">
				{#each campagnesDisponibles as c (c.id)}
					<div class="flex flex-wrap items-center gap-2 rounded-xl bg-card px-3 py-2 text-[12px]">
						<span class="font-semibold text-foreground">{c.name}</span>
						<span class="text-muted-foreground">· acquis le {dateCourte(c.conqueredAt)}</span>
						{#if $editing}
							<Button
								size="sm"
								class="h-7 gap-1.5 px-2.5 text-[11px]"
								onclick={() => demanderReactivation(c)}
							>
								<RotateCcw class="size-3" strokeWidth={1.8} />
								Remettre en actif
							</Button>
						{/if}
					</div>
				{/each}
			</div>
		{/if}

		<CardContent class="px-5 pt-4 pb-5">
			<div
				bind:this={wrapper}
				class={[
					'relative overflow-hidden rounded-2xl bg-card2',
					captureMode
						? 'capture-mode fixed inset-0 z-50 h-dvh rounded-none'
						: 'h-[calc(100dvh-12rem)] min-h-[520px]'
				].join(' ')}
			>
				{#if noToken}
					<div
						class="absolute top-4 left-1/2 z-20 w-[min(92%,420px)] -translate-x-1/2 rounded-xl border border-line bg-card2 p-4 text-center shadow-lg"
					>
						<p class="text-[13px] font-semibold text-foreground">Token Mapbox manquant</p>
						<p class="mt-1 text-[12px] leading-relaxed text-muted-foreground">
							Ajoute <code class="rounded bg-muted px-1 py-0.5 text-amber-700 dark:text-amber-300"
								>PUBLIC_MAPBOX_TOKEN</code
							>
							au fichier
							<code class="rounded bg-muted px-1 py-0.5 text-amber-700 dark:text-amber-300"
								>.env</code
							>
							(récupérable sur account.mapbox.com), puis relance
							<code class="rounded bg-muted px-1 py-0.5 text-amber-700 dark:text-amber-300"
								>npm run dev</code
							>.
						</p>
					</div>
				{/if}

				<!-- Wrapper absolu : mapboxgl force `position: relative` sur le conteneur
		     (.mapboxgl-map), ce qui écraserait le `absolute inset-0` de Tailwind
		     et ferait s'effondrer la carte à 0 px de haut. -->
				<div class="absolute inset-0">
					<div class="h-full w-full" bind:this={container}></div>
				</div>

				<!-- Barre d'outils du mode capture : discrète et masquée automatiquement
	     après quelques secondes, pour laisser la carte totalement dégagée. -->
				{#if captureMode}
					<div
						class="absolute top-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-black/60 p-1 shadow-lg backdrop-blur transition-opacity duration-300"
						class:pointer-events-none={!captureUiVisible}
						class:opacity-0={!captureUiVisible}
						class:opacity-100={captureUiVisible}
					>
						<button
							type="button"
							class="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-white/15"
							title="Télécharger un PNG de la carte (zones et titres inclus)"
							onclick={downloadMapImage}
						>
							<Camera class="size-4" strokeWidth={1.8} />
							Télécharger l'image
						</button>
						<span class="h-4 w-px bg-white/20"></span>
						<button
							type="button"
							class="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold text-white/80 transition-colors hover:bg-white/15 hover:text-white"
							title="Quitter le plein écran (Échap)"
							onclick={exitCaptureMode}
						>
							<Minimize class="size-4" strokeWidth={1.8} />
							Quitter
						</button>
					</div>
				{/if}

				{#if !captureMode}
					<!-- Panneau repères : légende + GMS -->
					<aside
						class="absolute top-4 right-4 z-10 flex max-h-[calc(100%-2rem)] w-64 max-w-[calc(100%-2rem)] flex-col gap-2.5 overflow-y-auto overscroll-contain rounded-2xl bg-surface/90 p-3.5 shadow-[0_18px_50px_-24px_rgba(0,0,0,0.55)] ring-1 ring-black/5 backdrop-blur"
					>
						<header class="flex items-center justify-between gap-2 px-0.5">
							<p class="text-[12px] font-semibold text-foreground">Repères</p>
							<span
								class="rounded-full bg-card2 px-2 py-0.5 text-[10.5px] font-semibold text-muted-foreground tabular-nums"
							>
								{zoneCount} zone{zoneCount > 1 ? 's' : ''}
							</span>
						</header>

						{#if zonesErrorMessage}
							<div
								class="flex flex-col gap-1 rounded-xl bg-rose-500/10 p-2.5 text-[11.5px] leading-relaxed"
							>
								<p class="flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-300">
									<TriangleAlert class="size-3.5" strokeWidth={1.7} />
									Erreur
								</p>
								<p class="text-muted-foreground">{zonesErrorMessage}</p>
							</div>
						{/if}

						{#if placingGms}
							<div
								class="rounded-xl bg-amber-500/10 p-2.5 text-[11.5px] leading-relaxed text-amber-700 dark:text-amber-300"
							>
								Clique sur la carte à l'emplacement de la GMS pour poser le pin 🏪.
							</div>
						{/if}

						{#if $drawing}
							<div
								class="rounded-xl bg-amber-500/10 p-2.5 text-[11.5px] leading-relaxed text-amber-700 dark:text-amber-300"
							>
								Clique sur la carte pour poser les points, puis double-clic pour fermer la zone.
							</div>
						{/if}

						<div class="hidden flex-col gap-1 sm:flex">
							<div
								class="flex items-center gap-2 rounded-xl bg-card2 px-2.5 py-1.5 text-[11.5px] text-muted-foreground"
							>
								<span class="size-2.5 shrink-0 rounded-full" style="background:#2563EB"></span>
								Bleu : conquête en cours
							</div>
							<div
								class="flex items-center gap-2 rounded-xl bg-card2 px-2.5 py-1.5 text-[11.5px] text-muted-foreground"
							>
								<span class="size-2.5 shrink-0 rounded-full" style="background:#16A34A"></span>
								Vert : territoire acquis
							</div>
							<div
								class="flex items-center gap-2 rounded-xl bg-card2 px-2.5 py-1.5 text-[11.5px] text-muted-foreground"
							>
								<span class="size-2.5 shrink-0 rounded-full" style="background:#D97706"></span>
								Ambre : refaisable après un an
							</div>
						</div>

						<!-- GMS en cours : pins 🏪 avec leur intitulé -->
						{#if gmsList.length}
							<div class="flex flex-col gap-1.5 border-t border-line pt-2.5">
								<p
									class="px-0.5 text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase"
								>
									GMS en cours ({gmsList.length})
								</p>
								<div class="flex max-h-40 flex-col gap-1 overflow-y-auto pr-0.5">
									{#each gmsList as g (g.externalId)}
										<div
											class="flex items-center justify-between gap-2 rounded-xl bg-card2 px-2.5 py-1.5"
										>
											<span
												class="flex min-w-0 items-center gap-1.5 text-[12px] font-medium text-foreground"
											>
												<span class="shrink-0 text-[12px]">🏪</span>
												<span class="truncate">{g.label}</span>
											</span>
											{#if $editing}
												<button
													type="button"
													class="grid size-5.5 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
													title="Modifier l'intitulé"
													onclick={() => openGmsEdit(g.externalId)}
												>
													<Pencil class="size-3.5" strokeWidth={1.7} />
												</button>
											{/if}
										</div>
									{/each}
								</div>
							</div>
						{/if}
					</aside>

					<!-- Fiche latérale de la campagne sélectionnée -->
					{#if selectedZone}
						{@const z = selectedZone}
						{@const c = selectedCampagne}
						<div
							class="absolute top-4 left-4 z-10 flex w-80 max-w-[calc(100%-2rem)] flex-col gap-2.5 rounded-2xl bg-surface/90 p-4 shadow-[0_18px_50px_-24px_rgba(0,0,0,0.55)] ring-1 ring-black/5 backdrop-blur"
						>
							<div class="flex items-start justify-between gap-2">
								<div class="flex min-w-0 items-center gap-2">
									<span
										class="size-3.5 shrink-0 rounded-full border border-white/40"
										style={`background:${c ? couleurCampagne(c) : zoneColor(z)}`}
									></span>
									<div class="min-w-0 leading-tight">
										<p
											class="line-clamp-2 text-[15px] leading-snug font-semibold tracking-tight text-foreground"
										>
											{z.name}
										</p>
										<div class="mt-1 flex items-center gap-1.5">
											<span
												class="rounded-full bg-brand/10 px-2 py-0.5 text-[9.5px] font-semibold text-brand"
											>
												Équipe
											</span>
											<p class="text-[11px] font-medium text-muted-foreground">
												{c ? campagneStatutLabel(c) : 'Campagne de conquête'}
											</p>
										</div>
									</div>
								</div>
								<div class="flex shrink-0 items-center gap-1">
									{#if $editing}
										<button
											type="button"
											class="grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-glass-3 hover:text-foreground"
											title="Modifier le nom et la couleur"
											onclick={() => openZoneEdit(z)}
										>
											<Pencil class="size-3.5" strokeWidth={1.7} />
										</button>
									{/if}
									<button
										type="button"
										class="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-glass-3 hover:text-foreground"
										title="Fermer"
										onclick={() => (selectedId = null)}
									>
										<X class="size-3.5" />
									</button>
								</div>
							</div>

							{#if c}
								{@const pct = Math.max(0, Math.min(100, Number(c.percent ?? 0)))}
								{@const teinte = couleurCampagne(c)}
								<div class="space-y-2 rounded-xl bg-card2 p-3">
									<div class="flex items-center justify-between gap-2">
										<span
											class="flex items-center gap-1.5 text-[11px] font-semibold text-foreground"
										>
											<Flag class="size-3.5" strokeWidth={1.8} style={`color:${teinte}`} />
											{campagneStatutLabel(c)}
										</span>
										<span
											class="rounded-full px-2 py-0.5 text-[10px] font-bold"
											style={`background:${teinte}22;color:${teinte}`}>{pct} %</span
										>
									</div>
									<div class="h-1.5 overflow-hidden rounded-full bg-card">
										<div
											class="h-full rounded-full transition-[width]"
											style={`width:${pct}%;background:${teinte}`}
										></div>
									</div>
									<p class="text-[11.5px] text-muted-foreground">
										{Number(c.exploredCount ?? 0)} / {Number(c.totalHouses ?? 0)} maisons explorées
									</p>
									{#if c.status === 'conquered'}
										<p class="text-[11px] leading-snug text-muted-foreground">
											Territoire acquis le {dateCourte(c.conqueredAt)}. Refaisable le
											{dateCourte(c.refaisableAt)}.
										</p>
									{:else if c.status === 'a_refaire'}
										<p class="text-[11px] leading-snug text-muted-foreground">
											Acquis le {dateCourte(c.conqueredAt)}. Territoire de nouveau refaisable :
											remets-le en actif pour repartir sur les maisons non explorées.
										</p>
										{#if $editing}
											<Button
												size="sm"
												class="h-8 w-full gap-1.5"
												onclick={() => {
													reactivationCampagneId = c.id;
													reactivationError = '';
													reactivationOpen = true;
												}}
											>
												<RotateCcw class="size-3.5" strokeWidth={1.8} />
												Remettre en actif
											</Button>
										{/if}
									{:else}
										<p class="text-[11px] leading-snug text-muted-foreground">
											Zoome sur le secteur pour voir les badges des maisons. L’exploration se fait
											au retour sur le terrain, après les sonneries.
										</p>
									{/if}
									{#if $editing}
										<div class="flex gap-1.5">
											<Button
												size="sm"
												class="h-8 flex-1 gap-1.5 px-2 text-[11px]"
												onclick={focusSelectedZone}
											>
												Centrer
											</Button>
											<button
												type="button"
												class="h-8 rounded-md px-2 text-[11px] font-medium text-rose-500 transition-colors hover:bg-rose-500/10"
												onclick={() => {
													suppressionCampagneId = c.id;
													suppressionCampagneOpen = true;
												}}
											>
												Supprimer le territoire
											</button>
										</div>
									{/if}
								</div>
							{:else}
								<div class="space-y-2 rounded-xl bg-card2 p-3">
									<p class="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
										<Flag class="size-3.5 text-muted-foreground" strokeWidth={1.8} />
										Aucune campagne de conquête
									</p>
									{#if $editing}
										<Button
											size="sm"
											class="h-8 w-full gap-1.5"
											disabled={campagneSaving}
											onclick={openCampagneCreate}
										>
											<Flag class="size-3.5" strokeWidth={1.8} />
											Créer la campagne
										</Button>
									{/if}
								</div>
							{/if}

							{#if selectedZoneGms.length}
								<div class="space-y-1.5 border-t border-line pt-2.5">
									<p
										class="text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase"
									>
										GMS en cours ({selectedZoneGms.length})
									</p>
									{#each selectedZoneGms as g (g.externalId)}
										<div
											class="flex items-center justify-between gap-2 rounded-xl bg-card2 px-2.5 py-1.5"
										>
											<span
												class="flex min-w-0 items-center gap-1.5 text-[12px] font-medium text-foreground"
											>
												<span class="shrink-0 text-[13px]">🏪</span>
												<span class="truncate">{g.label}</span>
											</span>
											{#if $editing}
												<button
													type="button"
													class="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-glass-3 hover:text-foreground"
													title="Modifier l'intitulé"
													onclick={() => openGmsEdit(g.externalId)}
												>
													<Pencil class="size-3.5" strokeWidth={1.7} />
												</button>
											{/if}
										</div>
									{/each}
								</div>
							{/if}
						</div>
					{/if}
				{/if}
			</div>
		</CardContent>
	</Card>
</div>

<!-- Ajout / modification d'une GMS (pin 🏪) -->
<Dialog bind:open={gmsDialogOpen}>
	<DialogContent class="rounded-xl border-line bg-card sm:max-w-sm">
		<DialogHeader>
			<DialogTitle>{gmsSelected ? 'Modifier la GMS' : 'Ajouter une GMS'}</DialogTitle>
			<DialogDescription>
				{#if gmsSelected}
					Modifie l'intitulé de cette grande surface en cours.
				{:else}
					Donne un intitulé à cette grande surface (GMS en cours).
				{/if}
			</DialogDescription>
		</DialogHeader>

		<div class="space-y-1.5">
			<Label for="gms-label">Intitulé</Label>
			<Input
				id="gms-label"
				bind:value={gmsLabel}
				placeholder="Ex. Super U – Tours Nord"
				class="border-input bg-base"
				onkeydown={(e) => {
					if (e.key === 'Enter') saveGms();
				}}
			/>
		</div>

		<DialogFooter class="gap-2">
			{#if gmsSelected}
				<Button variant="outline" class="text-rose-500" onclick={deleteGms}>
					<Trash2 class="size-4" strokeWidth={1.7} />
					Supprimer
				</Button>
			{/if}
			<Button variant="outline" onclick={() => (gmsDialogOpen = false)}>
				<X class="size-4" strokeWidth={1.7} />
				Annuler
			</Button>
			<Button onclick={saveGms} disabled={!gmsLabel.trim()}>
				<Check class="size-4" strokeWidth={1.7} />
				Enregistrer
			</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>

<!-- Création d'une campagne sur une zone existante -->
<Dialog bind:open={campagneDialogOpen}>
	<DialogContent class="rounded-xl border-line bg-card sm:max-w-sm">
		<DialogHeader>
			<DialogTitle class="flex items-center gap-2">
				<Flag class="size-4 text-brand" /> Créer la campagne
			</DialogTitle>
			<DialogDescription>
				Inventaire automatique des maisons de la zone et suivi de l’exploration par toute l’équipe.
			</DialogDescription>
		</DialogHeader>
		<div class="space-y-3">
			<div class="space-y-1.5">
				<Label for="campagne-nom">Nom de la campagne</Label>
				<Input id="campagne-nom" bind:value={campagneFormName} class="border-input bg-base" />
			</div>
			<div class="space-y-1.5">
				<Label for="campagne-consigne">Consigne (facultative)</Label>
				<Textarea
					id="campagne-consigne"
					bind:value={campagneFormConsigne}
					placeholder="Ex. Commencer par le centre-bourg."
				/>
			</div>
			{#if campagneError}
				<p class="rounded-xl bg-destructive/10 px-3 py-2.5 text-[12px] text-destructive">
					{campagneError}
				</p>
			{/if}
		</div>
		<DialogFooter class="gap-2">
			<Button
				variant="outline"
				disabled={campagneSaving}
				onclick={() => (campagneDialogOpen = false)}
			>
				Annuler
			</Button>
			<Button disabled={campagneSaving || !campagneFormName.trim()} onclick={submitCampagneForm}>
				{campagneSaving ? 'Inventaire en cours…' : 'Lancer la campagne'}
			</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>

<!-- Relance d'un territoire conquis depuis un an -->
<Dialog bind:open={reactivationOpen}>
	<DialogContent class="rounded-xl border-line bg-card sm:max-w-sm">
		<DialogHeader>
			<DialogTitle class="flex items-center gap-2">
				<RotateCcw class="size-4 text-amber-500" /> Remettre en actif
			</DialogTitle>
			<DialogDescription>
				Ce territoire est refaisable. En le remettant actif, les portes simplement « Porte sonnée »
				ou « Exploré » seront supprimées pour être re-sonnées au prochain passage.
			</DialogDescription>
		</DialogHeader>
		<p class="rounded-xl bg-card2 px-3 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
			Les portes déjà traitées, les questions posées, les RDV, les contacts et les ventes sont
			conservés.
		</p>
		{#if reactivationError}
			<p class="rounded-xl bg-destructive/10 px-3 py-2.5 text-[12px] text-destructive">
				{reactivationError}
			</p>
		{/if}
		<DialogFooter class="gap-2">
			<Button
				variant="outline"
				disabled={reactivationBusy}
				onclick={() => (reactivationOpen = false)}
			>
				Annuler
			</Button>
			<Button disabled={reactivationBusy} onclick={confirmerReactivation}>
				{reactivationBusy ? 'Réinitialisation…' : 'Remettre en actif'}
			</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>

<!-- Suppression d'une campagne -->
<Dialog bind:open={suppressionCampagneOpen}>
	<DialogContent class="rounded-xl border-line bg-card sm:max-w-sm">
		<DialogHeader>
			<DialogTitle>Supprimer le territoire ?</DialogTitle>
			<DialogDescription>
				La campagne, son suivi et le territoire seront supprimés pour toute l’équipe. Les portes
				réelles déjà posées sur le terrain restent intactes.
			</DialogDescription>
		</DialogHeader>
		<DialogFooter class="gap-2">
			<Button
				variant="outline"
				disabled={suppressionCampagneBusy}
				onclick={() => (suppressionCampagneOpen = false)}
			>
				Annuler
			</Button>
			<Button
				class="bg-rose-600 hover:bg-rose-500"
				disabled={suppressionCampagneBusy}
				onclick={confirmerSuppressionCampagne}
			>
				{suppressionCampagneBusy ? 'Suppression…' : 'Supprimer le territoire'}
			</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>

<!-- Création / édition d'une campagne : dessin du territoire, nom et couleur -->
<Dialog bind:open={zoneDialogOpen}>
	<DialogContent class="rounded-xl border-line bg-card sm:max-w-sm">
		<DialogHeader>
			<DialogTitle>{zoneFormId ? 'Modifier la campagne' : 'Nouvelle campagne'}</DialogTitle>
			<DialogDescription>
				{zoneFormId
					? 'Ce territoire et sa campagne sont partagés avec toute l’équipe.'
					: 'Dessine le territoire : une campagne de conquête est créée automatiquement et partagée avec toute l’équipe.'}
			</DialogDescription>
		</DialogHeader>

		<div class="space-y-3">
			<div class="space-y-1.5">
				<Label for="zone-name">Nom de la campagne</Label>
				<Input
					id="zone-name"
					bind:value={zoneFormName}
					maxlength={80}
					placeholder="Ex. Tours Nord · Saint-Cyr"
					class="border-input bg-base"
				/>
			</div>

			<div class="space-y-1.5">
				<Label>Couleur</Label>
				<div class="flex flex-wrap gap-2">
					{#each ZONE_PALETTE as c (c)}
						<button
							type="button"
							class="grid size-7 place-items-center rounded-full border-2 transition-transform hover:scale-110"
							class:border-white={zoneFormColor === c}
							class:border-transparent={zoneFormColor !== c}
							style={`background:${c}`}
							title={c}
							onclick={() => (zoneFormColor = c)}
						>
							{#if zoneFormColor === c}
								<Check class="size-3.5 text-white" strokeWidth={3} />
							{/if}
						</button>
					{/each}
				</div>
			</div>
			{#if !zoneFormId}
				<div class="rounded-xl bg-brand/10 px-3 py-2.5 text-[11.5px] leading-snug text-brand">
					<span class="font-semibold">Campagne de conquête automatique.</span> L’inventaire des maisons
					de ce territoire est calculé dès la création, puis la campagne apparaît sur la carte pour toute
					l’équipe.
				</div>
			{/if}
		</div>

		<DialogFooter class="gap-2">
			<Button variant="outline" onclick={cancelZoneForm}>
				<X class="size-4" strokeWidth={1.7} />
				Annuler
			</Button>
			<Button onclick={submitZoneForm} disabled={!zoneFormName.trim()}>
				<Check class="size-4" strokeWidth={1.7} />
				{zoneFormId ? 'Enregistrer' : 'Créer la campagne'}
			</Button>
		</DialogFooter>
	</DialogContent>
</Dialog>

<style>
	/* Contrôles mapbox assortis au thème sombre Hunter */
	:global(.mapboxgl-ctrl-group) {
		background: #17171a !important;
		border: 1px solid #27272c !important;
		border-radius: 8px;
		box-shadow: none !important;
		overflow: hidden;
	}
	:global(.mapboxgl-ctrl-group button) {
		background-color: #17171a !important;
		border-bottom: 1px solid #27272c !important;
	}
	:global(.mapboxgl-ctrl-group button:hover) {
		background-color: #1e1e23 !important;
	}
	:global(.mapboxgl-ctrl-group button span) {
		background-color: transparent !important;
	}
	:global(.mapboxgl-ctrl-group .mapboxgl-ctrl-icon) {
		filter: invert(0.85);
	}
	:global(.mapboxgl-ctrl-logo),
	:global(.mapboxgl-ctrl-attrib) {
		display: none !important;
	}
	:global(.mapboxgl-canvas) {
		outline: none;
	}
	/* Mode capture : plus aucun contrôle Mapbox à l'écran (dessin, zoom…),
	     la carte et les titres de zones restent seuls. */
	:global(.capture-mode .mapboxgl-ctrl-top-left),
	:global(.capture-mode .mapboxgl-ctrl-top-right),
	:global(.capture-mode .mapboxgl-ctrl-bottom-left),
	:global(.capture-mode .mapboxgl-ctrl-bottom-right) {
		display: none !important;
	}
	/* Tag d'une zone : photo + nom du commercial (ou « X J » pour une zone
	   rouge), avec un contour épais de la couleur de la zone. */
	:global(.zone-tag-anchor) {
		display: flex;
		align-items: center;
		justify-content: center;
		pointer-events: none;
	}
	:global(.zone-tag) {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 3px 11px 3px 4px;
		background: rgba(9, 9, 11, 0.9);
		border: 3px solid var(--zone-tag-color, #ffffff);
		border-radius: 11px;
		/* Liseré clair extérieur : le tag se détache aussi du fond de carte
		   sombre (thème par défaut), en plus de son contour coloré. */
		box-shadow:
			0 0 0 1.5px rgba(255, 255, 255, 0.9),
			0 2px 9px rgba(0, 0, 0, 0.55);
		color: #ffffff;
		font-size: 13px;
		font-weight: 800;
		line-height: 1.15;
		letter-spacing: 0.01em;
		white-space: nowrap;
		pointer-events: none;
		user-select: none;
		transform: scale(var(--zone-tag-scale, 1));
		transform-origin: center;
	}
	:global(.zone-tag__campagne) {
		display: inline-block;
		width: fit-content;
		margin-top: 1px;
		padding: 1px 6px;
		border-radius: 999px;
		background: var(--zone-tag-color, #2563eb);
		color: #ffffff;
		font-size: 10px;
		font-weight: 800;
		letter-spacing: 0.02em;
		line-height: 1.25;
	}
	:global(.zone-tag__row) {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	:global(.zone-tag__photo) {
		display: block;
		width: 23px;
		height: 23px;
		flex-shrink: 0;
		border: 1.5px solid rgba(255, 255, 255, 0.92);
		border-radius: 50%;
		object-fit: cover;
	}
	:global(.zone-tag__photo--fallback) {
		display: grid;
		place-items: center;
		background: rgba(255, 255, 255, 0.2);
		font-size: 10px;
		font-weight: 800;
	}
	:global(.zone-tag__name) {
		padding-right: 3px;
		text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
	}
	:global(.zone-tag--days) {
		padding: 3px 12px;
		border-radius: 999px;
	}
	:global(.zone-tag__days) {
		font-size: 14px;
		font-weight: 800;
		letter-spacing: 0.03em;
		text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
	}
	/* Pin GMS 🏪 : écusson hexagonal bombé façon badge de la carte mobile */
	:global(.gms-pin) {
		position: relative;
		isolation: isolate;
		display: grid;
		place-items: center;
		width: 38px;
		height: 38px;
		padding: 0;
		border: none;
		border-radius: 0;
		background: linear-gradient(135deg, #fcc163 0%, #f59e0b 52%, #bf7c09 100%);
		clip-path: polygon(50% 0%, 92.5% 24.5%, 92.5% 65.5%, 50% 98.5%, 7.5% 65.5%, 7.5% 24.5%);
		filter: drop-shadow(0 3px 5px rgba(0, 0, 0, 0.38));
		box-shadow: none;
		cursor: pointer;
		transform: rotate(-4.3deg) translateY(-1px);
		transition:
			transform 0.15s ease,
			filter 0.15s ease;
		font-size: 15px;
		line-height: 1;
		text-shadow: none;
	}
	:global(.gms-pin::before) {
		content: '';
		position: absolute;
		left: 50%;
		top: 47%;
		width: 21px;
		height: 21px;
		transform: translate(-50%, -50%);
		border-radius: 50%;
		background: radial-gradient(circle at 35% 32%, #ffffff 0%, #ffffff 55%, #f2f4f8 100%);
		box-shadow:
			inset 0 -2px 4px rgba(15, 23, 42, 0.12),
			0 1px 2px rgba(15, 23, 42, 0.18);
		z-index: -1;
	}
	:global(.gms-pin::after) {
		content: none;
		display: none;
	}
	:global(.gms-pin:hover) {
		transform: rotate(-4.3deg) translateY(-2px) scale(1.12);
		filter: drop-shadow(0 4px 7px rgba(0, 0, 0, 0.42));
	}
</style>
