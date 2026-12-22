<script lang="ts">
	/**
	 * Le Seuil — le sceau Hunter, en version flat : une porte ouverte sur un
	 * soleil levant. Tuile bleu doux unie, glyphe nuit. Le même dessin sert
	 * d'icône d'application (static/favicon.svg) et de signature dans l'interface.
	 */
	let {
		size = 40,
		class: className = '',
		label = 'Hunter'
	}: { size?: number; class?: string; label?: string } = $props();
</script>

<svg
	viewBox="0 0 64 64"
	width={size}
	height={size}
	class={['shrink-0', className].join(' ')}
	role="img"
	aria-label={label}
>
	<rect x="2" y="2" width="60" height="60" rx="17" fill="#8AB4F8" />
	<path
		d="M19 47 V33 A13 13 0 0 1 45 33 V47"
		fill="none"
		stroke="#0D0D0F"
		stroke-width="4.8"
		stroke-linecap="round"
	/>
	<circle cx="32" cy="36" r="6.4" fill="#0D0D0F" />
	<path d="M24.5 46.5 H39.5" stroke="#0D0D0F" stroke-width="2.8" stroke-linecap="round" />
</svg>
