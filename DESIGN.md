# DESIGN

Direction : **un registre**. Papier, encre, et un sceau pour ce qu'un humain a décidé. Source : `site-src/assets/css/main.css`.

## Scène

Un responsable du risque lit en plein jour, sur un écran de bureau, un document dont il devra répondre. Thème clair, contraste d'imprimé, rien qui clignote.

## Couleur (stratégie : retenue, deux accents à rôle fixe)

| Rôle | Jeton | Valeur |
|---|---|---|
| Papier | `--paper`, `--paper-soft`, `--surface` | `#f6f3ec`, `#eee9dc`, `#fcfaf5` |
| Encre | `--ink`, `--ink-soft`, `--ink-faint` | `#1b1d24`, `#454955`, `#5c606b` |
| Filets | `--line`, `--line-strong` | `#d8d1c1`, `#b9b09c` |
| Sceau : décision humaine | `--seal`, `--seal-ink`, `--seal-wash` | `#d9482b`, `#a3301a`, `#f7e3da` |
| Preuve exécutée | `--proof`, `--proof-wash` | `#1d5a47`, `#dfece4` |
| Encre de nuit : bandeaux, terminal | `--night`, `--night-2`, `--night-ink` | `#171922`, `#232632`, `#ece8dc` |

Le cinabre ne sert qu'à ce qui relève d'une personne (Gate, approbation, point humain, action principale). Le vert ne sert qu'à ce qui est prouvé. Le texte cinabre sur papier utilise `--seal-ink` (contraste AA) ; `--seal` est réservé aux traits et aux pastilles. Couleurs en hexadécimal, parce que l'audit pa11y ne lit pas `oklch`.

## Typographie

- Titres : sérif système (`Iowan Old Style`, Palatino, P052), graisse 600, interlettrage serré, italique pour l'accent.
- Texte : sans système (`Avenir Next`, Segoe UI), 17 px, interligne 1,65, mesure de 56 à 68 caractères.
- Étiquettes, références, terminal : mono système, capitales espacées à 0,74 rem.
- Aucune police distante.

## Mise en page

- Largeur 76 rem, gouttière fluide `clamp(1.25rem, 4vw, 3rem)`.
- Le filet remplace la carte : listes réglées (`.tiers`, `.marches`, `.dire`, `.registre`), pas de boîtes ombrées.
- Deux colonnes asymétriques (`.split` 5/7 ou 7/5), note de marge (`.note-marge`) pour les réserves.
- Bandeau de nuit (`.band-night`) une fois par page au plus, pour la démonstration ou la comparaison.

## Composants

`.masthead` (une), `.folio`, `.seal`, `.tiers`, `.fil` (cycle, pastilles sceau et preuve), `.mission` (démonstrateur), `.terminal`, `.registre` (tableau), `.etat` (livré, proposé, hors périmètre), `.dire`, `.parole`, `.marches`, `.page-tete`, `.prose`. Les classes 1.x (`.page-grid`, `.sidebar`, `article.doc`, `.callout`, `.card`, `.pill`) restent stylées.

## Mouvement

Apparition douce au défilement (`[data-apparait]`), transitions d'état du démonstrateur, courbe `cubic-bezier(0.22, 1, 0.36, 1)`. Rien n'anime une propriété de mise en page. Tout s'annule sous `prefers-reduced-motion`, et sans JavaScript tout est visible.

## Interdits

Bordure latérale colorée, texte en dégradé, verre dépoli, chiffre géant en vedette, grille de cartes identiques, fenêtre modale, tiret cadratin.
