/**
 * @intent INTENT-040
 * @spec SPEC-040-5-runtimes-kilo-opencode
 */
// Tests — emit-rules --runtime kilo | opencode (agents, commandes, configuration).
// Chaque test travaille dans un dossier temporaire créé puis supprimé.

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { init } from '../lib/init.js';
import { emitRules, RUNTIMES_VALIDES } from '../lib/emit-rules.js';
import { fusionnerConfig, planifierConfig } from '../lib/emit-rules-timonier.js';

function silencer(fn) {
  return async (...args) => {
    const o = { log: console.log, err: console.error, warn: console.warn };
    console.log = () => {}; console.error = () => {}; console.warn = () => {};
    try { return await fn(...args); }
    finally { console.log = o.log; console.error = o.err; console.warn = o.warn; }
  };
}

async function avecProjet(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'aiad-timonier-'));
  try {
    await init(dir, {});
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const lire = (dir, rel) => readFileSync(join(dir, rel), 'utf-8');

const RUNTIMES = {
  kilo: { agents: '.kilo/agents', commandes: '.kilo/commands', config: 'kilo.jsonc' },
  opencode: { agents: '.opencode/agents', commandes: '.opencode/commands', config: 'opencode.jsonc' },
};
const AGENTS = ['aiad-pe', 'aiad-relecteur', 'aiad-verificateur'];
const COMMANDES = ['intent', 'spec', 'gate', 'mission', 'verify'];

/** Frontmatter YAML minimal (maps imbriquées par indentation de 2, valeurs scalaires). */
function frontmatter(contenu) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(contenu);
  assert.ok(m, 'frontmatter attendu');
  const racine = {};
  const pile = [{ indent: -1, objet: racine }];
  for (const ligne of m[1].split('\n')) {
    const l = /^( *)("(?:[^"\\]|\\.)*"|[A-Za-z0-9_-]+):(?: (.*))?$/.exec(ligne);
    assert.ok(l, `ligne de frontmatter invalide : ${ligne}`);
    const indent = l[1].length;
    const cle = l[2].startsWith('"') ? JSON.parse(l[2]) : l[2];
    while (pile[pile.length - 1].indent >= indent) pile.pop();
    const parent = pile[pile.length - 1].objet;
    if (l[3] === undefined) {
      parent[cle] = {};
      pile.push({ indent, objet: parent[cle] });
    } else {
      parent[cle] = l[3].startsWith('"') ? JSON.parse(l[3]) : l[3];
    }
  }
  return racine;
}

function jsonc(contenu) {
  return JSON.parse(contenu.replace(/^(\/\/[^\n]*\n)+/, ''));
}

test('RUNTIMES_VALIDES — kilo et opencode sont acceptés', () => {
  assert.ok(RUNTIMES_VALIDES.includes('kilo'));
  assert.ok(RUNTIMES_VALIDES.includes('opencode'));
});

