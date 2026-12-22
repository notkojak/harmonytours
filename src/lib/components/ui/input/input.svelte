<script lang="ts">
	import { cn, type WithElementRef } from '$lib/utils.js';
	import type { HTMLInputAttributes, HTMLInputTypeAttribute } from 'svelte/elements';

	type InputType = Exclude<HTMLInputTypeAttribute, 'file'>;

	type Props = WithElementRef<
		Omit<HTMLInputAttributes, 'type'> &
			({ type: 'file'; files?: FileList } | { type?: InputType; files?: undefined })
	>;

	let {
		ref = $bindable(null),
		value = $bindable(),
		type,
		files = $bindable(),
		class: className,
		'data-slot': dataSlot = 'input',
		...restProps
	}: Props = $props();

	// Champ flat : coins arrondis, fond tonal sans bordure.
	const field =
		'h-11 w-full min-w-0 rounded-md bg-card2 px-3.5 text-[13px] text-foreground caret-foreground transition-colors outline-none placeholder:text-ink-mute disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 file:mr-3 file:inline-flex file:h-9 file:cursor-pointer file:items-center file:rounded-full file:border-0 file:bg-primary file:px-4 file:text-[11.5px] file:font-bold file:tracking-[0.06em] file:uppercase file:text-primary-foreground';
</script>

{#if type === 'file'}
	<input
		bind:this={ref}
		data-slot={dataSlot}
		class={cn(field, className)}
		type="file"
		bind:files
		bind:value
		{...restProps}
	/>
{:else}
	<input
		bind:this={ref}
		data-slot={dataSlot}
		class={cn(field, className)}
		{type}
		bind:value
		{...restProps}
	/>
{/if}
