---
id: SPEC-040-2
title: Preuves d'exécution et dossier de preuves — verify et evidence
parent_intent: INTENT-040
status: draft
format: prose
author: Steeve Evers
date: "2026-12-12"
---

# SPEC-040-2-preuves-verify

**Intent parent** : INTENT-040
**Auteur** : Steeve Evers *(rédaction : agent, 2026-12-12)*
**Statut** : draft — Gate non tenue par un humain
**Format** : prose

## 1. Contexte

Constat bloquant A8 du plan 2.0 : la validation et la sécurité sont une relecture par un modèle, sans preuve conservée ; le résultat des tests est auto-déclaré. Un agent peut écrire « les tests passent » sans les avoir lancés, et rien ne permet à un auditeur de le contredire.

Cette SPEC ajoute deux modules :

- `lib/verify.js` : un exécuteur déterministe des contrôles que l'équipe déclare (tests, lint, analyse statique, dépendances, secrets), qui conserve les sorties et leurs empreintes ;
- `lib/evidence.js` : un dossier de preuves par changement, relisible par un auditeur, qui réunit l'Intent, la SPEC, l'enregistrement de Gate (SPEC-040-1) et la preuve d'exécution, avec une empreinte par pièce.

La forme est motivée par le RTS (UE) 2024/1774, art. 16(2)-(3) (tests et revue avant usage) et art. 12 (journalisation protégée contre l'altération). Elle n'en atteste pas la conformité (cf. §5).

## 2. Comportement Attendu

### 2.1 Configuration

1. Les contrôles sont déclarés dans `.aiad/verify.json` : `{ "controles": [ { "id": "tests", "commande": "npm test", "obligatoire": true, "delai_s": 900 } ] }`.
2. `id` : `[a-z0-9-]+`, unique. `commande` : chaîne non vide. `obligatoire` : booléen, `true` par défaut. `delai_s` : entier > 0, 900 par défaut.
3. Fichier absent → aucun contrôle, sans erreur. JSON invalide ou champ invalide → erreur lisible, qui donne un verdict JNSP à l'exécution.

### 2.2 Exécution (`executerVerify`)

1. SPEC introuvable, configuration invalide ou aucun contrôle déclaré → JNSP (exit 2). Le message est « aucun contrôle déclaré dans .aiad/verify.json : rien n'a été vérifié ». Rien n'est écrit. Un PASS n'est jamais rendu quand rien n'a tourné.
2. Chaque contrôle est lancé dans l'ordre, dans le dossier du projet, par un exécuteur injectable (`runner`). L'exécuteur par défaut passe par le shell (`spawnSync`, délai, 64 Mo de tampon). Un contrôle en échec n'interrompt pas les suivants.
3. Les fichiers sont écrits dans `.aiad/evidence/<SPEC-ID>/<AAAAMMJJTHHMMSSZ>/` : un `<id>.log` par contrôle et `preuve.json`. `preuve.json` est ensuite copié vers `.aiad/evidence/<SPEC-ID>/derniere.json`.
4. Un journal est plafonné à 1 Mo : le début et la fin sont gardés, une ligne dit combien d'octets sont omis. L'empreinte `empreinte_sortie` est toujours calculée sur la sortie complète.
5. `preuve.json` (schéma `aiad-preuve/1`) porte : SPEC, empreinte de la SPEC (`empreinteSpec`), Intent, date, commit git (`null` hors dépôt), propreté de l'arbre (`.aiad/evidence/` ignoré ; `null` hors dépôt), et pour chaque contrôle l'id, la commande, le caractère obligatoire, le code, le signal, l'expiration, la durée, l'empreinte de la sortie et le chemin du journal. Elle porte aussi le verdict et la version de l'outil.
6. Verdict : FAIL si un contrôle obligatoire a un code non nul ou a expiré ; CONDITIONAL si seuls des contrôles facultatifs échouent ; PASS sinon. Codes de sortie de `lib/verdict.js` (PASS 0, CONDITIONAL 0, FAIL 1, JNSP 2).
7. L'option `seulement` limite l'exécution à certains contrôles. Si un contrôle obligatoire n'est alors pas lancé, le verdict est JNSP et `derniere.json` n'est pas remplacée : une exécution partielle ne tient pas lieu de preuve.
8. Un événement est ajouté au journal d'audit (`lib/audit.js`). Un journal inaccessible ne fait pas échouer la commande.

### 2.3 État d'une preuve (`etatPreuve`)

1. `absente` : pas de `derniere.json`. `inconnue` : SPEC introuvable ou fichier illisible.
2. `perimee` : l'empreinte actuelle de la SPEC diffère de celle de la preuve. Le statut, le SQS reporté et les cases cochées ne changent pas l'empreinte.
3. `echec` : le verdict n'est ni PASS ni CONDITIONAL.
4. `valide` sinon. Un CONDITIONAL est valide avec un motif d'avertissement. Un commit différent du HEAD actuel, ou un arbre non propre à l'exécution, produit un motif informatif sans invalider.

### 2.4 Dossier de preuves (`assemblerDossier`, `verifierDossier`)

1. `assemblerDossier` écrit `.aiad/evidence/<SPEC-ID>/dossier.json` (schéma `aiad-dossier/1`) avec les pièces `intent`, `spec`, `gate`, `preuve` et un `journal:<id>` par contrôle, chacune avec son chemin relatif, son SHA-256 et sa présence. La pièce `spec` porte l'empreinte normalisée de la SPEC. L'enregistrement de Gate est vérifié par `lib/gate-record.js` (injectable, import dynamique par défaut).
2. Le dossier est **complet** quand l'Intent et la SPEC sont présents, que la Gate est valide et que la preuve est valide. Verdict PASS si complet, sinon FAIL avec la liste des manquants en phrases (« Gate absente », « preuve périmée : la SPEC a changé depuis l'exécution »…). Le dossier est écrit dans les deux cas.
3. `empreinte_dossier` est le SHA-256 du JSON canonique des pièces triées par rôle. Si un secret d'au moins 16 caractères est fourni, `signature` (`hmac-sha256:…`) couvre tout le dossier sauf elle-même ; sinon `signature` vaut `null` et `signe` vaut `false`.
4. `verifierDossier` recalcule l'empreinte de chaque pièce et celle du dossier, vérifie la cohérence interne (un dossier incomplet retouché en « complet », un résumé de preuve qui ne correspond plus à `derniere.json`) et la signature. Toute pièce modifiée ou supprimée, tout chemin hors du projet, toute signature invalide → FAIL avec la pièce nommée. Dossier absent → JNSP.

