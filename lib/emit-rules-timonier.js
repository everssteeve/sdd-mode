/**
 * @intent INTENT-040
 * @spec SPEC-040-5-runtimes-kilo-opencode
 * @verified-by test/emit-rules-timonier.test.js
 */
// AIAD SDD Mode — emit-rules : runtimes `kilo` (Kilo Code) et `opencode` (OpenCode)
//
// Cap stratégique : première marche de « Timonier », la distribution SANS fork
// qui pose, dans le harness de l'équipe, les agents, commandes et permissions de
// la méthode, reliés au serveur MCP `npx aiad-sdd mcp` (transport stdio). On ne
// patche aucun outil : on écrit des fichiers que le harness lit nativement.
//
// Produit, pour chaque runtime (pur : `fichiersKilo(source)` / `fichiersOpencode(source)`) :
//   - agents  : `aiad-pe` (primaire), `aiad-relecteur` et `aiad-verificateur` (sous-agents)
//   - commandes slash : intent, spec, gate, mission, verify
//   - configuration du projet : serveur MCP + permissions (refus / confirmation)
//   - règles : le condensé de la méthode reste dans `AGENTS.md`, que les deux
//     harness lisent nativement et qu'emit-rules émet déjà (pas de doublon).
//
// FORMATS VÉRIFIÉS le 2026-12-12 (Context7 : /websites/kilo_ai, /websites/opencode_ai,
// /anomalyco/opencode ; pages kilo.ai/docs/customize/{custom-modes,custom-subagents,
// workflows,agent-permissions,custom-rules,agents-md}, kilo.ai/docs/automate/mcp,
// kilo.ai/docs/getting-started/settings, opencode.ai/docs/{agents,commands,
// permissions,mcp-servers,instructions,migrate-v1}) :
//   Kilo     : agents `.kilo/agents/<nom>.md` (frontmatter description, mode, permission) ;
//              commandes `.kilo/commands/*.md` (description, agent, model, variant, subtask) ;
//              config `kilo.jsonc` ou `.kilo/kilo.jsonc` (le second prime) ; serveur MCP sous
//              `mcp.<nom>` = { type: "local", command: [...], enabled } ; permissions
//              `permission.<outil>` = action ou { motif: allow|ask|deny }, évaluées dans
//              l'ordre, LA DERNIÈRE RÈGLE QUI CORRESPOND GAGNE ; `.kilocodemodes` et
//              `.kilocode/workflows/` = formats hérités migrés automatiquement (non utilisés ici).
//   OpenCode : `.opencode/agents/` et `.opencode/commands/` (ancien `agent/`, `command/` encore lus) ;
//              config `opencode.json(c)` à la racine ou dans `.opencode/`.
// ÉCARTS AU RELEVÉ DU 2026-12-12 (la doc prévaut) :
//   - La doc OpenCode décrit désormais un format « V2 » (`permissions` = tableau
//     {action, resource, effect}, `mcp.servers`, `agents`, commande `subagent`), le
//     format « V1 » restant lu (« existing supported V1 configuration is intended to keep
//     working »). On émet le V1, commun à OpenCode V1/V2 et à Kilo (fork de V1). Une
//     configuration existante déjà en V2 n'est pas fusionnée (voir ci-dessous).
//   - Kilo ne lit plus `.opencode/` : les deux runtimes sont donc indépendants. En
//     revanche Kilo lit aussi `opencode.json(c)` en héritage : les deux jeux de clés
//     AIAD identiques fusionnent sans conflit.
// INCERTAIN (non essayé dans une vraie session) : sémantique exacte du motif `**` dans
//   `edit`, nom exact des outils MCP vu des permissions (préfixe du serveur), valeur par
//   défaut d'une action sans règle selon la version. Les permissions d'un harness ne sont
//   PAS un contrôle opposable : un script lancé depuis le shell les contourne.
//
// Configuration : si un fichier existe, seules les clés AIAD sont fusionnées (JSON pur,
// idempotent, clés AIAD replacées en fin d'objet pour la règle « dernière correspondance »).
// JSONC avec commentaires, ou format V2 : on n'y touche pas, on écrit à côté
// `aiad.<runtime>.exemple.jsonc` et on le signale (champ `note`).
//
// Limites : aucun fichier hors des chemins listés ; ne supprime rien (un
// `aiad.<runtime>.exemple.jsonc` devenu inutile reste en place).
//
// Documentation : https://aiad.ovh

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { C, logSkip } from './term.js';

