<script lang="ts">
	import { goto } from '$app/navigation';
	import { env } from '$env/dynamic/public';
	import {
		ArrowRight,
		CircleAlert,
		LoaderCircle,
		LockKeyhole,
		Mail,
		Map,
		Moon,
		Sun,
		Trophy,
		Users
	} from '@lucide/svelte';
	import { getTheme, setTheme, type Theme } from '$lib/theme';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import { getConvexClient } from 'convex-svelte';
	import { api } from '../../convex/_generated/api.js';
	import { authState } from '$lib/auth-state.svelte';
	import { signInWithPassword } from '$lib/convex-auth';
	import Logo from '$lib/components/brand/Logo.svelte';

	let email = $state('');
	let password = $state('');
	let sending = $state(false);
	let error = $state('');
	let theme = $state<Theme>(getTheme());

	function toggleTheme() {
		theme = theme === 'dark' ? 'light' : 'dark';
		setTheme(theme);
	}

	const piliers = [
		{
			icone: Map,
			titre: 'Territoire & tournées',
			texte: 'Des zones cartographiées, des portes suivies, un terrain qui prend forme.'
		},
		{
			icone: Trophy,
			titre: 'Quêtes & progression',
			texte: 'Chaque visite et chaque rendez-vous font avancer ton personnage.'
		},
		{
			icone: Users,
			titre: 'Équipe & performance',
			texte: "Les chiffres de l'agence, au même endroit que ton aventure."
		}
	];

	// En production, Convex MASQUE le détail des erreurs côté client : le
	// navigateur ne reçoit jamais « Invalid credentials », seulement un message
	// générique `[CONVEX A(auth:signIn)] Server Error` + un Request ID. On ne
	// peut donc pas parser la cause. On distingue un e-mail inconnu d'un mauvais
	// mot de passe en vérifiant simplement l'existence de l'e-mail saisi — et on
	// ne montre jamais le message brut de Convex à l'utilisateur.
	async function friendlyError(e: unknown, email: string): Promise<string> {
		const message = e instanceof Error ? e.message : '';
		// Problème purement réseau / client (hors authentification).
		if (/fetch|network|ECONN|load failed|offline|connexion au serveur|resolve/i.test(message)) {
			return 'Connexion impossible (réseau). Vérifie ta connexion puis réessaie.';
		}
		// Erreur liée à l'authentification : on classe selon l'e-mail. Un compte
		// licencié est refusé même avec le bon mot de passe (session coupée côté
		// serveur) : on le dit clairement plutôt que d'accuser le mot de passe.
		try {
			const existing = await getConvexClient().query(api.users.getByEmail, { email });
			if (existing?.statut === 'viré') {
				return 'Compte désactivé. Contactez votre superviseur.';
			}
			return existing ? 'Mot de passe incorrect.' : 'Aucun compte associé à cette adresse e-mail.';
		} catch {
			return 'Connexion impossible. Vérifie tes identifiants.';
		}
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!env.PUBLIC_CONVEX_URL) {
			error = 'Backend Convex non configuré : renseigne PUBLIC_CONVEX_URL dans .env.';
			return;
		}

		sending = true;
		error = '';
		try {
			await signInWithPassword(email, password, 'signIn');
			authState.isAuthenticated = true;
			goto('/');
		} catch (e) {
			error = await friendlyError(e, email);
		} finally {
			sending = false;
		}
	}
</script>

<svelte:head>
	<title>Connexion · Hunter</title>
</svelte:head>

