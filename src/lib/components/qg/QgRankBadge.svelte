<script module lang="ts">
	let seq = 0;
</script>

<script lang="ts">
	type Tone =
		| 'gold'
		| 'silver'
		| 'bronze'
		| 'blue'
		| 'violet'
		| 'green'
		| 'teal'
		| 'slate'
		| 'royal'
		| 'indigo'
		| 'purple'
		| 'platinum';
	let {
		label = '1',
		tone = 'blue',
		size = 64,
		photo = null,
		color = null,
		disabled = false
	}: {
		label?: string;
		tone?: Tone;
		size?: number;
		photo?: string | null;
		color?: string | null;
		disabled?: boolean;
	} = $props();

	const uid = `qg-pin-${++seq}`;

	// Mêmes teintes de base que les pins de la carte mobile.
	const BASES: Record<Tone, string> = {
		gold: '#F5C84B',
		silver: '#9CA9B8',
		bronze: '#B87333',
		blue: '#2563EB',
		violet: '#7C3AED',
		green: '#16A34A',
		teal: '#0D9488',
		slate: '#78909C',
		royal: '#2563EB',
		indigo: '#4338CA',
		purple: '#A21CAF',
		platinum: '#9CA9B8'
	};

	function hexToRgb(hex: string): [number, number, number] {
		const h = hex.replace('#', '').trim();
		const full =
			h.length === 3
				? h
						.split('')
						.map((c) => c + c)
						.join('')
				: h;
		const n = Number.parseInt(full, 16);
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	}
	function rgbToHex(r: number, g: number, b: number): string {
		const c = (v: number) =>
			Math.max(0, Math.min(255, Math.round(v)))
				.toString(16)
				.padStart(2, '0');
		return `#${c(r)}${c(g)}${c(b)}`;
	}
	function mix(a: string, b: string, t: number): string {
		const [ar, ag, ab] = hexToRgb(a);
		const [br, bg, bb] = hexToRgb(b);
		return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
	}
	function luminance(hex: string): number {
		const [r, g, b] = hexToRgb(hex).map((v) => {
			const c = v / 255;
			return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	}
	function hslInk(base: string): string {
		let [r, g, b] = hexToRgb(base).map((v) => v / 255);
		const max = Math.max(r, g, b),
			min = Math.min(r, g, b);
		let h = 0,
			s = 0;
		const l = (max + min) / 2;
		if (max !== min) {
			const d = max - min;
			s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
			if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
			else if (max === g) h = (b - r) / d + 2;
			else h = (r - g) / d + 4;
			h /= 6;
		}
		s = Math.min(1, s + 0.05);
		const ll = 0.27;
		const q = ll < 0.5 ? ll * (1 + s) : ll + s - ll * s;
		const p = 2 * ll - q;
		const hue = (t: number) => {
			if (t < 0) t += 1;
			if (t > 1) t -= 1;
			if (t < 1 / 6) return p + (q - p) * 6 * t;
			if (t < 1 / 2) return q;
			if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
			return p;
		};
		return rgbToHex(hue(h + 1 / 3) * 255, hue(h) * 255, hue(h - 1 / 3) * 255);
	}

	const base = $derived(disabled ? '#A7AEB8' : (color ?? BASES[tone] ?? BASES.blue));
	const palette = $derived.by(() => {
		const corps = luminance(base) > 0.7 ? mix(base, '#000000', 0.14) : base;
		return {
			top: mix(corps, '#FFFFFF', 0.36),
			bottom: corps,
			edgeTop: mix(corps, '#000000', 0.06),
			edgeBottom: mix(corps, '#000000', 0.22)
		};
	});
	const ink = $derived(disabled ? '#6B7280' : hslInk(base));
	const emoji = $derived(/\p{Extended_Pictographic}/u.test(label));

	// Même écusson hexagonal arrondi que le peintre Flutter mobile.
	const path = $derived.by(() => {
		const raw = [
			[50, 1.5],
			[92.5, 24.5],
			[92.5, 65.5],
			[50, 98.5],
			[7.5, 65.5],
			[7.5, 24.5]
		];
		const pts = raw.map(([x, y]) => [50 + (x - 50) * 0.94, 50 + (y - 50) * 0.94]);
		const radius = 11.5;
		let d = '';
		for (let i = 0; i < pts.length; i++) {
			const prev = pts[(i - 1 + pts.length) % pts.length];
			const cur = pts[i];
			const next = pts[(i + 1) % pts.length];
			const distPrev = Math.hypot(prev[0] - cur[0], prev[1] - cur[1]);
			const distNext = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
			const rp = Math.min(radius, distPrev / 2);
			const rn = Math.min(radius, distNext / 2);
			const sp = [
				cur[0] + ((prev[0] - cur[0]) / distPrev) * rp,
				cur[1] + ((prev[1] - cur[1]) / distPrev) * rp
			];
			const en = [
				cur[0] + ((next[0] - cur[0]) / distNext) * rn,
				cur[1] + ((next[1] - cur[1]) / distNext) * rn
			];
			d += `${i === 0 ? 'M' : 'L'}${sp[0].toFixed(2)} ${sp[1].toFixed(2)} `;
			d += `Q${cur[0].toFixed(2)} ${cur[1].toFixed(2)} ${en[0].toFixed(2)} ${en[1].toFixed(2)} `;
		}
		return `${d}Z`;
	});
</script>

<!-- Pin exact de la carte mobile : écusson hexagonal bombé incliné, contour
     dégradé, reflets, médaillon blanc en relief et libellé coloré. -->
<svg
	width={size}
	height={size}
	viewBox="0 0 100 100"
	aria-hidden="true"
	style={`display:block;flex-shrink:0;overflow:visible;${disabled ? 'filter:grayscale(1);opacity:.72;' : ''}`}
>
	<defs>
		<linearGradient id={`body-${uid}`} x1="0" y1="0" x2="1" y2="1">
			<stop offset="0" stop-color={palette.top} />
			<stop offset="1" stop-color={palette.bottom} />
		</linearGradient>
		<linearGradient id={`edge-${uid}`} x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color={palette.edgeTop} />
			<stop offset="1" stop-color={palette.edgeBottom} />
		</linearGradient>
		<linearGradient id={`shine-${uid}`} x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#FFFFFF" stop-opacity="0.38" />
			<stop offset="1" stop-color="#FFFFFF" stop-opacity="0" />
		</linearGradient>
		<linearGradient id={`shade-${uid}`} x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color={palette.edgeBottom} stop-opacity="0" />
			<stop offset="1" stop-color={palette.edgeBottom} stop-opacity="0.34" />
		</linearGradient>
		<radialGradient id={`medal-${uid}`} cx="0.35" cy="0.32" r="0.95">
			<stop offset="0" stop-color="#FFFFFF" />
			<stop offset="0.55" stop-color="#FFFFFF" />
			<stop offset="1" stop-color="#F2F4F8" />
		</radialGradient>
		<clipPath id={`clip-${uid}`}>
			<path d={path} />
		</clipPath>
		<filter id={`blur-${uid}`} x="-50%" y="-50%" width="200%" height="200%">
			<feGaussianBlur stdDeviation="2.2" />
		</filter>
	</defs>
	<g transform="rotate(-4.297 50 50)">
		<path
			d={path}
			fill={`url(#body-${uid})`}
			stroke={`url(#edge-${uid})`}
			stroke-width="3.2"
			stroke-linejoin="round"
		/>
		<g clip-path={`url(#clip-${uid})`}>
			<rect x="0" y="0" width="100" height="58" fill={`url(#shine-${uid})`} />
			<rect x="0" y="55" width="100" height="45" fill={`url(#shade-${uid})`} />
		</g>
		<circle cx="50" cy="50.4" r="21.3" fill="#111A2C" opacity="0.45" filter={`url(#blur-${uid})`} />
		<circle cx="50" cy="49" r="20.5" fill={`url(#medal-${uid})`} />
		<circle
			cx="50"
			cy="49"
			r="20"
			fill="none"
			stroke="#9AA8BC"
			stroke-opacity="0.85"
			stroke-width="1.1"
		/>
		{#if photo}
			<clipPath id={`photo-${uid}`}>
				<circle cx="50" cy="49" r="19" />
			</clipPath>
			<image
				href={photo}
				x="31"
				y="30"
				width="38"
				height="38"
				preserveAspectRatio="xMidYMid slice"
				clip-path={`url(#photo-${uid})`}
			/>
		{:else}
			<text
				x="50"
				y={emoji ? 56.5 : 56.5}
				text-anchor="middle"
				font-family={emoji
					? '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
					: 'Inter, system-ui, sans-serif'}
				font-weight="900"
				font-size={emoji ? 21 : 23}
				fill={ink}
				style="letter-spacing:-0.2px;">{label}</text
			>
		{/if}
	</g>
</svg>
