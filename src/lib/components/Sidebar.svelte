<script lang="ts">
	import type { Component } from 'svelte';
	import {
		Bot,
		BarChart3,
		Calculator,
		CalendarDays,
		Flag,
		Contact,
		Inbox,
		KeyRound,
		LayoutDashboard,
		Library,
		LogIn,
		LogOut,
		Map,
		Plus,
		Receipt,
		Send,
		Server,
		ShieldCheck,
		Sprout,
		Terminal,
		Trophy,
		UserPlus,
		Users
	} from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { useQuery } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import { navSections, quickLinks } from '$lib/data/dashboard';
	import { page } from '$app/state';
	import { authState } from '$lib/auth-state.svelte';
	import { signOut } from '$lib/convex-auth';
	import { canAccessAdministration } from '$lib/data/roles';
	import NewContactDialog from './NewContactDialog.svelte';
	import QgRankBadge from '$lib/components/qg/QgRankBadge.svelte';
	import { qgRankColor, qgRankLabel } from '$lib/qg-style';
	import Logo from '$lib/components/brand/Logo.svelte';

	// Tiroir mobile : sur écran < lg, la sidebar devient un panneau coulissant.
	let { mobileOpen = $bindable(false) }: { mobileOpen?: boolean } = $props();

	// Ferme le tiroir après une navigation (le contenu desktop reste inchangé).
	// On compare le chemin précédent : ne pas lire `mobileOpen` ici, sinon l'effet
	// se redéclencherait à l'ouverture et refermerait le tiroir aussitôt.
	let lastPath = $state(page.url.pathname);
	$effect(() => {
		const current = page.url.pathname;
		if (current !== lastPath) {
			lastPath = current;
			mobileOpen = false;
		}
	});

	const icons: Record<string, Component> = {
		dashboard: LayoutDashboard,
		calendar: CalendarDays,
		calculator: Calculator,
		agents: Bot,
		backend: Server,
		telegram: Send,
		key: KeyRound,
		users: Users,
		contact: Contact,
		lead: Inbox,
		shield: ShieldCheck,
		sprout: Sprout,
		map: Map,
		flag: Flag,
		chart: BarChart3,
		plus: Plus,
		receipt: Receipt,
		library: Library,
		terminal: Terminal,
		logIn: LogIn,
		trophy: Trophy
	};

	function isActive(href: string) {
		const path = href.split('#')[0];
		if (path === '/') return page.url.pathname === '/' && !href.includes('#');
		return page.url.pathname === path;
	}

	async function handleSignOut() {
		await signOut();
		authState.isAuthenticated = false;
		goto('/connexion');
	}

	const profile = useQuery(api.users.getProfile, () => (authState.isAuthenticated ? {} : 'skip'));
	const qgProfil = useQuery(api.qg.monProfil, () => (authState.isAuthenticated ? {} : 'skip'));
	// Nom affiché dans la pastille de profil : « Prénom Nom » (repli e-mail).
	const nomComplet = $derived.by(() => {
		const p = profile.data;
		if (!p) return '';
		return [p.firstName, p.lastName].filter(Boolean).join(' ').trim() || p.email || '';
	});

	const initialesProfil = $derived(
		nomComplet
			.trim()
			.split(/\s+/)
			.map((mot) => mot[0] ?? '')
			.slice(0, 2)
			.join('')
			.toUpperCase() || '?'
	);
	const couleurProfil = $derived(qgRankColor(qgProfil.data?.level ?? 1));
	const nomRang = $derived.by(() => {
		const brut =
			qgRankLabel(qgProfil.data?.level ?? 1)
				.split('·')
				.pop()
				?.trim() ?? 'Initié';
		return brut.charAt(0) + brut.slice(1).toLowerCase();
	});

	// Employé licencié : déconnexion immédiate, même si son JWT est encore
	// valable. La session est révoquée côté serveur et il revient vers /connexion.
	let expelled = false;
	$effect(() => {
		if (expelled || profile.data?.statut !== 'viré') return;
		expelled = true;
		handleSignOut();
	});

	// Deux compteurs, une requête : la barre latérale ne charge plus toutes les
	// fiches et tous les clients à chaque page.
	const counts = useQuery(api.contacts.counts, () => (authState.isAuthenticated ? {} : 'skip'));
	const contactsCount = $derived(counts.data?.contacts ?? 0);
	const clientsCount = $derived(counts.data?.clients ?? 0);
	const estAdmin = $derived(profile.data?.role === 'administrateur');
	const leadsCounts = useQuery(api.leads.counts, () =>
		authState.isAuthenticated && estAdmin ? {} : 'skip'
	);
	const leadsCount = $derived(leadsCounts.data?.total ?? 0);

	let contactOpen = $state(false);
