# Pack finance UE : relevé des constats

> **Nature du document.** Relevé établi par un agent le 2026-12-12, par lecture des fichiers du dépôt. À la date du relevé, aucun fichier n'avait été corrigé ; les corrections faites ensuite sont listées au § 11. Les sections 1 à 10 décrivent l'état d'avant correction. Ce n'est pas un avis juridique.
>
> **Étalon unique : `RESEARCH-042`.** Un énoncé du pack est classé au regard de cette étude et d'elle seule. L'agent n'a ouvert aucun texte officiel. Conséquence importante : « invérifiable » ne veut pas dire « faux ». Cela veut dire que l'étude ne permet pas de le confirmer, et qu'il ne doit pas rester une « règle absolue » sans source vérifiée. Aucune correction proposée ici n'avance un article, une date ou un chiffre absent de l'étude.

## 1. Périmètre lu

| Fichier | Lignes |
|---|---|
| `templates/.aiad/gouvernance-packs/eu-financial/AIAD-DORA.md` | 113 |
| `templates/.aiad/gouvernance-packs/eu-financial/AIAD-MICA.md` | 95 |
| `templates/.aiad/gouvernance-packs/eu-financial/AIAD-PSD2.md` | 92 |
| `templates/.aiad/gouvernance-packs/eu-financial/AIAD-SFDR.md` | 92 |
| `lib/governance-packs.js` (déclaration du pack, l. 46-52) | |
| `lib/init-tui.js` (choix proposé à l'installation, l. 41) | |
| `lib/veto.js` (agents contrôlés par le hook, l. 33) | |

Copies identiques constatées : `.aiad/gouvernance-packs/eu-financial/` (racine du dépôt) et `bench/scenario-autonomous-run/url-shortener/.aiad/gouvernance-packs/eu-financial/`. Toute correction devra les atteindre aussi.

Lus pour comparaison, sans écart de date avec l'étude : `templates/.aiad/gouvernance/AIAD-AI-ACT.md` (report du haut risque au 2 décembre 2027 et au 2 août 2028 par le règlement (UE) 2026/1744) et `templates/.aiad/gouvernance/AIAD-CRA.md` (11 septembre 2026 et 11 décembre 2027). Ces deux fichiers ne sont pas dans le pack financier.

## 2. Catégories

- **F : faux ou contradictoire.** Contredit l'étude, contredit un autre fichier du dépôt, ou se contredit.
- **V : vocabulaire que l'étude demande de ne pas écrire** (§ 3.2).
- **M : manque** au regard de ce que l'étude tient pour le plus utile.
- **I : invérifiable au regard de l'étude.** Référence, délai ou seuil que l'étude ne contient pas.

Gravité : **1** bloque toute présentation du pack comme référence ; **2** à corriger avant diffusion ; **3** à reprendre lors de la réécriture.

## 3. Constats d'ensemble

| # | Cat. | Gravité | Où | Ce qui est écrit | Pourquoi c'est faux ou invérifiable | Correction proposée |
|---|---|---|---|---|---|---|
| E1 | M | 1 | `AIAD-DORA.md`, fichier entier | Le RTS (UE) 2024/1774 n'est cité nulle part. La gestion des changements tient en une ligne (l. 32). | L'étude tient les articles 16 et 17 de ce RTS pour « les plus utiles au cycle de développement » (§ 3.1, point 2) : indépendance demandeur / exécutant / approbateur, description, plan de repli, urgence, impact sécurité, tests et approbation avant usage, revue de code, intégrité du code source, données de production, code tiers, journalisation. Aucun de ces points n'est dans le pack. | Réécrire le fichier autour des articles 12, 16 et 17 du RTS tels que relevés par l'étude, chaque règle reliée à la pièce qui en porte la preuve (voir `TABLE-EXIGENCES-PREUVES.md`). |
| E2 | F | 1 | Les quatre fichiers, l. 5 et dernière section ; `lib/veto.js` l. 33 | « **Droit de veto** : oui (Tier 1). » | Le hook de veto ne contrôle que trois agents : `AGENTS_GATE = ['AIAD-RGPD', 'AIAD-RGAA', 'AIAD-AI-ACT']`. Aucun agent du pack financier n'y figure. Le veto annoncé est une consigne lue par un modèle, non un contrôle appliqué. | Écrire « consigne de relecture, sans contrôle appliqué » tant que le hook ne couvre pas ces agents, ou retirer la mention de veto. |
| E3 | F | 2 | Les quatre fichiers, l. 5 ; `templates/SDDMode.md` l. 320, 669, 757 | « Tier 1 » pour DORA, MiCA, PSD2, SFDR. | Le guide dit à trois endroits qu'il y a « 4 agents Tier 1 : AI-ACT, RGPD, RGAA, RGESN ». Le tableau des packs (l. 759-763) ne cite pas `eu-financial`. Le pack ajoute quatre « Tier 1 » que la doctrine ne connaît pas. | À trancher par l'auteur dans sa source de vérité : soit le pack est décrit dans la doctrine, soit il perd l'étiquette « Tier 1 ». |
| E4 | V | 1 | `lib/governance-packs.js` l. 48 ; `lib/init-tui.js` l. 41 | « DORA · PSD2 · MiCA · SFDR », suivi de « banques, assurances, fintechs, CASP crypto » | Le pack est proposé à l'installation comme une référence sectorielle, sans réserve. L'étude pose qu'une relecture par un juriste ou un responsable conformité précède toute présentation du pack financier comme une référence (§ 5, condition 3). Elle n'a pas eu lieu. | Ajouter la mention « non relu par un juriste » à la description, ou retirer le pack des choix proposés jusqu'à cette relecture. |
| E5 | M | 2 | Composition du pack | DORA, MiCA, PSD2, SFDR. | Trois des quatre textes ne sont pas établis par l'étude : MiCA est listé comme non vérifié sur source primaire (§ 3.3) ; PSD2 et SFDR n'y figurent pas du tout. À l'inverse, deux textes que l'étude relève sont absents : le RTS (UE) 2024/1774 et, pour le trading algorithmique, MiFID II RTS 6 (art. 7 et 11). | Réduire le pack à ce que l'étude établit (DORA et son RTS). Sortir MiCA, PSD2 et SFDR dans un état « non vérifié », hors de la sélection par défaut du secteur. |
| E6 | M | 2 | `templates/doctrine.lock.json` | Les fichiers du pack n'y figurent pas. | Le verrou d'empreintes protège les quatre agents de base, le framework, le guide et les dossiers de légitimation. Les packs financiers ne sont rattachés à aucune source de vérité : rien ne dit qui les a relus ni quand. | Décider si le pack relève de la doctrine. Si oui, l'ajouter au verrou après relecture. |
| E7 | M | 2 | Les quatre fichiers | Aucune date de vérification, aucune mention de version consolidée, aucune étiquette de niveau de preuve. | L'étude date chaque constat et l'étiquette (constaté, seconde main, déduit). Les packs affirment sans date. `AIAD-AI-ACT.md` porte, lui, un historique daté des corrections. | Ajouter à chaque fichier une ligne « vérifié le, sur quelle version, par qui » et l'étiquette de chaque règle. |
| E8 | F | 2 | Les quatre fichiers, sections « RÈGLES ABSOLUES » | « TOUJOURS », « JAMAIS », sans distinction. | Les fichiers mêlent, sous le même mot « absolu », des obligations rattachées à un article, des bonnes pratiques sans source et des choix d'architecture. Un lecteur ne peut pas savoir ce qui vient d'un texte. Exemples : DORA l. 66 et 69, MiCA l. 62, PSD2 l. 57. | Séparer trois listes : exigence d'un texte (avec article vérifié), pratique recommandée par AIAD, choix de l'équipe. |
| E9 | M | 2 | Les quatre fichiers, « PROTOCOLE DE SIGNALEMENT » | DORA l. 79 : « **Validation** : revue par RSSI + responsable conformité avant merge. » | Rien n'enregistre cette revue. Le pack ne renvoie à aucun artefact qui en garde la trace (enregistrement de Gate, preuve d'exécution, dossier de preuves). | Relier chaque demande de validation à la pièce qui la consigne. |

