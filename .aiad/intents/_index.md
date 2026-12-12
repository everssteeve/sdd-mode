# Index des Intent Statements

> Chaque Intent Statement capture le POURQUOI d'une fonctionnalité avant toute spécification.
> Format : `INTENT-NNN-[nom-court].md`
> Commande : `/sdd-intent` dans Claude Code

| ID | Titre | Auteur | Date | SPECs liées | Statut |
|----|-------|--------|------|-------------|--------|
| INTENT-001 | Feedback qualitatif utilisateurs SDD Mode | Steeve Evers | 2026-05-29 | SPEC-001-1 | done |
| INTENT-002 | Gouvernance SDD enforced par le harness (advisory → enforced) | Steeve Evers | 2026-06-08 | SPEC-002-1 | done |
| INTENT-003 | Phase Research + Discovery obligatoire avant la SPEC (§3.5) | Steeve Evers | 2026-06-08 | SPEC-003-1 | done |
| INTENT-004 | Exécution phasée + mini-gates + 3e verdict CONDITIONAL (§3.6) | Steeve Evers | 2026-06-08 | SPEC-004-1 | done |
| INTENT-005 | Budget d'instructions push → pull (gouvernance par paths, §3.7) | Steeve Evers | 2026-06-08 | SPEC-005-1 | done |
| INTENT-006 | Canary suite + alignement des références modèles (§3.10) | Steeve Evers | 2026-06-09 | SPEC-006-1 | done |
| INTENT-007 | Memory native — promotion from logs + anti dock rot (§3.8) | Steeve Evers | 2026-06-09 | SPEC-007-1 | done |
| INTENT-008 | Cycle SDD comme graphe de Tasks (§3.9) | Steeve Evers | 2026-06-09 | SPEC-008-1 | done |
| INTENT-009 | Observabilité native — statusLine + OTel + usage skills (§3.11) | Steeve Evers | 2026-06-09 | SPEC-009-1 | done |
| INTENT-010 | Cross-model review additive-only (§3.12) | Steeve Evers | 2026-06-09 | SPEC-010-1 | done |
| INTENT-011 | Distribution plugin + /goal + toggles de hooks (§3.13) | Steeve Evers | 2026-06-09 | SPEC-011-1 | done |
| INTENT-012 | Garde-fous de conception — doctrine + proportionnalité + grill-me + sunset (§4) | Steeve Evers | 2026-06-09 | SPEC-012-1 | done |
| INTENT-013 | Zéro drift sur soi-même — site et docs alignés sur la version livrée | Steeve Evers | 2026-06-11 | SPEC-013-1a/2/3/4a done · 1b archiv · 4b draft | done |
| INTENT-014 | Empirisme prouvé — gates qualité actifs et claims sourcés | Steeve Evers | 2026-06-11 | SPEC-014-1, SPEC-014-2 done | done |
| INTENT-015 | Sobriété du CLI — noyau assumé, longue traîne extraite | Steeve Evers | 2026-06-11 | SPEC-015-1/2-1/2-2/3 done | done |
| INTENT-016 | Dashboard exemplaire — fondations accessibles, sobres, maintenables | Steeve Evers | 2026-06-11 | SPEC-016-1/2/3/4 done | done |
| INTENT-017 | Vivre le projet au quotidien — Aujourd'hui, triage, digest | Steeve Evers | 2026-06-11 | SPEC-017-1/2/3/4 done | done |
| INTENT-018 | La valeur réalisée comme boussole — outcomes, EBM, bilan humains/agents | Steeve Evers | 2026-06-11 | SPEC-018-1/2/3/4/5 done | done |
| INTENT-019 | Verification-first — dériver des tests des critères EARS | Steeve Evers | 2026-06-11 | SPEC-019-1, SPEC-019-2 | done |
| INTENT-020 | Spec-anchored par construction — deltas et redevabilité bidirectionnelle | Steeve Evers | 2026-06-11 | SPEC-020-1/2 done | archived |
| INTENT-021 | Empreinte mesurée — tokens et coût par fonctionnalité | Steeve Evers | 2026-06-11 | SPEC-021-1/2 done | archived |
| INTENT-022 | Dogfooding complet — le CLI sous SPEC | Steeve Evers | 2026-06-11 | SPEC-022-1/2 done | archived |
| INTENT-023 | Rayonnement honnête — comparatif public et runtimes élargis | Steeve Evers | 2026-06-11 | SPEC-023-1, SPEC-023-2 | archived |
| INTENT-024 | Traçabilité honnête des SPECs sans code applicatif — exemption explicite (FACT-004) | Steeve Evers | 2026-06-19 | SPEC-024-1 | done |
| INTENT-025 | Corriger le contraste des kickers et pills gold (WCAG 1.4.3) | Steeve Evers | 2026-06-22 | SPEC-025-1 | done |
| INTENT-026 | Archivage automatique des artefacts done (Intents + SPECs) | Steeve Evers | 2026-06-23 | SPEC-026-1 | done |
| INTENT-027 | Automatisation CI de la collecte de métriques DORA/Flow | Steeve Evers | 2026-06-23 | SPEC-027-1/2/3 done | archived |
| INTENT-028 | Fiabilité CI bin/ + cartographie consommateurs traçabilité | Steeve Evers | 2026-06-24 | SPEC-028-1, SPEC-028-2 | archived |
| INTENT-029 | Archivage automatique des FACTs résolus | Steeve Evers | 2026-06-24 | SPEC-029-1 | done |
| INTENT-030 | EcoLogits — mesure et réduction de l'impact écologique du cycle SDD | Steeve Evers | 2026-06-24 | SPEC-030-1/2/3/4 done | done |
| INTENT-031 | Chaînage automatique conditionnel du cycle SDD + correctif hook Stop | Steeve Evers | 2026-06-25 | SPEC-031-1/2/3 done | archived |
| INTENT-032 | Recommandation modèle actionnable dans toutes les commandes /sdd et /aiad (FACT-015) | Steeve Evers | 2026-06-25 | SPEC-032-1 | archived |

