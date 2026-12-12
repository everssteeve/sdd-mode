---
id: SPEC-040-3
title: Missions — le contrat d'exécution d'un Intent ambitieux
parent_intent: INTENT-040
status: draft
format: prose
author: Steeve Evers
date: "2026-12-12"
---

# SPEC-040-3-missions

**Intent parent** : INTENT-040
**Auteur** : Steeve Evers *(rédaction : agent, 2026-12-12)*
**Statut** : draft — Gate non tenue par un humain
**Format** : prose

## 1. Contexte

L'auteur veut que la 2.0 permette de produire des intentions de plus grande ambition grâce aux harness agentiques récents (sous-agents, exécutions de plusieurs heures). La méthode s'arrête aujourd'hui à un Intent écrit par un humain, des SPEC atomiques (une SPEC, une PR, environ 200 lignes), une Execution Gate par SPEC, l'exécution, la validation. Rien ne porte un travail de plusieurs jours fait de dizaines de SPEC.

Les pratiques publiées convergent : une longue exécution tient si l'on outille un découpage en graphe exécuté par vagues, un budget et des critères d'arrêt fixés avant, un état d'avancement que l'agent ne peut pas déclarer lui-même, des points où un humain reprend la main, et un journal qui permet de reprendre.

Cette SPEC introduit la **Mission** : le contrat d'exécution d'un Intent. L'Intent reste l'artefact humain (le pourquoi) ; la Mission est son plan d'exécution borné (lots = SPEC, dépendances, budget, arrêts, points humains). Elle s'appuie sur le socle de SPEC-040-1 (`lib/controle-humain.js`) et sur l'état des Gates et des preuves de SPEC-040-1 et SPEC-040-2.

## 2. Comportement Attendu

