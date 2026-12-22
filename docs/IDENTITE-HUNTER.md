# Hunter — charte d’identité « Flat Noir & Bleu doux »

> **Hunter, le QG du terrain.**
> _Chaque porte ouvre une histoire._

Ce document décrit l’identité finale de Hunter : un **flat design strict**, un
fond **#0D0D0F**, des surfaces neutres froides et **un seul accent bleu doux**.
Aucune bordure, aucune ombre, aucun dégradé décoratif. Aucun vert ni orange
dans la palette de marque.

Les jetons de thème vivent dans `src/routes/layout.css` et les composants de
marque dans `src/lib/components/brand/`.

---

## 1. Principes

1. **Plat avant tout.** La hiérarchie repose sur des aplats et des variations
   de ton, jamais sur des traits, des ombres ou des effets de verre.
2. **#0D0D0F pour le cadre.** La barre latérale, la barre supérieure et le fond
   général sont `#0D0D0F` dans les deux thèmes. C’est la colonne vertébrale
   stable de l’application.
3. **Un seul accent : le bleu doux.** `#8AB4F8` en mode sombre, `#2563EB` en
   mode clair. Il signale l’action, l’état actif et la progression. Le reste de
   l’interface est strictement neutre (gris froids, blanc, encre).
4. **Zéro bordure.** Les bordures sont désactivées globalement ; les champs,
   cartes, boutons, modales et tableaux se reconnaissent à leur fond tonal.
5. **Zéro ombre, zéro dégradé.** Les ombres et dégradés Tailwind sont
   neutralisés ; les états de survol changent de ton, pas d’élévation.
6. **Accessibilité conservée.** Le focus clavier reste visible grâce à un
   contour bleu doux de 2 px avec décalage, appliqué via `:focus-visible`.

### Règles CSS globales

```css
*,
*::before,
*::after {
	border-color: transparent !important;
	box-shadow: none !important;
}

[class*='bg-gradient-'],
[class*='bg-linear-'],
[class*='bg-radial'] {
	background-image: none !important;
}

:focus-visible {
	outline: 2px solid var(--brand) !important;
	outline-offset: 2px !important;
}
```

---

## 2. Le sceau « Le Seuil »

Une **porte ouverte sur un soleil levant** : une arche arrondie, un disque
solaire et une ligne d’horizon. En version flat, la tuile est bleu doux unie et
le glyphe est nuit.

- **Tuile** : bleu doux `#8AB4F8`, coins arrondis (17/64).
- **Glyphe** : `#0D0D0F`, traits ronds.
- **Nom interne** : _Le Seuil_.

| Usage                    | Fichier                                     |
| ------------------------ | ------------------------------------------- |
| Source vectorielle       | `static/brand/mark.svg`                     |
| Favicon vectoriel        | `static/favicon.svg`                        |
| Favicon PNG 300 px       | `static/favicon.png`                        |
| Icône tactile 180 px     | `static/apple-touch-icon.png`               |
| Sceau dans l’interface   | `src/lib/components/brand/BrandMark.svelte` |
| Verrou de marque complet | `src/lib/components/brand/Logo.svelte`      |

Le verrou associe le sceau, le wordmark `Hunter.` (point bleu doux sur fond
sombre) et la signature `LE QG DU TERRAIN`. Le sceau ne se déforme pas, ne
s’incline pas et ne reçoit ni ombre ni dégradé.

---

## 3. Palette

### Flat Noir & Bleu doux — thème sombre (par défaut)

| Rôle                                     | Jeton                               | Hex                                                   |
| ---------------------------------------- | ----------------------------------- | ----------------------------------------------------- |
| Barre latérale / barre supérieure / fond | `--sidebar` / `--chrome` / `--base` | `#0D0D0F`                                             |
| Panneau de travail                       | `--surface`                         | `#131316`                                             |
| Carte                                    | `--card`                            | `#1B1B20`                                             |
| Bloc intérieur, champ                    | `--card2`                           | `#25252C`                                             |
| Survol                                   | `--secondary` / `--accent`          | `#26262E` / `#2D2D36`                                 |
| Encre principale                         | `--ink`                             | `#F5F5F7`                                             |
| Encre secondaire                         | `--ink-soft`                        | `#A6A6B2`                                             |
| Texte discret                            | `--ink-mute`                        | `#8E8E9B`                                             |
| **Bleu doux — action & progression**     | `--brand` / `--primary`             | `#8AB4F8`                                             |
| Bleu clair (survol)                      | `--brand-strong`                    | `#A8C8FF`                                             |
| Bleu très atténué                        | `--brand-soft`                      | `rgba(138,180,248,0.14)`                              |
| Texte sur bleu                           | `--primary-foreground`              | `#0B1B33`                                             |
| Erreur                                   | `--destructive`                     | `#FF7A85`                                             |
| Graphiques                               | `--chart-1` → `--chart-5`           | `#8AB4F8`, `#B7D2FF`, `#F5F5F7`, `#A6A6B2`, `#555560` |

