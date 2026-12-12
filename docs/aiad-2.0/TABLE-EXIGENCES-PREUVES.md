# Table des exigences et des preuves

> **Avertissement. Ce document n'est pas un avis juridique.** Il a été rédigé par un agent le 2026-12-12 à partir d'une seule source : `RESEARCH-042` (`.aiad/research/RESEARCH-042-v2-etat-de-l-art-plateforme.md`). Cette étude pose comme condition qu'**une relecture par un juriste ou un responsable conformité précède toute présentation du pack financier comme une référence** (§ 5, condition 3). Cette relecture n'a pas eu lieu.
>
> Trois réserves de l'étude s'appliquent à chaque ligne : les pages ont été lues par un outil qui résume ; les textes ont été lus dans leur version d'origine, non consolidée ; aucune étude n'a été contre-vérifiée par un tiers. Le libellé de chaque exigence est celui, résumé, de l'étude : il est à relire sur le texte officiel avant tout usage.
>
> Cette table ne dit pas qu'un projet répond à une exigence. Elle dit quelle pièce la méthode aide à produire, et où cette pièce s'arrête.

## Comment lire

- **Exigence** : ce que l'étude relève, avec son étiquette d'origine. [C] constaté à la source, [S] seconde main, [D] déduit par l'agent de l'étude.
- **Pratique AIAD** : la règle de méthode qui s'en approche.
- **Artefact ou commande** : ce qui produit la pièce dans le paquet `aiad-sdd`.
- **État** :
  - *livré dans 2.0* : le module existe dans le dépôt avec ses tests. Les SPEC correspondantes sont en statut `draft` (Gate non tenue par un humain) et rien n'est publié à la date de ce document ;
  - *proposé* : rien n'existe, ou seulement une pratique non outillée ;
  - *hors périmètre* : la méthode ne s'en occupe pas.
- **Limite** : ce que la pièce ne prouve pas. Colonne obligatoire.

**Réserve commune aux lignes « livré dans 2.0 ».** L'enregistrement de Gate, l'exécuteur de preuves, le dossier de preuves et les Missions sont livrés comme bibliothèques (`lib/gate-record.js`, `lib/verify.js`, `lib/evidence.js`, `lib/mission.js`) et exposés en ligne de commande : `aiad-sdd gate` (`open`, `status`, `close`, `list`), `aiad-sdd verify`, `aiad-sdd evidence` (`pack`, `check`), `aiad-sdd mission` et `aiad-sdd mcp` sont branchées dans `bin/aiad-sdd.js` et figurent dans `aiad-sdd help` (constaté le 2026-12-12). Les SPEC correspondantes restent en statut `draft` et rien n'est publié : « livré » désigne le code présent dans le dépôt, pas une version diffusée.

## 1. DORA

| # | Exigence | Pratique AIAD | Artefact ou commande | Référence | État | Limite |
|---|---|---|---|---|---|---|
| D1 | L'entité reste pleinement responsable. [C] | Valeur Responsabilité Partagée ; liste des décisions réservées à l'humain ; Gate ouverte par une personne nommée. | `.aiad/gates/<SPEC-ID>.json` (champ `ouvert_par`) ; outil MCP `aiad_human_decisions`. | DORA, art. 28(1)(a) | livré dans 2.0 (`aiad-sdd gate open`, `gate status`) | La pièce montre qui a approuvé une SPEC. Elle ne décrit pas la gouvernance de l'entité ni la répartition des responsabilités avec le prestataire. |
| D2 | Tenir un registre de tous les accords TIC. [C] Un assistant de code est très probablement un service TIC tiers. [D] | Aucune pratique outillée. Recommandation de méthode : l'entité inscrit dans son registre le harness et le fournisseur de modèle qu'elle utilise. | Aucun. | DORA, art. 28(3) | proposé | Aucune décision d'autorité trouvée sur la qualification d'un assistant de code : **à vérifier** par l'entité. Le paquet ne tient aucun registre de prestataires et n'inventorie pas les modèles appelés. |

## 2. RTS (UE) 2024/1774

