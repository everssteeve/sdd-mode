---
id: SPEC-040-5
title: Runtimes Kilo Code et OpenCode — première marche de Timonier
parent_intent: INTENT-040
status: draft
format: prose
author: Steeve Evers
date: "2026-12-12"
---

# SPEC-040-5-runtimes-kilo-opencode

**Intent parent** : INTENT-040
**Auteur** : Steeve Evers *(rédaction : agent, 2026-12-12)*
**Statut** : draft — Gate non tenue par un humain
**Format** : prose

## 1. Contexte

`aiad-sdd emit-rules` génère, depuis une source unique (`.aiad/AGENT-GUIDE.md` et `.aiad/gouvernance/`), les fichiers de règles de six harness. Le Product Engineer travaille de plus en plus dans Kilo Code et dans OpenCode (dont le CLI Kilo est un fork), qui lisent nativement des agents, des commandes slash, des permissions et des serveurs MCP.

« Timonier » est le nom de travail d'une distribution SANS fork : elle pose, dans le harness de l'équipe, les agents, commandes et permissions de la méthode, reliés au serveur MCP `aiad-sdd mcp` (`npx aiad-sdd mcp`, transport stdio). Cette SPEC en est la première marche : deux runtimes d'`emit-rules`, `kilo` et `opencode`. Le serveur MCP est livré par ailleurs ; cette SPEC ne le décrit pas.

## 2. Comportement Attendu

1. `emit-rules --runtime kilo` et `--runtime opencode` sont acceptés ; `--runtime all` les inclut ; `emit-rules runtimes` les liste.
2. Règles : le condensé de la méthode reste dans `AGENTS.md`, que les deux harness lisent nativement et qu'`emit-rules` émet déjà. Aucun second fichier de règles n'est écrit.
3. Chaque runtime reçoit trois agents : `aiad-pe` (primaire, « Product Engineer — gardien de l'intention »), `aiad-relecteur` et `aiad-verificateur` (sous-agents). Chemins : `.kilo/agents/` pour Kilo, `.opencode/agents/` pour OpenCode.
   - `aiad-pe` part d'un Intent humain, n'écrit aucun code applicatif sans Gate ouverte (contrôle par l'outil MCP `aiad_gate_status`), s'arrête pour toute décision réservée (`aiad_human_decisions`), répond `JNSP : <question>` en cas d'incertitude et conduit une mission par vagues (`aiad_mission_next`, `aiad_verify_run`, `aiad_mission_submit_lot`).
   - `aiad-relecteur` relit du code qu'il n'a pas écrit ; l'édition lui est refusée (`edit: deny`) et son shell se limite à `git diff`, `log`, `show`, `status`.
   - `aiad-verificateur` lance `aiad_verify_run`, assemble `aiad_evidence_pack` ; l'édition lui est refusée.
4. Chaque runtime reçoit cinq commandes slash (`intent`, `spec`, `gate`, `mission`, `verify`), de 25 lignes au plus, dans `.kilo/commands/` ou `.opencode/commands/`. Si la procédure correspondante est installée par `aiad-sdd init` (`.claude/sdd/<nom>.md`), la commande y renvoie ; sinon elle décrit l'étape sur place. La commande `gate` dit que l'ouverture est faite par un humain avec `aiad-sdd gate open <SPEC> --by <nom> --sqs <n>` et ne l'exécute pas.
5. Configuration du projet : `kilo.jsonc` (Kilo) ou `opencode.jsonc` (OpenCode) déclare le serveur MCP local `aiad-sdd` et les permissions : édition refusée sur `.aiad/gates/**`, `.aiad/hooks/**`, `.aiad/gouvernance/**`, `.aiad/hook-bypass.yml` ; shell refusé pour `git commit*--no-verify*`, `*aiad-sdd gate open*`, `*aiad-sdd mission approve*`, `*aiad-sdd mission checkpoint*` ; confirmation pour `git push*`.
6. Tous les fichiers Markdown portent l'en-tête « DO NOT EDIT — regenerate via /aiad-emit-rules » et les marqueurs `generated-by` et `source-hash` (en commentaires HTML, pas en frontmatter : un champ inconnu dans le frontmatter d'un agent peut être transmis au fournisseur de modèle comme option). Les fichiers de configuration portent le même en-tête en commentaire `//` quand ils sont créés par `emit-rules`.
7. Idempotence : une deuxième passe ne change rien. `--check` est vert après génération, rouge si un fichier généré a été modifié à la main (la régénération le rétablit et le signale « régénéré », comme pour les autres runtimes). `--check` sans `--runtime` ne vérifie un de ces runtimes que si `.kilo/agents/aiad-pe.md` ou `.opencode/agents/aiad-pe.md` existe.

### Cas limites

1. Configuration existante en JSON pur → seules les clés AIAD (`mcp.aiad-sdd`, `permission.edit`, `permission.bash`) sont fusionnées ; les autres clés sont conservées ; une action simple (`"edit": "allow"`) devient la règle `"*"` ; les règles AIAD sont replacées en fin d'objet car la dernière règle qui correspond gagne ; fusion idempotente (rien n'est réécrit si déjà fusionné).
2. Configuration existante avec commentaires (JSONC), ou au format OpenCode « V2 » (`permissions` en tableau, `mcp.servers`, `agents`) → fichier non modifié ; `aiad.<runtime>.exemple.jsonc` est écrit à côté et signalé à l'exécution. Il n'est pas supprimé si la configuration devient fusionnable plus tard.
3. Plusieurs fichiers de configuration possibles : le premier trouvé reçoit la fusion (Kilo : `.kilo/kilo.jsonc`, `.kilo/kilo.json`, `kilo.jsonc`, `kilo.json` ; OpenCode : `opencode.json`, `opencode.jsonc`, `.opencode/opencode.json`, `.opencode/opencode.jsonc`) ; sinon `kilo.jsonc` ou `opencode.jsonc` est créé.
4. Procédures `.claude/sdd/*.md` absentes → commandes autonomes, toujours de 25 lignes au plus.