for (const [runtime, cfg] of Object.entries(RUNTIMES)) {
  test(`${runtime} — génère agents, commandes et configuration`, silencer(async () => {
    await avecProjet(async (dir) => {
      await emitRules(dir, { runtimes: [runtime] });
      assert.ok(existsSync(join(dir, 'AGENTS.md')), 'règles : AGENTS.md (lu nativement)');
      for (const a of AGENTS) assert.ok(existsSync(join(dir, cfg.agents, `${a}.md`)), `${a} manquant`);
      for (const c of COMMANDES) assert.ok(existsSync(join(dir, cfg.commandes, `${c}.md`)), `/${c} manquant`);
      assert.ok(existsSync(join(dir, cfg.config)), 'configuration manquante');
    });
  }));

  test(`${runtime} — frontmatter valide des agents et des commandes`, silencer(async () => {
    await avecProjet(async (dir) => {
      await emitRules(dir, { runtimes: [runtime] });
      const pe = frontmatter(lire(dir, `${cfg.agents}/aiad-pe.md`));
      assert.equal(pe.mode, 'primary');
      assert.ok(pe.description.length > 10);
      for (const sous of ['aiad-relecteur', 'aiad-verificateur']) {
        const fm = frontmatter(lire(dir, `${cfg.agents}/${sous}.md`));
        assert.equal(fm.mode, 'subagent', `${sous} doit être un sous-agent`);
        assert.ok(fm.description);
      }
      for (const c of COMMANDES) {
        const contenu = lire(dir, `${cfg.commandes}/${c}.md`);
        const fm = frontmatter(contenu);
        assert.ok(fm.description, `/${c} : description`);
        assert.equal(fm.agent, 'aiad-pe');
        assert.ok(contenu.split('\n').length <= 25, `/${c} : ${contenu.split('\n').length} lignes (max 25)`);
      }
    });
  }));

  test(`${runtime} — aiad-relecteur n'a pas le droit d'éditer, aiad-verificateur non plus`, silencer(async () => {
    await avecProjet(async (dir) => {
      await emitRules(dir, { runtimes: [runtime] });
      for (const a of ['aiad-relecteur', 'aiad-verificateur']) {
        const fm = frontmatter(lire(dir, `${cfg.agents}/${a}.md`));
        assert.equal(fm.permission.edit, 'deny', `${a} : edit doit être deny`);
      }
      const rel = frontmatter(lire(dir, `${cfg.agents}/aiad-relecteur.md`));
      assert.equal(rel.permission.bash['*'], 'deny', 'relecteur : shell refusé par défaut');
    });
  }));

  test(`${runtime} — la configuration déclare le serveur MCP et les refus`, silencer(async () => {
    await avecProjet(async (dir) => {
      await emitRules(dir, { runtimes: [runtime] });
      const conf = jsonc(lire(dir, cfg.config));
      assert.deepEqual(conf.mcp['aiad-sdd'], { type: 'local', command: ['npx', 'aiad-sdd', 'mcp'], enabled: true });
      for (const motif of ['.aiad/gates/**', '.aiad/hooks/**', '.aiad/gouvernance/**', '.aiad/hook-bypass.yml']) {
        assert.equal(conf.permission.edit[motif], 'deny', `edit ${motif}`);
      }
      const bash = conf.permission.bash;
      assert.equal(bash['git commit*--no-verify*'], 'deny');
      assert.equal(bash['*aiad-sdd gate open*'], 'deny');
      assert.equal(bash['*aiad-sdd mission approve*'], 'deny');
      assert.equal(bash['*aiad-sdd mission checkpoint*'], 'deny');
      assert.equal(bash['git push*'], 'ask');
    });
  }));

  test(`${runtime} — aucun texte généré n'invite l'agent à ouvrir la Gate`, silencer(async () => {
    await avecProjet(async (dir) => {
      await emitRules(dir, { runtimes: [runtime] });
      const fichiers = [
        ...AGENTS.map((a) => `${cfg.agents}/${a}.md`),
        ...COMMANDES.map((c) => `${cfg.commandes}/${c}.md`),
      ];
      let occurrences = 0;
      for (const rel of fichiers) {
        for (const ligne of lire(dir, rel).split('\n')) {
          if (!/gate open/i.test(ligne)) continue;
          occurrences++;
          assert.match(ligne, /humain/i, `${rel} : « gate open » hors d'une phrase sur l'humain : ${ligne}`);
          assert.match(ligne, /ne (la |le )?(lance|fais|fait)|jamais|pas/i, `${rel} : l'agent doit se l'interdire : ${ligne}`);
        }
      }
      assert.ok(occurrences >= 2, 'la commande gate et l\'agent doivent dire qui ouvre la Gate');
      const gate = lire(dir, `${cfg.commandes}/gate.md`);
      assert.match(gate, /aiad-sdd gate open <SPEC> --by <nom> --sqs <n>/);
    });
  }));

  test(`${runtime} — les agents citent les outils MCP de la méthode`, silencer(async () => {
    await avecProjet(async (dir) => {
      await emitRules(dir, { runtimes: [runtime] });
      const pe = lire(dir, `${cfg.agents}/aiad-pe.md`);
      for (const outil of ['aiad_gate_status', 'aiad_human_decisions', 'aiad_mission_next', 'aiad_verify_run', 'aiad_mission_submit_lot']) {
        assert.ok(pe.includes(outil), `aiad-pe doit citer ${outil}`);
      }
      assert.ok(pe.includes('JNSP : <question>'));
      assert.ok(pe.split('\n').length <= 75, 'prompt condensé');
      const ver = lire(dir, `${cfg.agents}/aiad-verificateur.md`);
      assert.ok(ver.includes('aiad_verify_run') && ver.includes('aiad_evidence_pack'));
      assert.ok(lire(dir, `${cfg.agents}/aiad-pe.md`).includes('<!-- DO NOT EDIT'), 'en-tête « généré »');
    });
  }));

  test(`${runtime} — les commandes renvoient aux procédures installées par init`, silencer(async () => {
    await avecProjet(async (dir) => {
      await emitRules(dir, { runtimes: [runtime] });
      const avec = lire(dir, `${cfg.commandes}/intent.md`);
      const existe = existsSync(join(dir, '.claude', 'sdd', 'intent.md'));
      assert.equal(avec.includes('.claude/sdd/intent.md'), existe);
      rmSync(join(dir, '.claude', 'sdd'), { recursive: true, force: true });
      await emitRules(dir, { runtimes: [runtime] });
      const sans = lire(dir, `${cfg.commandes}/intent.md`);
      assert.ok(!sans.includes('.claude/sdd/'), 'procédure absente : l\'étape est décrite sur place');
      assert.ok(sans.split('\n').length <= 25);
    });
  }));

  test(`${runtime} — idempotence : une deuxième passe ne change rien`, silencer(async () => {
    await avecProjet(async (dir) => {
      await emitRules(dir, { runtimes: [runtime] });
      const avant = Object.fromEntries(
        [...AGENTS.map((a) => `${cfg.agents}/${a}.md`), ...COMMANDES.map((c) => `${cfg.commandes}/${c}.md`), cfg.config]
          .map((r) => [r, lire(dir, r)]),
      );
      const stats = await emitRules(dir, { runtimes: [runtime] });
      assert.equal(stats.created, 0);
      assert.equal(stats.updated, 0);
      for (const [rel, contenu] of Object.entries(avant)) assert.equal(lire(dir, rel), contenu, `${rel} a changé`);
    });
  }));

  test(`${runtime} — --check vert après génération, rouge après modification manuelle`, silencer(async () => {
    await avecProjet(async (dir) => {
      await emitRules(dir, { runtimes: [runtime] });
      assert.deepEqual((await emitRules(dir, { runtimes: [runtime], check: true })).drifts, []);
      const cible = join(dir, cfg.agents, 'aiad-relecteur.md');
      writeFileSync(cible, `${readFileSync(cible, 'utf-8')}\nMODIF MANUELLE\n`, 'utf-8');
      const stats = await emitRules(dir, { runtimes: [runtime], check: true });
      assert.ok(stats.drifts.some((d) => d.endsWith('aiad-relecteur.md')), 'dérive attendue');
      // La régénération rétablit le fichier (écrasement signalé « régénéré » par emit-rules).
      await emitRules(dir, { runtimes: [runtime] });
      assert.deepEqual((await emitRules(dir, { runtimes: [runtime], check: true })).drifts, []);
    });
  }));

  test(`${runtime} — --check sans --runtime ne vérifie pas un runtime jamais généré`, silencer(async () => {
    await avecProjet(async (dir) => {
      await emitRules(dir, { runtimes: ['claude-code'] });
      const stats = await emitRules(dir, { runtimes: ['all'], check: true, installedOnly: true });
      assert.deepEqual(stats.drifts.filter((d) => /kilo|opencode/i.test(d)), []);
      assert.ok(!existsSync(join(dir, cfg.agents)), 'rien n\'est créé par un --check');
      // …mais une fois généré, --check sans --runtime le surveille.
      await emitRules(dir, { runtimes: [runtime] });
      writeFileSync(join(dir, cfg.agents, 'aiad-pe.md'), 'altéré\n', 'utf-8');
      const apres = await emitRules(dir, { runtimes: ['all'], check: true, installedOnly: true });
      assert.ok(apres.drifts.some((d) => d.endsWith('aiad-pe.md')));
    });
  }));

  test(`${runtime} — configuration JSON préexistante : autres clés conservées, fusion idempotente`, silencer(async () => {
    await avecProjet(async (dir) => {
      const nom = runtime === 'kilo' ? 'kilo.json' : 'opencode.json';
      const existante = {
        theme: 'dark',
        mcp: { autre: { type: 'local', command: ['node', 'x.js'] } },
        permission: { edit: 'allow', bash: { 'git status*': 'allow' } },
      };
      writeFileSync(join(dir, nom), JSON.stringify(existante, null, 2), 'utf-8');
      await emitRules(dir, { runtimes: [runtime] });
      const conf = JSON.parse(lire(dir, nom));
      assert.equal(conf.theme, 'dark');
      assert.deepEqual(conf.mcp.autre, existante.mcp.autre);
      assert.deepEqual(conf.mcp['aiad-sdd'].command, ['npx', 'aiad-sdd', 'mcp']);
      assert.equal(conf.permission.bash['git status*'], 'allow');
      assert.equal(conf.permission.edit['*'], 'allow', 'une action simple devient la règle « * »');
      assert.equal(conf.permission.edit['.aiad/gates/**'], 'deny');
      const cles = Object.keys(conf.permission.edit);
      assert.equal(cles[0], '*', 'la règle générale reste avant les refus (dernière correspondance gagne)');
      assert.ok(!existsSync(join(dir, RUNTIMES[runtime].config)), 'pas de second fichier de configuration');
      const apres1 = lire(dir, nom);
      const stats = await emitRules(dir, { runtimes: [runtime] });
      assert.equal(lire(dir, nom), apres1);
      assert.equal(stats.updated, 0);
      assert.deepEqual((await emitRules(dir, { runtimes: [runtime], check: true })).drifts, []);
    });
  }));

  test(`${runtime} — configuration JSONC avec commentaires : intacte, exemple écrit à côté`, silencer(async () => {
    await avecProjet(async (dir) => {
      const nom = runtime === 'kilo' ? 'kilo.jsonc' : 'opencode.jsonc';
      const original = '// ma configuration\n{\n  "theme": "dark", // préféré\n}\n';
      writeFileSync(join(dir, nom), original, 'utf-8');
      await emitRules(dir, { runtimes: [runtime] });
      assert.equal(lire(dir, nom), original, 'le fichier de l\'équipe n\'est pas touché');
      const exemple = `aiad.${runtime}.exemple.jsonc`;
      assert.ok(existsSync(join(dir, exemple)));
      assert.equal(jsonc(lire(dir, exemple)).mcp['aiad-sdd'].type, 'local');
      const stats = await emitRules(dir, { runtimes: [runtime] });
      assert.equal(stats.updated, 0);
      assert.deepEqual((await emitRules(dir, { runtimes: [runtime], check: true })).drifts, []);
    });
  }));
}

