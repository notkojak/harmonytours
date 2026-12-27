<script lang="ts">
	import type { Component } from 'svelte';
	import {
		BarChart3,
		Calculator,
		CalendarDays,
		Compass,
		Contact,
		LayoutDashboard,
		Library,
		Map,
		Receipt,
		ShieldCheck,
		Sprout,
		Trophy,
		Users
	} from '@lucide/svelte';

	/**
	 * Glyphe de page : la même icône au trait que dans la barre latérale,
	 * posée dans une petite pastille de marque. Remplace les émojis de titres.
	 */
	let { href, class: className = '' }: { href: string; class?: string } = $props();

	const icons: Record<string, Component> = {
		'/': LayoutDashboard,
		'/agenda': CalendarDays,
		'/zones': Map,
		'/bilan': BarChart3,
		'/clients': Users,
		'/ventes': Receipt,
		'/contacts': Contact,
		'/chiffrage': Calculator,
		'/progression': Sprout,
		'/rpg': Trophy,
		'/qg': Trophy,
		'/books': Library,
		'/administration': ShieldCheck,
		'/direction': Compass
	};

	const Icone = $derived(icons[href] ?? LayoutDashboard);
</script>

<span
	class={[
		'grid size-6 shrink-0 place-items-center rounded-[8px] bg-brand/15 text-brand',
		className
	].join(' ')}
	aria-hidden="true"
>
	<Icone class="size-[14px]" strokeWidth={1.9} />
</span>