## Cycle de vie d'un Intent Statement

Chaque Intent Statement possède un champ `status:` dans son frontmatter :

| Statut | Signification | Transition |
|--------|---------------|------------|
| `draft` | Intent en cours de rédaction, pas encore validé par un stakeholder | → `active` (après validation PM + stakeholder) |
| `active` | Intent validé, au moins une SPEC en cours ou planifiée | → `done` (toutes les SPECs liées sont validées et mergées) |
| `done` | Intent réalisé, toutes les SPECs liées sont complétées | → `archived` (après revue à l'Atelier d'Intention) |
| `archived` | Intent historique, conservé pour traçabilité | Réactivation possible → `active` (nécessite un nouvel Intent Statement de justification) |

### Signaux de santé (`/aiad-health`)

- **Zombie** : Intent `active` sans activité depuis >30 jours → décision humaine requise (archiver ou relancer)
- **Orphelin** : Intent `active` sans SPEC liée → probablement un intent non décomposé
- **Draft oublié** : Intent `draft` depuis >14 jours → intention pas mûre ou abandonnée
| INTENT-033 | Aligner /sdd gate et /sdd context sur la doctrine AIAD v1.9 | Steeve Evers | 2026-09-25 | SPEC-033-1/2/3/4 draft | active |
| INTENT-034 | Synchroniser les agents de gouvernance du package sur le corpus Drive, qui fait foi | Steeve Evers | 2026-09-25 | SPEC-034-1/2 draft | active |
| INTENT-035 | Réactiver la distribution npm du package aiad-sdd | Steeve Evers | 2026-09-25 | — | active |
| INTENT-036 | Améliorer l'aspect agentique de SDD Mode — un agent par rôle, qui gère ses sous-agents | Steeve Evers | 2026-11-15 | SPEC-036-1/2/3 ready | active |
| INTENT-037 | Refondre le dashboard — une vision globale et un onglet par rôle, avec un design system moderne | Steeve Evers | 2026-11-15 | SPEC-037-1/2 ready | active |
| INTENT-038 | Retrouver dans le dashboard les métriques qu'expose AIAD | Steeve Evers | 2026-11-15 | SPEC-038-1/2 ready | active |
| INTENT-039 | AIAD et SDD Mode 2.0 — de l'outil de recherche à l'outil utilisable en production | Steeve Evers | 2026-11-17 | SPEC-039-1/2/3/4 draft | active |
| INTENT-040 | AIAD, SDD Mode et le site en 2.0 à l'état de l'art — des intentions de plus grande ambition, et un outil pour le Product Engineer | Steeve Evers | 2026-12-12 | SPEC-040-1/2/3/4/5 draft | active |
