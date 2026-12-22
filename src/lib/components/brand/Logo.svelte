<script lang="ts">
	import BrandMark from './BrandMark.svelte';

	/**
	 * Verrou de marque Hunter : sceau + wordmark « Hunter. » + signature.
	 * `tone="dark"` force le point bleu doux pour les surfaces toujours sombres
	 * (barre latérale, panneau de connexion) quel que soit le thème actif.
	 */
	let {
		size = 36,
		class: className = '',
		wordmarkClass = '',
		tone = 'auto',
		descriptor = 'Le QG du terrain',
		showDescriptor = true,
		label = 'Hunter, le QG du terrain'
	}: {
		size?: number;
		class?: string;
		wordmarkClass?: string;
		tone?: 'auto' | 'dark';
		descriptor?: string;
		showDescriptor?: boolean;
		label?: string;
	} = $props();

	const dot = $derived(tone === 'dark' ? '#8AB4F8' : 'var(--brand)');
</script>

<span class={['inline-flex items-center gap-2.5', className].join(' ')} aria-label={label}>
	<BrandMark {size} label="" />
	<span class="flex min-w-0 flex-col">
		<span
			class={['font-display leading-[0.9] font-bold tracking-[-0.05em]', wordmarkClass].join(' ')}
			style={`font-size:${Math.round(size * 0.64)}px`}
			aria-hidden="true"
		>
			Hunter<span style={`color:${dot}`}>.</span>
		</span>
		{#if showDescriptor}
			<span
				class="mt-1.5 text-[8px] leading-none font-bold tracking-[0.24em] uppercase opacity-55"
				aria-hidden="true">{descriptor}</span
			>
		{/if}
	</span>
</span>
