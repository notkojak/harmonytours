# Hunter.

**Le QG du terrain.** L’application de prospection et de pilotage commercial de
Bravaux : tableau de bord, agenda, chiffrage, clients, ventes, contacts,
progression — et un univers RPG qui transforme les actions réelles en quêtes.
Propulsée par SvelteKit, TypeScript, Tailwind CSS, **shadcn-svelte** et
**Convex** (base de données, backend et realtime, avec authentification Convex
Auth par e-mail + mot de passe).

## Identité de marque — « Flat Noir »

Le rebranding Hunter part d’une idée : **chaque porte ouvre une histoire**.
L’identité finale est volontairement **plate, sombre et sans bordures** : la
hiérarchie repose uniquement sur des aplats neutres et un accent **bleu doux**
unique.

- **Le sceau « Le Seuil »** : une porte ouverte sur un soleil levant, tuile
  bleu doux unie et glyphe nuit. Il sert d’icône d’application et de
  signature dans toute l’interface. Sources : `static/brand/mark.svg`,
  `static/favicon.svg`, `static/favicon.png`, `static/apple-touch-icon.png`,
  et les composants `src/lib/components/brand/BrandMark.svelte` et `Logo.svelte`.
- **Flat Noir & Bleu doux** (thème sombre par défaut) : barre latérale, barre
  supérieure et fond `#0D0D0F`, panneau de travail `#131316`, cartes `#1B1B20`,
  blocs intérieurs `#25252C`, encre `#F5F5F7`, texte secondaire `#A6A6B2`,
  **bleu doux `#8AB4F8`** pour l’action et la progression.
- **Flat Clair** : même barre `#0D0D0F`, fond `#EEF0F5`, surface `#FFFFFF`,
  cartes `#F5F7FB`, blocs `#EAEDF4`, encre `#101218`, **bleu `#2563EB`**.
  Aucun vert ni orange dans la palette de marque.
- **Zéro bordure, zéro ombre, zéro dégradé** : les règles globales de
  `src/routes/layout.css` rendent les bordures transparentes, suppriment les
  ombres et les dégradés Tailwind, et remplacent les anneaux de focus par un
  contour bleu doux accessible au clavier. Les surfaces se distinguent par leur
  ton, pas par un trait.
- **Typographie** : **Google Sans Flex** pour le wordmark, les titres, les
  grands chiffres et le texte d’interface. Polices auto-hébergées localement
  dans `static/fonts/` (graisses 400 à 900), sous licence
  **SIL Open Font License 1.1** (voir `OFL-GoogleSansFlex.txt`).
- **Iconographie** : icônes Lucide au trait dans la navigation et les titres de
  page ; les émojis sont réservés aux contenus de jeu (butin, grades, quêtes).

Guide complet (palette, contrastes, règles d’usage, crédits) :
`docs/IDENTITE-HUNTER.md`.
Aperçus (connexion, tableau de bord, QG, mobile, fiches) : `docs/rebrand/`.

## Univers RPG — le QG du chasseur

Le menu **Accueil → QG du chasseur** (`/rpg`) ouvre :

- un personnage commercial avec 7 grades (Apprenti → Légende de la
  rénovation), XP de carrière, pièces, coffres et objets équipés ;
- 19 quêtes quotidiennes, hebdomadaires, exceptionnelles et événements, avec
  progression chiffrée et récupération des récompenses ;
- cinq coffres (bronze, argent, or, épique, légendaire) et une ouverture
  animée révélant un butin Commun/Rare/Épique/Légendaire/Mythique ;
- un inventaire persistant de titres, avatars, cadres, thèmes et collections ;
- un arbre de talents à 5 branches, cosmétique uniquement (aucun avantage
  commercial simulé) ;
- le territoire par secteur (maisons, portes restantes, conversations, RDV,
  ventes, pénétration, états Inexploré → Conquis) et l’historique des exploits.