1. Une mission vit dans `.aiad/missions/<MISSION-NNN-slug>/` : `mission.json` (contrat et état, schéma `aiad-mission/1`) et `journal.md` (une ligne horodatée par événement). Le JSON est choisi parce qu'un agent le réécrit moins librement que du Markdown.
2. **Création.** `creerMission` exige un Intent existant dans `.aiad/intents/` et un auteur. Elle écrit un gabarit volontairement invalide (budget vide, lot d'exemple à remplacer) : l'humain doit le remplir.
3. **Contrat.** `validerContrat` liste en français les erreurs : lot en double ou hors format (`[A-Za-z0-9_-]+`), lot sans SPEC, dépendance inconnue ou sur soi-même, cycle (nommé), aucun lot, budget absent ou sans aucune dimension positive (`tokens_max`, `duree_max_h`, `cout_max_eur`), `echecs_consecutifs_max` qui n'est pas un entier supérieur ou égal à 1, point humain sur une vague inexistante.
4. **Vagues.** `calculerVagues` range les lots en couches : la vague 1 réunit les lots sans dépendance, un lot suit la plus tardive de ses dépendances, l'ordre de déclaration est conservé, un cycle lève une erreur.
5. **Approbation.** `approuverMission` est refusée depuis une session d'agent, rend JNSP si le contrat est invalide, refuse si une SPEC citée n'existe pas dans `.aiad/specs/`, puis écrit `approbation { par, date, empreinte_contrat }`. En profil `regule`, l'auteur ne peut pas approuver sa propre mission. L'empreinte (`empreinteContrat`) couvre l'Intent, le titre, les lots, le budget, les arrêts et les points humains ; elle ne couvre ni l'avancement, ni la consommation, ni le journal. Élargir le budget, ajouter un lot ou retirer un point humain invalide donc l'approbation (`etatApprobation`).
6. **État faisant foi.** `etatsDerives` recalcule à chaque appel l'état de chaque lot : `verifie` si et seulement si la Gate de sa SPEC ET la preuve d'exécution sont valides. Un `verifie` écrit à la main dans `mission.json` est ignoré (le lot est ramené à `a-verifier`) et signalé dans `anomalies`.
7. **Lots à lancer.** `prochainsLots` ne propose rien sans approbation valide (JNSP) ni pendant qu'une règle d'arrêt est déclenchée (FAIL, ou CONDITIONAL pour un point humain à franchir). Un lot est proposé quand toutes ses dépendances sont `verifie` ; il est `pret` seulement si la Gate de sa SPEC est valide, sinon il attend qu'un humain ouvre la Gate. Plusieurs lots d'une même vague peuvent être prêts ensemble. Un point humain non franchi retient toutes les vagues qui suivent.
8. **Exécution.** `demarrerLot` refuse un lot non prêt. `soumettreLot` recalcule : Gate et preuve valides, le lot passe `verifie` et le compteur d'échecs consécutifs revient à zéro (PASS) ; sinon le lot passe `a-verifier`, le compteur augmente et les motifs de Gate et de preuve sont rendus (FAIL). Tous les lots vérifiés, la mission passe `terminee`.
9. **Arrêts.** Sont déclenchés : une dimension de budget dont la consommation atteint le plafond ; un nombre d'échecs consécutifs égal au seuil ; la fin d'une vague listée en point humain, non encore franchie ; la suspension. `consigner` additionne une consommation (les valeurs négatives sont refusées).
10. **Humain.** `franchirPoint`, `reprendreMission` et `abandonnerMission` sont refusés depuis une session d'agent. `franchirPoint` refuse une vague non terminée ou qui n'est pas un point humain. `reprendreMission` remet le compteur d'échecs à zéro : c'est le moyen de lever un arrêt sur échecs. `suspendreMission` reste ouverte à tous : freiner ne demande pas de droit.
11. **Synthèse.** `etatMission` rend le contrat, l'approbation, la progression par vague, la consommation face aux plafonds, les arrêts, les lots à lancer et les anomalies. Verdict : JNSP si le contrat ou l'approbation est invalide ; FAIL si un arrêt de budget, d'échecs, de suspension ou d'abandon est déclenché ; CONDITIONAL si un point humain attend ; PASS sinon.
12. **Composition du contrat** (`lib/mission-contrat.js`). Tant que la mission est un `brouillon` sans approbation, `ajouterLot`, `retirerLot`, `fixerBudget`, `fixerArret`, `declarerPointHumain`, `retirerPointHumain` composent le contrat sans éditer `mission.json`. Chacune revalide avec `validerContrat` : une opération qui introduit une erreur (doublon, dépendance inconnue, lot encore attendu par un autre, vague inexistante, valeur non positive) est refusée (FAIL) et rien n'est écrit ; les erreurs qui préexistaient (un brouillon est incomplet) sont rendues dans `restant`. Sur une mission approuvée, ou dont `approbation` est renseignée, toutes sont refusées (FAIL) : l'approbation porte l'empreinte du contrat, qu'une modification ferait mentir. Ces fonctions sont de la préparation et ne sont pas refusées en session d'agent ; `planContrat` rend les vagues calculées, le budget, les points humains, les arrêts et les erreurs restantes (JNSP si le contrat est invalide, FAIL si une SPEC citée n'existe pas, PASS sinon). Le seul critère d'arrêt du schéma est `echecs_consecutifs_max`.
13. Aucune fonction ne termine le processus : chacune rend `{ code, verdict, … }` (contrat de `lib/verdict.js`).

### Cas limites

1. `mission.json` illisible ou absent → `lireMission` rend `null`, les autres fonctions rendent JNSP, sans exception.
2. Identifiant de mission avec des séparateurs de chemin → non résolu : seul un nom de dossier existant sous `.aiad/missions/` est accepté.
3. `SPEC-040-1` ne se confond pas avec `SPEC-040-10-…` à la résolution du fichier de SPEC.
4. Une vérification de Gate ou de preuve qui lève une exception, ou un module voisin introuvable → le lot est traité comme non vérifié.
5. Contrat modifié puis remis à l'identique → l'approbation redevient valide (l'empreinte est celle du contenu, pas de l'historique).
6. Mission terminée, abandonnée → plus aucun lot proposé ; une mission terminée ne déclenche plus de point humain.