| # | Exigence | Pratique AIAD | Artefact ou commande | Référence | État | Limite |
|---|---|---|---|---|---|---|
| R1 | Indépendance entre ceux qui demandent, mettent en œuvre et approuvent un changement. [C] | Profil `regule` : séparation demandeur / exécutant / approbateur. | `ouvrirGate` refuse l'approbateur identique à l'auteur de la SPEC ; `approuverMission` refuse l'auteur de la Mission ; contrôle `verifierGate(..., { git: true })` à rejouer en intégration continue (auteur, message et signature du commit). | RTS, art. 17(1)(b) | livré dans 2.0 (`aiad-sdd gate open`, `gate status --git`) | Le logiciel ne compare que l'approbateur et l'auteur de la SPEC, sur des noms saisis. Il ne vérifie pas que l'exécutant est distinct du demandeur. La Gate approuve une SPEC avant l'exécution, non le changement livré ni sa mise en production. La détection de session d'agent lit l'environnement : elle écarte l'erreur honnête, pas la fraude. |
| R2 | Description du changement. [C] | Intent Statement en cinq champs ; SPEC atomique avec comportement attendu et critères d'acceptation. | `.aiad/intents/`, `.aiad/specs/` ; pièces `intent` et `spec` du dossier de preuves. | RTS, art. 17(1)(d) | livré (existant en 1.x) ; lien par empreinte livré dans 2.0 | La forme attendue par le texte n'a pas été comparée champ par champ à celle d'une SPEC : **à vérifier**. L'empreinte couvre le texte de la SPEC, pas le code produit. |
| R3 | Plan de repli. [C] | Section « Déploiement et retour arrière » dans la SPEC (présente dans les SPEC-040-1 à 5). | Aucun contrôle. Le gabarit `templates/.aiad/specs/_spec-template.md` ne contient pas cette section. | RTS, art. 17(1)(e) | proposé | Rien n'exige la section, rien ne vérifie que le repli a été essayé. |
| R4 | Changements d'urgence, réévalués après coup. [C] | Aucune pratique dédiée. Le contournement tracé des hooks (`.aiad/hook-bypass.yml`) et la capture d'un fait technique (`/sdd fact`) existent mais n'ont pas été conçus pour cela. | Aucun. | RTS, art. 17(1)(f)-(g) | proposé | Pas de procédure d'urgence, pas de réévaluation enregistrée. L'adéquation des deux mécanismes existants à cette exigence est **à vérifier**. |
| R5 | Impact du changement sur la sécurité. [C] | Audit de sécurité du code (`/sdd security`), rapport conservé dans `.aiad/metrics/security/`. | Commande slash `/sdd security`. | RTS, art. 17(1)(h) | proposé comme preuve | C'est une relecture par un modèle : un contrôle déclaratif, non rejouable à l'identique. Le rapport n'est pas une pièce du dossier de preuves. Pour en faire une preuve, déclarer un outil d'analyse dans `.aiad/verify.json`. |
| R6 | Tests et approbation avant usage. [C] | Preuve exécutée plutôt que déclarée ; Gate enregistrée. | `executerVerify` : `.aiad/evidence/<SPEC-ID>/<horodatage>/preuve.json` et un journal par contrôle ; `.aiad/gates/<SPEC-ID>.json`. | RTS, art. 16(2) | livré dans 2.0 (`aiad-sdd verify`, `gate open`) | Une preuve atteste qu'une commande a rendu tel code, à tel instant, sur tel commit. Elle n'atteste ni que les tests sont bons, ni qu'ils couvrent la SPEC. Un contrôle trop faible donne une preuve verte et vide. L'approbation enregistrée précède l'exécution : l'approbation avant mise en service n'est pas enregistrée. |
| R7 | Revue de code statique et dynamique. [C] | Les contrôles d'analyse sont déclarés par l'équipe et lancés par l'exécuteur ; la relecture par un agent distinct aide sans valoir preuve. | `.aiad/verify.json` (contrôles `lint`, analyse statique, tests) ; agent `aiad-relecteur` (édition refusée). | RTS, art. 16(3) | livré dans 2.0 pour l'exécution et la conservation ; le choix des outils reste à l'équipe | Le paquet ne fournit aucun outil d'analyse. Il n'impose pas qu'un contrôle statique ou dynamique soit déclaré : un `verify.json` sans analyse rend un succès. La relecture par agent n'est pas une revue au sens du texte : **à vérifier** par un juriste. |
| R8 | Intégrité du code source. [C] | Empreinte de la SPEC approuvée ; empreinte par pièce du dossier ; Drift Lock ; commit signé exigé en profil `regule` pour l'enregistrement de Gate. | `assemblerDossier`, `verifierDossier` (`.aiad/evidence/<SPEC-ID>/dossier.json`). | RTS, art. 16(7) | livré dans 2.0, partiel | Les empreintes couvrent les artefacts de la démarche, pas le code source lui-même. La signature de commit n'est contrôlée que sur le fichier d'enregistrement de Gate. L'intégrité du dépôt (protection de branche, signature de tous les commits) relève de la forge. |
| R9 | Pas de données de production hors production, sauf dérogation approuvée. [C] | Détection de données personnelles dans les fichiers indexés (`aiad-sdd pii-scan`). | `aiad-sdd pii-scan`. | RTS, art. 16(5)-(6) | proposé | La commande cherche des motifs (IBAN, courriel, téléphone) : elle ne sait pas si une donnée vient de la production. Aucune gestion des dérogations. Ne pas présenter `pii-scan` comme une réponse à cette exigence. |
| R10 | Code tiers et open source analysé avant production. [C] Exigence la plus proche du code produit par un agent. [D] | Traiter le code d'agent comme du code qu'on n'a pas écrit : relecture par un autre que l'auteur, analyse déclarée dans `verify`, inventaire des dépendances. | `.aiad/verify.json` (contrôle de dépendances) ; `aiad-sdd sbom` (inventaire CycloneDX). | RTS, art. 16(8) | livré pour l'inventaire (existant) et l'exécution (2.0) ; l'assimilation du code d'agent est proposée | Le rapprochement entre code d'agent et code tiers est une déduction de l'étude, non une lecture d'autorité : **à vérifier**. Un inventaire n'est pas une analyse. |
| R11 | Journalisation protégée contre l'altération. [C] | Journal d'audit en ajout seul, chaîné par empreintes, signé si une clé est fournie ; événements de Gate et de preuve versés au journal. | `.aiad/audit/audit.jsonl` ; `aiad-sdd audit verify` (commande existante). | RTS, art. 12 | livré (journal existant en 1.x ; événements Gate et preuve ajoutés en 2.0) | Signature par clé partagée (HMAC) : qui détient la clé peut signer à nouveau. Sans clé, le journal n'est pas vérifiable. Il vit dans le dépôt : sa conservation hors d'atteinte de ceux qui écrivent relève de l'entité. Le texte vise la journalisation des systèmes TIC ; que ce journal de démarche en relève est **à vérifier**. Un journal inaccessible ne fait pas échouer l'ouverture d'une Gate : un événement peut manquer. |

