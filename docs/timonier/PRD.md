# Timonier : dossier de conception (PRD)

**Date** : 2026-12-12
**Statut** : proposition soumise à l'auteur. La marche 0 est écrite, testée et publiée avec aiad-sdd 2.0.0, et essayée dans OpenCode 1.19.6 le 2026-12-14 (pas dans Kilo Code). La marche 1 existe en prototype local non publié (Timonier 0.1.0, distribution d'OpenCode sans fork, socle choisi par l'auteur le 2026-12-14). La marche 2 existe aussi en prototype local non publié (Timonier 0.2.0, `timonier equipe`), sans SSO ni bac à sable (§ 6).
**Intent parent** : INTENT-040
**Rédaction** : agent. Faits de marché : RESEARCH-042 (`.aiad/research/`), non contre-vérifié par un tiers.
**Nom** : « Timonier », proposé (le cap est fixé par un humain, le timonier le tient). Nom npm libre le 2026-12-12 ; marques et domaines non vérifiés (RESEARCH-042 § 2.5).

Voir aussi : [ARCHITECTURE.md](ARCHITECTURE.md), [MATRICE-FONCTIONNALITES.md](MATRICE-FONCTIONNALITES.md).

## 1. Pourquoi maintenant

Les mots de l'auteur (INTENT-040) :

> « L'usage d'un harness très performant doit permettre désormais de produire des intentions de plus grande ambition via aiad et sdd mode. »

> « Comme nouveauté majeure, propose une plateforme agentique équivalente à kilocode, claude code (étudie toutes les fonctionnalités du marché) permettant d'outiller complètement la démarche. »

Les faits de l'étude :

- L'horizon des agents s'allonge : environ 40 heures à 50 % selon METR, avec des intervalles de confiance très larges (RESEARCH-042 § 1.1).
- Une longue exécution tient si elle est découpée, bornée avant de commencer et jugée par un autre que celui qui produit. Le harness seul ne suffit pas (RESEARCH-042 § 1.1, § 4).
- Pour un secteur régulé, aucun outil relevé ne réunit approbation humaine liée à une identité, séparation auteur / relecteur / approbateur, journal chaîné et dossier de preuves par changement (RESEARCH-042 § 2.4).
- Aucun texte lu n'impose ni n'interdit de coder avec des agents. DORA et son RTS demandent en revanche l'indépendance entre qui demande, met en œuvre et approuve un changement (RESEARCH-042 § 3.1).

## 2. Pour qui

**D'abord le Product Engineer.** L'auteur l'écrit : « la nouvelle appli […] sera l'outil pour le product engineer. » Le PE garde l'intention tout au long du cycle et orchestre des agents pour la réaliser sans la trahir.

**Ensuite les quatre autres responsabilités** (Product Manager, Agents Engineer, QA Engineer, Tech Lead), aux points où une décision leur revient.

**Enfin des lecteurs, jamais des utilisateurs forcés** : la fonction risque et conformité, l'audit interne. Ils lisent les preuves sans installer ni harness ni Timonier.

## 3. Ce que l'outil fait : une journée de PE sur une mission

1. **Écrire l'Intent.** Le PE (ou le PM) rédige l'intention avec ses mots ; l'agent n'écrit pas à sa place. *Livré.*
2. **Cadrer la mission.** L'Intent devient un contrat : SPEC en vagues, budget, critères d'arrêt, points humains. *Marche 0, écrit.*
3. **Ouvrir les Gates.** Un humain saisit sa note et son nom. L'enregistrement est lié à l'empreinte de la SPEC : si elle change, la Gate est à rouvrir. *Marche 0, écrit.*
4. **Lancer une vague.** Plusieurs agents travaillent en parallèle, chacun sur un lot isolé. *Marche 0 : par le harness. Marche 1 : vue dédiée, proposée.*
5. **Relire.** Un agent distinct de celui qui a écrit compare le code à la SPEC. Sa relecture aide ; elle ne vaut pas preuve.
6. **Vérifier.** `verify` lance sans modèle les contrôles déclarés par l'équipe et conserve sorties et empreintes. *Marche 0, écrit.*
7. **Franchir un point humain.** La mission s'arrête au point prévu, sur budget dépassé ou échecs répétés. Un humain décide, et cela s'enregistre.
8. **Remettre un dossier de preuves.** Par changement : Intent, SPEC, Gate, preuve d'exécution, une empreinte par pièce. *Marche 0, écrit.*

## 4. Principes

1. **L'humain décide, et cela se prouve.** Une décision réservée à un humain laisse un enregistrement nominatif dans le dépôt.
2. **L'outil ne contrôle rien que l'intégration continue ne puisse rejouer.**
3. **Aucun enfermement.** Les artefacts sont des fichiers dans le dépôt, lisibles sans l'outil.
4. **Sobriété.** Pas de modèle là où une commande déterministe suffit ; un budget fixé avant de lancer.
5. **Souveraineté au choix de l'entité.** Fournisseurs, hébergement et journaux relèvent de sa politique.

## 5. Ce que l'outil ne fait pas

- Il ne rend aucune entité « conforme ». Il produit des traces qui peuvent alimenter ses contrôles (RESEARCH-042 § 3.2).
- Il ne remplace ni les tests ni la revue humaine.
- Il n'héberge aucun modèle.
- Il ne décide pas à la place d'un humain.

## 6. Trajectoire en trois marches

Chaque marche est utile seule.