## 3. Critères d'Acceptation

- [x] CA-001 — `calculerVagues` : losange en trois vagues, lots indépendants en une, cycle détecté et nommé (test).
- [x] CA-002 — `validerContrat` : chaque famille d'erreur est détectée et lisible (test).
- [x] CA-003 — empreinte insensible à l'avancement, sensible au budget, à un lot ajouté, à un point humain retiré (test).
- [x] CA-004 — création refusée sans Intent ni auteur ; gabarit invalide tant que le budget n'est pas fixé (test).
- [x] CA-005 — approbation refusée en session d'agent et sur contrat invalide, acceptée sinon ; invalidée après élargissement du budget (test).
- [x] CA-006 — un `verifie` écrit à la main sans preuve est ignoré et signalé (test).
- [x] CA-007 — `prochainsLots` : vague 1 seule au départ, lot non prêt sans Gate, vague 2 après vérification de la vague 1 et franchissement du point humain (test).
- [x] CA-008 — point humain : CONDITIONAL, refusé à un agent, franchi par un humain (test).
- [x] CA-009 — `soumettreLot` : PASS et FAIL, compteur d'échecs, arrêt sur trois échecs consécutifs (test).
- [x] CA-010 — arrêt sur budget dépassé après `consigner` ; valeurs négatives refusées (test).
- [x] CA-011 — mission `terminee` quand tout est vérifié ; JSON corrompu sans exception ; journal alimenté (test).
- [x] CA-012 — suspension, reprise et abandon : reprise et abandon refusés en session d'agent (test).
- [x] CA-013 — contrat composé par `mission lot add|remove`, `budget`, `stop-criteria`, `checkpoint-plan`, `plan` jusqu'à une approbation possible ; opération incohérente refusée sans écriture ; toute composition refusée après approbation (tests `test/mission-contrat.test.js` et `test/cli-v2.test.js`).

## 4. Déploiement et retour arrière

Livré dans la 2.0 : `lib/mission-graphe.js`, `lib/mission.js`, `lib/mission-contrat.js`, les gabarits `templates/.aiad/missions/_index.md` et `.aiad/missions/_index.md`. Les fonctions qui consultent Gate et preuves sont asynchrones (import dynamique de `gate-record.js` et `verify.js`, ou injection par `deps`). Ajout pur : aucun artefact existant n'est modifié. Retour arrière : supprimer `.aiad/missions/` ; les Intents, SPEC, Gates et preuves ne dépendent pas des missions.

## 5. Limites connues

- La consommation (tokens, durée, coût) est **déclarée** par qui appelle `consigner` — le harness ou l'humain. L'outil ne la mesure pas : un budget n'arrête que ce qui lui est déclaré.
- L'outil ne lance aucun agent. Il dit quels lots lancer, vérifie ce qui lui est soumis et arrête ; l'ordonnancement et le parallélisme restent au harness.
- La détection de session d'agent repose sur l'environnement : elle écarte l'erreur honnête, pas la fraude (un processus peut effacer les variables). Le contrôle opposable reste celui rejoué en intégration continue.
- L'empreinte détecte qu'un contrat a changé depuis l'approbation, pas qui l'a changé.
- Le compteur d'échecs consécutifs est global à la mission, pas par lot.
- Aucune mission réelle de plusieurs jours n'a encore été conduite avec ce module : les seuils (trois échecs, points humains) sont des valeurs de départ, pas des valeurs éprouvées.
- Les commandes CLI (`aiad-sdd mission …`, `lib/cli-v2.js`) existent ; pas encore de vue dans le tableau de bord.
- Un brouillon se compose dans le désordre mais sans trou de cohérence : retirer le lot d'exemple demande d'abord d'en ajouter un autre (un contrat sans lot est une erreur introduite).
