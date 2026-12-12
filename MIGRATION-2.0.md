# Passer de `aiad-sdd` 1.x à 2.0

La 2.0 fait d'un outil de recherche un outil que l'on peut poser dans un projet réel. Les changements de rupture ci-dessous vont tous dans le même sens : ce qui est annoncé comme bloquant l'est vraiment, et l'outil ne touche plus à ce qui ne lui appartient pas.

## Avant de commencer

1. Validez ou remisez votre travail en cours : `git status` doit être propre, pour pouvoir relire ce que la mise à jour change.
2. Installez la version dans le projet, plutôt que de la lancer par `npx` sans version :
   ```bash
   npm install --save-dev aiad-sdd@^2
   ```
   C'est maintenant nécessaire : le veto de gouvernance refuse un commit d'agent quand il ne trouve pas la CLI.
3. Regardez ce qui va changer, sans rien écrire :
   ```bash
   npx aiad-sdd update --dry-run
   ```
4. Appliquez, puis vérifiez :
   ```bash
   npx aiad-sdd update
   npx aiad-sdd doctor
   ```

## Ce qui change

### Les garde-fous sont réellement installés

- **Avant** : si votre projet avait déjà un `.claude/settings.json`, `init` n'y installait aucun hook et `update` n'en posait qu'un. Le veto, le Drift Lock et le scan JNSP n'étaient donc pas actifs, sans que rien ne le signale.
- **Maintenant** : `update` fusionne tous les hooks AIAD dans votre `settings.json` et conserve vos propres hooks et permissions. `doctor` échoue en nommant les hooks manquants.
- **À faire** : lancez `update`, puis relisez le diff de `.claude/settings.json`.

### Le veto de gouvernance refuse quand il ne peut pas vérifier

- **Avant** : CLI absente ou en erreur, le commit passait.
- **Maintenant** : sans verdict lisible, le commit d'un agent est refusé, avec la marche à suivre. Un humain peut toujours passer outre hors agent avec `git commit --no-verify`.
- **À faire** : installez `aiad-sdd` en dépendance de développement (étape 2).

### Le chaînage automatique du cycle est désactivé par défaut

- **Avant** : la SPEC partait en Gate, l'exécution en validation, la validation en Drift Check, sans confirmation.
- **Maintenant** : chaque étape est lancée par un humain.
- **À faire** : rien si ce comportement vous convient. Pour retrouver l'ancien, mettez `auto_chain.enabled: true` dans `.aiad/config.yml`, en connaissance de cause.

### L'agent ne peut plus modifier ses propres garde-fous

Le `settings.json` livré refuse à l'agent la modification de `.aiad/hooks/**`, `.aiad/hook-bypass.yml`, `.aiad/hooks-config*.json`, `.aiad/gouvernance/**` et le commit avec `--no-verify`. Modifier `.aiad/config.yml` demande votre confirmation. Ces règles sont ajoutées à vos permissions existantes.

Limite à connaître : une règle de permission n'empêche pas un script lancé depuis le shell d'écrire dans ces fichiers. Le contrôle opposable reste celui que vous rejouez en intégration continue.

### Le pré-contrôle de Gate refuse une SPEC non rédigée

`aiad-sdd gate-precheck` renvoyait PASS sur un fichier vide. Il renvoie maintenant FAIL si la SPEC est vide, contient encore les marqueurs du gabarit, n'a pas d'Intent parent ou n'a aucun critère d'acceptation.

### Le Drift Lock du pre-commit demande une vraie SPEC

Modifier `.aiad/specs/_index.md` ne suffit plus à faire passer un commit de code : il faut qu'un fichier `.aiad/specs/SPEC-*.md` fasse partie du commit.

### Les instantanés de métriques ne sont plus purgés

Ils étaient supprimés au bout de 180 jours à chaque génération du tableau de bord. Ils sont maintenant conservés. Pour purger, fixez `dashboard.retentionJours` dans `.aiad/config.json`.

### Les alias plats sont retirés

`/sdd-spec`, `/aiad-status` et les autres alias plats disparaissent : utilisez `/sdd spec`, `/aiad status`. `update` retire les alias livrés en 1.x ; une commande que vous avez écrite ou modifiée est conservée.