## 4. `AIAD-DORA.md`

| # | Cat. | Gravité | Ligne | Ce qui est écrit | Pourquoi c'est faux ou invérifiable | Correction proposée |
|---|---|---|---|---|---|---|
| D1 | V | 1 | 9 | « tu garantis que le projet reste capable de **résister, répondre et se rétablir** » | Promesse de résultat faite par un agent. L'étude écarte toute formule de garantie (§ 3.2). La ligne 113 du même fichier dit pourtant que l'agent ne remplace ni l'autorité ni un avis juridique : les deux se contredisent. | « Tu signales ce qui, dans une SPEC ou un changement, touche aux points que l'entité doit contrôler. » |
| D2 | V | 1 | 78, 89 | « description des contre-mesures et de leur conformité aux articles DORA cités » ; « Alternative proposée : [Solution conforme] » | Un modèle ne statue pas sur la conformité. L'étude demande d'écrire « produit des traces qui peuvent alimenter les contrôles de l'entité » et « prépare les preuves de test et de revue ». | Remplacer par « pièces à produire » et « alternative proposée ». |
| D3 | F | 2 | 32 | « tracer les changements significatifs sur les systèmes TIC critiques (change management Article 9.4) » | La gestion des changements est réduite à une trace. L'étude en relève six composantes à l'article 17 du RTS, dont l'indépendance de l'approbation. Le renvoi « Article 9.4 » n'est pas dans l'étude. | Reprendre les composantes de l'article 17(1) telles que l'étude les relève ; marquer « Article 9.4 » à vérifier. |
| D4 | M | 2 | 52 | « maintenir un **registre des accords de prestation TIC** (Article 28.3) » | Le renvoi est confirmé par l'étude (registre de tous les accords TIC). Il manque la conséquence qu'elle en tire : un assistant de code est très probablement un service TIC tiers, donc à inscrire. La liste des « champs obligatoires définis par les RTS » n'est pas dans l'étude. | Ajouter : « le harness et le fournisseur de modèle utilisés pour coder sont à inscrire ; qualification à vérifier par l'entité ». Marquer la liste des champs à vérifier. |
| D5 | M | 2 | 50-55 | Section sur les tiers TIC. | La règle relevée par l'étude à l'article 28(1)(a), l'entité reste pleinement responsable, n'apparaît pas. | L'ajouter en tête de section. |
| D6 | I | 2 | 37-40, 67 | « Pré-notification dans les **4 heures** après classification (au plus tard 24 h après détection) », « **72 heures** », « **un mois** » ; « la pré-notification 4 h est non-négociable » | Aucun de ces délais n'est dans l'étude. Ils sont posés comme règle absolue et repris dans la liste des interdits. | Marquer « à vérifier sur le texte et ses normes techniques » ou retirer jusqu'à vérification. |
| D7 | I | 2 | 68 | « **JAMAIS** stocker les logs d'incidents TIC moins de **5 ans** (Article 13 + RTS conservation) » | Durée absente de l'étude, qui ne relève pour la journalisation que l'article 12 du RTS (protection contre l'altération), sans durée. « RTS conservation » ne désigne aucun texte identifiable. | Retirer la durée tant qu'elle n'a pas de source ; citer le texte par son numéro. |
| D8 | I | 3 | 3, 112 | « Règlement (UE) 2022/2554 », « Application : **17 janvier 2025** » | Ni le numéro ni la date ne figurent dans l'étude. | À vérifier sur le Journal officiel ; à reporter dans l'étude. |
| D9 | I | 3 | 11 | « **Champ d'application (Article 2)** : […] IORPs, MIFs, […] **tout fournisseur tiers TIC critique** désigné par les ESA » | Liste absente de l'étude. « MIFs » n'est pas défini. | Renvoyer à l'article sans le paraphraser, ou vérifier la liste. |
| D10 | I | 3 | 26-31, 34, 36, 41, 44, 47, 50, 53, 54, 57 | Renvois : « Articles 5-16 », « Article 8 », « Article 11.6 », « Articles 17-23 », « Article 18 », « Article 19.3 », « Articles 24-27 », « Article 26 », « Articles 28-44 », « Article 30.2 », « Article 28.7 », « Article 45 » ; fréquences « annuellement », « tous les 3 ans ». | Aucun de ces renvois ni de ces fréquences n'est dans l'étude, qui ne relève de DORA que les articles 28(1)(a) et 28(3). | Vérifier un à un sur le texte consolidé. D'ici là, étiqueter « non vérifié ». |
| D11 | F | 3 | 59 | « **TOUJOURS** participer à des dispositifs sectoriels de partage de cyber-threat intelligence quand ils existent » | Présenté comme règle absolue ; l'étude ne relève aucune obligation de ce type. La nature (obligation ou faculté) est invérifiable. | Reclasser en pratique recommandée, ou vérifier. |
| D12 | F | 3 | 87 | « Sanction maximale : selon transposition nationale (ACPR / AMF / BCE) » | Le fichier présente le texte comme un règlement (l. 3) et parle ici de transposition. Formulation incohérente à l'intérieur du fichier ; le régime de sanction n'est pas dans l'étude. | Retirer la ligne ou la sourcer. |
| D13 | I | 3 | 96-98 | « DORA est *lex specialis* » ; « DORA s'applique pleinement depuis le 17 janvier 2025 » aux CASP ; « harmonisation et absorption progressive par DORA » de PSD2 | Trois affirmations d'articulation entre textes, absentes de l'étude. La troisième est contredite par `AIAD-PSD2.md` l. 46, qui maintient un délai propre (voir P1). | Marquer à vérifier ; aligner les deux fichiers. |

