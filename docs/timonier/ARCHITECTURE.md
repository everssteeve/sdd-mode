# Timonier : architecture proposée

**Date** : 2026-12-12
**Statut** : proposition soumise à l'auteur. Seule la marche 0 existe : écrite, testée et branchée dans la ligne de commande, mais ni publiée ni essayée dans un harness réel (PRD § 6).
**Intent parent** : INTENT-040
**Faits de marché** : RESEARCH-042. Ce qui en est déduit est noté « hypothèse ».

## 1. Vue en couches

```
+----------------------------------------------------------------+
| Serveur d'équipe (marche 2, proposé)                           |
| registre, identité, politiques, agents en arrière-plan         |
+----------------------------------------------------------------+
| Application Timonier (marche 1, prototype non publié)          |
| vue mission, file des décisions, journal, routage de modèles   |
+----------------------------------------------------------------+
| Harness : OpenCode / Kilo / Claude Code                        |
| agent aiad-pe, sous-agents, commandes, permissions (marche 0)  |
+----------------------------------------------------------------+
| Serveur MCP : aiad-sdd mcp (marche 0, écrit)                |
| interface unique pour tout harness                             |
+----------------------------------------------------------------+
| CLI aiad-sdd : seule source de vérité des règles               |
| gate, verify, mission, trace                                   |
+----------------------------------------------------------------+
| Dépôt : .aiad/ intents specs gates evidence missions audit     |
| des fichiers versionnés, lisibles sans outil                   |
+----------------------------------------------------------------+
  Chaque couche s'appuie sur celle du dessous.
```

## 2. Contrat entre couches

1. Toute décision passe par le CLI, qui écrit un fichier dans le dépôt.
2. Aucune couche au-dessus du CLI ne réimplémente une règle : l'application affiche des verdicts, elle ne les calcule pas.
3. L'application et le serveur n'ont pas d'état propre qui ferait foi. Leur cache se reconstruit à partir des dépôts.
4. Le CLI reste sans dépendance d'exécution (`docs/architecture.md`).

## 3. Modèle de confiance

**Ce que l'agent peut faire** : rédiger un brouillon de SPEC, coder une SPEC dont la Gate est ouverte, relire, lancer `verify`, proposer un découpage de mission.

**Ce qu'il ne doit pas pouvoir faire** : ouvrir ou fermer une Gate, franchir un point humain, accepter un écart, modifier ses garde-fous, fusionner, pousser.

**Ce qui l'en empêche réellement** :

- l'enregistrement humain de la Gate, lié à l'empreinte de la SPEC et invalidé si elle change (SPEC-040-1) ;
- le contrôle rejoué en intégration continue, qui lit l'auteur, le message et la signature du commit portant l'enregistrement ;
- les branches protégées et les commits signés, tenus par la forge et hors de portée de l'agent. Sans eux, le contrôle précédent perd son appui.

**Ce qui n'est qu'une dissuasion** :

- les permissions du harness, qui ne couvrent pas une écriture indirecte par un script (SPEC-039-2) ;
- la détection de session d'agent par l'environnement : elle écarte l'erreur honnête, un processus peut effacer les variables ;
- les consignes des agents, déclaratives.

Limite assumée : les signatures des dossiers et du journal sont des HMAC. Elles prouvent l'intégrité à qui détient la clé. Une signature à clé publique reste à concevoir.

## 4. Séparation des tâches

Trois rôles, alignés sur l'indépendance entre qui demande, met en œuvre et approuve (RTS (UE) 2024/1774, art. 17(1)(b), RESEARCH-042 § 3.1) :

1. **Auteur** de l'intention et de la SPEC : un humain.
2. **Exécutant** : un agent, dans le périmètre de la SPEC.
3. **Approbateur** : un humain, distinct de l'auteur en profil `regule`.

Règle d'outil en plus : l'agent relecteur n'est pas celui qui a écrit le code. Elle améliore la relecture. Elle ne vaut pas indépendance à elle seule, puisque les deux sont des agents (RESEARCH-042 § 2.4).

## 5. Orchestration d'une mission

- **Contrat avant exécution** : graphe de lots, vagues, budget, critères d'arrêt, points humains. Son empreinte détecte toute modification après approbation.
- **Vague** : les lots sans dépendance mutuelle partent en parallèle, un worktree par lot.
- **Par lot** : un exécutant, un relecteur, un vérificateur (`verify`, sans modèle). Un lot n'est « vérifié » que sur preuve ; l'agent ne peut pas le déclarer.
- **Fin de vague** : un juge compare l'état aux critères du contrat et propose de continuer ou d'arrêter.
- **Arrêt** : budget dépassé, échecs consécutifs ou point humain. La reprise est une décision humaine enregistrée.

Limite : la consommation comparée au budget est déclarée, pas mesurée.

Repris de l'état de l'art (RESEARCH-042 § 1.1, § 1.2) :

