---
id: SPEC-040-6
title: Site www.aiad.ovh 2.0, généré depuis site-src
parent_intent: INTENT-040
status: draft
format: prose
author: Steeve Evers
date: "2026-12-12"
---

# SPEC-040-6-site-v2

**Intent parent** : INTENT-040
**Auteur** : Steeve Evers *(rédaction : agent, 2026-12-12)*
**Statut** : draft, Gate non tenue par un humain
**Format** : prose

## 1. Contexte

Jusqu'à la 1.21, les 60 pages de `site/` étaient écrites à la main, en-tête, navigation, barre latérale et pied de page recopiés dans chacune. La 2.0 repositionne le projet en trois étages (AIAD la méthode, SDD Mode le framework, Timonier l'outil) : la navigation change sur toutes les pages, et rien ne garantissait qu'une édition manuelle les touche toutes.

## 2. Comportement Attendu

1. `node scripts/build-site.js` produit `site/` depuis `site-src/` : `site.json` (navigation, pied, libellés fr et en), `pages/<lang>/**` (bloc `<!--meta … -->` puis contenu de `<main>`), `assets/**` et `racine/**` copiés tels quels. Zéro dépendance.
2. Jetons : `{{version}}` (version de `package.json`, dans une zone `VERSION:START/END` que `version-sync --check` contrôle), `{{doctrine}}`, `{{lateral}}` (barre latérale tirée de la navigation).
3. Liens de navigation relatifs à la page, `aria-current` sur la page courante, `hreflang` vers la page jumelle déclarée par `alt:`.
4. `search-index.json` par langue est généré depuis les titres, descriptions et titres de section.
5. Un lien interne vers un fichier absent fait échouer la génération (code 1), sauf `--tolerant`.
6. `--check` n'écrit rien et rend 1 si `site/` diffère de ce que la génération produirait (page éditée à la main, fichier en trop ou absent). Le workflow `site-deploy` l'exécute avant toute publication.
7. Système de design : thème clair « registre » (papier, encre, sceau cinabre pour la décision humaine, vert pour la preuve), polices système, couleurs en hexadécimal, aucun appel tiers, `prefers-reduced-motion` respecté. Les classes des pages 1.x restent couvertes.
8. Pages nouvelles en fr et en : accueil, méthode, SDD Mode, Timonier, réglementaire finance, missions, dossier de preuves. L'accueil porte un démonstrateur de mission interactif, lisible sans JavaScript.
9. Ton : aucune promesse de conformité ; les limites connues figurent dans les pages.

## 3. Critères d'Acceptation

- [x] CA-001 : `node --test test/build-site.test.js` passe (métadonnées, liens relatifs, gabarit, index de recherche, liens cassés, dérive).
- [ ] CA-002 : `node scripts/build-site.js` se termine sans lien cassé, puis `--check` rend 0.
- [ ] CA-003 : `node bin/aiad-sdd.js version-sync --check` rend 0 sur le site généré.
- [ ] CA-004 : `pa11y-ci` WCAG2AA passe sur toutes les pages de `site/`, sans exception.
- [ ] CA-005 : aucune page ne déborde horizontalement à 390 px de large.
- [ ] CA-006 : relecture humaine des pages Réglementaire par un juriste ou un responsable conformité (condition de RESEARCH-042).

## 4. Déploiement et retour arrière

Le site ne se publie que depuis `main`, par le workflow `site-deploy`, après accord explicite. Retour arrière : restaurer `site/` au commit précédent ; `site-src/` n'est pas lu par la publication.

## 5. Limites connues

- Le contenu des pages héritées de la 1.x n'a pas été réécrit, seulement rhabillé et purgé de ses mentions périmées.
- La table réglementaire n'a pas été relue par un professionnel du droit.
- Le démonstrateur de mission est une illustration : il ne lit aucun projet réel.