## 3. Critères d'Acceptation

- [x] CA-001 — `kilo` et `opencode` sont dans `RUNTIMES_VALIDES` et `--runtime all` les génère (tests).
- [x] CA-002 — fichiers attendus présents pour chaque runtime : trois agents, cinq commandes, une configuration (tests).
- [x] CA-003 — frontmatter valide des agents et des commandes (mode, description, agent), commandes de 25 lignes au plus (tests, analyseur de frontmatter minimal écrit pour le test).
- [x] CA-004 — `aiad-relecteur` et `aiad-verificateur` ont `edit: deny` ; le shell du relecteur est refusé par défaut (tests).
- [x] CA-005 — la configuration déclare le serveur MCP `npx aiad-sdd mcp` et tous les refus et la confirmation listés au §2.5 (tests).
- [x] CA-006 — aucun agent ni commande ne contient `gate open` hors d'une phrase qui dit que l'humain la lance et que l'agent s'en abstient (tests).
- [x] CA-007 — idempotence, `--check` vert puis rouge après modification manuelle, `--check` sans `--runtime` muet sur un runtime jamais généré (tests).
- [x] CA-008 — configuration préexistante : autres clés conservées, fusion idempotente ; JSONC avec commentaires intact avec exemple écrit à côté ; format V2 non fusionné (tests).
- [ ] CA-009 — les agents, commandes et la configuration sont chargés sans erreur par une vraie session Kilo Code et par une vraie session OpenCode. **Partiel** : OpenCode chargé le 2026-12-14 (1.19.6) et le 2026-12-26 (2.5.1) : trois agents, serveur MCP et permissions vus, `gate open`, `--no-verify` et écriture dans `.aiad/gouvernance/` refusés. Kilo Code n'a pas été lancé.

## 4. Déploiement et retour arrière

Livré dans la 2.0 : `lib/emit-rules-timonier.js` (module neuf), un branchement dans `lib/emit-rules.js` (liste des runtimes, témoins de `--check`, un appel), tests `test/emit-rules-timonier.test.js`. Un projet qui lance `emit-rules --runtime all` voit apparaître `.kilo/`, `.opencode/`, `kilo.jsonc` et `opencode.jsonc` : changement assumé, à signaler dans les notes de version. Retour arrière : supprimer ces chemins ; `emit-rules` n'en supprime aucun. Dans une configuration fusionnée, retirer à la main les clés `mcp.aiad-sdd` et les motifs AIAD de `permission.edit` et `permission.bash`.

## 5. Limites connues

- **Formats vérifiés le 2026-12-12** par Context7 (`/websites/kilo_ai`, `/websites/opencode_ai`, `/anomalyco/opencode`) sur les pages kilo.ai/docs (custom-modes, custom-subagents, workflows, agent-permissions, custom-rules, agents-md, MCP, settings) et opencode.ai/docs (agents, commands, permissions, mcp-servers, instructions, migrate-v1, config). Les pages web elles-mêmes n'ont pas été lues directement.
- **NON essayé dans une vraie session Kilo.** Essayé avec OpenCode 1.19.6 et 2.5.1 (voir CA-009). Restent incertains pour Kilo : la sémantique exacte du motif `**` dans les règles `edit`, le nom des outils MCP tel que le voient les permissions, le comportement par défaut d'une action sans règle selon la version, l'acceptation par Kilo d'une configuration qui contient en plus l'en-tête `//` (JSONC documenté pour `kilo.jsonc` et `opencode.jsonc`).
- Écart au relevé du 2026-12-12 : la documentation OpenCode décrit maintenant un format « V2 » (permissions en tableau `{action, resource, effect}`, `mcp.servers`, `agents`). Le format « V1 » (`permission`, `mcp.<nom>`, agents en Markdown) y est dit toujours supporté et est celui de Kilo ; on émet le V1. Une configuration OpenCode déjà en V2 n'est pas fusionnée (exemple écrit à côté). Kilo ne lit plus les dossiers `.opencode/` mais lit encore `opencode.json(c)` : avec les deux runtimes, les clés AIAD identiques fusionnent sans conflit.
- Écart au brief : OpenCode reçoit `opencode.jsonc` (et non `opencode.json`) quand aucune configuration n'existe, pour pouvoir porter l'en-tête « généré » en commentaire.
- **Les permissions d'un harness ne sont pas un contrôle opposable.** Un script lancé depuis le shell les contourne, de même que `git commit -n` (court de `--no-verify`, non couvert par le motif) ou une commande écrite autrement. Le contrôle opposable reste celui rejoué en intégration continue (`gate` enregistrée par un humain, `verify`, Drift Lock).
- Un `AGENTS.md` régénéré par `emit-rules` écrase une édition manuelle, comme pour les autres runtimes.