### Cas limites

1. Deux exécutions dans la même seconde → le second dossier reçoit le suffixe `-2` ; rien n'est écrasé.
2. Un exécuteur qui lève une exception → le contrôle est en échec (code `null`), la commande ne plante pas.
3. Dossier signé vérifié sans clé → JNSP (la signature ne peut pas être contrôlée), jamais PASS. Dossier non signé vérifié avec une clé fournie → FAIL (signature peut-être retirée).
4. Une pièce absente à l'assemblage mais présente à la vérification → FAIL (réassembler).
5. Les cases cochées et la ligne de statut de la SPEC ne périment ni la preuve ni la pièce `spec`.

## 3. Critères d'Acceptation

- [x] CA-001 — Aucun contrôle déclaré, configuration invalide ou SPEC introuvable → JNSP (exit 2) et aucun dossier de preuve créé (tests).
- [x] CA-002 — Tous les contrôles verts → PASS, journaux, `preuve.json` et `derniere.json` écrits, empreintes calculées (tests).
- [x] CA-003 — Contrôle obligatoire en échec ou expiré → FAIL (exit 1) ; seul un facultatif en échec → CONDITIONAL (exit 0) (tests).
- [x] CA-004 — Sortie de plus de 1 Mo plafonnée dans le journal, empreinte calculée sur la sortie complète (test).
- [x] CA-005 — `etatPreuve` rend absente, valide, périmée après modification de la SPEC, en échec (tests).
- [x] CA-006 — Exécution de vraies commandes : code 0 → PASS, code 3 → FAIL, délai appliqué (tests).
- [x] CA-007 — Une exécution partielle qui laisse un contrôle obligatoire non lancé rend JNSP sans remplacer `derniere.json` (test).
- [x] CA-008 — Dossier complet → PASS ; Gate absente, preuve périmée, absente ou en échec, Intent absent → FAIL avec le manquant nommé (tests).
- [x] CA-009 — `verifierDossier` détecte un journal, une SPEC, un Intent, une Gate ou une preuve modifiés, une pièce supprimée, un dossier retouché (tests).
- [x] CA-010 — Signature HMAC présente avec un secret et vérifiée ; mauvaise clé → FAIL ; dossier signé sans clé → JNSP (tests).

## 4. Déploiement et retour arrière

Livré dans la 2.0 comme bibliothèque (`lib/verify.js`, `lib/evidence.js`). Le branchement des commandes du CLI (`verify`, `evidence`) est hors de cette SPEC. Aucun projet existant n'est modifié tant que `.aiad/verify.json` n'existe pas. Retour arrière : supprimer `.aiad/verify.json` ; les dossiers `.aiad/evidence/` déjà écrits restent lisibles et peuvent être supprimés sans effet sur le reste du cycle.

## 5. Limites connues

- Une preuve atteste qu'une commande a rendu tel code à tel instant sur tel commit. Elle n'atteste pas que les tests sont bons, qu'ils couvrent la SPEC, ni que le code est correct.
- Les commandes sont celles que l'équipe déclare dans `.aiad/verify.json` et sont lancées par un shell, comme des scripts npm : même niveau de confiance, à relire en revue comme du code. Un contrôle trop faible (`exit 0`) donne une preuve verte et vide.
- La signature HMAC prouve l'intégrité pour qui détient la clé. Ce n'est pas une signature à clé publique : quiconque détient la clé peut re-signer. Ce n'est pas non plus une attestation SLSA ou in-toto. Sans clé, le dossier ne résiste pas à quelqu'un qui réécrit à la fois le dossier et ses pièces.
- La preuve (`preuve.json`) n'est pas elle-même signée ; son intégrité est portée par l'empreinte du dossier. Un journal plafonné ne permet pas de recalculer `empreinte_sortie`.
- stdout et stderr sont concaténés : l'ordre exact d'entrelacement est perdu. L'état git est lu au lancement ; les modifications faites pendant l'exécution ne sont pas détectées.
- Un dossier de preuves ne vaut pas conformité au RTS (UE) 2024/1774 ni à une autre réglementation. Il fournit des pièces relisibles ; la qualification reste une décision humaine.
- Le résumé de Gate du dossier lit les champs `ouvert_par`, `date` et `sqs` de l'enregistrement avec tolérance ; leur forme exacte relève de SPEC-040-1.