## 3. AI Act

| # | Exigence | Pratique AIAD | Artefact ou commande | Référence | État | Limite |
|---|---|---|---|---|---|---|
| A1 | Calendrier du haut risque reporté au 2 décembre 2027 (annexe III) et au 2 août 2028 (annexe I). [C] | Tenir la date à jour dans les artefacts de gouvernance ; toute hypothèse datée est revalidée à chaque cycle. | `templates/.aiad/gouvernance/AIAD-AI-ACT.md` (porte ces deux dates). | Règlement (UE) 2026/1744, JO du 24 juillet 2026 | livré (existant) | Ce n'est pas une exigence sur le cycle de développement. Le fichier est une consigne lue par un modèle, non un contrôle. |
| A2 | Un assistant de code n'est pas à l'annexe III. [D] Le système de scoring qu'il sert à construire peut l'être. [D] | Qualifier le système construit, non l'outil qui sert à le construire, dès l'Intent. | Aucun contrôle appliqué. `aiad-sdd ai-act audit` prépare une documentation à compléter. | AI Act, annexe III, 5 b et c | proposé | Deux déductions de l'étude, sans décision d'autorité : **à vérifier**. La qualification d'un système est une décision de l'entité. |
| A3 | Exigences des systèmes à haut risque et obligations des modèles à usage général. | Non traité par ce document. | | AI Act, art. 9 à 15 et 53 à 55 | hors périmètre | Non vérifié sur source primaire (RESEARCH-042 § 3.3). L'étude interdit d'écrire que l'AI Act impose la supervision humaine du code (§ 3.2). |

## 4. Autres textes cités par l'étude