## 5. `AIAD-MICA.md`

MiCA figure dans la liste des textes **non vérifiés sur source primaire** (RESEARCH-042 § 3.3). Tout le fichier est donc invérifiable au regard de l'étude.

| # | Cat. | Gravité | Ligne | Ce qui est écrit | Pourquoi c'est faux ou invérifiable | Correction proposée |
|---|---|---|---|---|---|---|
| M1 | I | 2 | Fichier entier | Toutes les règles, tous les articles et seuils du fichier. | Texte non vérifié par l'étude. | Étiqueter le fichier « non vérifié » en tête ; le sortir de la sélection par défaut. |
| M2 | F | 2 | 51 | « appliquer **DORA** (Articles 4-44) en plus de MiCA » | `AIAD-DORA.md` découpe le même texte en « Articles 5-16 », « 17-23 », « 24-27 », « 28-44 » et « 45 ». Les deux fichiers du même pack ne donnent pas la même plage. | Renvoyer au fichier DORA sans recopier de plage d'articles. |
| M3 | F | 3 | 31, 36 | Titre « Custody et services (Articles 67-77) », puis « **best execution** (Article 78) » dans cette section | L'article cité sort de la plage annoncée par le titre de sa propre section. | Corriger le titre ou déplacer la règle, après vérification. |
| M4 | I | 2 | 28, 41, 69 | « au moins **20 jours ouvrés** avant publication » ; « publier mensuellement une attestation de réserves auditée » ; « jusqu'à 5 M€ ou 3 % du CA mondial annuel (Article 111) » | Délais, fréquence et montants absents de l'étude. La ligne 41 ne cite aucun article. | Marquer à vérifier ou retirer. |
| M5 | I | 3 | 3, 94 | « titres III-IV (stablecoins) **30 juin 2024**, titres I-II et V-VII […] **30 décembre 2024** » | Dates absentes de l'étude. | À vérifier. |
| M6 | I | 3 | 78 | « si scoring crédit / AML / décision automatisée → cumul (potentiellement haut risque Annexe III) » | L'étude ne rattache à l'annexe III (5 b et c) qu'un système de scoring, et par déduction. L'extension à la lutte contre le blanchiment et à toute décision automatisée n'y est pas. | Limiter au scoring, avec la mention « déduit, à vérifier ». |
| M7 | F | 3 | 95 | « Cet agent ne remplace pas un agrément ESMA / AMF » | Un agent de relecture ne peut en aucun cas tenir lieu d'agrément : la phrase laisse entendre que la question se pose. L'autorité qui agrée n'est pas dans l'étude. | « Cet agent ne remplace ni l'autorité compétente ni un avis juridique qualifié. » |
| M8 | F | 3 | 62 | « **JAMAIS** stocker plus que le ratio cible documenté en hot wallet sans approbation explicite du RSSI » | Choix d'organisation présenté comme règle absolue d'un texte (voir E8). | Reclasser en choix de l'équipe. |

