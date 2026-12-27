<script lang="ts">
	import { onMount } from 'svelte';
	import { env } from '$env/dynamic/public';
	import type { Map as MapboxMap, GeoJSONSource } from 'mapbox-gl';
	import { useQuery } from 'convex-svelte';
	import { api } from '../../../convex/_generated/api.js';
	import { authState } from '$lib/auth-state.svelte';
	import 'mapbox-gl/dist/mapbox-gl.css';

	let { campagne }: { campagne: any } = $props();

	let container: HTMLDivElement | undefined = $state();
	let map = $state<MapboxMap | null>(null);
	let mapboxgl: any = null;
	let noToken = $state(false);

	const maisons = useQuery(api.campagnes.maisons, () =>
		authState.isAuthenticated && campagne?.id ? { campaignId: String(campagne.id) } : 'skip'
	);

	function melange(a: string, b: string, t: number): string {
		const ca = a.replace('#', '');
		const cb = b.replace('#', '');
		const mix = (i: number) => {
			const va = parseInt(ca.slice(i, i + 2), 16);
			const vb = parseInt(cb.slice(i, i + 2), 16);
			return Math.round(va + (vb - va) * Math.max(0, Math.min(1, t)))
				.toString(16)
				.padStart(2, '0');
		};
		return `#${mix(0)}${mix(2)}${mix(4)}`;
	}

	const couleur = $derived.by(() => {
		if (campagne?.status === 'conquered') return '#16A34A';
		if (campagne?.status === 'a_refaire') return '#D97706';
		const pct = Math.max(0, Math.min(100, Number(campagne?.percent ?? 0)));
		return melange('#93C5FD', '#1D4ED8', pct / 100);
	});

	function featuresMaisons(): any {
		return {
			type: 'FeatureCollection',
			features: (maisons.data ?? []).map((h: any) => ({
				type: 'Feature',
				properties: { rung: h.rung ? 1 : 0, badge: h.rung ? h.outcome || 'porte_sonnee' : 'none' },
				geometry: { type: 'Point', coordinates: [Number(h.longitude), Number(h.latitude)] }
			}))
		};
	}

	function updateMap() {
		if (!map) return;
		if (campagne?.geometry) {
			const src = map.getSource('conquete-zone') as GeoJSONSource | undefined;
			src?.setData({
				type: 'FeatureCollection',
				features: [{ type: 'Feature', properties: {}, geometry: campagne.geometry }]
			} as any);
			if (map.getLayer('conquete-fill')) {
				map.setPaintProperty('conquete-fill', 'fill-color', couleur);
				map.setPaintProperty('conquete-fill', 'fill-opacity', 0.16);
			}
			if (map.getLayer('conquete-outline')) {
				map.setPaintProperty('conquete-outline', 'line-color', '#3A9BB8');
				map.setPaintProperty('conquete-outline', 'line-width', 2);
			}
			if (mapboxgl && campagne.geometry?.coordinates) {
				const bounds = new mapboxgl.LngLatBounds();
				const walk = (coords: any) => {
					if (typeof coords?.[0] === 'number' && typeof coords?.[1] === 'number') {
						bounds.extend([coords[0], coords[1]]);
					} else if (Array.isArray(coords)) {
						for (const c of coords) walk(c);
					}
				};
				walk(campagne.geometry.coordinates);
				for (const h of maisons.data ?? [])
					bounds.extend([Number(h.longitude), Number(h.latitude)]);
				try {
					map.fitBounds(bounds, { padding: 16, duration: 0, maxZoom: 14.5, pitch: 0, bearing: 0 });
				} catch {
					// cadrage ignoré tant que la carte n'est pas prête
				}
			}
		}
		const maisonsSrc = map.getSource('conquete-maisons') as GeoJSONSource | undefined;
		maisonsSrc?.setData(featuresMaisons() as any);
	}

	const STATUTS_BADGE: Record<string, { base: string; ink: string }> = {
		none: { base: '#9CA3AF', ink: '#4B5563' },
		refus: { base: '#E05252', ink: '#B91C1C' },
		question_posee: { base: '#7C5CF6', ink: '#6D28D9' },
		question: { base: '#7C5CF6', ink: '#6D28D9' },
		refus_question: { base: '#7C5CF6', ink: '#6D28D9' },
		non_present: { base: '#8A8A8A', ink: '#4B5563' },
		porte_sonnee: { base: '#5CBFCC', ink: '#0E7490' },
		explore: { base: '#1E40AF', ink: '#1D4ED8' },
		etude: { base: '#C3D8FB', ink: '#1E40AF' },
		deballe: { base: '#8FB8F9', ink: '#2563EB' },
		rdv: { base: '#22C55E', ink: '#15803D' },
		contact: { base: '#2F6BDB', ink: '#1E40AF' },
		vente: { base: '#1E4FAF', ink: '#1E3A8A' },
		vente_echouee: { base: '#F0A0A0', ink: '#BE5A5A' }
	};

	function couleurVersRgb(hex: string): [number, number, number] {
		const h = hex.replace('#', '');
		const n = parseInt(h, 16);
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	}
	function melangeHex(a: string, b: string, t: number): string {
		const [ar, ag, ab] = couleurVersRgb(a);
		const [br, bg, bb] = couleurVersRgb(b);
		const c = (v: number) => Math.round(v).toString(16).padStart(2, '0');
		return `#${c(ar + (br - ar) * t)}${c(ag + (bg - ag) * t)}${c(ab + (bb - ab) * t)}`;
	}
	function luminanceHex(hex: string): number {
		const [r, g, b] = couleurVersRgb(hex).map((v) => {
			const c = v / 255;
			return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	}

	function creerImageBadgeMaison(statut: string): ImageData | null {
		const cfg = STATUTS_BADGE[statut] ?? STATUTS_BADGE.none;
		const size = 56;
		const canvas = document.createElement('canvas');
		canvas.width = size;
		canvas.height = size;
		const ctx = canvas.getContext('2d');
		if (!ctx) return null;
		const base = cfg.base;
		const corps = luminanceHex(base) > 0.7 ? melangeHex(base, '#000000', 0.14) : base;
		const top = melangeHex(corps, '#FFFFFF', 0.36);
		const edgeTop = melangeHex(corps, '#000000', 0.06);
		const edgeBottom = melangeHex(corps, '#000000', 0.22);
		const s = size;
		ctx.save();
		ctx.translate(s / 2, s / 2);
		ctx.rotate(-0.075);
		ctx.translate(-s / 2, -s / 2);
		const raw = [
			[0.5, 0.015],
			[0.925, 0.245],
			[0.925, 0.655],
			[0.5, 0.985],
			[0.075, 0.655],
			[0.075, 0.245]
		];
		const pts = raw.map(([x, y]) => ({
			x: s / 2 + (s / 2 + (x - 0.5) * s - s / 2) * 0.94,
			y: s / 2 + (y - 0.5) * s * 0.94
		}));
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
		const bodyGrad = ctx.createLinearGradient(0, 0, s, s);
		bodyGrad.addColorStop(0, top);
		bodyGrad.addColorStop(1, corps);
		ctx.fillStyle = bodyGrad;
		ctx.fill(path);
		const edgeGrad = ctx.createLinearGradient(0, 0, 0, s);
		edgeGrad.addColorStop(0, edgeTop);
		edgeGrad.addColorStop(1, edgeBottom);
		ctx.strokeStyle = edgeGrad;
		ctx.lineWidth = s * 0.032;
		ctx.lineJoin = 'round';
		ctx.stroke(path);
		ctx.save();
		ctx.clip(path);
		const shine = ctx.createLinearGradient(0, 0, 0, s * 0.58);
		shine.addColorStop(0, 'rgba(255,255,255,0.38)');
		shine.addColorStop(1, 'rgba(255,255,255,0)');
		ctx.fillStyle = shine;
		ctx.fillRect(0, 0, s, s * 0.58);
		const shade = ctx.createLinearGradient(0, s * 0.55, 0, s);
		shade.addColorStop(0, `${edgeBottom}00`);
		shade.addColorStop(1, `${edgeBottom}57`);
		ctx.fillStyle = shade;
		ctx.fillRect(0, s * 0.55, s, s * 0.45);
		ctx.restore();
		// Médaillon blanc en relief.
		const mx = s / 2;
		const my = s / 2 - s * 0.01;
		const mr = s * 0.205;
		ctx.beginPath();
		ctx.arc(mx, my, mr, 0, Math.PI * 2);
		ctx.fillStyle = '#FFFFFF';
		ctx.fill();
		ctx.lineWidth = s * 0.011;
		ctx.strokeStyle = 'rgba(154,168,188,0.85)';
		ctx.stroke();
		// Icône maison colorée dans le médaillon (comme le pin mobile).
		ctx.save();
		ctx.translate(mx, my);
		const e = (s * 0.28) / 24;
		ctx.scale(e, e);
		ctx.fillStyle = cfg.ink;
		ctx.beginPath();
		ctx.moveTo(0, -8.5);
		ctx.lineTo(9, -1.2);
		ctx.lineTo(6.2, -1.2);
		ctx.lineTo(6.2, 7.4);
		ctx.lineTo(1.8, 7.4);
		ctx.lineTo(1.8, 2.6);
		ctx.lineTo(-1.8, 2.6);
		ctx.lineTo(-1.8, 7.4);
		ctx.lineTo(-6.2, 7.4);
		ctx.lineTo(-6.2, -1.2);
		ctx.lineTo(-9, -1.2);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
		ctx.restore();
		return ctx.getImageData(0, 0, size, size);
	}

	$effect(() => {
		void campagne?.geometry;
		void couleur;
		void maisons.data;
		if (map) updateMap();
	});

	onMount(() => {
		let disposed = false;
		let cleanup: (() => void) | null = null;

		(async () => {
			const token = env.PUBLIC_MAPBOX_TOKEN;
			if (!token) {
				noToken = true;
				return;
			}
			const { default: mapboxglModule } = await import('mapbox-gl');
			if (disposed || !container) return;
			mapboxgl = mapboxglModule;
			mapboxgl.accessToken = token;
			const m = new mapboxglModule.Map({
				container,
				style: 'mapbox://styles/mapbox/streets-v12',
				center: [0.6886, 47.3941],
				zoom: 8,
				pitch: 0,
				bearing: 0,
				attributionControl: false,
				interactive: false
			});
			map = m;

			m.on('load', () => {
				if (disposed) return;
				try {
					for (const statut of Object.keys(STATUTS_BADGE)) {
						const img = creerImageBadgeMaison(statut);
						if (img) m.addImage(`maison-badge-${statut}`, img);
					}
					m.addSource('conquete-zone', {
						type: 'geojson',
						data: { type: 'FeatureCollection', features: [] }
					});
					m.addLayer({
						id: 'conquete-fill',
						type: 'fill',
						source: 'conquete-zone',
						paint: { 'fill-color': couleur, 'fill-opacity': 0.16 }
					});
					m.addLayer({
						id: 'conquete-outline',
						type: 'line',
						source: 'conquete-zone',
						paint: { 'line-color': '#3A9BB8', 'line-width': 2, 'line-opacity': 0.95 }
					});
					m.addSource('conquete-maisons', {
						type: 'geojson',
						data: { type: 'FeatureCollection', features: [] }
					});
					m.addLayer({
						id: 'conquete-maisons-badges',
						type: 'symbol',
						source: 'conquete-maisons',
						layout: {
							'icon-image': ['concat', 'maison-badge-', ['coalesce', ['get', 'badge'], 'none']],
							'icon-size': 0.46,
							'icon-allow-overlap': true,
							'icon-ignore-placement': true
						}
					});
				} catch (err) {
					console.error('mini conquete map layers failed', err);
				}
				updateMap();
			});

			const ro = new ResizeObserver(() => m.resize());
			ro.observe(container);
			cleanup = () => {
				ro.disconnect();
				m.remove();
			};
		})();

		return () => {
			disposed = true;
			cleanup?.();
			map = null;
		};
	});
</script>

<div class="relative h-[142px] w-full overflow-hidden rounded-t-[17px] bg-card2">
	{#if noToken}
		<div
			class="absolute inset-0 grid place-items-center p-3 text-center text-[11px] text-muted-foreground"
		>
			Carte Mapbox indisponible.
		</div>
	{/if}
	<!-- Wrapper absolu : Mapbox force `position: relative` sur son conteneur. -->
	<div class="absolute inset-0">
		<div class="h-full w-full" bind:this={container}></div>
	</div>
</div>

<style>
	:global(.mapboxgl-ctrl-logo),
	:global(.mapboxgl-ctrl-attrib) {
		display: none !important;
	}
</style>
