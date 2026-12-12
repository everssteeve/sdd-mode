---
id: SPEC-040-4
title: Serveur MCP local — l'état de la démarche pour tout harness agentique
parent_intent: INTENT-040
status: draft
format: prose
author: Steeve Evers
date: "2026-12-12"
---

# SPEC-040-4-serveur-mcp

**Intent parent** : INTENT-040
**Auteur** : Steeve Evers *(rédaction : agent, 2026-12-12)*
**Statut** : draft — Gate non tenue par un humain
**Format** : prose

## 1. Contexte

`aiad-sdd` installe dans un dépôt une méthode pilotée par l'intention : Intents écrits par un humain, SPEC, Execution Gate par SPEC, preuves d'exécution, et en 2.0 des missions. Aujourd'hui seul Claude Code y accède, par des commandes slash. L'Intent 040 demande une plateforme qui outille la démarche pour les harness agentiques du marché (Kilo Code, OpenCode, Claude Code, Cursor, Codex…).

Le Model Context Protocol est le point d'accès commun à ces harness. Cette SPEC livre un serveur MCP local, lancé par `aiad-sdd mcp`, qui permet à un agent de lire l'état de la démarche et de savoir quoi faire ensuite.

Règle de doctrine : l'humain décide. Le serveur n'expose aucun outil qui ouvre une Gate, approuve une mission, franchit un point humain ou modifie un Intent.

## 2. Comportement Attendu

1. `aiad-sdd mcp` démarre un serveur MCP sur stdio, sans dépendance. Un message JSON-RPC 2.0 par ligne, sans saut de ligne interne ; seul du JSON-RPC sort sur stdout, les journaux sur stderr. Les requêtes sont traitées une à une, dans l'ordre. Le serveur s'arrête à la fermeture de l'entrée.
2. Protocole tolérant : le serveur répond à `initialize` (version du client renvoyée si gérée, sinon 2025-11-25), à `notifications/initialized` (sans réponse), à `ping` et à `server/discover` (clients 2026-07-28) ; il accepte `tools/list` et `tools/call` sans `initialize` préalable. Une version annoncée en `_meta` et non gérée reçoit l'erreur -32022 avec les versions gérées. Versions gérées : 2026-07-28, 2025-11-25, 2025-06-18.
3. `initialize` et `server/discover` portent `serverInfo { name: "aiad-sdd", version }` (version du paquet) et `instructions` : partir d'un Intent humain, ne pas coder sans Gate ouverte, s'arrêter et demander à l'humain pour toute décision réservée.
4. Outils de lecture (`readOnlyHint: true`) : `aiad_intents_list`, `aiad_intent_get`, `aiad_specs_list`, `aiad_spec_get`, `aiad_gate_status`, `aiad_gate_precheck`, `aiad_evidence_status`, `aiad_missions_list`, `aiad_mission_status`, `aiad_mission_next`, `aiad_human_decisions`.
5. Outils d'action bornée (`readOnlyHint: false`, `destructiveHint: false`) : `aiad_verify_run`, `aiad_evidence_pack`, `aiad_mission_submit_lot`, `aiad_mission_log`.
6. `aiad_human_decisions` renvoie les décisions réservées à un humain et la commande qu'il lance lui-même (`aiad-sdd gate open <SPEC> --by <nom> --sqs <n>`, `aiad-sdd mission approve <ID> --by <nom>`, `aiad-sdd mission checkpoint <ID> <vague> --by <nom>`).
7. Aucun nom d'outil ne contient `open`, `approve` ni `checkpoint`.
8. Toute lecture est confinée à `.aiad/` : un identifiant qui contient `..`, un séparateur, un chemin absolu ou qui ne suit pas le motif d'un identifiant est refusé ; les liens symboliques sont résolus avant lecture. Les textes renvoyés sont plafonnés à 60 000 caractères, avec mention de la coupe.
9. Résultat d'un outil : `content: [{ type: "text", text }]` et `structuredContent`. Une erreur d'outil (argument invalide, module absent, exception) est un résultat `isError: true` au texte lisible, sans pile d'appels. Un outil inconnu rend -32602, une méthode inconnue -32601, un JSON invalide -32700 (le serveur continue).
10. Les modules voisins (`gate-record`, `verify`, `evidence`, `mission`) sont importés à la demande ; absents, l'outil répond une erreur lisible et le serveur reste vivant.