</script>

{#if mobileOpen}
	<div
		class="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
		role="button"
		tabindex="-1"
		aria-label="Fermer le menu"
		onclick={() => (mobileOpen = false)}
		onkeydown={(e) => {
			if (e.key === 'Enter' || e.key === ' ') mobileOpen = false;
		}}
	></div>
{/if}

<aside
	class={[
		'fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-hidden bg-sidebar px-3 pt-4 pb-4 text-sidebar-foreground transition-transform duration-200 lg:static lg:z-auto lg:m-0 lg:w-[264px] lg:max-w-none lg:translate-x-0 lg:overflow-hidden lg:rounded-none lg:pt-5',
		mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
	].join(' ')}
>
	<!-- Signature de marque -->
	<a
		href="/"
		class="mx-1 mb-5 flex items-center gap-2 rounded-xl no-underline transition-opacity hover:opacity-95"
		aria-label="Hunter, accueil"
	>
		<span class="hunter-icon-tile">
			<QgRankBadge label="H" tone="blue" size={34} />
		</span>
		<span class="font-display text-[18px] font-extrabold tracking-[-0.02em] text-white"
			>Hunter<span class="text-[#3B82F6]">.</span></span
		>
	</a>

	<div
		class="mt-2 min-h-0 flex-1 [scrollbar-width:none] space-y-4 overflow-y-auto [&::-webkit-scrollbar]:hidden"
	>
		{#each navSections as section}
			{#if section.label === 'Gestion' && !canAccessAdministration(profile.data?.role)}
				<!-- Section « Gestion » (Administration) : visible uniquement pour
				     l'administrateur, le directeur de zone et le directeur d'agence. -->
			{:else}
				<div>
					{#if section.label}
						<p
							class="mb-1.5 px-2.5 text-[9.5px] font-bold tracking-[0.2em] text-white/35 uppercase"
						>
							{section.label}
						</p>
					{/if}
					<nav class="space-y-0.5">
						{#each section.items as item}
							{@const ItemIcon = icons[item.icon]}
							{@const active = isActive(item.href)}
							{#if (item.href === '/administration' && !canAccessAdministration(profile.data?.role)) || (item.href === '/leads' && !estAdmin)}
								<!-- Administration : réservé aux managers ; Leads : réservé à l'administrateur -->
							{:else}
								<a
									href={item.href}
									aria-current={active ? 'page' : undefined}
									class={[
										'group relative flex items-center gap-2.5 rounded-xl px-2.5 py-[8.5px] text-[13px] transition-colors duration-150',
										active
											? 'bg-[#1D1D22] font-semibold text-white'
											: 'font-medium text-white/55 hover:bg-[#18181C] hover:text-white'
									].join(' ')}
								>
									{#if active}
										<span
											class="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[#3B82F6]"
											aria-hidden="true"
										></span>
									{/if}
									<ItemIcon
										class={[
											'size-[17px] shrink-0 transition-colors',
											active ? 'text-[#3B82F6]' : 'text-white/40 group-hover:text-white/80'
										].join(' ')}
										strokeWidth={1.75}
									/>
									<span class="min-w-0 flex-1">{item.label}</span>
									{#if item.href === '/contacts' && contactsCount > 0}
										<span
											class={[
												'rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums',
												active ? 'bg-[#8AB4F8]/15 text-[#8AB4F8]' : 'bg-white/[0.08] text-white/70'
											].join(' ')}
										>
											{contactsCount}
										</span>
									{/if}
									{#if item.href === '/leads' && leadsCount > 0}
										<span
											class={[
												'rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums',
												active ? 'bg-[#8AB4F8]/15 text-[#8AB4F8]' : 'bg-white/[0.08] text-white/70'
											].join(' ')}
										>
											{leadsCount}
										</span>
									{/if}
									{#if item.href === '/clients' && clientsCount > 0}
										<span
											class={[
												'rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums',
												active ? 'bg-[#8AB4F8]/15 text-[#8AB4F8]' : 'bg-white/[0.08] text-white/70'
											].join(' ')}
										>
											{clientsCount}
										</span>
									{/if}
								</a>
							{/if}
						{/each}
					</nav>
				</div>
			{/if}
		{/each}

		<!-- Liens rapides -->
		{#if quickLinks.length > 0}
			<div class="mt-4 space-y-0.5 border-t border-white/[0.07] pt-4">
				{#each quickLinks as item}
					{@const ItemIcon = icons[item.icon]}
					<a
						href={item.href}
						class="group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium text-white/55 transition-colors hover:bg-[#18181C] hover:text-white"
					>
						<ItemIcon
							class="size-[17px] text-white/40 group-hover:text-white/80"
							strokeWidth={1.75}
						/>
						<span>{item.label}</span>
					</a>
				{/each}
			</div>
		{/if}
	</div>

	<div class="mt-auto space-y-2 pt-4">
		<button
			type="button"
			onclick={() => (contactOpen = true)}
			class="sidebar-new-contact ui-btn flex h-11 w-full items-center justify-center gap-2 px-4 text-[12.5px] font-bold tracking-[0.01em]"
		>
			<UserPlus class="size-4" strokeWidth={2} />
			<span>Nouveau contact</span>
		</button>

		{#if authState.isAuthenticated}
			<div class="rounded-2xl bg-[#151519] p-3">
				{#if profile.data}
					<div class="flex items-center gap-2.5">
						<QgRankBadge
							label={initialesProfil}
							color={couleurProfil}
							size={48}
							photo={profile.data.photo}
						/>
						<div class="min-w-0 flex-1 leading-tight">
							<p class="truncate text-[13px] font-semibold text-white">
								{nomComplet}
							</p>
							<p class="mt-0.5 truncate text-[11px] font-medium text-white/45">
								{nomRang}
							</p>
						</div>
					</div>
					{#if qgProfil.data}
						<a
							href="/qg"
							class="mt-2.5 block rounded-xl bg-white/[0.04] px-2.5 py-2 transition-colors hover:bg-white/[0.08]"
							title="Ouvrir le QG du chasseur"
						>
							<div class="flex items-center justify-between gap-2 text-[10.5px] font-semibold">
								<span class="truncate text-[#8AB4F8]">
									Niveau {qgProfil.data.level} · {qgProfil.data.title}
								</span>
								<span class="shrink-0 text-white/55 tabular-nums">{qgProfil.data.xpTotal} XP</span>
							</div>
							<div class="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
								<div
									class="h-full rounded-full bg-[#8AB4F8] transition-[width]"
									style={`width:${Math.round(Math.max(0, Math.min(1, qgProfil.data.progress)) * 100)}%`}
								></div>
							</div>
							<p class="mt-1.5 text-[10px] font-medium text-white/40">
								{#if qgProfil.data.next}
									{qgProfil.data.xpToNext} XP avant {qgProfil.data.next.title} · {qgProfil.data
										.credits} crédits QG
								{:else}
									Niveau maximum · {qgProfil.data.credits} crédits QG
								{/if}
							</p>
						</a>
					{/if}
				{:else if profile.isLoading}
					<div class="flex items-center gap-2.5">
						<span class="size-9 shrink-0 animate-pulse rounded-full bg-muted"></span>
						<div class="flex-1 space-y-1.5">
							<div class="skeleton h-3 w-28 rounded-full"></div>
							<div class="skeleton h-2.5 w-20 rounded-full"></div>
						</div>
					</div>
				{:else}
					<p class="text-[13px] font-semibold text-white">Bonjour</p>
					<p class="mt-0.5 text-[11px] font-medium text-white/45">Prêt·e pour le terrain ?</p>
				{/if}

				<button
					type="button"
					onclick={handleSignOut}
					class="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full bg-white/[0.05] px-3 py-2 text-[11px] font-bold tracking-[0.08em] text-white/55 uppercase transition-colors hover:bg-red-500/15 hover:text-red-300"
				>
					<LogOut class="size-3.5" strokeWidth={1.8} />
					<span>Déconnexion</span>
				</button>
			</div>
		{:else}
			<a
				href="/connexion"
				class="flex items-center gap-2.5 rounded-xl bg-white/[0.05] px-2.5 py-2 text-[13px] font-medium text-white/60 transition-colors hover:bg-white/10 hover:text-white"
			>
				<LogIn class="size-4" strokeWidth={1.75} />
				<span>Connexion</span>
			</a>
		{/if}
	</div>
</aside>

<NewContactDialog bind:open={contactOpen} />