- séparer celui qui produit de celui qui juge, avec un contrat de critères testables avant exécution (Anthropic, 24 mars 2026) ;
- un avancement que l'agent ne peut pas réécrire et un fichier de progression pour reprendre (Anthropic, 26 novembre 2025) ;
- spec avec « done when », plan à jalons, runbook, journal (OpenAI) ;
- juge de fin de cycle (Cursor, 14 janvier 2026) ;
- graphe de tâches exécuté par vagues (Kiro) ; un dossier par changement et des worktrees par agent (OpenSpec).

Écarté : le rôle d'intégrateur central et les verrous partagés, que Cursor rapporte comme dégradant le débit (RESEARCH-042 § 1.1). Un conflit se règle à la fusion du lot, par un humain si besoin.

Deux réserves des mêmes sources : l'évaluateur reste indulgent sans réglage, et le harness complet coûte bien plus cher que l'agent seul. D'où `verify` et le budget.

## 6. Modèles et souveraineté

- **Routage par politique** (marche 1) : un fichier classe les dépôts et dit quels fournisseurs sont permis. Dépôt classé : modèles européens ou locaux seulement.
- **Registre des fournisseurs** : liste blanche alignée sur le registre des prestataires TIC de l'entité. Un assistant de code est très probablement un service TIC tiers, sans décision d'autorité trouvée (RESEARCH-042 § 3.1, déduction de l'étude).
- Timonier n'héberge aucun modèle et n'opère aucune passerelle.

Hypothèse à vérifier : le socle permet d'imposer un fournisseur par dépôt sans fork.

## 7. Observabilité

- **Journal chaîné** : `aiad-sdd` tient déjà un journal des changements d'artefacts, en ajout seul, chaque entrée portant l'empreinte de la précédente (`lib/audit.js`). La marche 1 propose de l'étendre aux actions d'agent.
- **Export OpenTelemetry** : optionnel, vers le collecteur de l'entité. Les conventions GenAI sont encore au stade « Development » (RESEARCH-042 § 1.4, seconde main) : le schéma exporté peut changer, le journal du dépôt reste la référence.
- **Télémétrie éditeur** : absente.

## 8. Sécurité

- **Bac à sable** par défaut en marche 1. En marche 0, celui du harness, s'il en a un.
- **Secrets** : jamais dans le journal ni dans les dossiers. `verify` exécute les commandes du dépôt avec la confiance accordée à des scripts npm : elles se relisent comme du code.
- **Injection d'instructions par contenu externe** : page web, ticket, README ou réponse d'outil sont des données. Les décisions réservées à un humain ne sont pas exposées comme outils MCP appelables par un agent.

## 9. Choix du socle

Repris de RESEARCH-042 § 2.2 :

| Socle | Licence | Pour | Contre |
|---|---|---|---|
| Fork de Kilo Code | MIT | Extension VS Code, JetBrains, CLI, gestionnaire d'agents déjà là | Fork d'un fork ; marque à retirer ; dépendances au cloud Kilo ; amont très rapide, propriété d'un tiers |
| Fork d'OpenCode | MIT | Un seul amont ; cœur serveur et SDK | Refonte v2 en cours ; à suivre en continu |
| Distribution sans fork | sans objet | Aucun amont à rebaser ; fonctionne dans Kilo, OpenCode et Claude Code | Limité à ce que les points d'extension permettent |

L'auteur a ouvert la piste d'un fork de Kilo Code (INTENT-040). Elle n'est pas retenue comme premier pas, pour quatre faits (RESEARCH-042 § 2.1) :

1. Kilo est lui-même un fork d'OpenCode.
2. Kilo appartient à Anaconda depuis le 15 juillet 2026.
3. Son cloud (gateway, agents cloud, revues, place de marché) n'est pas dans le dépôt : le fork n'apporterait pas ces fonctions.
4. Son amont est très rapide, et sa branche `main` est gelée au profit d'une `v2`.

Règle de fork en marche 1 : diverger le moins possible, loger en plugin tout ce qui peut l'être, rebaser régulièrement, renoncer au fork si les plugins suffisent.

## 10. Ce qui reste à prouver avant la marche 1

1. Essais réels de la marche 0 : fait dans OpenCode 1.19.6 le 2026-12-14 (chargement des agents, commandes, permissions et du serveur MCP ; refus d'écriture sans Gate). Pas encore dans Kilo.
2. Les points d'extension suffisent-ils pour la vue mission et la file des décisions ? Si oui, pas de fork.
3. Coût d'un rebase sur OpenCode pendant sa refonte v2 : à mesurer.
4. Format des agents, commandes et permissions de chaque harness : à lire dans leur documentation, l'étude ne le détaille pas.
5. Identité de l'approbateur : nom git et signature de commit aujourd'hui. Le lien avec un SSO n'est pas conçu.
6. Tenue du serveur MCP face à la révision 2026-07-28 du protocole (RESEARCH-042 § 1.4).