### `uninstall` ne retire que ce que l'outil a installé

- Le texte que vous avez écrit dans `CLAUDE.md`, avant ou après la section SDD Mode, est conservé.
- Une commande du projet nommée `sdd-*.md` ou `aiad-*.md` n'est plus supprimée.
- Les hooks AIAD sont retirés de `settings.json`, vos réglages restent.

Les sections SDD Mode posées par la 2.0 sont délimitées par des balises `<!-- aiad-sdd:section-start -->` et `<!-- aiad-sdd:section-end -->`. Une section posée par une 1.x est retirée si elle est restée identique au gabarit ; sinon elle est laissée en place et signalée.

### Workflows d'intégration continue

Les workflows déjà présents dans votre dépôt ne sont pas modifiés par `update`. Deux points à reprendre à la main :

- remplacez `aiad-sdd@latest` par une version fixée (`aiad-sdd@^2`, ou mieux, votre dépendance de développement) ;
- `aiad-dashboard.yml` publiait le tableau de bord sur GitHub Pages à chaque push sur `main`. Le tableau de bord contient vos Intents et vos SPEC : dans la 2.0, la publication ne se fait que sur demande. Retirez le déclencheur `push` si vous ne voulez pas publier.

### Node.js

Node 22 au minimum (Node 18 et 20 ne sont plus maintenus).

### Guides de gouvernance

