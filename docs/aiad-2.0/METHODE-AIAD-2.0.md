# AIAD 2.0 : la méthode

> **Statut : proposition.** Ce texte est un projet rédigé par un agent le 2026-12-12 pour être relu, corrigé et intégré par l'auteur d'AIAD dans sa source de vérité. Il ne remplace aucun document de doctrine existant et n'en modifie aucun. Les faits réglementaires viennent tous de `RESEARCH-042` ; les comportements du logiciel viennent des `SPEC-040-1` à `SPEC-040-5`. Ces SPEC sont en statut `draft` : leur Execution Gate n'a pas été tenue par un humain.

## 1. Pourquoi une 2.0

L'auteur a formulé l'intention en ces termes (INTENT-040) :

> « L'usage d'un harness très performant doit permettre désormais de produire des intentions de plus grande ambition via aiad et sdd mode. »

> « AIAD devient la méthode (orientée réglementaire européen, en particulier pour la bancaire/finance), sdd mode le framework de dev permettant de tracer et générer l'intention, et la nouvelle appli (tu lui trouveras un nom) qui sera l'outil pour le product engineer. »

Le constat de départ tient en deux phrases. Les harness agentiques tiennent aujourd'hui des tâches de plusieurs dizaines d'heures (RESEARCH-042 § 1.1 ; les chiffres de l'étude sont à relire sur leur page d'origine avant publication). Et les sources lues convergent sur un point : le harness seul ne suffit pas, une longue exécution ne tient que si le découpage, le budget, l'arrêt, la vérification indépendante et la preuve sont outillés (RESEARCH-042 § 4).

AIAD 1.x s'arrête à un Intent écrit par un humain, des SPEC atomiques, une Execution Gate par SPEC. Rien n'y porte un travail de plusieurs jours fait de dizaines de SPEC. Et deux maillons reposent sur une déclaration : « Gate ouverte » est une ligne de Markdown qu'un agent peut écrire, « les tests passent » est une phrase que personne ne peut contredire. La 2.0 traite ces trois manques, et rien d'autre.

## 2. Trois étages, et ce que chacun n'est pas

| Étage | Ce qu'il est | Ce qu'il n'est pas |
|---|---|---|
| **AIAD, la méthode** | Des valeurs, cinq responsabilités, un cycle, des règles de décision. Elle dit qui décide quoi, et quelle trace cette décision laisse. | Ni un logiciel, ni un référentiel de conformité, ni une lecture juridique des textes. Elle ne dépend d'aucun harness. |
| **SDD Mode, le framework de développement** | Le paquet `aiad-sdd` : artefacts dans `.aiad/`, commandes, contrôles à code de sortie. Il trace l'intention et produit les pièces qui la relient au code. | Ni un harness, ni un agent. Il ne lance aucun agent et ne mesure pas leur consommation. Il n'écrit pas l'intention à la place de l'humain. |
| **L'outil du Product Engineer** (nom de travail : Timonier, à trancher par l'auteur) | Une distribution sans fork : agents, commandes et permissions de la méthode posés dans le harness de l'équipe, reliés au serveur MCP local `aiad-sdd mcp`. | Ni un fork, ni une plateforme hébergée, ni une barrière : un agent qui dispose d'un shell contourne les permissions d'un harness. Il n'a été essayé dans aucun vrai client à la date de ce texte. |

Une règle d'ordre suit de ce tableau : la méthode peut exister sans le framework, le framework sans l'outil, jamais l'inverse. Une équipe qui applique la méthode à la main reste dans AIAD. Une équipe qui installe l'outil sans tenir les décisions humaines ne l'est pas.

**Point à trancher par l'auteur.** L'intention dit du framework qu'il permet de « tracer et générer l'intention ». La valeur Human Authorship dit que l'agent « ne peut pas initier ». Ce texte retient la lecture compatible avec la doctrine : le framework trace l'intention et génère à partir d'elle (SPEC, plan, code, preuves) ; il ne génère pas l'Intent Statement. Si l'auteur entend autre chose, c'est une évolution de la valeur 7, et elle lui appartient.