### Flat Clair — mode clair neutre froid

La barre latérale et la barre supérieure restent `#0D0D0F`. Le panneau de
travail passe au blanc et aux gris froids ; l’accent devient un bleu plus
profond pour tenir le contraste sur fond clair.

| Rôle                              | Jeton                    | Hex       |
| --------------------------------- | ------------------------ | --------- |
| Barre latérale / barre supérieure | `--sidebar` / `--chrome` | `#0D0D0F` |
| Fond général                      | `--base`                 | `#EEF0F5` |
| Panneau de travail                | `--surface`              | `#FFFFFF` |
| Carte                             | `--card`                 | `#F5F7FB` |
| Bloc intérieur, champ             | `--card2`                | `#EAEDF4` |
| Encre principale                  | `--ink`                  | `#101218` |
| Encre secondaire                  | `--ink-soft`             | `#545B6C` |
| Texte discret                     | `--ink-mute`             | `#686F80` |
| **Bleu — action & progression**   | `--brand` / `--primary`  | `#2563EB` |
| Bleu profond (survol)             | `--brand-strong`         | `#1D4ED8` |
| Texte sur bleu                    | `--primary-foreground`   | `#FFFFFF` |
| Erreur                            | `--destructive`          | `#C62828` |

### Contrastes vérifiés (WCAG 2.1)

| Combinaison                                      | Ratio      |
| ------------------------------------------------ | ---------- |
| Encre `#F5F5F7` sur carte sombre `#1B1B20`       | **15,8:1** |
| Encre secondaire `#A6A6B2` sur carte `#1B1B20`   | **7,1:1**  |
| Texte discret `#8E8E9B` sur carte `#1B1B20`      | **5,3:1**  |
| Bleu doux `#8AB4F8` sur carte `#1B1B20`          | **8,1:1**  |
| Bleu doux `#8AB4F8` sur fond `#0D0D0F`           | **9,2:1**  |
| Texte `#0B1B33` sur bouton bleu `#8AB4F8`        | **8,2:1**  |
| Encre `#101218` sur carte claire `#F5F7FB`       | **17,5:1** |
| Encre secondaire `#545B6C` sur surface `#FFFFFF` | **6,8:1**  |
| Texte discret `#686F80` sur carte `#F5F7FB`      | **4,6:1**  |
| Bleu `#2563EB` sur carte `#F5F7FB`               | **4,8:1**  |
| Blanc `#FFFFFF` sur bouton `#2563EB`             | **5,2:1**  |
| Encre `#F5F5F7` sur barre `#0D0D0F`              | **17,8:1** |
| Bleu doux `#8AB4F8` sur barre `#0D0D0F`          | **9,2:1**  |

Les couleurs sémantiques de statut (rouge erreur, ambre attente, bleu
information, vert validation) restent réservées aux badges métier ; elles ne
deviennent jamais des surfaces de marque. Le vert et l’orange historiques de
l’interface ont été retirés des surfaces, accents et éléments de marque.

---

## 4. Typographie

| Rôle                | Fonte                            | Usage                                                                                |
| ------------------- | -------------------------------- | ------------------------------------------------------------------------------------ |
| Interface & display | **Google Sans Flex** (400 à 900) | Wordmark, titres, grands chiffres, navigation, corps de texte, formulaires, tableaux |

Google Sans Flex est auto-hébergée localement dans `static/fonts/` :
`GoogleSansFlex-Regular.ttf`, `Medium`, `SemiBold`, `Bold`, `ExtraBold` et
`Black`, sous **SIL Open Font License 1.1** (voir
`static/fonts/OFL-GoogleSansFlex.txt`). Aucun appel à un service de fontes
distant n’est effectué au chargement.

- Titres : graisse 600–700, interlettrage serré (`-0.025em` à `-0.045em`),
  interlignage court.
- Le wordmark est en Google Sans Flex 700, `letter-spacing: -0.05em`.
- Le corps de texte utilise Google Sans Flex, avec des chiffres tabulaires pour
  les montants et compteurs.

---

## 5. Composants signatures

- **Barre latérale #0D0D0F** : pleine hauteur, sans arrondi sur desktop. Item
  actif sur aplat `#1D1D22`, barre verticale bleu doux de 3 px, icône bleu doux,
  texte blanc. CTA « Nouveau contact » en pilule bleu doux unie, texte
  `#0B1B33`.
