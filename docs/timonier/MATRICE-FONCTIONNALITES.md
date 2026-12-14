# Timonier : matrice des fonctionnalités

**Date** : 2026-12-12
**Statut** : proposition soumise à l'auteur. Seule la marche 0 existe : écrite, testée et branchée dans la ligne de commande, mais ni publiée ni essayée dans un harness réel (PRD § 6).
**Intent parent** : INTENT-040

## Comment lire ce tableau

- **Fonctionnalité** : liste de référence de RESEARCH-042 § 2.3, complétée par le § 2.1 pour le cloud.
- **Qui la propose** : seulement ce que l'étude attribue. Le § 2.3 dresse la liste du marché sans dire quel produit fait quoi ; dans ce cas la colonne indique « marché (§ 2.3), non attribué ». Rien n'a été ajouté.
- **Dans Timonier** :
  - *socle* : attendue du harness (OpenCode, Kilo ou Claude Code). Sauf mention, c'est une **hypothèse** à vérifier lors des essais : l'étude n'établit pour OpenCode que le cœur serveur, le SDK, les plugins et la TUI (§ 2.1).
  - *AIAD-SDD, livré* : présent dans le paquet `aiad-sdd`.
  - *marche 0, écrit* : écrit, testé et branché dans la ligne de commande le 2026-12-12, publié avec aiad-sdd 2.0.0. Essayé dans OpenCode 1.19.6 le 2026-12-14, pas dans Kilo Code.
  - *marche 1* ou *marche 2* : prototype local non publié pour une partie (garde de Gate, tableau de bord, registre d'équipe, journal commun, constats de séparation des tâches, exécutions hors poste sans bac à sable) ; le reste est proposé, non développé. Le SSO et les politiques d'organisation ne sont pas développés.
  - *hors périmètre* : avec la raison.

## 1. Fonctionnalités de référence du marché

### Orchestration

| Fonctionnalité | Qui la propose (d'après l'étude) | Dans Timonier |
|---|---|---|
| Agents personnalisés | Marché (§ 2.3), non attribué | Socle pour le mécanisme. AIAD-SDD, livré pour Claude Code (cinq agents de rôle). Marche 0, écrit pour Kilo et OpenCode (`aiad-pe`) |
| Sous-agents parallèles | Marché (§ 2.3), non attribué ; planificateurs et exécutants décrits par Cursor (§ 1.1) | Socle. AIAD-SDD, livré pour Claude Code (21 sous-agents). Marche 0, écrit : `aiad-relecteur`, `aiad-verificateur` |
| Workflows scriptés | Marché (§ 2.3), non attribué ; graphe de tâches par vagues chez Kiro (§ 1.2) | Marche 0, écrit : contrat de mission (graphe, vagues, arrêts) |
| Worktrees | OpenSpec : worktrees par agent (§ 1.2) | Socle (hypothèse). Marche 1 : un worktree par lot, créé par l'application |
| Tableau de bord multi-agents | Marché (§ 2.3) ; gestionnaire d'agents chez Kilo (§ 2.2) | Marche 1 : vue mission |
| Juge de fin de cycle | Cursor (§ 1.1) ; évaluateur séparé chez Anthropic (§ 1.1) | Marche 0, écrit pour les règles d'arrêt. Marche 1 pour le juge de fin de vague |

### Contexte et mémoire

| Fonctionnalité | Qui la propose (d'après l'étude) | Dans Timonier |
|---|---|---|
| AGENTS.md | Standard réuni sous l'Agentic AI Foundation (§ 1.4) | AIAD-SDD, livré (`emit-rules`) |
| Règles par chemin | Marché (§ 2.3), non attribué | Socle. AIAD-SDD, livré pour certains harness (règles générées) |
| Skills | Agent Skills, sous l'Agentic AI Foundation (§ 1.4) | AIAD-SDD, livré |
| Mémoire | Marché (§ 2.3), non attribué | Socle. Les décisions durables vont dans le dépôt, pas dans une mémoire d'outil |
| Indexation du code | Marché (§ 2.3), non attribué | Socle. Hors périmètre de Timonier : aucun apport propre |
| Condensation du contexte | Marché (§ 2.3), non attribué | Socle |
| Specs | spec-kit, Kiro, OpenSpec, BMAD, SPDD (§ 1.2) | AIAD-SDD, livré : Intent, Research, SPEC, pré-contrôle de Gate, traçabilité |

### Sécurité et permissions

| Fonctionnalité | Qui la propose (d'après l'étude) | Dans Timonier |
|---|---|---|
| Permissions par motifs | Marché (§ 2.3), non attribué | Socle. AIAD-SDD, livré pour Claude Code (règles de refus sur les garde-fous). Marche 0, écrit pour Kilo et OpenCode. Dissuasion, pas contrôle opposable |
| Hooks bloquants | Marché (§ 2.3), non attribué | AIAD-SDD, livré pour Claude Code et le pre-commit. Ailleurs : socle (hypothèse) |
| Bac à sable | Marché (§ 2.3), non attribué | Socle en marche 0. Marche 1 : activé par défaut |
| Réglages gérés par l'organisation | Marché (§ 2.3), non attribué | Marche 2 : politiques d'organisation |

### Vérification

| Fonctionnalité | Qui la propose (d'après l'étude) | Dans Timonier |
|---|---|---|
| Revue de PR par agent | Marché (§ 2.3) ; revues dans le cloud Kilo, hors dépôt (§ 2.1) | AIAD-SDD, livré : sous-agent de revue adossé à la SPEC. Aide à la relecture, pas preuve |
| Auto-relecture | Marché (§ 2.3), non attribué | Écartée comme preuve : le relecteur n'est pas l'auteur du code (ARCHITECTURE § 4) |
| Artefacts vérifiables | Marché (§ 2.3), non attribué | Marche 0, écrit : `verify` et dossier de preuves par changement |
| Evals | Marché (§ 2.3), non attribué | Non livré : le comportement des agents de rôle n'est pas mesuré par des évaluations rejouables (`MIGRATION-2.0.md`). Aucune marche ne le promet à ce stade |

### Collaboration et cloud

| Fonctionnalité | Qui la propose (d'après l'étude) | Dans Timonier |
|---|---|---|
| Agents cloud | Marché (§ 2.3) ; cloud Kilo, hors dépôt (§ 2.1) | Marche 2 : agents en arrière-plan sur une infrastructure choisie par l'entité. Aucun cloud d'éditeur |
| Déclencheurs | Marché (§ 2.3), non attribué | Marche 2. En attendant : l'intégration continue de l'équipe |
| Passerelle de modèles (gateway) | Cloud Kilo, hors dépôt (§ 2.1) | Hors périmètre : Timonier n'opère aucune passerelle. Marche 1 : routage par politique vers les fournisseurs de l'entité |
| Place de marché | Cloud Kilo, hors dépôt (§ 2.1) | Hors périmètre : charge et responsabilité trop lourdes pour un mainteneur seul |
| Extension d'éditeur (VS Code, JetBrains) | Kilo (§ 2.2) | Socle. Hors périmètre de la marche 1, qui part du cœur serveur d'OpenCode |

### Observabilité et coûts

| Fonctionnalité | Qui la propose (d'après l'étude) | Dans Timonier |
|---|---|---|
| Export OpenTelemetry | Marché (§ 2.3) ; conventions GenAI au stade « Development » (§ 1.4) | Marche 1, optionnel, vers le collecteur de l'entité |
| Budgets | Marché (§ 2.3), non attribué ; l'étude note qu'ils sont mesurés après coup plutôt que tenus comme contrat (§ 1.3, déduction) | Marche 0, écrit : budget du contrat de mission, sur consommation déclarée. Marche 1 : consommation relevée par l'application |

### Extensibilité

| Fonctionnalité | Qui la propose (d'après l'étude) | Dans Timonier |
|---|---|---|
| MCP | Standard sous l'Agentic AI Foundation, révision 2026-07-28 (§ 1.4) | Socle comme client. Marche 0, écrit : serveur `aiad-sdd mcp` |
| Plugins | OpenCode (§ 2.1) | Socle (établi par l'étude pour OpenCode). Marche 1 : tout ce qui peut vivre en plugin y vit |
| ACP | Marché (§ 2.3), non attribué | Socle (hypothèse). Aucun apport propre |
| SDK et cœur serveur | OpenCode (§ 2.1) | Socle (établi par l'étude). Base de la marche 1 |

### Gouvernance d'entreprise

| Fonctionnalité | Qui la propose (d'après l'étude) | Dans Timonier |
|---|---|---|
| SSO | Marché (§ 2.3), non attribué | Marche 2 |
| RBAC | Marché (§ 2.3), non attribué | AIAD-SDD, livré sous une forme légère (propriétaire et relecteurs d'un artefact, par identité git). Marche 2 pour des rôles liés à une identité d'organisation |
| Journal d'audit | Marché (§ 2.3) ; sans schéma ni garantie d'intégrité dans ce qui a été lu (§ 2.4) | AIAD-SDD, livré pour les changements d'artefacts (ajout seul, chaîné, HMAC). Marche 1 pour les actions d'agent |

Total : 32 lignes. Aucune ne dit « conforme » : la matrice décrit des fonctions, pas un niveau de conformité.

## 2. Ce que Timonier ajoute et que l'étude n'a trouvé nulle part réuni

Référence : RESEARCH-042 § 2.4 (seconde main et déduction) et § 1.3 (déduction). « Nulle part réuni » vaut pour les outils que l'étude a lus le 2026-12-12, pas pour tout le marché.

| Apport | Ce que c'est | État réel au 2026-12-12 | Limite à dire |
|---|---|---|---|
| Approbation humaine nominative liée à l'empreinte de la SPEC | Enregistrement `.aiad/gates/<SPEC>.json` : qui ouvre, quand, sur quelle version de la SPEC ; invalidé si elle change | Écrit : bibliothèque, commande et tests dans le worktree (`lib/gate-record.js`), SPEC-040-1 en `draft`. Publié avec aiad-sdd 2.0.0 | L'identité est un nom git et une signature de commit. Le contrôle opposable est celui rejoué en CI, sur branche protégée |
| Séparation des tâches opposable | En profil `regule`, l'approbateur n'est pas l'auteur de la SPEC ; le relecteur n'est pas l'auteur du code | Règle auteur / approbateur écrite et testée dans la même bibliothèque. Application dans un outil : marche 1, prototype local non publié | Deux agents distincts ne font pas une indépendance au sens d'un contrôle interne |
| Contrat de mission avec budget et arrêts | Graphe de lots par vagues, budget, critères d'arrêt, points humains, empreinte du contrat | Écrit et testé : `lib/mission-graphe.js`, `lib/mission.js`, SPEC-040-3 en `draft`. Publié avec aiad-sdd 2.0.0 | La consommation est déclarée, pas mesurée |
| Dossier de preuves par changement | Intent, SPEC, Gate, preuve d'exécution, une empreinte par pièce ; `verify` conserve sorties et codes retour | Écrit et testé : `lib/verify.js`, `lib/evidence.js`, SPEC-040-2 en `draft`. Publié avec aiad-sdd 2.0.0 | Signature HMAC : ni clé publique, ni attestation SLSA ou in-toto. Une preuve dit qu'une commande a rendu tel code, pas que les tests sont bons |
| Table exigence réglementaire vers preuve | Pour chaque exigence retenue du RTS (UE) 2024/1774, art. 16 et 17, la pièce du dossier qui peut alimenter le contrôle de l'entité | Proposé. Aucune table trouvée dans le worktree à l'heure du relevé ; seuls des commentaires de modules citent les articles | À faire relire par un juriste ou un responsable conformité avant toute présentation comme référence (RESEARCH-042 § 5). Elle prépare des preuves ; elle n'atteste rien |
| Attestation de provenance du code d'agent | Citée par l'étude parmi les manques (§ 2.4) | Non proposé dans ces trois marches : aucun standard adopté (§ 1.3) | Le paquet signe sa propre publication ; ce n'est pas une provenance du code produit par un agent |