**État au 2026-12-12.** Les briques de la marche 0 (enregistrement de Gate, `verify`, dossier de preuves, missions, serveur MCP, règles pour Kilo et OpenCode) sont écrites, couvertes par des tests et branchées dans `aiad-sdd` (`gate`, `verify`, `evidence`, `mission`, `mcp`, `emit-rules --runtime kilo|opencode`). Elles ne sont ni publiées sur npm, ni essayées dans une session réelle de Kilo ou d'OpenCode ; leurs SPEC sont en `draft`, aucune Gate n'ayant été tenue par un humain. Les marches 1 et 2 sont une proposition non développée.

### Marche 0 : Timonier Pack (dans `aiad-sdd` 2.0, sans fork)

`emit-rules --runtime kilo|opencode` pose dans le harness un agent primaire `aiad-pe`, deux sous-agents (`aiad-relecteur`, `aiad-verificateur`), les commandes `intent`, `spec`, `gate`, `mission`, `verify`, des permissions, et relie le tout à `aiad-sdd mcp`. Fonctionne aussi dans Claude Code (agents de rôle et hooks déjà livrés).

Critères de sortie :

- `emit-rules --check` rend 0 sur un projet neuf pour les deux cibles ;
- un essai réel est consigné dans OpenCode et dans Kilo ;
- une mission d'essai va de l'Intent au dossier de preuves complet ;
- le contrôle de Gate rejoué en CI refuse un enregistrement produit par un agent ;
- la liste des besoins que les points d'extension ne couvrent pas est écrite.

### Marche 1 : Timonier (application, proposée)

Fork léger d'OpenCode, pour ce que les points d'extension ne permettent pas : vue mission, file des décisions humaines, séparation des tâches, journal chaîné des actions d'agent, export OpenTelemetry, routage de modèles par politique, bac à sable par défaut, aucune télémétrie éditeur.

Critères de sortie :

- chaque décision prise dans l'application produit un fichier écrit par le CLI ;
- l'application supprimée, le dépôt porte encore toutes les décisions ;
- un rebase sur l'amont a été rejoué et son coût consigné ;
- un test montre qu'aucun appel ne sort vers un fournisseur hors liste.

### Marche 2 : Timonier Équipe (serveur auto-hébergeable, prototype non publié)

Registre des missions et des dossiers, identité (SSO), rôles, politiques d'organisation, agents en arrière-plan sur une infrastructure choisie par l'entité, tableau de bord par responsabilité (version statique déjà dans `aiad-sdd`).

Critères de sortie :

- installation sans aucun service de l'éditeur ;
- registre reconstruit en entier à partir des dépôts ;
- un lecteur de la fonction risque consulte un dossier sans compte dans un harness.

État au 2026-12-14 : les trois critères sont tenus par le prototype sur un dépôt d'essai local. Restent hors du prototype : l'identité par SSO, les politiques de modèles et de fournisseurs, le bac à sable des exécutions, et un essai dans un établissement.

Dans les trois marches, le contrôle opposable n'est pas dans le harness : c'est l'enregistrement humain de la Gate et sa vérification rejouée en intégration continue.

## 7. Positionnement par rapport à AIAD Studio

Un PRD antérieur (AIAD Studio, version 2.1 du 2026-04-17, brouillon) décrit un produit voisin : une application d'organisation auto-hébergée, avec base de données, gestion de projets, équipes, rituels, métriques et contexte partagé.

Timonier est le poste de travail du PE, dans le dépôt, sans état propre qui ferait foi. La marche 2 recouvre une partie de ce que Studio visait (registre, identité, rôles, tableau de bord), en partant des fichiers et non d'une base centrale. À l'auteur de dire si Studio est absorbé, conservé ou abandonné.

## 8. Décisions qui appartiennent à l'auteur

Avec, pour chacune, la recommandation de l'agent.

- **Nom.** Timonier, après vérification des marques et des domaines.
- **Socle.** Sans fork d'abord ; fork d'OpenCode si un besoin le prouve ; pas de fork de Kilo (ARCHITECTURE § 9).
- **Licence.** MIT, comme le socle.
- **Devenir de Studio.** Pas de recommandation : la décision est stratégique.
- **Premier périmètre de la marche 1.** File des décisions humaines et vue mission, rien d'autre.
- **Critère de drift.** Voir § 10.

## 9. Risques et parades

| Risque | Parade |
|---|---|
| Amont rapide, refonte v2 en cours chez OpenCode (RESEARCH-042 § 2.2) | Pas de fork avant preuve du besoin ; divergence minimale ; plugins d'abord |
| Charge pour un mainteneur seul | Marches utiles seules ; marche 1 réduite à deux écrans ; arrêt possible après chaque marche |
| Responsabilité d'un outil qui touche à la conformité | Vocabulaire de preuve ; limites écrites dans chaque module ; relecture par un juriste avant toute présentation comme référence (RESEARCH-042 § 5) |
| Protocoles jeunes : MCP révisé en juillet 2026, OpenTelemetry GenAI au stade « Development » (RESEARCH-042 § 1.4) | Le CLI et les fichiers font foi ; MCP et l'export sont des interfaces remplaçables |

## 10. Critère de drift : proposition, que seul l'auteur peut adopter

L'auteur n'a pas formulé le critère de drift de INTENT-040, et l'agent ne peut pas l'écrire pour lui. Formulations soumises :

- « Si une décision réservée à un humain peut être prise dans l'outil sans laisser d'enregistrement nominatif, c'est un drift. »
- « Si un artefact ne peut plus être lu ou vérifié sans Timonier, c'est un drift. »
- « Si un texte du projet promet la conformité au lieu de décrire des preuves, c'est un drift. »
