# aiad-sdd

[![coverage](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/everssteeve/sdd-mode/main/.aiad/metrics/coverage/badge.json)](https://github.com/everssteeve/sdd-mode/actions)

**Spec Driven Development pour Claude Code** — Framework de développement spec-anchored avec agents IA.

```bash
npm install --save-dev aiad-sdd
npx aiad-sdd init
```

> **Version 2.0** — les garde-fous annoncés sont réellement installés et bloquants, et l'outil ne touche plus aux fichiers de votre projet. Vous venez d'une 1.x : lisez [MIGRATION-2.0.md](MIGRATION-2.0.md), qui liste aussi ce que la 2.0 ne fait pas encore.

---

## Qu'est-ce que SDD Mode ?

SDD Mode (Spec Driven Development Mode) est le framework de développement d'[AIAD](https://aiad.ovh). Il définit comment les équipes transforment des intentions produit en code de qualité en faisant des SPECs le pivot entre l'humain et l'agent IA.

**3 principes fondateurs :**

1. **Spec as Living Invariant** — La SPEC reste la source de vérité entre intention et code
2. **Drift = Échec de processus** — Code et SPEC toujours synchronisés
3. **Context Engineering Budget** — Le PE gère le budget de contexte de chaque session agent

### SDD = l'« agentic engineering » formalisé (garde-fou GF1)

Le *vibe coding* (Karpathy) **remonte le plancher** : tout le monde peut produire du code avec un LLM. SDD ne s'y oppose pas — il **préserve la barre**. Là où le specs-to-code naïf génère du code déconnecté du réel, SDD ancre l'intention dans deux invariants que les modèles ne garantissent pas seuls :

- **Human Authorship** — la paternité de l'intention ne se délègue pas. L'agent exécute ; l'humain tranche (le GO/NO-GO, le verdict de Gate, la promotion en mémoire).
- **Verifiability** — ce que les LLM automatisent vite (Karpathy) doit rester *vérifiable* : verdicts déterministes (exit codes + JSON), annotations `@spec`, matrice de traçabilité, Drift Lock enforced par hook.

Autrement dit : SDD est l'**agentic engineering** — l'ingénierie qui orchestre des agents sans abandonner ni l'intention ni la preuve. Léger par défaut, lourd seulement quand l'ambiguïté coûte cher (sécurité, paiement, conformité). Voir les garde-fous de conception (§4) : proportionnalité (`aiad-sdd proportionality`), gate interactif `grill-me`, règles à durée de vie limitée (`aiad-sdd sunset`).

## Installation

**Démarre minimal, évolue progressivement** — choisis ton profil selon le besoin.

```bash
# Profil minimal (AIAD-Lean) — 4 commandes, ≤ 1k tokens cold-start
npx aiad-sdd init --minimal

# Profil complet (structure + gouvernance + 27 commandes Claude Code)
npx aiad-sdd init

# Sans les agents de gouvernance
npx aiad-sdd init --sans-gouvernance

# Multi-runtime (v1.12) — Claude Code + Cursor + Codex + Copilot + Gemini
npx aiad-sdd init --runtime all
npx aiad-sdd init --runtime cursor

# Mettre à jour les agents de gouvernance
npx aiad-sdd gouvernance

# Régénérer les fichiers de règles multi-runtime depuis l'AGENT-GUIDE
npx aiad-sdd emit-rules

# Voir l'état du projet
npx aiad-sdd status
```

### Installation comme plugin Claude Code (§3.13)

En plus de la voie npm, SDD Mode est packagé comme **plugin Claude Code** (manifeste `.claude-plugin/plugin.json` + marketplace `.claude-plugin/marketplace.json`) — commandes `/sdd`+`/aiad`, skills auto-déclenchées, agents de gouvernance Tier 1 et hooks enforced :

```
/plugin marketplace add everssteeve/sdd-mode
/plugin install aiad-sdd
```

La distribution npm reste la voie par défaut ; le plugin est **additif**.

### Profil minimal — 3 différenciateurs essentiels

Le profil `--minimal` installe uniquement les 3 fondations qui distinguent AIAD : **Intent Statement**, **SQS** (Spec Quality Score), **Drift Lock**.

```
.aiad/
├── AGENT-GUIDE.md      ← contexte permanent (sans gouvernance Tier 1)
├── intents/_index.md
└── specs/_index.md

.claude/commands/       ← 4 commandes seulement
├── sdd-intent.md       ← Capturer l'intention humaine (POURQUOI)
├── sdd-spec.md         ← Rédiger une SPEC depuis un Intent
├── sdd-gate.md         ← Valider la SPEC (SQS ≥ 4/5)
└── sdd-drift-check.md  ← Vérifier la synchro code/SPEC

CLAUDE.md               ← condensé (constitution AIAD 7 valeurs + cycle minimal)
```

Mesure : ~93 tokens de frontmatter + ~700 tokens de CLAUDE.md = **~793 tokens cold-start** (< 1 000).

### Évoluer à la demande

À tout moment, tu peux ajouter un module au profil minimal :

```bash
npx aiad-sdd init --upgrade gouvernance   # Agents Tier 1 (AI-ACT, RGPD, RGAA, RGESN)
npx aiad-sdd init --upgrade rituals       # standup, retro, demo, intention, sync-strat, …
npx aiad-sdd init --upgrade metrics       # dashboard, DORA, flow + commandes /sdd fact|security|audit|context
npx aiad-sdd init --upgrade all           # Bascule complète vers le profil 27 commandes
```

L'upgrade est **purement additif** — tes fichiers personnalisés (Intent Statements, SPECs, AGENT-GUIDE, CLAUDE.md) sont préservés. Ajoute `--force` pour resynchroniser tout.

## L'agent peut dire « Je ne sais pas »

La plupart des frameworks de dev assisté par IA forcent une réponse :
l'agent invente quand il ne sait pas. AIAD SDD pose le contrat inverse —
**dire `JNSP` (Je Ne Sais Pas) est un signal valide, pas un échec**.

L'agent émet un verdict `JNSP` (ou `UNKNOWN` en sortie EN) quand il
détecte une zone non décidable : intention sans humain identifiable,
critère non testable, gouvernance Tier 1 ambiguë, annotations
`@spec` absentes, fichier de contexte tronqué. Forme dans le code :

```js
// TODO-JNSP: <question précise pour l'humain>
```

Le hook `pre-commit` bloque tout commit contenant un `TODO-JNSP:` non
résolu. Les skills retournent un verdict tri-état (`PASS` / `FAIL` /
`JNSP`) plutôt que binaire — un `UNKNOWN` côté gouvernance = VETO par
défaut (fail-closed). Détail dans `templates/.aiad/AGENT-GUIDE.md`
section INCERTITUDE, propagé automatiquement à `AGENTS.md`,
`.cursor/rules/`, `.codex/AGENT.md` et `GEMINI.md` via `emit-rules`.

**Convention exit codes** : `0` PASS, `1` FAIL/erreur, `2` JNSP.

## Ce qui est installé

### Structure `.aiad/`

```
.aiad/
├── PRD.md                  ← Vision produit (template)
├── ARCHITECTURE.md         ← Standards techniques (template)
├── AGENT-GUIDE.md          ← Contexte permanent agent (template)
├── gouvernance/            ← Agents Tier 1 (droit de veto)
│   ├── _index.md
│   ├── AIAD-AI-ACT.md    ← Conformité EU AI Act
│   ├── AIAD-RGPD.md      ← Privacy by Design, RGPD
│   ├── AIAD-RGAA.md      ← Accessibilité RGAA 4.1 / WCAG 2.1
│   └── AIAD-RGESN.md     ← Écoconception numérique
├── intents/                ← Intent Statements
│   └── _index.md
├── specs/                  ← SPECs techniques
│   └── _index.md
├── facts/                  ← Traces /sdd fact
├── metrics/                ← Persistance des données métriques
│   ├── security/           ← Rapports /sdd security
│   └── audit/              ← Rapports /sdd audit
└── CHANGELOG-ARTEFACTS.md  ← Historique des mises à jour
```

### Commandes Claude Code

> **Nouveau en v1.7** — Les 27 commandes sont regroupées sous **3 routers** (`/sdd`, `/aiad`, `/aiad-help`). Les corps des sous-commandes sont chargés à la demande, pas dans le system prompt à froid (mesure : -94 % de frontmatter chargé alias plats retirés en v2.0). Mesure-le toi-même : `npx aiad-sdd bench`.
>
> **Nouveau en v2.0** — 5 **agents de rôle** (PM, PE, AE, QA, Tech Lead), 21 sous-agents et 16 skills associées. Cf. [Agents de rôle](#agents-de-rôle).
>
> **Nouveau en v1.9** — 7 **skills réutilisables** auto-déclenchées factorisent la logique récurrente : `human-authorship-check`, `regulatory-veto`, `drift-detection`, `sqs-scoring`, `context-budget`, `reasons-canvas`, `ears-validator`. Les commandes SDD sont **plus courtes (-32 % de bytes cumulés)** et composables. Cf. `.claude/skills/`.
>
> **Nouveau en v1.11** — Variante **EARS optionnelle** pour les SPECs critiques (`/sdd spec --ears`). Linter strict R1–R7 (mots interdits, multi-SHALL, déclencheurs WHEN/WHILE/IF/WHERE, …), bonus +1 sur le SQS Testabilité si 0 violation. Cohabitation totale avec le format prose. Cf. `.aiad/specs/spec-ears-template.md`.
>
> **Nouveau en v1.12** — **Multi-runtime** via `/aiad emit-rules`. AIAD devient **source amont** : `.aiad/AGENT-GUIDE.md` + `.aiad/gouvernance/` génèrent `AGENTS.md`, `CLAUDE.md` (header), `.cursor/rules/*.mdc`, `.codex/AGENT.md`, `GEMINI.md`. Une seule modification → tous les runtimes alignés. Workflow CI `aiad-emit-rules-check.yml` bloque toute divergence. Cible explicite via `aiad-sdd init --runtime cursor|codex|copilot|gemini|all`.
>
> **v2.0** — Les anciens alias plats (`/sdd-spec`, `/aiad-status`, …) sont retirés. `npx aiad-sdd update` les supprime des projets installés en v1.x, sans toucher aux commandes écrites par le projet.

**Cycle SDD (13 sous-commandes) — `/sdd <sub>` :**

| Forme courante | Phase | Description |
|----------------|-------|-------------|
| `/sdd init` | Cadrage | Initialiser PRD + ARCHITECTURE + AGENT-GUIDE |
| `/sdd intent` | Intention | Capturer un Intent Statement (POURQUOI) |
| `/sdd spec` | Spécification | Rédiger une SPEC depuis un Intent |
| `/sdd gate` | Validation | Execution Gate + SQS + plan de remédiation |
| `/sdd exec` | Exécution | Lancer l'agent avec contexte optimisé (post-Gate) |
| `/sdd validate` | Validation | Valider le code produit par l'agent |
| `/sdd drift-check` | Intégration | Vérifier synchronisation artefacts/code |
| `/sdd split` | Spécification | Découper une SPEC trop volumineuse |
| `/sdd resume` | Exécution | Reprendre une session agent interrompue |
| `/sdd context` | Amélioration | Auditer le budget de contexte (estimation vs. réel) |
| `/sdd fact` | Correction | Capturer et qualifier un écart livré/désiré |
| `/sdd security` | Audit | Audit sécurité (OWASP, secrets, permissions agents) |
| `/sdd audit` | Audit | Audit qualité (conformité SPEC, dette technique) |

**Framework AIAD — Synchronisations & Rituels (11 sous-commandes) — `/aiad <sub>` :**

| Forme courante | Phase | Description |
|----------------|-------|-------------|
| `/aiad init` | Adoption | Bootstrapper AIAD sur un projet existant |
| `/aiad onboard` | Adoption | Générer un briefing d'onboarding nouveau membre |
| `/aiad gouvernance` | Gouvernance | Vérifier la conformité Tier 1 (AI-ACT, RGPD, RGAA, RGESN) |
| `/aiad health` | Monitoring | Diagnostiquer la santé des artefacts |
| `/aiad status` | Monitoring | État du projet SDD |
| `/aiad retro` | Amélioration | Rétrospective + retours sur le framework |
| `/aiad intention` | Alignement | Atelier d'Intention (rituel mensuel, espace humain pur) |
| `/aiad sync-strat` | Alignement | Synchronisation alignement stratégique (mensuelle, 1h30) |
| `/aiad demo` | Feedback | Demo & Feedback (hebdomadaire, 45 min) |
| `/aiad tech-review` | Technique | Tech Review (synchronisation technique hebdomadaire) |
| `/aiad standup` | Monitoring | Standup quotidien AIAD (état, blockers, intentions du jour) |

**Métriques & Dashboards AIAD (3 sous-commandes) — `/aiad <sub>` :**

| Forme courante | Phase | Description |
|----------------|-------|-------------|
| `/aiad dashboard` | Métriques | Dashboard de santé globale du projet AIAD |
| `/aiad dora` | Métriques | DORA Metrics (Deployment Frequency, Lead Time, CFR, MTTR) |
| `/aiad flow` | Métriques | Flow Metrics (Cycle Time, Lead Time, Throughput, WIP, Flow Efficiency) |

**Multi-runtime (v1.12) — `/aiad <sub>` :**

| Forme courante | Phase | Description |
|----------------|-------|-------------|
| `/aiad emit-rules` | Adoption | Régénère `AGENTS.md`, `CLAUDE.md` (header), `.cursor/rules/`, `.codex/`, `GEMINI.md` depuis `.aiad/AGENT-GUIDE.md` |

**Aide :** `/aiad-help` — vue d'ensemble, parcours type, recherche d'une commande par mot-clé.

### Multi-runtime (v1.12)

AIAD se positionne en **source amont** : une seule modification dans `.aiad/AGENT-GUIDE.md` ou `.aiad/gouvernance/` propage automatiquement vers tous les runtimes IA.

```bash
# Régénération complète (Claude Code + Cursor + Codex + Copilot + Gemini)
npx aiad-sdd emit-rules

# Cible un runtime unique
npx aiad-sdd emit-rules --runtime cursor
npx aiad-sdd emit-rules --runtime cursor,codex

# Mode CI — exit 1 si divergence
npx aiad-sdd emit-rules --check

# Bootstrap projet avec runtime explicite
npx aiad-sdd init --runtime all
npx aiad-sdd init --runtime cursor
```

**Fichiers émis :**

| Fichier | Runtime | Mécanisme |
|---------|---------|-----------|
| `AGENTS.md` | Standard inter-outils + Copilot | Source canonique |
| `CLAUDE.md` (header) | Claude Code | Header de cohérence injecté entre sentinels |
| `.cursor/rules/aiad.mdc` | Cursor — règle principale | `alwaysApply: true` |
| `.cursor/rules/aiad-{rgpd,rgaa,ai-act,rgesn}.mdc` | Cursor — Tier 1 | Scopés via globs, `alwaysApply: false` |
| `.codex/AGENT.md` | OpenAI Codex | Optionnel |
| `GEMINI.md` | Google Gemini | Optionnel |
| `.kilo/`, `kilo.jsonc` | Kilo Code (2.0) | Agents, commandes, serveur MCP, permissions ; non essayé dans un harness réel |
| `.opencode/`, `opencode.jsonc` | OpenCode (2.0) | Idem |

Chaque fichier émis porte un `source-hash` SHA-256 dans son frontmatter et le header `<!-- DO NOT EDIT — regenerate via /aiad-emit-rules -->`. Le workflow `aiad-emit-rules-check.yml` (déployé via `init --upgrade all`) bloque toute PR qui modifie l'AGENT-GUIDE sans régénérer les cibles, OU qui modifie manuellement un fichier dérivé.

### CLAUDE.md

Un `CLAUDE.md` est créé (ou enrichi) avec le contexte SDD Mode complet : cycle de développement, hiérarchie documentaire, règles absolues, gouvernance.

## Nouveautés 2.0

La 2.0 rend plus difficile de déclarer « fait » sans preuve, et garde les décisions chez l'humain. Détail, migration et limites : [MIGRATION-2.0.md](MIGRATION-2.0.md).

| Pour | Commande | Côté agent |
|------|----------|------------|
| Ouvrir une Gate, enregistrée par un humain | `npx aiad-sdd gate open <SPEC> --by <nom> --sqs <n>`, puis `gate status <SPEC>` | `/sdd gate` s'arrête et demande ; `/sdd exec` lit `gate status` |
| Prouver qu'une SPEC tient | `npx aiad-sdd verify <SPEC>`, `evidence pack`, `evidence check` | `/sdd verify` |
| Conduire un Intent ambitieux par lots | `npx aiad-sdd mission new`, `approve`, `next`, `checkpoint`, `status` | `/sdd mission` |
| Donner l'état de la démarche à un harness | `npx aiad-sdd mcp` | outils en lecture, aucune décision |
| Kilo Code et OpenCode | `npx aiad-sdd emit-rules --runtime kilo,opencode` | agents et commandes générés (essayés sur OpenCode 1.19.6 et 2.5.1 ; Kilo Code non essayé) |

Les contrôles de preuve se déclarent dans `.aiad/verify.json` ; la clé `profil: regule` de `.aiad/config.yml` impose la séparation auteur/approbateur. Une Gate, l'approbation d'une mission et un point humain sont des décisions humaines : l'agent prépare, puis s'arrête.

## Cycle de développement

```
┌──────────────┐     ┌────────────┐     ┌──────────────┐
│ /sdd intent  │────▶│ /sdd spec  │────▶│  /sdd gate   │
│  Intention   │     │   SPEC     │     │  SQS ≥ 4/5   │
└──────────────┘     └─────┬──────┘     └──────┬───────┘
                           │                    │
                     /sdd split            /sdd exec
                    (si atomicité         (contexte
                     insuffisante)         optimisé)
                                              │
     ┌────────────────────────────────────────┘
     ▼
┌──────────────┐     ┌──────────────┐     ┌──────────────────┐
│  /sdd exec   │────▶│ /sdd validate│────▶│ /sdd drift-check │
│  Agent IA    │     │  Validation  │     │   Drift Lock     │
└──────┬───────┘     └──────────────┘     └──────────────────┘
       │
  /sdd resume                              /sdd context
 (si session                              (audit post-
  interrompue)                             session)
```

## Démarrage rapide

```bash
# 1. Initialiser SDD Mode
npx aiad-sdd init

# 2. Dans Claude Code, lancer le cadrage (nouveau projet)
/sdd init
# OU bootstrapper sur un projet existant
/aiad init

# 3. Capturer la première intention
/sdd intent

# 4. Rédiger la première SPEC
/sdd spec
# Si la SPEC est trop grosse → /sdd split

# 5. Valider la SPEC (Execution Gate)
/sdd gate

# 6. Lancer l'agent avec contexte optimisé
/sdd exec
# Si la session est interrompue → /sdd resume

# 7. Valider et verrouiller
/sdd validate
/sdd drift-check

# 8. Auditer le budget de contexte (optionnel, recommandé)
/sdd context
```

## Publication & CI (v1.14+)

Au-delà du cycle SDD, AIAD propose une **chaîne complète de publication** du dashboard projet :

```bash
# Génère le dashboard HTML — vue d'ensemble + un onglet par responsabilité (PM, PE, AE, QA, Tech Lead)
# + badges SVG + sitemap + manifest PWA + 404.html
npx aiad-sdd dashboard

# Brief one-pager pour standup / Slack-bot
npx aiad-sdd brief                  # texte humain
npx aiad-sdd brief --json           # JSON (Slack-bot, CI)
npx aiad-sdd brief --markdown       # Markdown pasteable Slack/Notion/PR
npx aiad-sdd brief --strict=70      # CI gate (exit 1 si santé < 70)

# Standup async pour le canal Slack/Teams (5 URLs Kanban par rôle)
npx aiad-sdd standup --all --markdown --public-url=https://owner.github.io/repo

# Badges SVG style shields.io pour README
npx aiad-sdd badge --all            # trio santé + maturité + violations Tier 1
npx aiad-sdd badge --shields-endpoint  # JSON pour gist + shields.io (live badge sans re-commit)

# Validation CI rapide sans écriture
npx aiad-sdd dashboard --check      # exit 1 si erreur, ~5s
npx aiad-sdd metrics                # métriques AIAD : ce qui remonte, ce qui ne remonte pas, rituels en retard
npx aiad-sdd metrics check          # exit 1 tant qu'une métrique du framework ne remonte pas
npx aiad-sdd metrics record retro satisfaction_equipe=8   # enregistrement contrôlé d'une métrique déclarée

# Templates CI/CD pour 6 forges
npx aiad-sdd ci-template --list                    # github|gitlab|jenkins|drone|bitbucket|azure
npx aiad-sdd ci-template github                    # workflow .github/workflows/aiad.yml

# Publication publique (GitHub Pages, etc.)
npx aiad-sdd dashboard --public-url=https://owner.github.io/repo
# → og:url, og:image, sitemap.xml, manifest.webmanifest absolus
# → preview Slack/Teams avec thumbnail badge SVG

# Liens vers les fichiers sources (ADRs, SPECs, learnings...) → blob/main GitHub
npx aiad-sdd dashboard --source-base=https://github.com/owner/repo/blob/main
npx aiad-sdd dashboard --source-base=auto    # auto-détecte git remote (github/gitlab/bitbucket)
AIAD_SOURCE_BASE=https://...  npx aiad-sdd dashboard   # env (CI/CD)
# → colonnes "Ligne L24" hyperliées vers `ARCHITECTURE.md#L24` (anchor exacte)
# → ADRs, edge-cases QA, learnings, tech-debt JNSP, violations Tier 1 cliquables
```

Le workflow GitHub Actions installé inclut **5 jobs PR matrix** (trace, emit-rules, docs, update, dashboard --check) + **gate `brief --strict=70`** + **deploy Pages auto** + **commit-back des badges** + auto-configuration `AIAD_PUBLIC_URL` (pages_url) et `AIAD_SOURCE_BASE` (blob/sha immuable).

Toutes les commandes `--json` exposent un bloc `_meta: { schema, version, generated }` pour discrimination consumer (**13 schémas distincts** : `aiad-sdd-{dashboard, dashboard-check, brief, doctor, status, workspace, trace, sovereignty, dora, hook-stats, standup, adrs, ci-template}`).

**Documentation OpenAPI 3.1** : **22 routes** + **13 composants réutilisables** (TraceabilityMatrix, AuditEvent, PublicationContext, SovereigntyScore, HookStats, LeadershipMetrics, etc.) documentés dans `lib/cli-schema.js`. Codegen TypeScript supporté via `openapi-typescript` sur le doc construit par `construireOpenApi()`. Contrats `publicationContext` + `--source-base` chain garantis typés côté consumer (Slack-bot, Notion sync, audit scripts).

Le pattern Unix `--quiet` *quiet on success, loud on failure* est appliqué à 4 commandes CI : `brief --quiet --strict=N`, `doctor --quiet --strict-sante=N`, `workspace --quiet`, `dashboard --serve --quiet`.

## Agents de rôle

Chacune des 5 responsabilités AIAD dispose d'un **agent de rôle** : l'assistant personnel de la personne qui la porte. Chaque agent de rôle gère ses propres sous-agents spécialisés — la revue de code, par exemple, est lancée par l'assistant du Product Engineer.

| Agent de rôle | Assistant du… | Sous-agents qu'il gère |
|---------------|---------------|------------------------|
| `aiad-pm` | Product Manager | `pm-discovery-analyst`, `pm-backlog-curator`, `pm-outcome-analyst` |
| `aiad-pe` | Product Engineer | `pe-spec-writer`, `pe-implementer`, `pe-code-reviewer`, `pe-drift-sentinel`, `pe-doc-writer` |
| `aiad-ae` | Agents Engineer | `ae-agent-configurator`, `ae-context-auditor`, `ae-agent-evaluator`, `ae-permissions-auditor` |
| `aiad-qa` | QA Engineer | `qa-test-strategist`, `qa-test-author`, `qa-functional-validator`, `qa-exploratory-tester` |
| `aiad-tech-lead` | Tech Lead | `tl-architecture-reviewer`, `tl-security-auditor`, `tl-performance-analyst`, `tl-debt-analyst`, `tl-release-engineer` |

```bash
claude --agent aiad-pe          # ouvrir une session avec son assistant
npx aiad-sdd agents use pe      # en faire l'assistant par défaut de ses sessions (réglage personnel)
npx aiad-sdd agents list        # voir l'équipe, ses skills, ses commandes
npx aiad-sdd agents validate    # vérifier que l'équipe installée est conforme au registre
```

- **L'humain décide.** Chaque agent de rôle liste les décisions qu'il ne prend jamais : rédiger l'intention, prioriser, ouvrir la Gate, signer la validation, trancher une architecture, publier.
- **Un seul gestionnaire par sous-agent.** Lancé par `claude --agent`, un agent de rôle ne peut déléguer qu'à ses sous-agents et aux agents de gouvernance — la limite est appliquée par Claude Code, pas laissée à la discipline du modèle. Les sous-agents ne délèguent pas.
- **Entre rôles, un relais.** Un sujet qui relève d'une autre responsabilité passe par une note dans `.aiad/handoffs/` (skill `role-handoff`), présentée à l'humain concerné.
- **16 skills** accompagnent ces agents (revue de code, rédaction de SPEC, stratégie de test, audit sécurité, préparation de release…).

- **Après une mise à jour.** `aiad-sdd update` réécrit les agents livrés par le package, donc aussi la liste `Agent(...)` des agents de rôle : un sous-agent ajouté par le projet reste en place mais n'y figure plus. Il faut l'y réinscrire après chaque `update` ; `aiad-sdd agents validate` échoue tant que ce n'est pas fait et nomme le sous-agent concerné. Les adaptations locales d'un agent livré sont, elles, perdues à la mise à jour.

Catalogue complet : [`docs/agents-de-role.md`](docs/agents-de-role.md). Limites connues : agents livrés pour Claude Code uniquement ; leur utilité n'a pas encore été mesurée sur des projets réels.

## Agents de gouvernance

Les 4 agents Tier 1 ont un **droit de veto** sur toute implémentation non conforme :

| Agent | Périmètre | Référentiel |
|-------|-----------|-------------|
| **AIAD-AI-ACT** | Composants IA | Règlement (UE) 2024/1689 |
| **AIAD-RGPD** | Données personnelles | RGPD + ePrivacy |
| **AIAD-RGAA** | Interfaces utilisateur | RGAA 4.1 / WCAG 2.1 |
| **AIAD-RGESN** | Écoconception | RGESN v2 |

## Compatibilité

SDD Mode est conçu pour Claude Code mais les artefacts sont compatibles avec :
- **Cursor** — `.aiad/AGENT-GUIDE.md` ↔ Memory Bank (`.cursor/rules`)
- **AWS Kiro** — `.aiad/` ↔ `.kiro/` (steering files)
- **GitHub Spec Kit** — `.aiad/specs/` ↔ Spec files

## Framework AIAD

AIAD (Artificial Intelligence Agent Development) est un framework open source pour le développement logiciel à l'ère des agents IA.

- **Site** : [aiad.ovh](https://aiad.ovh)
- **Constitution** : 7 valeurs fondatrices, gouvernance gardien/communauté
- **5 responsabilités** : PM, Product Engineer, Agents Engineer, QA Engineer, Tech Lead
- **27 commandes** (13 SDD + 11 rituels + 3 métriques), regroupées sous **3 routers** depuis la v1.7

## Licence

MIT — Steeve Evers — [aiad.ovh](https://aiad.ovh)