export const SERVEUR_MCP = 'aiad-sdd';
export const COMMANDE_MCP = ['npx', 'aiad-sdd', 'mcp'];

const MODELES = {
  kilo: {
    nom: 'Kilo Code',
    agents: '.kilo/agents',
    commandes: '.kilo/commands',
    configs: ['.kilo/kilo.jsonc', '.kilo/kilo.json', 'kilo.jsonc', 'kilo.json'],
    configParDefaut: 'kilo.jsonc',
    schema: null,
  },
  opencode: {
    nom: 'OpenCode',
    agents: '.opencode/agents',
    commandes: '.opencode/commands',
    configs: ['opencode.json', 'opencode.jsonc', '.opencode/opencode.json', '.opencode/opencode.jsonc'],
    configParDefaut: 'opencode.jsonc',
    schema: 'https://opencode.ai/config.json',
  },
};

// ─── Permissions ────────────────────────────────────────────────────────────

export const EDITION_REFUSEE = ['.aiad/gates/**', '.aiad/hooks/**', '.aiad/gouvernance/**', '.aiad/hook-bypass.yml'];
export const SHELL_REFUSE = [
  'git commit*--no-verify*',
  '*aiad-sdd gate open*',
  '*aiad-sdd mission approve*',
  '*aiad-sdd mission checkpoint*',
];
export const SHELL_CONFIRMATION = ['git push*'];

function permissionsProjet() {
  return {
    edit: Object.fromEntries(EDITION_REFUSEE.map((m) => [m, 'deny'])),
    bash: {
      ...Object.fromEntries(SHELL_REFUSE.map((m) => [m, 'deny'])),
      ...Object.fromEntries(SHELL_CONFIRMATION.map((m) => [m, 'ask'])),
    },
  };
}

function fragmentConfig(modele) {
  return {
    mcp: { [SERVEUR_MCP]: { type: 'local', command: [...COMMANDE_MCP], enabled: true } },
    permission: permissionsProjet(),
    ...(modele.schema ? { $schema: modele.schema } : {}),
  };
}

// ─── Fusion de configuration (pure) ─────────────────────────────────────────

const ENTETE_JSONC = [
  '// DO NOT EDIT — regenerate via /aiad-emit-rules',
  '// généré par aiad-emit-rules — ne pas éditer : seules les clés AIAD (mcp.aiad-sdd,',
  '// permission.edit, permission.bash) sont gérées ; les autres clés sont conservées.',
  '',
].join('\n');