Les statistiques de jeu sont dérivées des visites, portes et compteurs GMS
réels importés de BeastDoor (`api.beastdoor.list`) et des étapes de formation
validées. Les récompenses (XP bonus, pièces, coffres, objets, talents) sont
persistées par utilisateur dans le `localStorage` du navigateur
(`harmonyweb_rpg_v1_<userId>`, clé conservée pour ne pas perdre la progression
existante), sans modifier les données métier Convex. Le QG reprend la palette
Flat Noir (#0D0D0F, graphite froid, bleu doux) de Hunter. Contrôles :
`npm run check`. Aperçus : `docs/rebrand/apercu-qg-sombre.png`,
`docs/rebrand/apercu-qg-clair.png`, `docs/rebrand/apercu-connexion-sombre.png`.

## Stack

| Couche       | Technologie                                          | Rôle                                                                |
| ------------ | ---------------------------------------------------- | ------------------------------------------------------------------- |
| Web frontend | SvelteKit + TypeScript                               | Interface                                                           |
| Backend / DB | Convex                                               | Base de données + backend + realtime                                |
| Auth         | Convex Auth (`@convex-dev/auth`) — provider Password | E-mail + mot de passe                                               |
| Styles       | Tailwind CSS v4 + shadcn-svelte                      | Composants UI, thème « Flat Noir & Bleu doux » et mode clair neutre |
| Icônes       | `@lucide/svelte`                                     | Icônes                                                              |

## Démarrage rapide

```bash
npm install
npm run dev
```

Le tableau de bord s'affiche sur `http://localhost:5173`. Le front est relié au déploiement
Convex de production (`PUBLIC_CONVEX_URL` dans `.env`).

## Déploiements Convex

Les fonctions Convex vivent dans `src/convex/` (déclaré dans `convex.json`).
Le projet est déployé en **production** : `https://outgoing-octopus-902.eu-west-1.convex.cloud`.

**Tous les déploiements partent en production** :

```bash
npx convex deploy
```

Le CLI lit `.env.local` (gitignoré) : `CONVEX_DEPLOYMENT` (URL de production)
et `CONVEX_DEPLOY_KEY` (clé de déploiement production). Il régénère
`src/convex/_generated/`, pousse le schéma et les fonctions.

`npx convex dev` est réservé aux déploiements de dev ; les previews se gèrent
avec `npx convex deploy --preview-name <nom>`.

## Authentification (e-mail + mot de passe)

- Provider `Password` configuré dans `src/convex/auth.ts` (flows `signUp`, `signIn`, reset).
- Page `/connexion` : connexion / inscription avec onglets shadcn.
- Token de session stocké localement et appliqué au client Convex
  (`src/lib/convex-auth.ts`), état réactif dans `src/lib/auth-state.svelte.ts`.
- Pour protéger une requête côté backend : `getAuthUserId(ctx)` (exemple : `getMe` dans `example.ts`).

## Structure

```text
src/
  convex/            # Backend Convex (schéma, auth, http, fonctions)
    schema.ts        # Schéma final (authTables + tables du projet)
    auth.ts          # Convex Auth — provider Password
    auth.config.ts   # Domaine du site pour Convex Auth
    http.ts          # Routes HTTP (Connexion / OAuth)
    example.ts       # Exemple de query / mutation + requête protégée
    _generated/      # Code généré par Convex (ne pas modifier à la main)
  lib/
    components/      # Sidebar, Topbar, PillTabs, StatsTable…
    components/ui/   # Composants shadcn-svelte (button, card, input, tabs…)
    convex-auth.ts   # Helpers client (token, connexion, déconnexion)
    auth-state.svelte.ts # État réactif d'authentification
    data/dashboard.ts# Données d'exemple de l'interface
  routes/
    +layout.svelte   # Coquille : sidebar + panneau principal
    +page.svelte     # Tableau de bord
    connexion/       # Page de connexion / inscription
convex.json          # Déclare le dossier de fonctions Convex
.env.local           # Secrets Convex locaux (gitignoré)
```

## Remarques

- Les jetons de thème vivent dans `src/routes/layout.css` ; les composants partagés
  (`Sidebar`, `Button`, `Card`, `Input`…) les consomment directement.
- Les documents clients imprimés (fiches contact, book tarifaire) conservent la
  charte Bravaux ; le rebranding porte sur l’application Hunter elle-même.
- Les identifiants techniques historiques (`harmony-auth-token`, `harmony-auth-refresh`,
  `harmonyweb_rpg_v1_*`, `harmony-devis`, `harmony-regroupement`, `harmonyContactId`,
  `harmony-bilan` / `harmony-transfert`) sont conservés pour ne pas déconnecter les
  utilisateurs ni perdre la progression, les devis ou la synchronisation mobile.
- On ne lance jamais de build ni de déploiement sans demande explicite.