## 3. Ce qui ne change pas

**Les sept valeurs fondatrices.** Primauté de l'Intention Humaine, Honnêteté sur les Contradictions, Sobriété Intentionnelle, Ouverture Radicale, Empirisme sans Concession, Responsabilité Partagée, Human Authorship. La 2.0 n'en ajoute, n'en retire et n'en reformule aucune.

**Les cinq responsabilités.** Product Manager (responsable de la valeur), Product Engineer (gardien de l'intention), Agents Engineer (responsable de l'écosystème IA), QA Engineer (responsable de la qualité), Tech Lead (responsable de la cohérence technique). Ce sont des responsabilités, non des titres : une personne peut en porter plusieurs. Chacune garde son assistant, et la limite reste écrite : si l'humain n'a plus à intervenir dans la création du produit, c'est un drift.

**Le cycle.** Intent → Research → SPEC → Execution Gate → Exécution → Validation → Drift Lock. Une SPEC reste atomique. Le seuil de la Gate reste un SQS d'au moins 4 sur 5. Le Drift Lock reste la règle de fusion : code et SPEC synchronisés dans le même commit.

**Human Authorship.** Tout Intent Statement est rédigé en première personne par un humain identifiable. L'agent peut enrichir, questionner, affiner. Un champ que l'auteur n'a pas formulé reste vide.

**La distinction entre contrôle appliqué et contrôle déclaratif.** Un contrôle appliqué tient indépendamment du modèle. Un contrôle déclaratif est une consigne que le modèle suit ou ne suit pas. La 2.0 fait passer deux contrôles du second groupe au premier ; elle ne prétend pas y faire passer les autres.

## 4. Ce que la 2.0 ajoute

### 4.1 La Mission : le contrat d'exécution d'un Intent ambitieux

Une Mission n'est pas un niveau au-dessus de l'Intent. L'Intent reste l'artefact humain, le pourquoi. La Mission est son plan d'exécution borné : elle appartient à un Intent et ne peut pas exister sans lui.

Une Mission contient :

- des **lots**, un par SPEC, reliés par des dépendances et rangés en **vagues** ;
- un **budget** fixé avant l'exécution (tokens, durée, coût : au moins une dimension) ;
- des **critères d'arrêt** : budget atteint, nombre d'échecs consécutifs, suspension ;
- des **points humains** : des fins de vague où l'exécution s'arrête jusqu'à ce qu'une personne la franchisse.

Trois règles en font un contrat et non un plan indicatif.

1. **L'humain approuve le contrat.** L'approbation porte l'empreinte du contrat. Élargir le budget, ajouter un lot ou retirer un point humain invalide l'approbation.
2. **Chaque SPEC garde sa propre Gate.** La Mission ne groupe pas les Gates et n'en dispense pas : un lot n'est prêt que si la Gate de sa SPEC est valide.
3. **Un lot n'est vérifié que par une preuve.** L'état d'un lot est recalculé à chaque lecture (Gate valide et preuve valide). Un « vérifié » écrit à la main est ignoré et signalé.

Freiner ne demande aucun droit : n'importe qui, agent compris, peut suspendre une Mission. Reprendre, franchir un point humain et abandonner sont réservés à un humain.

### 4.2 La Gate enregistrée par un humain nommé

L'ouverture de l'Execution Gate devient un enregistrement : un fichier par SPEC, qui porte le nom de la personne qui ouvre, la note SQS qu'elle a saisie, la date, le profil du projet, l'identité git et l'**empreinte de la SPEC approuvée**.

Deux conséquences de méthode :

- **Une approbation vaut pour un texte.** Si la SPEC change après l'ouverture (un critère d'acceptation ajouté, par exemple), la Gate est invalidée et doit être rouverte par un humain. Cocher un critère ou changer la ligne de statut ne l'invalide pas.
- **Une approbation vaut par son auteur.** L'ouverture est refusée depuis une session d'agent. Le SQS calculé par un agent reste une aide ; la note enregistrée est celle de la personne.