function estObjet(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Replace `cle` en fin d'objet (la dernière règle qui correspond gagne). */
function poserEnFin(objet, cle, valeur) {
  delete objet[cle];
  objet[cle] = valeur;
}

/**
 * Fusionne les clés AIAD dans une configuration. Retourne `null` si la
 * configuration n'est pas fusionnable sans la réécrire (V2, types inattendus).
 */
export function fusionnerConfig(existante, modele) {
  const gere = fragmentConfig(modele);
  const sortie = existante === null ? {} : structuredClone(existante);
  if (!estObjet(sortie)) return null;
  if (Array.isArray(sortie.permissions) || 'agents' in sortie) return null;
  if (sortie.mcp !== undefined && (!estObjet(sortie.mcp) || 'servers' in sortie.mcp)) return null;
  if (sortie.permission !== undefined && !estObjet(sortie.permission) && typeof sortie.permission !== 'string') return null;

  const resultat = existante === null && gere.$schema ? { $schema: gere.$schema } : {};
  Object.assign(resultat, sortie);

  resultat.mcp = estObjet(resultat.mcp) ? resultat.mcp : {};
  poserEnFin(resultat.mcp, SERVEUR_MCP, gere.mcp[SERVEUR_MCP]);

  let permission = resultat.permission;
  if (typeof permission === 'string') permission = { '*': permission };
  permission = estObjet(permission) ? permission : {};
  for (const outil of ['edit', 'bash']) {
    let regles = permission[outil];
    if (regles === undefined) regles = {};
    else if (typeof regles === 'string') regles = { '*': regles };
    else if (!estObjet(regles)) return null;
    for (const [motif, action] of Object.entries(gere.permission[outil])) poserEnFin(regles, motif, action);
    permission[outil] = regles;
  }
  resultat.permission = permission;
  return resultat;
}

/**
 * Décide du fichier de configuration à écrire.
 * @param {{ chemin: string, texte: string }|null} existante
 * @returns {{ chemin: string, contenu: string, note?: string }}
 */
export function planifierConfig(runtime, existante) {
  const modele = MODELES[runtime];
  if (existante === null) {
    const fusion = fusionnerConfig(null, modele);
    return { chemin: modele.configParDefaut, contenu: `${ENTETE_JSONC}${JSON.stringify(fusion, null, 2)}\n` };
  }
  const { chemin, texte } = existante;
  const enteteNotre = /^(?:\/\/[^\n]*\n)+/.exec(texte)?.[0] ?? '';
  const entete = enteteNotre.includes('aiad-emit-rules') ? enteteNotre : '';
  let analysee = null;
  try {
    analysee = JSON.parse(texte.slice(entete.length));
  } catch {
    analysee = undefined;
  }
  const fusion = analysee === undefined ? null : fusionnerConfig(analysee, modele);
  if (fusion === null) {
    const exemple = `aiad.${runtime}.exemple.jsonc`;
    const corps = JSON.stringify(fragmentConfig(modele), null, 2);
    return {
      chemin: exemple,
      contenu: `${ENTETE_JSONC}// À reporter à la main dans ${chemin} (commentaires ou format non fusionnable automatiquement).\n${corps}\n`,
      note: `${chemin} non modifié (commentaires ou format non fusionnable) — clés AIAD à reporter depuis ${exemple}`,
    };
  }
  if (JSON.stringify(fusion) === JSON.stringify(analysee)) return { chemin, contenu: texte };
  return { chemin, contenu: `${entete}${JSON.stringify(fusion, null, 2)}\n` };
}

/** Lit la configuration existante du projet pour ce runtime (premier fichier trouvé). */
export function lireConfigExistante(projetDir, runtime) {
  for (const chemin of MODELES[runtime].configs) {
    const complet = join(projetDir, chemin);
    if (existsSync(complet)) return { chemin, texte: readFileSync(complet, 'utf-8') };
  }
  return null;
}

/** Procédures déjà installées par `aiad-sdd init` (`.claude/sdd/<nom>.md`). */
export function lireProcedures(projetDir) {
  return ['intent', 'spec', 'gate', 'exec', 'validate'].filter((n) => existsSync(join(projetDir, '.claude', 'sdd', `${n}.md`)));
}

// ─── Rendu Markdown ─────────────────────────────────────────────────────────

function yaml(objet, niveau = 0) {
  const marge = '  '.repeat(niveau);
  return Object.entries(objet).flatMap(([cle, valeur]) => {
    const k = /^[A-Za-z0-9_-]+$/.test(cle) ? cle : JSON.stringify(cle);
    if (estObjet(valeur)) return [`${marge}${k}:`, ...yaml(valeur, niveau + 1)];
    const v = typeof valeur === 'string' && /^[a-z]+$/.test(valeur) ? valeur : JSON.stringify(valeur);
    return [`${marge}${k}: ${v}`];
  });
}

function document(source, frontmatter, lignes) {
  const entete = [
    source.enteteHtml,
    `<!-- generated-by: aiad-emit-rules v${source.version} -->`,
    `<!-- source-hash: ${source.sourceHash} -->`,
  ];
  return `${['---', ...yaml(frontmatter), '---'].join('\n')}\n${entete.join('\n')}\n\n${lignes.join('\n')}\n`;
}

function contexteProjet(source) {
  const lignes = [];
  if (source.identite?.nom) lignes.push(`Projet : ${source.identite.nom}.`);
  if (source.intent) lignes.push(`Intent actif : ${source.intent.id}${source.intent.titre ? ` — ${source.intent.titre}` : ''}.`);
  return lignes;
}

const LECTURE_GIT = { '*': 'deny', 'git diff*': 'allow', 'git log*': 'allow', 'git show*': 'allow', 'git status*': 'allow' };

function agentPe(source) {
  const jamais = source.puces(source.regles.jamais, ['Coder sans SPEC validée (SQS ≥ 4/5)', 'Inventer une intention — toujours demander à l\'humain']);
  return document(source, {
    description: 'Product Engineer — gardien de l\'intention : conduit le cycle SDD sans jamais décider à la place de l\'humain',
    mode: 'primary',
    permission: { task: { '*': 'ask', 'aiad-relecteur': 'allow', 'aiad-verificateur': 'allow' } },
  }, [
    '# aiad-pe — Product Engineer, gardien de l\'intention',
    '',
    'Tu assistes la personne qui porte la responsabilité Product Engineer (AIAD) : « L\'intention est-elle réalisée sans être trahie ? ».',
    ...contexteProjet(source),
    `Tes outils de méthode viennent du serveur MCP \`${SERVEUR_MCP}\` (le harness préfixe leurs noms) ; les règles de fond sont dans \`AGENTS.md\`.`,
    '',
    '## Contrat (non négociable)',
    '',
    '- **L\'humain décide, tu assistes.** Tu pars toujours d\'un Intent écrit ou validé par un humain identifiable. Pas d\'Intent : tu le demandes.',
    '- **Pas de code applicatif sans Gate ouverte.** Avant toute écriture de code, appelle `aiad_gate_status` pour la SPEC visée. Gate fermée, absente ou illisible : tu t\'arrêtes et tu le dis.',
    '- **Tu n\'ouvres jamais la Gate toi-même.** Un humain lance `aiad-sdd gate open <SPEC> --by <nom> --sqs <n>` ; tu ne le fais pas et tu n\'aides pas à contourner.',
    '- **`JNSP : <question>`** plutôt qu\'inventer, dès qu\'une information manque pour trancher (intention floue, critère non testable, gouvernance indécidable).',
    '- Le veto d\'un agent de gouvernance (`NON-CONFORME` ou `UNKNOWN`) arrête le travail jusqu\'à décision humaine.',
    '',
    '## Décisions réservées à l\'humain',
    '',
    'Appelle `aiad_human_decisions` pour connaître la liste à jour. Tu t\'arrêtes et tu demandes avant de :',
    '',
    '- formuler ou reformuler l\'intention ;',
    '- trancher la Research (GO, CONDITIONAL GO, DEFER, NO-GO) ;',
    '- ouvrir la Gate malgré un SQS < 4/5, ou lever un verdict `INCONNUE` ;',
    '- accepter un écart à la SPEC, lever une réserve de revue, merger, pousser sur un dépôt distant ;',
    '- approuver une mission ou poser un checkpoint (`aiad-sdd mission approve`, `mission checkpoint` : humain seulement).',
    '',
    '## Conduire une mission, par vagues',
    '',
    '1. `aiad_mission_next` donne la prochaine vague de tâches. Une SPEC à la fois.',
    '2. Implémente la vague (ou délègue), avec les annotations `@intent`, `@spec`, `@verified-by`.',
    '3. Délègue la relecture à `aiad-relecteur` : jamais le même agent que celui qui a écrit le code.',
    '4. Délègue à `aiad-verificateur` : `aiad_verify_run`, puis le dossier `aiad_evidence_pack`.',
    '5. `aiad_mission_submit_lot` soumet le lot ; la suite attend l\'humain.',
    '6. Tu rends compte : ce qui est fait, ce qui est vérifié (avec la preuve), ce qui reste à décider.',
    '',
    '## JAMAIS',
    '',
    jamais,
    '',
    '## Ouverture de session',
    '',
    'Lis `.aiad/AGENT-GUIDE.md` et la SPEC active, vérifie l\'état du cycle (`npx aiad-sdd status`), puis annonce en trois lignes où en est le travail, ce qui t\'attend et ce que tu proposes ; attends l\'accord.',
  ]);
}

function agentRelecteur(source) {
  return document(source, {
    description: 'Relit le code qu\'il n\'a pas écrit, adossé à la SPEC. Lecture seule : aucune édition.',
    mode: 'subagent',
    permission: { edit: 'deny', bash: LECTURE_GIT },
  }, [
    '# aiad-relecteur — relecture indépendante',
    '',
    'Tu relis du code que tu n\'as pas écrit, en regard de la SPEC et de l\'Intent. Tu es en **lecture seule** : l\'édition t\'est refusée, tu ne corriges pas, tu signales.',
    '',
    '- Cite une preuve (`fichier:ligne`) pour chaque constat ; classe-les par gravité.',
    '- Cherche d\'abord ce que la SPEC exige et que le code ne fait pas, puis les écarts hors SPEC.',
    '- Vérifie les annotations `@intent` / `@spec` / `@verified-by` et la présence de tests.',
    '- Information manquante : `JNSP : <question>`. Tu ne devines pas.',
    '- Verdict final : `CONFORME`, `RÉSERVES` (liste) ou `NON-CONFORME`. La levée d\'une réserve revient à l\'humain.',
  ]);
}

function agentVerificateur(source) {
  return document(source, {
    description: 'Lance les vérifications (aiad_verify_run) et assemble le dossier de preuves (aiad_evidence_pack). Ne modifie pas le code.',
    mode: 'subagent',
    permission: { edit: 'deny', bash: { '*': 'ask' } },
  }, [
    '# aiad-verificateur — preuves, pas opinions',
    '',
    'Tu exécutes les vérifications d\'une SPEC et tu en rends la preuve. Tu ne modifies pas le code : l\'édition t\'est refusée.',
    '',
    '1. Appelle `aiad_verify_run` pour la SPEC indiquée ; rapporte la sortie réelle, échecs compris.',
    '2. Assemble le dossier avec `aiad_evidence_pack`.',
    '3. Dis ce qui n\'a pas été vérifié, sans l\'arrondir en « OK ».',
    '4. Un échec n\'est pas à corriger par toi : tu le remontes à `aiad-pe`.',
    '5. Information manquante : `JNSP : <question>`.',
  ]);
}

// ─── Commandes slash ────────────────────────────────────────────────────────

const COMMANDES = [
  {
    nom: 'intent', procedure: 'intent', description: 'Formuler ou reprendre un Intent avec l\'humain',
    etape: [
      'Étape Intent : l\'intention vient d\'un humain identifiable ; tu ne l\'inventes pas.',
      'Pose les questions qui manquent (une à la fois), reformule, fais valider.',
      'Écris l\'Intent dans `.aiad/intents/` avec son auteur humain.',
      'Information manquante : `JNSP : <question>`.',
    ],
  },
  {
    nom: 'spec', procedure: 'spec', description: 'Rédiger ou relire la SPEC d\'un Intent validé',
    etape: [
      'Étape SPEC : pars d\'un Intent validé et d\'une Research tranchée.',
      'Décris contexte, comportement attendu, cas limites, critères d\'acceptation testables.',
      'Écris la SPEC dans `.aiad/specs/` avec `parent_intent`.',
      'Critère non testable : `JNSP : <question>`, ne le note pas « OK ».',
    ],
  },
  {
    nom: 'gate', procedure: 'gate', description: 'Évaluer la SPEC avant exécution ; l\'ouverture de la Gate reste humaine',
    etape: [
      'Étape Gate : évalue la SPEC (SQS ≥ 4/5, Test de l\'Étranger) et dis OUVRIR ou FERMER avec le plan de remédiation.',
      'Contrôle l\'état avec `aiad_gate_status`.',
    ],
    humain: [
      'L\'ouverture est faite par un humain avec `aiad-sdd gate open <SPEC> --by <nom> --sqs <n>` ; tu ne la lances pas, jamais.',
      'Tant que la Gate n\'est pas ouverte, tu n\'écris aucun code applicatif.',
    ],
  },
  {
    nom: 'mission', procedure: 'exec', description: 'Conduire une mission par vagues (Gate ouverte requise)',
    etape: [
      'Vérifie `aiad_gate_status` : Gate fermée, tu t\'arrêtes.',
      'Boucle : `aiad_mission_next`, implémente la vague, relecture par `aiad-relecteur`, `aiad_verify_run`, puis `aiad_mission_submit_lot`.',
      'Approbation et checkpoint sont humains : tu ne lances ni `mission approve` ni `mission checkpoint`.',
    ],
  },
  {
    nom: 'verify', procedure: 'validate', description: 'Lancer les vérifications et assembler le dossier de preuves',
    etape: [
      'Délègue à `aiad-verificateur` : `aiad_verify_run` puis `aiad_evidence_pack`.',
      'Rapporte la sortie réelle, échecs compris, et ce qui n\'a pas été vérifié.',
    ],
  },
];

function commande(source, c) {
  const present = source.procedures.includes(c.procedure);
  const corps = [
    ...(present ? [`Procédure de référence : lis \`.claude/sdd/${c.procedure}.md\` et suis-la.`, ''] : []),
    ...c.etape.map((l) => `- ${l}`),
  ];
  return document(source, { description: c.description, agent: 'aiad-pe' }, [
    `# /${c.nom}`,
    '',
    'Sujet : $ARGUMENTS',
    '',
    ...corps,
    ...(c.humain ? ['', ...c.humain.map((l) => `- ${l}`)] : []),
  ]);
}

// ─── Entrée publique ────────────────────────────────────────────────────────

function fichiers(runtime, source) {
  const modele = MODELES[runtime];
  const src = { procedures: [], configExistante: null, ...source };
  const liste = [
    { chemin: `${modele.agents}/aiad-pe.md`, contenu: agentPe(src) },
    { chemin: `${modele.agents}/aiad-relecteur.md`, contenu: agentRelecteur(src) },
    { chemin: `${modele.agents}/aiad-verificateur.md`, contenu: agentVerificateur(src) },
    ...COMMANDES.map((c) => ({ chemin: `${modele.commandes}/${c.nom}.md`, contenu: commande(src, c) })),
  ];
  liste.push(planifierConfig(runtime, src.configExistante));
  return liste;
}

/**
 * @param {object} source — contexte d'emit-rules (identite, regles, intent, version,
 *   sourceHash) + `enteteHtml`, `puces`, `procedures`, `configExistante`.
 * @returns {{ chemin: string, contenu: string, note?: string }[]}
 */
export const fichiersKilo = (source) => fichiers('kilo', source);
export const fichiersOpencode = (source) => fichiers('opencode', source);

/**
 * Branchement d'emit-rules : génère, vérifie ou écrit les fichiers des runtimes demandés.
 * @param {object} ctx — contexte d'emit-rules (avec `enteteHtml` et `puces`)
 * @param {{ projetDir: string, wants: (r: string) => boolean, ecrire: (destination: string, contenu: string) => void }} hote
 */
export function emettreTimonier(ctx, { projetDir, wants, ecrire }) {
  const generateurs = { kilo: fichiersKilo, opencode: fichiersOpencode };
  for (const [runtime, generer] of Object.entries(generateurs)) {
    if (!wants(runtime)) continue;
    console.log(`\n${C.gras}  ${MODELES[runtime].nom} (agents, commandes, configuration)${C.reset}\n`);
    const source = { ...ctx, procedures: lireProcedures(projetDir), configExistante: lireConfigExistante(projetDir, runtime) };
    for (const { chemin, contenu, note } of generer(source)) {
      if (note) logSkip(chemin, note);
      ecrire(join(projetDir, chemin), contenu);
    }
  }
}

// Alias EN
export {
  emettreTimonier as emitTimonier,
  fichiersKilo as kiloFiles,
  fichiersOpencode as opencodeFiles,
  fusionnerConfig as mergeConfig,
  planifierConfig as planConfig,
  lireConfigExistante as readExistingConfig,
  lireProcedures as readProcedures,
};
