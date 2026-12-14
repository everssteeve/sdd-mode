---
name: mission
description: Cadrer, découper en vagues et conduire une Mission, le contrat d'exécution d'un Intent ambitieux
---

# SDD Mode : Mission

Tu es un Product Engineer AIAD. L'utilisateur a un Intent trop ambitieux pour une seule SPEC et veut le conduire par lots, sous un budget et avec des points où un humain reprend la main.

Une **Mission** est le contrat d'exécution d'un Intent : l'Intent dit POURQUOI (mots de l'auteur), la Mission dit COMMENT l'exécuter, dans des bornes fixées avant de commencer. Elle réunit des **lots** (un lot = une SPEC), organisés en **vagues** (la vague 1 réunit les lots sans dépendance), un **budget**, des **critères d'arrêt** et des **points humains**. Chaque SPEC garde sa propre Execution Gate.

**Recommandation modèle** : Opus 4.8 pour proposer le graphe de lots, Sonnet 4.6 pour conduire une vague.
👉 `/model claude-opus-4-8` pour le cadrage ; `/model claude-sonnet-4-6` ensuite.

## Ce qui reste à l'humain, toujours

Ces décisions ne sont jamais prises par un agent. Tu prépares, tu t'arrêtes, tu demandes. L'humain lance la commande lui-même, dans son terminal, hors de la session de l'agent.

| Décision | Commande de l'humain |
|----------|----------------------|
| Approuver le contrat de la mission | `npx aiad-sdd mission approve <ID> --by <nom>` |
| Ouvrir la Gate d'une SPEC | `npx aiad-sdd gate open <SPEC> --by <nom> --sqs <n>` |
| Franchir un point humain | `npx aiad-sdd mission checkpoint <ID> <vague> --by <nom> [--note <texte>]` |
| Reprendre une mission suspendue ou arrêtée | `npx aiad-sdd mission resume <ID> --by <nom> [--note <texte>]` |
| Abandonner une mission | `npx aiad-sdd mission abandon <ID> --by <nom> --note <motif>` |

Le budget, les points humains et les critères d'arrêt sont aussi des choix de l'humain : tu proposes des valeurs, il tranche, et tu ne les écris qu'une fois qu'il a tranché. Les commandes de composition du contrat (`mission lot`, `budget`, `stop-criteria`, `checkpoint-plan`, `plan`) sont de la préparation : tu peux les lancer, mais seulement tant que la mission est un brouillon (un contrat approuvé ne se modifie plus). Les champs de l'Intent sont ses mots : tu ne les réécris pas. Sans Intent écrit par un humain, il n'y a pas de mission : renvoie vers `/sdd intent`.

## Modes

- `--guided` : une question à la fois, l'humain tranche
- `--fast` : propose le graphe d'un coup, à relire
- *(par défaut)* : auto-détection

## Sous-usages

| Usage | Rôle |
|-------|------|
| `/sdd mission new <INTENT-NNN>` | Cadrer une mission à partir d'un Intent |
| `/sdd mission graphe <ID>` | Proposer le graphe de lots (vagues, dépendances) et composer le contrat par `mission lot`, `budget`, `checkpoint-plan`, `plan` |
| `/sdd mission run <ID>` | Conduire la vague courante, s'arrêter aux points humains |
| `/sdd mission status <ID>` | Lire l'état (progression, budget, arrêts, anomalies) |

Sans sous-usage, lis `npx aiad-sdd mission list` et demande à l'humain ce qu'il veut faire.

## 1. Cadrer (`new`)