test('fusionnerConfig — format OpenCode V2 (permissions en tableau) : non fusionnable', () => {
  assert.equal(fusionnerConfig({ permissions: [] }, { schema: null }), null);
  assert.equal(fusionnerConfig({ mcp: { servers: {} } }, { schema: null }), null);
});

test('planifierConfig — ne détruit pas une règle AIAD déjà présente et replace les refus en fin', () => {
  const existante = { chemin: 'kilo.json', texte: JSON.stringify({ permission: { edit: { '.aiad/gates/**': 'deny', '*': 'allow' } } }) };
  const { contenu } = planifierConfig('kilo', existante);
  const edit = JSON.parse(contenu).permission.edit;
  const cles = Object.keys(edit);
  assert.ok(cles.indexOf('.aiad/gates/**') > cles.indexOf('*'));
  assert.equal(cles.filter((c) => c === '.aiad/gates/**').length, 1);
});

test('--runtime all inclut kilo et opencode', silencer(async () => {
  await avecProjet(async (dir) => {
    await emitRules(dir, { runtimes: ['all'] });
    assert.ok(existsSync(join(dir, '.kilo', 'agents', 'aiad-pe.md')));
    assert.ok(existsSync(join(dir, '.opencode', 'agents', 'aiad-pe.md')));
    assert.ok(existsSync(join(dir, 'kilo.jsonc')) && existsSync(join(dir, 'opencode.jsonc')));
  });
}));