| # | Exigence | Pratique AIAD | Artefact ou commande | Référence | État | Limite |
|---|---|---|---|---|---|---|
| X1 | La gestion des changements TIC figure parmi les thèmes examinés par le superviseur. [C, résumé] | Rien de propre. Ce constat motive les lignes R1 à R8. | | BCE, priorités 2026-2028 | hors périmètre | Ce n'est pas une exigence mais un programme de supervision, lu en résumé. |
| X2 | Signalement au 11 septembre 2026, application générale au 11 décembre 2027 ; vise les produits mis sur le marché. [C] | Inventaire des composants ; attestation de provenance du paquet publié. | `aiad-sdd sbom` ; `aiad-sdd provenance`. | CRA | livré (existant), hors du cœur 2.0 | Le texte vise des produits mis sur le marché, non le logiciel interne d'une entité financière. Son applicabilité à un projet donné est **à vérifier**. L'inventaire couvre les dépendances déclarées. |
| X3 | Trading algorithmique seulement : tests en environnement séparé. [C] | Aucune pratique propre. Un contrôle déclaré dans `verify` peut tourner dans l'environnement de l'équipe. | Aucun. | MiFID II, RTS 6, art. 7 | hors périmètre | L'exécuteur lance les commandes dans le dossier du projet : il ne dit rien de l'environnement où elles tournent. |
| X4 | Trading algorithmique seulement : revue de tout changement matériel par une personne désignée. [C] | Gate enregistrée par un humain nommé ; profil `regule`. | `.aiad/gates/<SPEC-ID>.json`. | MiFID II, RTS 6, art. 11 | proposé | La Gate approuve une SPEC avant exécution : ce n'est pas la revue du changement réalisé. La notion de « personne désignée » n'est pas modélisée (aucune liste d'approbateurs habilités). Rapprochement **à vérifier**. |

## 5. Textes que l'étude n'a pas vérifiés

RESEARCH-042 § 3.3 liste ce qui n'a pas été vérifié sur source primaire. Aucune ligne de cette table ne peut s'en réclamer, et aucune pratique AIAD ne doit leur être rattachée tant que la vérification manque :

| Texte | État |
|---|---|
| Orientations EBA GL/2021/05 et GL/2020/06 | hors périmètre, non vérifié |
| Guides BCE | hors périmètre, non vérifié |
| BCBS 239 | hors périmètre, non vérifié |
| RGPD et transferts | hors périmètre, non vérifié par cette étude |
| EAA | hors périmètre, non vérifié |
| MiCA | hors périmètre, non vérifié |
| Normes ISO | hors périmètre, non vérifié |

Les textes PSD2 et SFDR, couverts par le pack `eu-financial` livré avec le paquet, ne figurent nulle part dans l'étude : voir `PACK-FINANCE-UE-CONSTATS.md`.

## 6. Ce que cette table montre

1. **Cinq lignes s'appuient sur un contrôle appliqué livré dans la 2.0** : D1 et R1 (approbation par une personne nommée, séparation à l'approbation), R6 (tests exécutés), R8 (empreintes, partiel) et R11 (journal). Toutes ont une limite sérieuse.
2. **Cinq lignes restent des propositions** sans outil : D2 (registre), R3 (plan de repli), R4 (urgence), R5 (impact sécurité comme preuve), R9 (données de production).
3. **Aucune ligne n'autorise à dire qu'un projet répond à un texte.** La formule admise par l'étude est : la méthode produit des traces qui peuvent alimenter les contrôles de l'entité (RTS (UE) 2024/1774, art. 16 et 17).

## 7. Affirmations marquées « à vérifier »

| Ligne | Ce qui est à vérifier |
|---|---|
| D2 | Qualification d'un assistant de code comme service TIC tiers. |
| R2 | Correspondance entre la description attendue par le texte et les champs d'une SPEC. |
| R4 | Adéquation de `hook-bypass.yml` et de `/sdd fact` à un changement d'urgence. |
| R7 | Valeur d'une relecture par agent au regard de la revue de code demandée. |
| R10 | Assimilation du code d'agent au code tiers. |
| R11 | Appartenance du journal de démarche à la journalisation visée par le texte. |
| A2 | Absence de l'assistant de code à l'annexe III ; rattachement d'un système de scoring à l'annexe III, 5 b et c. |
| X2 | Applicabilité du CRA à un projet donné. |
| X4 | Rapprochement entre Gate enregistrée et revue par une personne désignée. |
| Toutes | Libellé exact de chaque exigence, à relire sur le texte officiel consolidé. |
