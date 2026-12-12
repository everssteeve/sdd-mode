# RESEARCH-042-v2-etat-de-l-art-plateforme

**Intent** : INTENT-040
**Date** : 2026-12-12
**Conduite par** : agent (trois études documentaires déléguées, sources publiques consultées le 2026-12-12)
**Verdict proposé** : CONDITIONAL GO — à trancher par l'auteur

> Étiquettes : **[C]** constaté à la source · **[S]** seconde main · **[D]** déduit par l'agent.
> Les pages ont été lues par un outil qui résume : tout chiffre est à relire sur la page avant publication.
> Aucune de ces études n'a été contre-vérifiée par un tiers.

---

## 1. Ce que l'état de l'art permet, et ce qu'il exige

### 1.1 Horizon des agents

- METR, 20 novembre 2026 **[C]** : horizon à 50 % d'environ 40 heures pour les meilleurs modèles, doublement tous les 3,6 mois environ. Intervalles de confiance très larges (13 à 2 645 h pour l'un). https://metr.org/blog/2026-11-20-q4-2026-capability-update/
- OpenAI **[C]** : exécution d'environ 25 h avec quatre fichiers (spec avec « done when », plan à jalons et commandes de validation, runbook, journal). https://developers.openai.com/blog/run-long-horizon-tasks-with-codex
- Anthropic, 24 mars 2026 **[C]** : planificateur, générateur, évaluateur séparé ; contrat de critères testables négocié avant exécution ; séparer celui qui produit de celui qui juge est « a strong lever » ; l'évaluateur reste indulgent sans réglage. Coût relevé : 9 $ seul contre 200 $ avec le harness complet. https://www.anthropic.com/engineering/harness-design-long-running-apps
- Anthropic, 26 novembre 2025 **[C]** : liste de fonctionnalités en JSON dont seul le champ `passes` est modifiable par l'agent ; fichier de progression ; reprise session après session. https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents
- Cursor, 14 janvier 2026 **[C]** : planificateurs, exécutants, juge de fin de cycle ; les verrous partagés et les rôles d'intégrateur dégradent le débit. https://cursor.com/blog/scaling-agents

### 1.2 Où en est le Spec-Driven Development

| Outil | Ce qu'il fait que les autres ne font pas | Source |
|---|---|---|
| GitHub spec-kit (v1.5.0, 9 déc. 2026) | Constitution de principes, extensions et presets | https://github.com/github/spec-kit **[C]** |
| Kiro | Graphe de tâches exécuté par vagues ; tests par propriétés liés aux exigences ; EARS | https://kiro.dev/docs/specs/ **[C]** |
| OpenSpec (v2.4.0, 11 déc. 2026) | Un dossier par changement, pensé pour l'existant ; worktrees par agent | https://github.com/Fission-AI/OpenSpec **[C]** |
| BMAD v7 | Lint de spec, trace des tickets, boucle d'épics sans surveillance | https://github.com/bmad-code-org/BMAD-METHOD **[C]** |
| SPDD (Thoughtworks) | « Corrige le prompt d'abord, puis le code » ; synchronisation dans les deux sens | https://martinfowler.com/articles/structured-prompt-driven/ **[C]** |

Critiques connues **[C/S]** : trop de Markdown à relire (Böckeler, oct. 2025), cascade déguisée (Marmelab, nov. 2025), specs qui rouillent.

### 1.3 Ce qui reste libre **[D]**

1. Un niveau au-dessus de l'Intent, qui porte une ambition de plusieurs jours.
2. Budget et critères d'arrêt tenus comme un contrat, et non comme une mesure après coup.
3. Un dossier de preuves rejouable et une attestation : aucun standard adopté pour la provenance du code d'agent (OpenFab, in-toto, Sigstore : expérimental).
4. Une approbation humaine tracée : aucun registre standard trouvé.

### 1.4 Standards à suivre **[C]**

