---
id: SPEC-040-1
title: Enregistrement de Gate lié à l'empreinte de la SPEC
parent_intent: INTENT-040
status: draft
format: prose
author: Steeve Evers
date: "2026-12-12"
---

# SPEC-040-1-enregistrement-gate

**Intent parent** : INTENT-040
**Auteur** : Steeve Evers *(rédaction : agent, 2026-12-12)*
**Statut** : draft — Gate non tenue par un humain
**Format** : prose

## 1. Contexte

Le constat A1 du plan 2.0 reste ouvert : rien n'empêche la Gate de s'ouvrir sans humain. Aujourd'hui, « Gate ouverte » est une ligne de Markdown (`ready`) dans la SPEC, qu'un agent peut écrire lui-même, et qui reste vraie même si la SPEC change après l'approbation.

S'y ajoute la séparation des tâches du RTS (UE) 2024/1774, art. 17(1)(b) : en profil régulé, celui qui approuve ne doit pas être l'auteur de la SPEC.

Cette SPEC pose l'enregistrement de Gate (`lib/gate-record.js`), en s'appuyant sur le socle `lib/controle-humain.js` (empreinte de SPEC, profil, détection de session d'agent), le pré-contrôle `lib/gate-precheck.js` et le journal `lib/audit.js`. Le câblage des commandes `aiad-sdd gate open|verify|close|list` fait l'objet d'un autre travail.

## 2. Comportement Attendu

1. **Ouverture.** `ouvrirGate(projetDir, cible, { par, sqs, note, env, maintenant, profil })` écrit `.aiad/gates/<SPEC-ID>.json` (JSON indenté, fin de ligne finale) et rend `{ code, verdict, motifs, enregistrement, chemin }`. L'enregistrement porte : `schema` (`aiad-gate/1`), `spec`, `chemin` (relatif, séparateur `/`), `empreinte_spec`, `intent`, `auteur_spec`, `sqs`, `ouvert_par`, `date` (ISO), `profil`, `identite_git` (`{ nom, courriel }` ou `null` hors dépôt), `precheck` (`PASS`), `note`. Un événement `created` (ou `modified` si l'enregistrement existait) est ajouté au journal d'audit ; un journal inaccessible ne fait pas échouer l'ouverture.
2. **Refus, sans fichier écrit.** SPEC introuvable : JNSP (2). `par` vide, SQS absent ou non entier de 0 à 5, SQS inférieur à 4 (la Gate reste fermée) : FAIL (1). Pré-contrôle déterministe différent de PASS : même verdict que le pré-contrôle, motifs repris. Session d'agent détectée : FAIL. Profil régulé et approbateur identique à l'auteur de la SPEC : FAIL ; profil régulé et auteur absent : JNSP.
3. **Empreinte.** L'empreinte porte sur le contenu de la SPEC normalisé : fins de ligne unifiées, lignes de statut et de SQS, cases cochées et section « Historique des modifications » ignorées. Tout autre changement, dont l'ajout d'un critère d'acceptation, change l'empreinte.
4. **Vérification.** `verifierGate(projetDir, cible, { profil, git, runner })` rend `{ valide, etat, motifs, enregistrement, spec }`. États : `ouverte` (seul état valide), `absente` (pas d'enregistrement, ou JSON illisible), `fermee`, `invalidee` (l'empreinte actuelle diffère de celle approuvée : la SPEC a changé depuis l'approbation, la Gate doit être rouverte par un humain), `inconnue` (SPEC introuvable), `irreguliere` (voir 5).
5. **Contrôle git (`git: true`).** Lit le dernier commit qui a touché le fichier d'enregistrement (`git log -1`). L'état est `irreguliere` si le fichier n'est pas encore commité, s'il a été modifié depuis son dernier commit (`git status --porcelain` non vide pour ce fichier, ou lecture de cet état en échec : le fichier lu n'est alors pas celui que le commit établit), si le message porte un trailer `Co-Authored-By` ou si l'auteur correspond à un agent (motifs `claude`, `anthropic`, `copilot`, `cursor`, `codex`, `kilo`, `opencode`, `gemini`, `devin`, `[bot]`, sans casse), ou, en profil régulé, si la signature n'est pas valide (`%G?` différent de `G` ou `U`). Chaque motif est une phrase lisible par un auditeur. Ce contrôle est celui à rejouer en intégration continue.
6. **Fermeture.** `fermerGate(projetDir, cible, { par, motif, env, maintenant })` ajoute `fermee: { par, date, motif }` à l'enregistrement. Refusée depuis une session d'agent, sans auteur de fermeture, ou sans enregistrement.
7. **Inventaire.** `listerGates(projetDir)` rend `{ spec, etat, ouvert_par, date, sqs }` pour chaque SPEC de `.aiad/specs/`, hors `archive/`, gabarits `_*.md` et `spec-*template.md`.
8. **Lecture.** `lireEnregistrement` rend l'objet ou `null` ; un JSON illisible ne lève pas d'exception. Aucune fonction de la bibliothèque n'appelle `process.exit`.

### Cas limites

1. Rouvrir une Gate déjà ouverte remplace l'enregistrement (action `modified`) ; rouvrir une Gate fermée efface la mention de fermeture.
2. Changement de la seule ligne de statut ou cochage d'un critère `- [ ]` → `- [x]` : la Gate reste `ouverte`.
3. Un trailer `Co-Authored-By` désignant une personne ne rend pas l'enregistrement irrégulier.
4. Profil non précisé en argument : lu dans `.aiad/config.yml` (`noyau` par défaut).
5. Dépôt git absent ou commande `git` en échec lors du contrôle `git: true` : l'enregistrement est tenu pour non commité (`irreguliere`).

## 3. Critères d'Acceptation

- [x] CA-001 — Ouverture nominale : fichier écrit avec tous les champs attendus et l'empreinte de la SPEC ; événement d'audit ajouté ; journal inaccessible toléré (test).
- [x] CA-002 — Refus sans fichier écrit : approbateur vide, SQS absent / non entier / hors plage / sous le seuil, SPEC non rédigée, pré-contrôle JNSP, session d'agent, SPEC introuvable (tests).
- [x] CA-003 — Profil régulé : approbateur identique à l'auteur refusé, approbateur distinct accepté, auteur absent en JNSP ; profil noyau : pas de séparation exigée (tests).
- [x] CA-004 — SPEC modifiée après ouverture : `invalidee` ; changement de statut ou case cochée : `ouverte` ; critère ajouté : `invalidee` (tests).
- [x] CA-005 — `verifierGate({ git: true })` : non commité, co-signature d'agent, auteur agent, signature absente en régulé, cas régulier, avec runner injecté ; lecture d'un dépôt jetable avec le runner par défaut (tests).
- [x] CA-006 — Fermeture : état `fermee`, refus sans enregistrement, sans auteur ou depuis une session d'agent (tests).
- [x] CA-007 — `listerGates` : états par SPEC, exclusions des archives et gabarits ; JSON corrompu lu comme absent sans exception (tests).
- [x] CA-008 — Socle `controle-humain` : normalisation et empreinte (CRLF/LF), identifiant, en-tête, comparaison de noms, profil, détection de session (tests).

## 4. Déploiement et retour arrière

Livré dans la 2.0 comme bibliothèque ; les commandes qui l'exposent sont câblées séparément. Aucun artefact existant n'est modifié : les enregistrements sont de nouveaux fichiers dans `.aiad/gates/`. Retour arrière : ne pas appeler la bibliothèque et supprimer `.aiad/gates/` ; les SPEC et le journal d'audit gardent leur format.

## 5. Limites connues

- La détection de session d'agent repose sur des variables d'environnement : elle écarte l'erreur honnête, elle n'arrête pas un processus qui les efface.
- Le contrôle opposable est `gate verify --git`, rejoué en intégration continue : seul il lit l'auteur, le message et la signature du commit, hors de portée du processus qui a écrit le fichier.
- La signature de commit dépend de la configuration de l'équipe (clés, politique de signature) ; la reconnaissance d'un agent par motifs de nom est une heuristique.
- La notation SQS reste un jugement : elle est saisie par l'humain qui ouvre, la bibliothèque la consigne mais ne la calcule pas.
- Le contrôle `git: true` lit le dernier commit qui a touché le fichier et compare l'arbre de travail à ce commit : une modification non commitée d'un fichier déjà commité rend la Gate `irreguliere`. Il ne contrôle que le fichier d'enregistrement, pas le reste de l'arbre.
- L'empreinte vaut pour le texte de la SPEC, pas pour le code produit ensuite : le lien SPEC ↔ code relève de la traçabilité.