Les guides RGAA, RGESN, AI Act et RGPD ont été corrigés après vérification sur les textes officiels (dates d'arrêtés, base légale et montants des sanctions, délais de signalement des incidents graves, seuils CSRD). `update` sauvegarde vos adaptations locales avant d'écraser ; reportez-les dans les guides mis à jour. Le détail figure dans le journal « Évolutions du document » de chaque guide.

## Nouveautés et ce qu'elles changent pour un projet existant

Rien ci-dessous n'est obligatoire : sans `profil`, sans `verify.json` et sans mission, votre cycle SPEC, Gate, exécution reste ce qu'il était. Le détail de chaque capacité est dans la SPEC citée.

### L'ouverture de la Gate s'enregistre (SPEC-040-1)

- **Avant** : « Gate ouverte » était une ligne de statut dans la SPEC, que n'importe quel agent pouvait écrire.
- **Maintenant** : un humain lance `aiad-sdd gate open <SPEC> --by <nom> --sqs <n>`. L'enregistrement (`.aiad/gates/<SPEC>.json`) porte l'empreinte de la SPEC approuvée : modifier la SPEC l'invalide. `gate status <SPEC> [--git]`, `gate close` et `gate list` complètent. `/sdd exec` vérifie `gate status` avant d'écrire du code ; `/sdd gate` s'arrête et demande à l'humain de lancer l'enregistrement.
- **À faire** : versionnez `.aiad/gates/`. Les SPEC déjà `ready` n'ont pas d'enregistrement : rouvrez leur Gate si vous voulez que `/sdd exec` les accepte.

### Des preuves d'exécution (SPEC-040-2)

`aiad-sdd verify <SPEC>` lance les contrôles que vous déclarez dans `.aiad/verify.json` (tests, lint, analyse statique, dépendances, secrets) et conserve la sortie, le code retour et une empreinte dans `.aiad/evidence/`. `evidence pack` et `evidence check` assemblent et vérifient le dossier d'une SPEC. `update` crée un `verify.json` d'exemple (`npm test`, `npm run lint`) s'il manque et n'écrase jamais le vôtre : **adaptez-le** à votre pile. Les commandes qu'il contient s'exécutent par un shell, comme des scripts npm : relisez-les en revue.

### Les missions (SPEC-040-3)

Pour un Intent trop ambitieux pour une SPEC : `aiad-sdd mission new`, puis `approve`, `next`, `start`, `submit`, `checkpoint`, `status`, `log`, `suspend`, `resume`, `abandon`, `list`. Un lot est une SPEC, les lots s'exécutent par vagues, sous un budget et des points humains. L'approbation du contrat et le franchissement d'un point humain sont des décisions humaines. Côté agent : `/sdd mission` et `/sdd verify`. `update` crée `.aiad/missions/_index.md` s'il manque.

### Le profil (`noyau` ou `regule`)

Clé `profil` de `.aiad/config.yml`, commentée dans le gabarit ; absente, elle vaut `noyau`. `regule` impose la séparation des tâches (l'approbateur d'une Gate n'est pas l'auteur de la SPEC, l'approbateur d'une mission n'est pas son auteur) et une signature valide sur le commit de l'enregistrement pour `gate status --git`. C'est un choix d'organisation du travail, pas une conformité à un texte. `update` ne modifie pas votre `config.yml` : ajoutez la clé vous-même. `doctor` indique le profil lu et la présence de `verify.json` (information, jamais bloquant).

### Un serveur MCP local (SPEC-040-4)

`aiad-sdd mcp` (transport stdio) donne à un harness l'état de la démarche. Ses outils n'ouvrent aucune Gate et n'approuvent rien.

### Deux runtimes de plus pour `emit-rules` (SPEC-040-5)

`emit-rules --runtime all` crée désormais, en plus des cibles existantes, `.kilo/`, `.opencode/`, `kilo.jsonc` et `opencode.jsonc` (agents, commandes slash, serveur MCP, permissions). Si vous avez déjà un `kilo.jsonc` ou un `opencode.jsonc`, seules les clés AIAD sont fusionnées ; un fichier avec commentaires ou au format V2 n'est pas touché, un fichier `aiad.<runtime>.exemple.jsonc` est écrit à côté. `emit-rules --check` sans `--runtime` ne contrôle que les cibles déjà présentes : un projet existant n'est pas mis en échec par ces nouveaux fichiers. Pour les éviter : `--runtime claude-code,cursor,…` sans `all`.

### Limites à connaître

- Aucun harness Kilo Code ou OpenCode réel n'a chargé les fichiers générés : les formats ont été relevés dans leur documentation le 2026-12-12, pas essayés en session.
- Les signatures du dossier de preuves sont des HMAC (secret partagé `AIAD_AUDIT_SECRET`), pas des signatures à clé publique : qui détient le secret peut signer.
- La détection d'une session d'agent lit des variables d'environnement (`CLAUDECODE`, `AIAD_AGENT_SESSION`, …). Elle écarte l'erreur honnête, pas la fraude : un processus peut les effacer. Le contrôle opposable est celui rejoué en intégration continue (`gate status --git`), qui lit l'auteur, le message et la signature du commit.
- Une preuve atteste qu'une commande a rendu tel code à tel instant, pas que les tests sont bons.

## Revenir en arrière

```bash
npm install --save-dev aiad-sdd@1.21
npx aiad-sdd update
```

Aucun format d'artefact (`.aiad/intents/`, `.aiad/specs/`, métriques) n'est modifié par la 2.0 : vos Intents et vos SPEC restent lisibles par la 1.21. Les fichiers ajoutés (`.aiad/gates/`, `.aiad/evidence/`, `.aiad/missions/`, `.aiad/verify.json`, `.kilo/`, `.opencode/`, `kilo.jsonc`, `opencode.jsonc`) ne sont pas connus de la 1.21 (relecture non rejouée) ; supprimez-les à la main si vous les voulez partis.

## Ce que la 2.0 ne fait pas encore

Dit sans détour, pour que vous sachiez sur quoi vous pouvez compter :

- L'enregistrement de Gate n'est pas une signature à clé publique : sa valeur opposable dépend du contrôle `gate status --git` rejoué en intégration continue et, en profil `regule`, de la signature des commits.
- `/sdd validate` et `/sdd security` lisent maintenant l'enregistrement de Gate et le dossier de preuves, mais le jugement de conformité aux critères reste une relecture par l'agent ; une preuve `PASS` atteste l'exécution de commandes, pas la qualité des tests.
- Windows n'est pas testé ; le hook pre-commit exige bash.
- Le comportement des agents de rôle n'est pas mesuré par des évaluations rejouables.
- Les guides de gouvernance n'ont pas été relus en entier par un juriste.