AGENTS.md, MCP (révision 2026-07-28, cœur sans état, extension `tasks`), Agent Skills et A2A sont réunis sous l'Agentic AI Foundation (Linux Foundation). OpenTelemetry GenAI est encore au stade « Development » **[S]**.

---

## 2. Plateformes agentiques de code

### 2.1 Faits qui changent la décision

1. **Kilo Code a été racheté par Anaconda le 15 juillet 2026** **[C]**. https://anaconda.com/press/anaconda-acquires-kilo-code
2. **Kilo est lui-même bâti sur OpenCode** **[C]** : la licence porte les deux copyrights, la FAQ dit « Kilo CLI is a fork of OpenCode », et l'extension, le CLI et les agents cloud tournent sur ce cœur depuis avril 2026. https://blog.kilo.ai/p/new-kilo-for-vs-code-is-live
3. **Roo Code est arrêté** depuis le 15 mai 2026 (dépôt archivé) ; **Continue est en lecture seule** **[C]**.
4. Kilo : licence MIT, monorepo de 35 paquets, v7.8.44 le 6 décembre 2026, `main` gelée au profit d'une branche `v2` **[C]**. Le cloud (gateway, agents cloud, revues, marketplace) n'est pas dans le dépôt. Télémétrie active par défaut sur le CLI **[S]**.
5. OpenCode : MIT, activité quotidienne, cœur serveur, SDK, plugins, TUI **[C]**. Goose : Apache-2.0, gouvernance Linux Foundation **[C]**.

### 2.2 Socles comparés

| Socle | Licence | Pour | Contre |
|---|---|---|---|
| Fork de Kilo Code | MIT | Extension VS Code, JetBrains, CLI, gestionnaire d'agents déjà là | Fork d'un fork ; marque à retirer ; dépendances au cloud Kilo ; amont très rapide, propriété d'un tiers |
| Fork d'OpenCode | MIT | Un seul amont ; cœur serveur et SDK | Refonte v2 en cours ; à suivre en continu |
| Distribution sans fork (plugin, agents, commandes, MCP) | — | Aucun amont à rebaser ; fonctionne dans Kilo, OpenCode et Claude Code | Limité à ce que les points d'extension permettent |

### 2.3 Fonctionnalités de référence du marché

Orchestration : agents personnalisés, sous-agents parallèles, workflows scriptés, worktrees, agents cloud, déclencheurs, tableau de bord multi-agents. Contexte : AGENTS.md, règles par chemin, skills, mémoire, indexation, condensation, specs. Sécurité : permissions par motifs, hooks bloquants, bac à sable, réglages gérés. Vérification : revue de PR, auto-relecture, artefacts vérifiables, evals. Observabilité : export OpenTelemetry, budgets. Extensibilité : MCP, plugins, ACP. Entreprise : SSO, RBAC, journal d'audit.

### 2.4 Ce que personne ne fait pour un secteur régulé **[S/D]**

Aucun outil relevé ne combine : approbation humaine liée à une identité et horodatée, séparation opposable auteur / relecteur / approbateur, journal signé et chaîné, dossier de preuves par changement, attestation de provenance. Les relecteurs proposés sont des IA ; les journaux d'audit annoncés n'ont ni schéma ni garantie d'intégrité dans ce qui a été lu.

### 2.5 Nom de l'outil

Libres sur npm et sans produit homonyme trouvé le 2026-12-12 : **Timonier**, Gouvernail, Probité, Vigie. Non vérifié : marques (INPI, EUIPO), noms de domaine, places de marché d'extensions.

---

## 3. Réglementaire financier européen

### 3.1 Constats