<div class="relative min-h-screen bg-base lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
	<!-- Panneau de marque : aplat #0D0D0F, accent bleu doux unique. -->
	<aside
		class="relative hidden overflow-hidden bg-[#0D0D0F] p-10 text-[#fafafa] lg:flex lg:flex-col lg:justify-between xl:p-14"
		aria-label="Hunter, le QG du terrain"
	>
		<!-- Arches « Le Seuil » : aplat graphique, sans dégradé ni animation. -->
		<svg
			class="pointer-events-none absolute -right-28 -bottom-28 h-[600px] w-[600px] text-[#8AB4F8] opacity-[0.16]"
			viewBox="0 0 600 600"
			fill="none"
			stroke="currentColor"
			aria-hidden="true"
		>
			<path d="M110 600 V300 A190 190 0 0 1 490 300 V600" stroke-width="2" />
			<path d="M164 600 V306 A136 136 0 0 1 436 306 V600" stroke-width="2" opacity="0.75" />
			<path d="M218 600 V314 A82 82 0 0 1 382 314 V600" stroke-width="2" opacity="0.55" />
			<circle cx="300" cy="358" r="42" stroke-width="2" opacity="0.8" />
			<path d="M244 468 H356" stroke-width="4" stroke-linecap="round" opacity="0.9" />
		</svg>

		<div class="relative z-10">
			<Logo size={46} tone="dark" class="text-[#fafafa]" />
		</div>

		<div class="relative z-10 max-w-[640px]">
			<p
				class="inline-flex items-center rounded-full bg-[#1B1B20] px-3.5 py-1.5 font-display text-[11.5px] font-semibold tracking-[0.01em] text-[#8AB4F8]"
			>
				Le QG du terrain
			</p>
			<h1
				class="mt-7 font-display text-[clamp(2.8rem,4.2vw,4.35rem)] leading-[0.98] font-bold tracking-[-0.045em] text-[#fafafa]"
			>
				Chaque porte<br />ouvre une <span class="text-[#8AB4F8]">histoire.</span>
			</h1>
			<p class="mt-6 max-w-[460px] text-[15px] leading-relaxed font-medium text-[#a3a3a3]">
				Hunter réunit ta prospection, tes quêtes et ton territoire dans un seul QG. Reprends ta
				quête là où tu l’as laissée.
			</p>

			<ul class="mt-10 grid gap-3.5">
				{#each piliers as pilier (pilier.titre)}
					{@const Icone = pilier.icone}
					<li class="flex items-start gap-3.5">
						<span
							class="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-[#1B1B20] text-[#8AB4F8]"
						>
							<Icone class="size-[17px]" strokeWidth={1.8} />
						</span>
						<span class="min-w-0">
							<span
								class="block font-display text-[14px] font-semibold tracking-[-0.01em] text-[#fafafa]"
							>
								{pilier.titre}
							</span>
							<span class="mt-0.5 block max-w-[480px] text-[12.5px] leading-snug text-[#a3a3a3]">
								{pilier.texte}
							</span>
						</span>
					</li>
				{/each}
			</ul>
		</div>

		<div class="relative z-10 flex items-center gap-2.5 text-[11px] font-medium text-white/35">
			<span class="h-px w-8 bg-[#8AB4F8]" aria-hidden="true"></span>
			Hunter · Flat Noir
		</div>
	</aside>

	<!-- Formulaire de connexion -->
	<main class="relative flex min-h-screen items-center justify-center px-5 py-14 sm:px-8 lg:py-12">
		<button
			type="button"
			class="absolute top-5 right-5 z-20 grid size-10 place-items-center rounded-full bg-card2 text-muted-foreground transition-colors hover:text-foreground sm:top-6 sm:right-6"
			onclick={toggleTheme}
			aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
			title={theme === 'dark' ? 'Mode clair' : 'Mode sombre'}
		>
			{#if theme === 'dark'}
				<Sun class="size-4" strokeWidth={1.8} />
			{:else}
				<Moon class="size-4" strokeWidth={1.8} />
			{/if}
		</button>

		<div class="w-full max-w-[480px]">
			<div class="mb-9 flex justify-center lg:hidden">
				<Logo size={42} class="text-foreground" />
			</div>

			<section
				class="relative overflow-hidden rounded-[30px] bg-card p-7 sm:p-9"
				aria-labelledby="connexion-titre"
			>
				<header class="relative">
					<p class="text-[10px] font-bold tracking-[0.22em] text-brand uppercase">Espace équipe</p>
					<h2
						id="connexion-titre"
						class="mt-3 font-display text-[30px] leading-[1.02] font-bold tracking-[-0.04em] text-foreground sm:text-[33px]"
					>
						Reprends ta quête.
					</h2>
					<p class="mt-2.5 text-[13px] leading-relaxed text-muted-foreground">
						Connecte-toi pour retrouver ton QG, ton agenda et ta progression.
					</p>
				</header>

				<form onsubmit={handleSubmit} class="relative mt-7 space-y-4">
					<div class="space-y-1.5">
						<Label for="email" class="text-[12px] font-semibold text-foreground">
							Adresse e-mail
						</Label>
						<div class="relative">
							<Mail
								class="pointer-events-none absolute top-1/2 left-4 size-[16px] -translate-y-1/2 text-muted-foreground"
								strokeWidth={1.8}
								aria-hidden="true"
							/>
							<Input
								id="email"
								type="email"
								required
								autocomplete="email"
								placeholder="toi@exemple.fr"
								bind:value={email}
								class="h-12 rounded-2xl bg-card2 pr-4 pl-11 text-[13.5px] placeholder:text-ink-mute focus-visible:bg-card2"
							/>
						</div>
					</div>

					<div class="space-y-1.5">
						<Label for="password" class="text-[12px] font-semibold text-foreground">
							Mot de passe
						</Label>
						<div class="relative">
							<LockKeyhole
								class="pointer-events-none absolute top-1/2 left-4 size-[16px] -translate-y-1/2 text-muted-foreground"
								strokeWidth={1.8}
								aria-hidden="true"
							/>
							<Input
								id="password"
								type="password"
								required
								autocomplete="current-password"
								placeholder="••••••••"
								bind:value={password}
								class="h-12 rounded-2xl bg-card2 pr-4 pl-11 text-[13.5px] placeholder:text-ink-mute focus-visible:bg-card2"
							/>
						</div>
					</div>

					<Button
						type="submit"
						disabled={sending}
						class="mt-1 h-12 w-full rounded-full text-[12px] font-bold tracking-[0.1em] uppercase"
					>
						{#if sending}
							<LoaderCircle class="size-4 animate-spin" />
						{/if}
						<span>{sending ? 'Connexion…' : 'Se connecter'}</span>
						{#if !sending}
							<ArrowRight class="size-4" strokeWidth={2} />
						{/if}
					</Button>

					{#if error}
						<p
							role="alert"
							class="flex items-start gap-2.5 rounded-2xl bg-destructive/10 px-4 py-3 text-left text-[12px] leading-snug font-medium text-destructive"
						>
							<CircleAlert class="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
							<span>{error}</span>
						</p>
					{/if}
				</form>

				<p class="relative mt-7 text-center text-[11px] font-medium text-muted-foreground">
					Accès réservé à l’équipe Hunter
				</p>
			</section>

			<p class="mt-5 text-center text-[10.5px] font-medium text-ink-mute">
				Chaque porte ouvre une histoire.
			</p>
		</div>
	</main>
</div>