### Cas limites

1. Notification (sans `id`) → aucune réponse, y compris pour une méthode inconnue.
2. Ligne vide sur l'entrée → ignorée.
3. Lot JSON-RPC (tableau) → -32600 (retiré du protocole depuis 2025-06-18).
4. Texte contenant U+2028 ou U+2029 → échappé, la réponse reste sur une ligne.
5. `aiad_specs_list` sans module de Gate → la liste est rendue, `etat_gate` est `null` et `gate_indisponible` dit pourquoi.
6. `aiad_mission_log` avec une consommation négative ou non numérique → refusée avant tout appel au module.

## 3. Critères d'Acceptation

- [x] CA-001 — `initialize`, `server/discover`, `ping`, notifications, méthode inconnue, version non gérée (-32022) se comportent comme décrit (tests).
- [x] CA-002 — `tools/list` expose les 15 outils, schémas valides, annotations posées, aucun nom ne contenant `open`, `approve` ni `checkpoint` (test).
- [x] CA-003 — `tools/call` fonctionne sans `initialize` ; lecture d'un Intent et d'une SPEC ; liste des SPEC avec état de Gate injecté (tests).
- [x] CA-004 — un argument hors `.aiad/` (`../../etc/passwd`, chemin absolu, fichier de la racine du projet) est refusé et le fichier visé n'est pas lu (test).
- [x] CA-005 — outil inconnu, module voisin absent, exception d'outil, argument invalide : réponses conformes, sans pile d'appels (tests).
- [x] CA-006 — JSON invalide → -32700 et le serveur continue ; deux requêtes d'affilée répondues dans l'ordre ; seule du JSON sort sur la sortie (tests en mémoire).
- [x] CA-007 — un vrai processus Node lancé depuis un dossier temporaire répond à deux requêtes sur stdio et s'arrête à la fermeture de stdin (test de bout en bout).
- [ ] CA-008 — la commande `aiad-sdd mcp` est câblée au CLI et visible dans l'aide (hors de cette SPEC : câblage fait séparément, non testé ici).
- [ ] CA-009 — le serveur est essayé dans un vrai client (Kilo Code, OpenCode, Claude Code) (non fait).

## 4. Déploiement et retour arrière

Livré dans la 2.0 : `lib/mcp-server.js` (protocole et boucle stdio), `lib/mcp-outils.js` (outils), `test/mcp-server.test.js`. Aucune dépendance ajoutée, aucun format d'artefact modifié, aucune écriture hors des modules voisins appelés par les outils d'action. Retour arrière : retirer le câblage de la commande `mcp` ; rien d'autre ne dépend de ces modules.

## 5. Limites connues

- Transport stdio seulement : pas de Streamable HTTP, pas d'authentification, pas de notification serveur → client, pas de ressources ni d'invites.
- Révision de protocole : vérifiée le 2026-12-12 dans la documentation du protocole (2025-11-25 et 2026-07-28 lues ; 2026-07-28 est la plus récente lue). Ce qui n'a pas été vérifié : le détail complet de 2026-07-28 hors des extraits consultés, et la révision 2025-06-18, retenue d'après la connaissance du socle.
- Non essayé dans un vrai client Kilo Code, OpenCode, Claude Code, Cursor ou Codex : seuls des clients simulés par les tests ont parlé au serveur.
- Un agent qui dispose d'un shell peut toujours appeler le CLI lui-même : le serveur est une interface, pas une barrière. Les barrières sont l'enregistrement humain de la Gate et le contrôle rejoué en intégration continue.
- `aiad_mission_submit_lot` transmet aux missions un objet de dépendances vide par défaut ; son contenu réel dépend du module `lib/mission.js`, dont l'interface est tenue par une autre SPEC.
- Pas de contre-pression sur la sortie : un client qui ne lit pas stdout fait grossir la mémoire du processus.
