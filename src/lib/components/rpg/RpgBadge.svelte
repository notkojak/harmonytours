<script lang="ts">
	let {
		emoji,
		color = '#8AB4F8',
		size = 64,
		earned = true,
		label = ''
	}: { emoji: string; color?: string; size?: number; earned?: boolean; label?: string } = $props();

	function hexToRgb(hex: string): [number, number, number] {
		const h = hex.replace('#', '');
		const full =
			h.length === 3
				? h
						.split('')
						.map((c) => c + c)
						.join('')
				: h;
		return [
			parseInt(full.slice(0, 2), 16),
			parseInt(full.slice(2, 4), 16),
			parseInt(full.slice(4, 6), 16)
		];
	}
	function mix(hex: string, target: [number, number, number], amount: number): string {
		const [r, g, b] = hexToRgb(hex);
		const rr = Math.round(r + (target[0] - r) * amount);
		const gg = Math.round(g + (target[1] - g) * amount);
		const bb = Math.round(b + (target[2] - b) * amount);
		return `rgb(${rr}, ${gg}, ${bb})`;
	}
	const base = $derived(earned ? color : '#6B7280');
	const top = $derived(mix(base, [255, 255, 255], earned ? 0.36 : 0.22));
	const edgeTop = $derived(mix(base, [0, 0, 0], 0.06));
	const edgeBottom = $derived(mix(base, [0, 0, 0], earned ? 0.22 : 0.14));
	const id = $derived.by(() => {
		let seed = 0;
		for (const ch of emoji + base + String(earned)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
		return `rpg-badge-${seed.toString(36)}`;
	});
</script>

<span
	class="inline-grid shrink-0 place-items-center"
	style={`width:${size}px;height:${size}px`}
	role="img"
	aria-label={label || emoji}
	title={label || undefined}
>
	<svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
		<defs>
			<linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color={top} />
				<stop offset="1" stop-color={base} />
			</linearGradient>
			<linearGradient id={`${id}-edge`} x1="0" y1="0" x2="0" y2="1">
				<stop offset="0" stop-color={edgeTop} />
				<stop offset="1" stop-color={edgeBottom} />
			</linearGradient>
			<radialGradient id={`${id}-medal`} cx="35%" cy="32%" r="85%">
				<stop offset="0" stop-color="#FAFAFA" />
				<stop offset="0.58" stop-color="#FAFAFA" />
				<stop offset="1" stop-color="#E5E5E5" />
			</radialGradient>
		</defs>
		<g transform="rotate(-4 50 50)">
			<path
				d="M50 4 L90 26 L90 64 L50 96 L10 64 L10 26 Z"
				fill={`url(#${id}-body)`}
				stroke={`url(#${id}-edge)`}
				stroke-width="3.2"
				stroke-linejoin="round"
			/>
			<path
				d="M50 8 L86 28 L86 44 Q50 26 14 44 L14 28 Z"
				fill="#FFFFFF"
				opacity={earned ? 0.26 : 0.14}
			/>
			<path
				d="M50 92 L86 62 L86 64 L50 96 L14 64 L14 62 Z"
				fill="#000000"
				opacity={earned ? 0.16 : 0.08}
			/>
			<circle cx="50" cy="49" r="21.5" fill="#111111" opacity="0.2" />
			<circle
				cx="50"
				cy="48"
				r="20.5"
				fill={`url(#${id}-medal)`}
				stroke="#D4D4D4"
				stroke-width="1.1"
			/>
			<path
				d="M34 43 A17 17 0 0 1 48 31"
				fill="none"
				stroke="#FFFFFF"
				stroke-width="2"
				stroke-linecap="round"
				opacity="0.9"
			/>
			<text
				x="50"
				y="50"
				text-anchor="middle"
				dominant-baseline="central"
				font-size="21"
				opacity={earned ? 1 : 0.5}>{emoji}</text
			>
			{#if !earned}
				<circle cx="50" cy="48" r="20.3" fill="#FFFFFF" opacity="0.38" />
				<circle
					cx="79"
					cy="79"
					r="14"
					fill="var(--rpg-surface, #25252c)"
					stroke="var(--rpg-line, #3a3a45)"
					stroke-width="1.6"
				/>
				<text x="79" y="80" text-anchor="middle" dominant-baseline="central" font-size="13">🔒</text
				>
			{/if}
		</g>
	</svg>
</span>