1. **Aucun texte lu n'impose ni n'interdit de coder avec des agents** **[D]**. Les exigences viennent de DORA et de son RTS, neutres quant à l'outil.
2. **RTS (UE) 2024/1774, articles 16 et 17** **[C]** — les plus utiles au cycle de développement :
   - 17(1)(b) : indépendance entre ceux qui demandent, mettent en œuvre et approuvent un changement ;
   - 17(1)(d), (e), (f)-(g), (h) : description, plan de repli, changements d'urgence réévalués, impact sur la sécurité ;
   - 16(2), (3), (7) : tests et approbation avant usage, revue de code statique et dynamique, intégrité du code source ;
   - 16(5)-(6) : pas de données de production hors production, sauf dérogation approuvée ;
   - 16(8) : code tiers et open source analysé avant production — le plus proche du code d'agent **[D]** ;
   - 12 : journalisation protégée contre l'altération.
3. **DORA 28(1)(a) et 28(3)** **[C]** : l'entité reste pleinement responsable ; registre de tous les accords TIC. Un assistant de code est très probablement un service TIC tiers **[D]**, aucune décision d'autorité trouvée.
4. **AI Act** : le règlement (UE) 2026/1744 (JO du 24 juillet 2026) reporte le haut risque au **2 décembre 2027** (annexe III) et au **2 août 2028** (annexe I) **[C]**. Un assistant de code n'est pas à l'annexe III **[D]** ; le système de scoring qu'il sert à construire peut l'être (annexe III 5 b et c).
5. **BCE, priorités 2026-2028** **[C, résumé]** : la gestion des changements TIC figure parmi les thèmes examinés.
6. **CRA** **[C]** : signalement au 11 septembre 2026, application générale au 11 décembre 2027 ; il vise les produits mis sur le marché.
7. **MiFID II, RTS 6** **[C]** : pour le seul trading algorithmique, tests en environnement séparé (art. 7) et revue de tout changement matériel par une personne désignée (art. 11).

### 3.2 Ce qu'il ne faut pas écrire

| À ne pas écrire | À écrire |
|---|---|
| « Conforme DORA », « certifié AI Act » | « Produit des traces qui peuvent alimenter les contrôles de l'entité (RTS 2024/1774, art. 16-17) » |
| « L'AI Act impose la supervision humaine du code » | « DORA exige l'indépendance de l'approbation ; la méthode la matérialise » |
| « Validé par le superviseur » | Rien, tant que ce n'est pas vrai |
| « Garantit la conformité du code » | « Prépare les preuves de test et de revue » |

### 3.3 Non vérifié sur source primaire

AI Act art. 9-15 et 53-55 relus en entier ; orientations EBA GL/2021/05 et GL/2020/06 ; guides BCE ; BCBS 239 ; RGPD et transferts ; EAA ; MiCA ; normes ISO. Les textes ont été lus dans leur version d'origine, non consolidée.

---

## 4. Viabilité de l'intention

| Question | Réponse |
|---|---|
| Peut-on porter des intentions plus ambitieuses ? | Oui, si découpage, budget, arrêt, vérification indépendante et preuve sont outillés. Le harness seul ne suffit pas : les sources convergent sur ce point. |
| Le paquet a-t-il le socle ? | En partie : exécution phasée, mini-gate, traçabilité, verdicts à code de sortie. Manquent l'enregistrement humain de la Gate et l'exécuteur de preuves (déjà relevés par INTENT-039). |
| Faut-il forker Kilo Code ? | Non recommandé en premier pas (§ 2.1). Recommandation : une distribution au-dessus d'OpenCode et de Kilo, sans fork, reliée par MCP ; fork d'OpenCode seulement si un besoin le prouve. |
| L'orientation réglementaire est-elle défendable ? | Oui, à condition de parler de preuves et non de conformité (§ 3.2). |

## 5. Conditions du GO

1. L'auteur écrit le CRITÈRE DE DRIFT de INTENT-040.
2. L'auteur tranche : nom de l'outil ; socle (distribution ou fork).
3. Une relecture par un juriste ou un responsable conformité précède toute présentation du pack financier comme une référence.