## 6. `AIAD-PSD2.md`

PSD2 n'apparaît nulle part dans RESEARCH-042, pas même dans la liste des textes non vérifiés. Tout le fichier est hors étude.

| # | Cat. | Gravité | Ligne | Ce qui est écrit | Pourquoi c'est faux ou invérifiable | Correction proposée |
|---|---|---|---|---|---|---|
| P1 | F | 1 | 46, 48, 72 ; `AIAD-DORA.md` l. 98 | « notifier l'autorité compétente (ACPR en France) […] dans les **4 heures** après classification » (Article 96 + Guidelines EBA) ; « intégrer le reporting PSD2 dans le pipeline DORA » ; « DORA harmonise et étend PSD2 » ; côté DORA : « absorption progressive » | Le pack décrit deux régimes de signalement pour un même incident sans dire lequel s'applique aujourd'hui. Les quatre phrases ne se concilient pas. Aucune n'est dans l'étude. Une équipe qui suit le pack ne sait pas à qui ni sous quel texte notifier. | Trancher après vérification du régime en vigueur. D'ici là, retirer le délai et renvoyer à la fonction conformité de l'entité. |
| P2 | F | 2 | 52 | « **JAMAIS** stocker un PIN, un mot de passe ou un code OTP en clair (même temporairement en mémoire) » | Règle inapplicable telle qu'écrite : un code saisi doit transiter en mémoire pour être vérifié. Une règle absolue que personne ne peut tenir affaiblit les autres. Aucun article cité. | « Ne jamais persister ni journaliser en clair ; réduire la durée de présence en mémoire. » |
| P3 | I | 2 | 29, 30, 54 | « low value < 30 € », « contactless < 50 € » ; « tous les **180 jours** […] (RTS SCA Article 10) » ; « Article 16-18 du RTS » | Seuils, durée et renvois absents de l'étude. | Marquer à vérifier sur le règlement délégué dans sa version consolidée. |
| P4 | I | 2 | 3, 76 | « PSD3 / PSR en cours d'adoption » ; « surveiller adoption 2026-2027 » | Affirmation non datée sur un texte en cours. Rien dans l'étude. Elle peut être périmée à la date de lecture. | Dater l'affirmation, ou la retirer. |
| P5 | I | 3 | 53, 55, 56, 58 | « un OTP par SMS + un OTP par email = ÉCHEC SCA » ; « **JAMAIS** facturer le TPP » ; « Article 32 RTS », qualifié de « non-discriminatoire » ; biométrie comportementale | Quatre règles absolues, une seule avec un renvoi, aucune dans l'étude. | Vérifier ou reclasser en pratique recommandée. |
| P6 | F | 3 | 11 | « toute application qui initie ou reçoit des paiements en EU » | Champ d'application élargi à toute application, sans source. Il fait porter le texte sur des projets qui n'en relèvent peut-être pas. | Renvoyer à la définition du texte ; laisser la qualification à l'entité. |
| P7 | I | 3 | 38 | « Articles 65-67 + RTS Article 30+ » | Renvoi ouvert (« 30+ ») : inutilisable pour un contrôle. | Citer des articles précis, vérifiés. |
| P8 | F | 3 | `templates/.aiad/specs-library/payment-pci.md` l. 65 | « les **4 heures** après classification de l'incident (Article 96 PSD2 + » | Le délai non vérifié de P1 est recopié dans un gabarit de SPEC, donc dans les SPEC des projets qui l'utilisent. | Corriger avec P1. |