### 4.3 La preuve exécutée plutôt que déclarée

L'équipe déclare ses contrôles (tests, lint, analyse statique, dépendances, secrets). Un exécuteur déterministe, sans modèle, les lance et conserve pour chacun la commande, le code de retour, la durée, le journal et l'empreinte de la sortie, avec le commit et l'empreinte de la SPEC.

La règle de méthode est courte : **un résultat que personne ne peut rejouer n'est pas une preuve.** Elle a un corollaire : quand rien n'a tourné, le verdict est « je ne sais pas », jamais un succès. Une preuve devient périmée dès que la SPEC change.

La relecture par un agent distinct de celui qui a écrit reste utile et recommandée. Elle aide ; elle ne vaut pas preuve.

### 4.4 Le dossier de preuves

Pour chaque changement, un dossier réunit quatre pièces : l'Intent, la SPEC, l'enregistrement de Gate, la preuve d'exécution et ses journaux, avec une empreinte par pièce. Le dossier est complet quand l'Intent et la SPEC sont présents et que la Gate et la preuve sont valides. Un dossier incomplet est écrit quand même, avec la liste de ce qui manque : un manque est une information.

Le dossier est fait pour un lecteur qui n'a ni le harness ni l'outil : fonction risque, conformité, audit interne. Il doit pouvoir recalculer les empreintes et savoir quelle pièce a changé, sans croire personne sur parole.

### 4.5 Deux profils : `noyau` et `regule`

| | `noyau` (par défaut) | `regule` |
|---|---|---|
| Gate enregistrée par un humain nommé | oui | oui |
| Preuve exécutée, dossier de preuves | oui | oui |
| Approbateur distinct de l'auteur de la SPEC | non exigé | exigé |
| Approbateur d'une Mission distinct de son auteur | non exigé | exigé |
| Commit de l'enregistrement de Gate signé | non exigé | exigé |

Le profil `noyau` sert une équipe de deux ou trois personnes sans lui imposer une organisation qu'elle n'a pas. Le profil `regule` matérialise la **séparation des tâches** en trois fonctions :

- le **demandeur** écrit l'Intent et porte la SPEC : il dit ce qu'il faut changer et pourquoi ;
- l'**exécutant** met en œuvre : le Product Engineer et les agents qu'il orchestre ;
- l'**approbateur** ouvre la Gate : il engage son nom sur le texte approuvé.

La séparation des tâches ne contredit pas la règle « une personne peut porter plusieurs responsabilités ». Elle la borne : en profil `regule`, sur un même changement, une même personne ne tient pas deux de ces trois fonctions.

Ce que le logiciel applique aujourd'hui est plus étroit que ce que la méthode demande : il refuse que l'approbateur soit l'auteur de la SPEC. Il ne vérifie pas que l'exécutant est distinct du demandeur. Cette partie reste une règle d'organisation, à tenir par l'équipe.

## 5. L'orientation réglementaire européenne, et ses limites

L'étude pose un constat qui cadre tout le reste : aucun texte lu n'impose ni n'interdit de coder avec des agents. Les exigences utiles viennent de DORA et de son RTS (UE) 2024/1774, qui sont neutres quant à l'outil (RESEARCH-042 § 3.1).

Les ajouts de la 2.0 n'ont pas été conçus pour un texte, mais ils répondent à des exigences que l'étude relève :

- l'indépendance entre ceux qui demandent, mettent en œuvre et approuvent un changement (RTS, art. 17(1)(b)) : le profil `regule` aide à produire la preuve de qui a approuvé quoi ;
- les tests et l'approbation avant usage, la revue du code (RTS, art. 16(2) et 16(3)) : la preuve exécutée et le dossier fournissent des pièces relisibles ;
- la journalisation protégée contre l'altération (RTS, art. 12) : le journal d'audit chaîné et les empreintes du dossier vont dans ce sens, dans les limites dites plus bas ;
- la responsabilité pleine de l'entité (DORA, art. 28(1)(a)) : elle rejoint la valeur Responsabilité Partagée, qui n'a jamais transféré une responsabilité à un agent.