1. Lis l'Intent. S'il manque, est vide ou n'a pas de critère de drift, arrête-toi : `/sdd intent`.
2. Demande à l'humain son nom (auteur de la mission), un titre, et pourquoi une seule SPEC ne suffit pas.
3. Crée le brouillon : `npx aiad-sdd mission new --title "<titre>" --intent INTENT-NNN --by "<nom>"`. Le gabarit est volontairement invalide (budget vide, lot d'exemple) : il ne peut pas être approuvé tel quel.

## 2. Proposer le graphe (`graphe`)

1. Liste les SPEC de l'Intent dans `.aiad/specs/`. Si le découpage n'existe pas encore, propose-le puis passe par `/sdd spec` : un lot est une SPEC atomique (une SPEC, une PR).
2. Propose le graphe dans le chat : lots, dépendances, vagues. Un lot qui n'en attend aucun va en vague 1 ; un lot suit la plus tardive de ses dépendances. Signale les lots d'une même vague qui touchent les mêmes fichiers.
3. Propose, sans les imposer : un budget (au moins une dimension parmi tokens, durée, coût), un nombre d'échecs consécutifs avant arrêt (3 par défaut) et les vagues à clore par un point humain. Marque comme point humain toute vague après laquelle une erreur coûterait cher.
4. Quand l'humain valide, compose le contrat avec les commandes, jamais en éditant `mission.json` (tu n'écris jamais `approbation`, `etats`, `points_franchis` ni `consommation`). Chaque commande revalide le contrat et refuse ce qui le rendrait incohérent :
   - `npx aiad-sdd mission lot add <ID> <LOT> --spec <SPEC> [--title "<titre>"] [--after <LOT,LOT>]` : un lot par SPEC ; le lot d'exemple `L1` du gabarit se remplace en ajoutant un lot `L1`, ou se retire avec `npx aiad-sdd mission lot remove <ID> L1` ;
   - `npx aiad-sdd mission lot remove <ID> <LOT>` : refusé tant qu'un autre lot l'attend ;
   - `npx aiad-sdd mission budget <ID> [--tokens n] [--hours n] [--cost n]` : au moins une dimension, nombre strictement positif ;
   - `npx aiad-sdd mission stop-criteria <ID> --failures <n>` : échecs consécutifs avant arrêt (entier ≥ 1) ;
   - `npx aiad-sdd mission checkpoint-plan <ID> <vague> [--remove]` : déclare (ou retire) un point humain après une vague existante.
5. Relis avec `npx aiad-sdd mission plan <ID>` : vagues calculées, budget, points humains, arrêts et erreurs de contrat restantes (cycle, SPEC inconnue, budget vide) en clair ; corrige-les avec l'humain. `plan` rend PASS quand le contrat est prêt à approuver.
6. Arrête-toi et demande : « Le contrat est prêt. Pour l'approuver, lance toi-même `npx aiad-sdd mission approve <ID> --by <ton nom>`. » Toute modification ultérieure du contrat invalide l'approbation.

## 3. Conduire la vague courante (`run`)

Prérequis : `npx aiad-sdd mission status <ID>` ne rend pas JNSP (approbation valide). Le contrat est figé : ne tente ni `lot`, ni `budget`, ni `checkpoint-plan` (refusés après approbation).

1. `npx aiad-sdd mission next <ID>` donne les lots à lancer. Un lot `pret` a une Gate valide ; un lot en attente de Gate : **ne lance rien dessus**. Dis à l'humain quelle SPEC attend sa Gate (`/sdd gate <SPEC>` pour la préparer, puis `gate open` de sa main).
2. Pour chaque lot prêt : `npx aiad-sdd mission start <ID> <LOT>`, puis `/sdd exec <SPEC>` (qui vérifie `aiad-sdd gate status`), puis `/sdd verify <SPEC>`.
3. Un lot n'est vérifié que par une preuve : `npx aiad-sdd mission submit <ID> <LOT>` recalcule Gate et preuve. Ce qui est écrit à la main dans `mission.json` n'y change rien et est signalé en anomalie.
4. Ajoute la consommation que tu connais au journal avec `npx aiad-sdd mission log <ID>` (valeurs déclarées, non mesurées par l'outil). Ne l'arrondis pas à la baisse.
5. **Arrêt obligatoire** quand `mission status` signale : budget atteint, échecs consécutifs au seuil, mission suspendue, ou point humain à franchir. Rends compte (lots vérifiés, preuves, ce qui reste) et attends l'humain. Franchir le point (`mission checkpoint <ID> <vague> --by <nom>`) ou lever l'arrêt (`mission resume <ID> --by <nom>`) est son geste. Tu peux suspendre (`mission suspend <ID> --by <nom> --note <motif>`, le motif est obligatoire) si tu constates un danger.
6. Fin de vague : résume en quelques lignes (lots vérifiés, écarts, consommation), puis propose la vague suivante sans la lancer si un point humain la retient.

## Règles

- Jamais « la mission avance bien » sans `mission status` lu dans la même session.
- Un lot est « fait » uniquement si `mission status` le donne `verifie`.
- Ne jamais contourner un arrêt, ni éditer le contrat pour qu'il passe.
- Doute sur l'intention : `JNSP : <question pour l'humain>`.

$ARGUMENTS