- **Bouton principal** : pilule unie, bleu doux en sombre, bleu `#2563EB` en
  clair. Survol par changement de ton uniquement.
- **Cartes** : aplat `#1B1B20` sur panneau `#131316` (sombre) ou `#F5F7FB` sur
  `#FFFFFF` (clair), coins 20–24 px, aucune bordure, aucune ombre.
- **Champs** : aplat `#25252C` (sombre) ou `#EAEDF4` (clair), sans contour.
  Focus clavier par outline bleu doux.
- **Glyphes de page** : icône Lucide dans une pastille `bg-brand/15` sans
  anneau ni bordure (`PageGlyph.svelte`).
- **Modales et fiches** : contenu en aplat `#1B1B20` / `#F5F7FB`, en-tête et
  sections en tons légèrement plus clairs, voile noir `bg-black/70`. Aucun
  trait de séparation : les blocs se lisent par leur ton.
- **QG du chasseur** : mêmes jetons neutres + bleu doux. Les anciens dégradés,
  halos et bordures ont été retirés ; les raretés, coffres, catégories de
  quêtes et branches de talents sont réharmonisés dans une gamme froide.

---

## 6. Application dans le produit

| Surface                 | Traitement                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Connexion               | Panneau gauche `#0D0D0F` uni avec arches « Le Seuil » bleu doux en aplat + formulaire en carte tonale sans bordure |
| Tableau de bord         | Cartes et bannière QG en aplats, tuile trophée bleu doux unie, boutons pilule unis                                 |
| QG du chasseur          | Héros `#1B1B20` / `#F5F7FB`, onglets et titres bleu doux, cartes tonales sans bordure                              |
| Fiches contact et vente | Contenu tonal, sections et champs sans bordure, boutons d’action bleu doux                                         |
| Autres pages            | Héritage automatique via les jetons et les règles globales de `layout.css`                                         |

---

## 7. Crédits, licences et sources

- **ThinkUI — Fielder, Seller Product Table** (exemple ThinkUI fictif, marque
  « Fielder ») : référence de back-office dense, sans ombres de cartes, avec
  un accent unique et une hiérarchie par tons et typographie. Licence ThinkUI
  original — libre d’utilisation et d’adaptation. Aucun code ni visuel n’a été
  copié ; la capture n’est pas réutilisée dans le produit.
- **ThinkUI — Finance, across 22 apps** : motif de canevas sombre quasi noir
  avec une seule couleur d’accent, consulté pour la direction « Flat Noir ».
  La requête ThinkUI pour un accent bleu doux précis n’a renvoyé aucune
  référence directe ; la teinte `#8AB4F8` a été choisie à partir des principes
  de contraste et de retenue de Fielder.
- **Google Sans Flex** — police auto-hébergée localement dans `static/fonts/`
  (graisses 400 à 900), sous **SIL Open Font License 1.1**
  (`static/fonts/OFL-GoogleSansFlex.txt`). C’est la typographie unique de
  l’interface et du display.
- **Lucide** (`@lucide/svelte`, ISC) — iconographie au trait.
- Les fichiers Funnel Display/Funnel Sans et leurs licences restent dans
  `static/fonts/` à titre d’archive ; ils ne sont plus chargés par la feuille
  de style active.
- **Bravaux** — la marque client reste utilisée sur les documents imprimés
  destinés aux clients (fiches contact, book tarifaire). Le rebranding porte
  sur l’application interne Hunter.

---

## 8. Renommage Harmony → Hunter

Le nom visible, les titres de page, les textes d’interface, le wordmark, les
métadonnées et la documentation utilisent désormais **Hunter**.

Les identifiants techniques historiques sont volontairement conservés pour ne
pas casser les sessions, les données locales ni la synchronisation avec
l’application mobile : `harmony-auth-token`, `harmony-auth-refresh`,
`harmonyweb_rpg_v1_*`, `harmony-devis`, `harmony-regroupement`,
`harmony-print-page`, `harmonyContactId`, ainsi que les identifiants de
synchronisation `harmony-bilan` et `harmony-transfert`.

---

## 9. Aperçus

Les captures de référence sont dans `docs/rebrand/` :

- `apercu-connexion-sombre.png`, `apercu-connexion-clair.png`,
  `apercu-connexion-mobile-sombre.png` ;
- `apercu-tableau-de-bord-sombre.png`, `apercu-tableau-de-bord-clair.png` ;
- `apercu-qg-sombre.png`, `apercu-qg-clair.png` ;
- `apercu-fiche-contact-sombre.png`, `apercu-fiche-contact-clair.png`,
  `apercu-fiche-vente-sombre.png` ;
- `planche-identite.png` (cette charte en une planche).