La table détaillée, exigence par exigence, avec l'état réel de chaque ligne et sa limite, est dans `TABLE-EXIGENCES-PREUVES.md`.

**Limites de cette orientation.**

1. **L'étude n'a pas été contre-vérifiée par un tiers.** Les pages ont été lues par un outil qui résume, dans leur version d'origine et non consolidée.
2. **Une relecture par un juriste ou un responsable conformité est une condition posée par l'étude** avant toute présentation du pack financier comme une référence (RESEARCH-042 § 5). Elle n'a pas eu lieu.
3. **Des pans entiers ne sont pas vérifiés sur source primaire** : AI Act art. 9 à 15 et 53 à 55, orientations EBA, guides BCE, BCBS 239, RGPD et transferts, EAA, MiCA, normes ISO (RESEARCH-042 § 3.3).
4. **Un assistant de code est très probablement un service TIC tiers** au sens de DORA : c'est une déduction de l'étude, aucune décision d'autorité n'a été trouvée. À vérifier par l'entité.
5. **Le pack de gouvernance financier livré avec le paquet reste une base de travail non relue par un juriste.** Le fichier DORA a été recentré sur ce que l'étude établit ; les fichiers MiCA, PSD2 et SFDR sont marqués non vérifiés. Les écarts relevés, les corrections appliquées le 2026-12-12 et ce qui reste ouvert sont dans `PACK-FINANCE-UE-CONSTATS.md`.
6. **L'orientation est européenne, la méthode ne l'est pas exclusivement.** Le profil `noyau` ne suppose aucun cadre réglementaire.

## 6. Ce que la méthode ne prétend pas

- **Elle ne rend aucun projet conforme à un texte.** Elle aide à produire la preuve que des décisions ont été prises par des personnes nommées et que des contrôles ont tourné. La qualification de ces preuves reste une décision de l'entité.
- **Elle n'est validée par aucune autorité** et ne délivre aucune attestation.
- **Elle ne dit pas que le code est correct.** Une preuve atteste qu'une commande a rendu tel code de retour, à tel instant, sur tel commit. Un contrôle trop faible donne une preuve verte et vide.
- **Elle n'arrête pas la fraude.** La détection d'une session d'agent lit des variables d'environnement : elle écarte l'erreur honnête, pas un processus qui les efface. Le seul contrôle opposable est celui rejoué en intégration continue, qui lit l'auteur, le message et la signature du commit.
- **Elle ne mesure pas la consommation des agents.** Le budget d'une Mission n'arrête que ce qui lui est déclaré.
- **Elle n'a pas encore conduit une Mission réelle de plusieurs jours.** Les seuils proposés (échecs consécutifs, points humains) sont des valeurs de départ, non des valeurs éprouvées.
- **Sa signature n'est pas une attestation de provenance.** Le dossier est signé par une clé partagée : qui détient la clé peut signer à nouveau. Aucun standard de provenance du code d'agent n'est adopté à ce jour (RESEARCH-042 § 1.3).
- **Elle ne couvre pas l'approbation de la mise en production.** La Gate approuve une SPEC avant l'exécution. L'approbation du changement livré est une autre décision, que l'enregistrement de Gate ne porte pas.
- **Elle ne remplace ni le juriste, ni la fonction conformité, ni l'audit interne.** Elle leur prépare des pièces.

## 7. État au 2026-12-12

Les modules décrits ici (enregistrement de Gate, exécuteur de preuves, dossier de preuves, Missions, serveur MCP, règles pour deux harness) existent comme bibliothèques testées dans le dépôt. Les commandes en ligne qui les exposent (`aiad-sdd gate`, `verify`, `evidence`, `mission`, `mcp`) sont branchées dans `bin/aiad-sdd.js` et figurent dans `aiad-sdd help`. Rien n'est publié à cette date. Le critère de drift de l'INTENT-040 n'est pas écrit : il appartient à l'auteur. Tant qu'il manque, ce texte reste une proposition.