## 7. `AIAD-SFDR.md`

SFDR n'apparaît nulle part dans RESEARCH-042. Tout le fichier est hors étude.

| # | Cat. | Gravité | Ligne | Ce qui est écrit | Pourquoi c'est faux ou invérifiable | Correction proposée |
|---|---|---|---|---|---|---|
| S1 | F | 2 | 53, 76 | l. 53 : « (≥ 95 % généralement attendu par l'AMF) » ; l. 76 : « exigence ≥ 95 % d'investissement durable pour Article 9 sur le marché français » | Le même seuil est une attente générale à une ligne et une exigence à une autre. Ni le seuil ni la référence « DOC-2020-03 » ne sont dans l'étude. | Vérifier la source ; garder une seule qualification. |
| S2 | I | 2 | 42, 44 | « les **14 indicateurs PAI obligatoires** + au moins **2 optionnels** » ; « entre le 1er janvier et le 30 juin de chaque année » | Nombres et échéance absents de l'étude, posés en règle absolue. | Marquer à vérifier. |
| S3 | I | 3 | 73 | « si scoring ESG automatisé → potentiel système IA Annexe III (services essentiels) » | L'étude ne rattache à l'annexe III qu'un système de scoring au sens de ses points 5 b et c, par déduction. Le scoring ESG n'y est pas. | Retirer, ou écrire « à vérifier ». |
| S4 | F | 3 | 5, 11 | « Droit de veto : oui (Tier 1) » ; « toute application qui produit ou consomme des données de classification SFDR » | Texte de publication d'informations, sans rapport avec le cycle de développement que l'étude examine. Le veto sur du code n'a pas d'objet défini, et le champ est élargi à toute application (voir E2, P6). | Reclasser en liste de contrôle métier, sans veto. |
| S5 | I | 3 | 3, 91 | « Application : 10 mars 2021 (niveau 1), 1er janvier 2023 (RTS niveau 2) » ; « RTS (UE) 2022/1288 » | Dates et numéro absents de l'étude. | À vérifier. |
| S6 | F | 3 | 49 | « **TOUJOURS** ne pas déclarer comme aligné un actif sans […] » | Double formulation (« toujours ne pas ») : règle ambiguë pour un modèle comme pour un lecteur. | « JAMAIS déclarer aligné un actif sans […] », après vérification du fond. |

## 8. Constats périphériques

| # | Cat. | Gravité | Où | Ce qui est écrit | Pourquoi c'est un problème | Correction proposée |
|---|---|---|---|---|---|---|
| X1 | V | 2 | `lib/dashboard/views/overview.js` l. 145 | « Risque conformité EU élevé », suivi de « AI Act très incomplet ([…] placeholders) avec exposition […] » | Le tableau de bord qualifie un risque de conformité à partir d'un décompte de champs non remplis et de la présence du pack. Ce n'est pas une évaluation. | « Documentation AI Act incomplète sur un projet qui a installé un pack sectoriel. » |
| X2 | V | 3 | `lib/sbom.js` l. 5-7 | « imposera le SBOM dès 2027 pour tout produit logiciel commercialisé en EU. Le générer dès maintenant est un avantage compétitif clair. » | L'étude dit seulement que le CRA vise les produits mis sur le marché, avec application générale au 11 décembre 2027. « Tout produit logiciel » et l'obligation de SBOM ne sont pas dans l'étude. | Reformuler sans promesse ; vérifier l'obligation. |
| X3 | I | 3 | `templates/.aiad/gouvernance/AIAD-CRA.md` l. 230 | « Plateforme unique de signalement : à venir […] déploiement avant septembre 2026 » | Phrase au futur pour une échéance passée à la date de lecture (2026-12-12). Fichier hors du pack financier. | Mettre à jour après vérification. |

## 9. Les cinq constats les plus graves

1. **E1.** Le fichier DORA ignore le RTS (UE) 2024/1774, articles 12, 16 et 17 : précisément ce que l'étude tient pour le plus utile au cycle de développement, dont la séparation demandeur / exécutant / approbateur.
2. **E2.** Les quatre agents annoncent un « droit de veto » que le hook n'applique pas (`lib/veto.js` l. 33 ne contrôle que RGPD, RGAA et AI Act).
3. **D1 et D2.** Le fichier DORA fait « garantir » la résilience par un agent et lui fait juger de la « conformité aux articles » : le vocabulaire que l'étude demande de ne pas écrire.
4. **E4 et E5.** Le pack est proposé à l'installation comme référence du secteur financier, alors que trois de ses quatre textes ne sont pas établis par l'étude et que la relecture par un juriste, condition de l'étude, n'a pas eu lieu.
5. **P1.** Le signalement d'incident est décrit sous deux régimes inconciliables entre `AIAD-PSD2.md` et `AIAD-DORA.md`, avec un délai chiffré non vérifié, recopié dans un gabarit de SPEC.

## 10. Ce que ce relevé ne dit pas

- Il ne dit pas quelles références du pack sont exactes : la plupart sont peut-être justes. Il dit qu'aucune n'est établie par l'étude.
- Il ne couvre pas les autres packs (`eu-platforms`, `fr-anssi`, et les autres juridictions), qui n'ont pas été lus.
- Il ne remplace pas la relecture par un juriste ou un responsable conformité, que l'étude pose comme condition.

## 11. Corrections appliquées le 2026-12-12

Corrections faites par un agent, sans ouvrir aucun texte officiel : la seule source de faits réglementaires reste `RESEARCH-042` § 3. Aucun article, délai ou date n'a été ajouté qui n'y figure pas. Les numéros de ligne cités aux sections 3 à 8 renvoient aux fichiers d'avant correction. Rien n'est indexé ni commité.

### 11.1 Ce qui a été fait

| Constat | Correction | Fichiers |
|---|---|---|
| E1, D3, D4, D5 | `AIAD-DORA.md` réécrit autour de DORA art. 28(1)(a) et 28(3) et du RTS (UE) 2024/1774 art. 12, 16 et 17, avec la séparation demandeur / exécutant / approbateur. Chaque règle porte sa référence, son étiquette [C] ou [D], la pratique, la commande qui produit la trace (`aiad-sdd gate open`, `gate status`, `verify`, `evidence pack`, `evidence check`, `audit verify`) et la limite de cette trace, reprise de `TABLE-EXIGENCES-PREUVES.md`. | `AIAD-DORA.md` |
| E2, S4 | « Droit de veto : oui (Tier 1) » remplacé dans les quatre fichiers par « Droit de veto : non. Règles consultatives injectées en session, sans blocage automatique. » `lib/veto.js` n'a pas été modifié. Le protocole de signalement ne parle plus de lever un veto. | les quatre fichiers |
| E4 | Libellé du pack : « base de travail non relue par un juriste (secteur financier) ». | `lib/governance-packs.js`, `lib/init-tui.js` |
| E7 (en partie) | Chaque fichier porte en tête un avertissement, la source et la date d'état. Le fichier DORA étiquette chaque règle. | les quatre fichiers |
| E8 (en partie) | Dans MiCA, les choix d'équipe sont sortis dans une liste à part (M8). Dans PSD2, les énoncés sans source sont sortis des règles (P5). Les intitulés « RÈGLES ABSOLUES » sont conservés parce que `lib/emit-rules.js` s'en sert pour extraire les sections ; chaque section dit en première ligne que les règles sont consultatives. | `AIAD-MICA.md`, `AIAD-PSD2.md` |
| E9 | Le protocole de signalement renvoie à la pièce qui consigne la décision : ouverture de Gate par une personne nommée, dossier de preuves. | les quatre fichiers |
| D1, D2 | Vocabulaire de garantie et de jugement de conformité retiré de la mission, du protocole et du format de signalement des quatre fichiers. | les quatre fichiers |
| D6, D7, D9, D10, D11, D12, D13 | Délais, durée de conservation, fréquences, liste du champ d'application, renvois d'articles hors étude, régime de sanction et affirmations d'articulation retirés du fichier DORA. Les thèmes restent listés pour mémoire dans une section « Thèmes hors étude », sans valeur de règle. | `AIAD-DORA.md` |
| D8 | Date d'application retirée. Le numéro du règlement est conservé avec la mention « référence non vérifiée, à confirmer par votre juriste ». | `AIAD-DORA.md` |
| M1, PSD2 et SFDR entiers | Avertissement en tête : « contenu non vérifié sur source primaire, non relu par un juriste ». Tous les renvois d'articles sont déclarés références non vérifiées. | `AIAD-MICA.md`, `AIAD-PSD2.md`, `AIAD-SFDR.md` |
| M2 | Plage d'articles DORA retirée ; renvoi au fichier DORA. | `AIAD-MICA.md` |
| M3 | Le titre de section ne porte plus de plage d'articles. | `AIAD-MICA.md` |
| M4, M5 | Délai de notification, fréquence d'attestation, montants de sanction et dates d'application retirés. | `AIAD-MICA.md` |
| M6, S3 | Renvoi à l'annexe III limité au scoring, marqué déduit et à vérifier (MiCA) ; marqué non établi (SFDR). | `AIAD-MICA.md`, `AIAD-SFDR.md` |
| M7 | Phrase finale alignée sur la correction proposée, dans les quatre fichiers. | les quatre fichiers |
| P1 | Contradiction levée : les fichiers PSD2 et DORA renvoient tous deux à la procédure d'incident de l'entité, sans délai, sans destinataire, sans dire quel texte s'applique. | `AIAD-PSD2.md`, `AIAD-DORA.md` |
| P2 | Règle réécrite : ne pas persister ni journaliser en clair, réduire la durée en mémoire. | `AIAD-PSD2.md` |
| P3, P7 | Seuils de montant, durée de ré-authentification et renvois ouverts retirés. | `AIAD-PSD2.md` |
| P4 | Affirmations non datées sur les textes à venir retirées. | `AIAD-PSD2.md` |
| P5 | Quatre énoncés sortis des règles, listés comme points à faire vérifier. | `AIAD-PSD2.md` |
| P6, S4 | Champ d'application ramené à la définition du texte ; qualification laissée à l'entité. | `AIAD-PSD2.md`, `AIAD-SFDR.md` |
| P8 | Délai chiffré retiré du gabarit ; renvoi à la procédure d'incident de l'entité ; les deux renvois d'articles restent, marqués non vérifiés. | `templates/.aiad/specs-library/payment-pci.md` et ses deux copies |
| S1, S2, S5 | Seuil, nombre d'indicateurs, échéance de publication et dates d'application retirés. | `AIAD-SFDR.md` |
| S6 | Double formulation corrigée en « JAMAIS déclarer aligné ». | `AIAD-SFDR.md` |
| X1 | Alerte reformulée en constat : « Champs de gouvernance non renseignés ». | `lib/dashboard/views/overview.js` |
| Copies | Les quatre fichiers et le gabarit sont recopiés à l'identique dans `.aiad/` et dans `bench/scenario-autonomous-run/url-shortener/.aiad/` (vérifié par `cmp`). | |
| Tests | Mis à jour : `test/governance-eu-financial.test.js` (il figeait les délais retirés et le veto), `test/dashboard-render.test.js` (libellé de l'alerte). | |
| Documents | « commande à câbler » retiré de `TABLE-EXIGENCES-PREUVES.md` et de `METHODE-AIAD-2.0.md` : `gate`, `verify`, `evidence`, `mission` et `mcp` sont branchées dans `bin/aiad-sdd.js`. | |

### 11.2 Ce qui reste ouvert

| Constat | État | Pourquoi |
|---|---|---|
| Relecture par un juriste ou un responsable conformité | non faite | Condition de l'étude (§ 5, condition 3). Aucune correction de ce jour ne la remplace. |
| E3 | ouvert | L'étiquette « Tier 1 » relève de la doctrine (`templates/SDDMode.md`, fichier verrouillé). Les quatre fichiers disent maintenant que le guide ne les compte pas parmi ses agents Tier 1 et que le point est à trancher par l'auteur. |
| E5 | ouvert | La composition du pack n'a pas changé : MiCA, PSD2 et SFDR y restent, marqués non vérifiés, et le pack reste proposé dans les choix d'installation avec son nouveau libellé. MiFID II RTS 6 est cité dans l'articulation du fichier DORA, sans agent dédié. Sortir des fichiers du pack touche l'installation et ses tests : décision de l'auteur. |
| E6 | ouvert | Le pack n'est pas dans `templates/doctrine.lock.json`. Décision de l'auteur, après relecture. |
| E7 | partiel | Aucune ligne « vérifié le, sur quelle version, par qui » : aucune vérification sur texte consolidé n'a eu lieu. |
| E8 | partiel | La séparation en trois listes (exigence d'un texte, pratique AIAD, choix de l'équipe) n'est faite que pour le fichier DORA et, en partie, pour MiCA et PSD2. Les intitulés « RÈGLES ABSOLUES » demeurent, pour l'outillage. |
| Renvois d'articles de MiCA, PSD2, SFDR | non vérifiés | Conservés sous mention générale de non-vérification. Aucun n'a été contrôlé. |
| Numéros des règlements et liens des sections « Ressources » | non vérifiés | Conservés avec mention. |
| Autres alertes du tableau de bord | ouvert | `lib/dashboard/views/overview.js` l. 133 à 135 écrit encore « risque conformité élevé » et « mise sur le marché EU bloquée » pour le rapport AI Act seul. Hors du constat X1. |
| X2, X3 | non traités | `lib/sbom.js` et `templates/.aiad/gouvernance/AIAD-CRA.md` sont hors du pack financier et hors de la demande du jour. |
| Autres packs | non lus | Les tests des autres packs exigent encore « Droit de veto : oui » pour des agents que `lib/veto.js` ne contrôle pas davantage. |
| Site et documentation publiée | non touchés | `site/` et `site-src/` peuvent encore décrire le pack dans ses anciens termes. |
