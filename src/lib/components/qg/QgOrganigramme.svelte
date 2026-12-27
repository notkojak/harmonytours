<script lang="ts">
	import { Check, Lock, ShieldCheck, Sparkles } from '@lucide/svelte';
	import QgRankBadge from '$lib/components/qg/QgRankBadge.svelte';
	import { qgRankColor, qgRankLabel, qgRuleStyle } from '$lib/qg-style';

	let { niveaux = [] }: { niveaux: any[] } = $props();
	const organigramme = $derived([...niveaux].sort((a, b) => Number(a.level) - Number(b.level)));
</script>

<!-- Parcours des rangs : thème clair Harmony, pins mobiles et couleurs qui
     montent en prestige d'Initié (ardoise) à Légende (or). -->
<div class="relative space-y-2.5">
	{#each organigramme as niveau, index (niveau.level)}
		{@const level = Number(niveau.level)}
		{@const color = qgRankColor(level)}
		{@const prestige = Math.max(0, Math.min(1, (level - 1) / 8))}
		{@const actif = niveau.isCurrent}
		{@const debloque = niveau.unlocked}
		{@const attente = niveau.enAttenteValidation}
		{@const desactive = !debloque && !actif && !attente}
		<div class="relative flex gap-3 sm:gap-4">
			<div class="flex w-12 shrink-0 flex-col items-center">
				{#if index > 0}
					<span class="h-2.5 w-0.5 rounded-full" style={`background:${color}55`}></span>
				{/if}
				<div>
					<QgRankBadge label={String(level)} {color} size={actif ? 54 : 42 + prestige * 6} />
				</div>
				{#if index < organigramme.length - 1}
					<span class="min-h-4 w-0.5 flex-1 rounded-full" style={`background:${color}33`}></span>
				{/if}
			</div>

			<div
				class={[
					'qg-quest-card mb-1 min-w-0 flex-1 rounded-[20px] border p-4',
					actif ? 'qg-rank-current' : 'shadow-none'
				].join(' ')}
				style={actif
					? `--qg-accent:${color};border-color:${color} !important;border-left:6px solid ${color} !important;background:linear-gradient(110deg,color-mix(in srgb, ${color} 22%, var(--card)),color-mix(in srgb, ${color} 9%, var(--card)) 58%,var(--card)) !important;box-shadow:0 0 0 3px color-mix(in srgb, ${color} 22%, transparent),0 8px 20px color-mix(in srgb, ${color} 22%, transparent) !important;`
					: `--qg-accent:${color};border-color:${debloque ? `${color}55` : attente ? '#F59E0B80' : 'var(--line)'};`}
			>
				<div class="flex flex-wrap items-start justify-between gap-2">
					<div class="min-w-0">
						<div class="flex flex-wrap items-center gap-2">
							<p
								class={[
									'font-black tracking-[0.08em] uppercase',
									actif ? 'text-[11px]' : 'text-[10px] font-extrabold'
								].join(' ')}
								style={`color:${actif ? `color-mix(in srgb, ${color} 72%, #111827)` : color};`}
							>
								{qgRankLabel(level)}
							</p>
							{#if actif}
								<Sparkles class="size-3" style={`color:${color}`} strokeWidth={2} />
							{:else if level >= 7}
								<ShieldCheck class="size-3" style={`color:${color}`} strokeWidth={2} />
							{/if}
						</div>
						<h3
							class={[
								'mt-0.5 font-display leading-tight font-extrabold tracking-[-0.015em]',
								actif ? 'text-[19px]' : 'text-[17px]',
								desactive ? 'text-muted-foreground' : 'text-foreground'
							].join(' ')}
							style={actif ? `color:color-mix(in srgb, ${color} 68%, #111827);` : ''}
						>
							{niveau.title}
						</h3>
						<p class="mt-0.5 text-[10.5px] font-medium text-muted-foreground">
							{niveau.minXp} XP requis
						</p>
					</div>

					{#if actif}
						<span
							class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-black tracking-wide text-white uppercase"
							style={`background:color-mix(in srgb, ${color} 78%, #111827);border-color:${color};box-shadow:0 2px 0 color-mix(in srgb, ${color} 55%, #111827);`}
						>
							<Sparkles class="size-3.5" strokeWidth={2.3} /> Rang actuel
						</span>
					{:else if debloque}
						<span
							class="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[9.5px] font-extrabold tracking-wide uppercase"
							style={`background:${color}12;border-color:${color}40;color:${color};`}
						>
							<Check class="size-3" strokeWidth={3} /> Débloqué
						</span>
					{:else if attente}
						<span
							class="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[9.5px] font-extrabold tracking-wide text-amber-700 uppercase dark:text-amber-300"
						>
							<ShieldCheck class="size-3" strokeWidth={1.9} /> Validation admin
						</span>
					{:else}
						<span
							class="inline-flex items-center gap-1 rounded-full border border-line/80 bg-card2 px-2.5 py-1 text-[9.5px] font-bold tracking-wide text-muted-foreground uppercase"
						>
							<Lock class="size-3" strokeWidth={2} /> Verrouillé
						</span>
					{/if}
				</div>

				<div class="mt-3 flex flex-wrap gap-1.5">
					{#each niveau.responsibilities as item}
						{@const regle = qgRuleStyle(item)}
						<span
							class="qg-rule-chip inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[10.5px] leading-snug font-semibold"
							style={`--qg-accent:${desactive ? '#9CA3AF' : regle.accent};opacity:${desactive ? 0.7 : 1};`}
						>
							{#if regle.icon === 'block'}
								<Lock
									class="size-3 shrink-0"
									style={`color:${desactive ? 'var(--muted-foreground)' : regle.accent}`}
									strokeWidth={2.4}
								/>
							{:else if regle.icon === 'shield'}
								<ShieldCheck
									class="size-3 shrink-0"
									style={`color:${desactive ? 'var(--muted-foreground)' : regle.accent}`}
									strokeWidth={2.1}
								/>
							{:else}
								<Check
									class="size-3 shrink-0"
									style={`color:${desactive ? 'var(--muted-foreground)' : regle.accent}`}
									strokeWidth={2.8}
								/>
							{/if}
							{item}
						</span>
					{/each}
				</div>

				{#if niveau.avantages?.length}
					<div class="mt-3 flex flex-wrap items-center gap-1.5">
						<span class="text-[9px] font-bold tracking-wider text-muted-foreground uppercase"
							>Déblocages boutique :</span
						>
						{#each niveau.avantages as a (a.id)}
							<span
								class="rounded-full border border-line/70 bg-card2 px-2 py-0.5 text-[9.5px] font-semibold text-muted-foreground"
								>{a.title}</span
							>
						{/each}
					</div>
				{/if}
			</div>
		</div>
	{/each}
</div>
