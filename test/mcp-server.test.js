// Tests `lib/mcp-server.js` et `lib/mcp-outils.js` — serveur MCP stdio.
//
// @intent INTENT-040
// @spec SPEC-040-4-serveur-mcp

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PassThrough } from 'node:stream';
import { createInterface } from 'node:readline';
import { serialiser, traiterMessage, demarrerServeur, VERSION_PROTOCOLE, VERSIONS_SUPPORTEES } from '../lib/mcp-server.js';
import { OUTILS, PLAFOND_TEXTE } from '../lib/mcp-outils.js';

const RACINE = join(fileURLToPath(import.meta.url), '..', '..');

const INTENT = [
  '# INTENT-900-demo', '', '**Auteur** : Alice', '**Statut** : active', '',
  '**Titre** : Une intention de démonstration', '', 'Texte de l\'intention.',
].join('\n');

const SPEC = [
  '---', 'id: SPEC-900-1', 'title: Spec de démonstration', 'parent_intent: INTENT-900', 'status: draft', '---', '',
  '# SPEC-900-1-demo', '', '**Statut** : draft', '', '## Critères', '', '- [ ] CA-001 — Premier critère',
].join('\n');

function avecProjet(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'mcp-server-'));
  mkdirSync(join(dir, '.aiad', 'intents'), { recursive: true });
  mkdirSync(join(dir, '.aiad', 'specs'), { recursive: true });
  writeFileSync(join(dir, '.aiad', 'intents', 'INTENT-900-demo.md'), INTENT);
  writeFileSync(join(dir, '.aiad', 'specs', 'SPEC-900-1-demo.md'), SPEC);
  // Un secret hors de .aiad/, que aucun outil ne doit pouvoir lire.
  writeFileSync(join(dir, 'secret.txt'), 'SECRET-HORS-AIAD');
  return Promise.resolve(fn(dir)).finally(() => rmSync(dir, { recursive: true, force: true }));
}

const appel = (id, name, args = {}) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
const texte = (r) => r.result.content[0].text;

// ─── Protocole ──────────────────────────────────────────────────────────────

test('initialize renvoie la version du client si elle est gérée, serverInfo et instructions', async () => {
  await avecProjet(async (dir) => {
    const r = await traiterMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } }, { projetDir: dir });
    assert.equal(r.id, 1);
    assert.equal(r.result.protocolVersion, '2025-06-18');
    assert.equal(r.result.serverInfo.name, 'aiad-sdd');
    assert.match(r.result.serverInfo.version, /^\d+\.\d+\.\d+/);
    assert.ok(r.result.capabilities.tools);
    assert.equal(r.result.instructions.split('. ').length, 3);
  });
});

test('initialize avec une version inconnue répond par une version gérée', async () => {
  const r = await traiterMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '1999-01-01' } }, { projetDir: '/x' });
  assert.ok(VERSIONS_SUPPORTEES.includes(r.result.protocolVersion));
});

test('initialize sans protocolVersion est refusé (-32602)', async () => {
  const r = await traiterMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, { projetDir: '/x' });
  assert.equal(r.error.code, -32602);
});

test('server/discover annonce les versions gérées (clients 2026-07-28)', async () => {
  const r = await traiterMessage({ jsonrpc: '2.0', id: 2, method: 'server/discover', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': VERSION_PROTOCOLE } } }, { projetDir: '/x' });
  assert.equal(r.result.resultType, 'complete');
  assert.deepEqual(r.result.supportedVersions, [...VERSIONS_SUPPORTEES]);
  assert.equal(r.result.supportedVersions[0], VERSION_PROTOCOLE);
});

test('une version annoncée en _meta et non gérée rend -32022 avec les versions gérées', async () => {
  const r = await traiterMessage({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '1900-01-01' } } }, { projetDir: '/x' });
  assert.equal(r.error.code, -32022);
  assert.equal(r.error.data.requested, '1900-01-01');
  assert.deepEqual(r.error.data.supported, [...VERSIONS_SUPPORTEES]);
});

test('ping répond un objet vide', async () => {
  const r = await traiterMessage({ jsonrpc: '2.0', id: 'p', method: 'ping' }, { projetDir: '/x' });
  assert.deepEqual(r, { jsonrpc: '2.0', id: 'p', result: {} });
});

test('une notification ne produit aucune réponse', async () => {
  assert.equal(await traiterMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, { projetDir: '/x' }), null);
  assert.equal(await traiterMessage({ jsonrpc: '2.0', method: 'methode/inconnue' }, { projetDir: '/x' }), null);
});

test('une méthode inconnue rend -32601', async () => {
  const r = await traiterMessage({ jsonrpc: '2.0', id: 4, method: 'resources/list' }, { projetDir: '/x' });
  assert.equal(r.error.code, -32601);
});

test('un message qui n\'est pas un objet JSON-RPC rend -32600', async () => {
  const r = await traiterMessage([1, 2], { projetDir: '/x' });
  assert.equal(r.error.code, -32600);
});

// ─── tools/list ─────────────────────────────────────────────────────────────

test('tools/list expose tous les outils avec des schémas valides et aucun outil de décision humaine', async () => {
  const r = await traiterMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { projetDir: '/x' });
  const tools = r.result.tools;
  assert.equal(tools.length, OUTILS.length);
  assert.equal(new Set(tools.map((t) => t.name)).size, tools.length, 'noms uniques');
  for (const t of tools) {
    assert.match(t.name, /^aiad_[a-z_]+$/);
    assert.ok(t.title && t.description, `${t.name} : titre et description`);
    assert.equal(t.inputSchema.type, 'object');
    assert.ok(Array.isArray(t.inputSchema.required));
    for (const requis of t.inputSchema.required) assert.ok(requis in t.inputSchema.properties, `${t.name}.${requis} déclaré`);
    assert.equal(typeof t.annotations.readOnlyHint, 'boolean');
    assert.doesNotMatch(t.name, /open|approve|checkpoint/);
    if (!t.annotations.readOnlyHint) assert.equal(t.annotations.destructiveHint, false);
  }
  const attendus = ['aiad_intents_list', 'aiad_intent_get', 'aiad_specs_list', 'aiad_spec_get', 'aiad_gate_status', 'aiad_gate_precheck',
    'aiad_evidence_status', 'aiad_missions_list', 'aiad_mission_status', 'aiad_mission_next', 'aiad_verify_run', 'aiad_evidence_pack',
    'aiad_mission_submit_lot', 'aiad_mission_log', 'aiad_human_decisions'];
  assert.deepEqual(tools.map((t) => t.name).sort(), attendus.sort());
  const actions = tools.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name).sort();
  assert.deepEqual(actions, ['aiad_evidence_pack', 'aiad_mission_log', 'aiad_mission_submit_lot', 'aiad_verify_run']);
});

// ─── tools/call ─────────────────────────────────────────────────────────────

test('tools/call fonctionne sans initialize préalable et liste les Intents', async () => {
  await avecProjet(async (dir) => {
    const r = await traiterMessage(appel(1, 'aiad_intents_list'), { projetDir: dir });
    assert.equal(r.result.isError, undefined);
    assert.equal(r.result.content[0].type, 'text');
    assert.deepEqual(r.result.structuredContent.intents, [{
      id: 'INTENT-900', fichier: 'INTENT-900-demo.md', titre: 'Une intention de démonstration', statut: 'active', auteur: 'Alice',
    }]);
  });
});

test('aiad_intent_get renvoie le texte de l\'Intent', async () => {
  await avecProjet(async (dir) => {
    const r = await traiterMessage(appel(1, 'aiad_intent_get', { id: 'INTENT-900' }), { projetDir: dir });
    assert.match(texte(r), /Texte de l'intention/);
  });
});

test('aiad_spec_get renvoie le texte, l\'état de Gate et l\'état de preuve injectés', async () => {
  await avecProjet(async (dir) => {
    const deps = {
      gateRecord: { verifierGate: () => ({ valide: false, etat: 'absente', motifs: ['pas ouverte'], enregistrement: null }) },
      verify: { etatPreuve: () => ({ valide: false, etat: 'absente', motifs: [], preuve: null }) },
    };
    const r = await traiterMessage(appel(1, 'aiad_spec_get', { spec: 'SPEC-900-1' }), { projetDir: dir, deps });
    assert.match(texte(r), /Premier critère/);
    assert.equal(r.result.structuredContent.gate.etat, 'absente');
    assert.equal(r.result.structuredContent.preuve.etat, 'absente');
    assert.equal(r.result.structuredContent.intent_parent, 'INTENT-900');
  });
});

test('aiad_specs_list joint l\'état de Gate injecté à chaque SPEC', async () => {
  await avecProjet(async (dir) => {
    const deps = { gateRecord: { listerGates: () => [{ spec: 'SPEC-900-1', etat: 'ouverte', ouvert_par: 'Alice', date: null, sqs: 4 }] } };
    const r = await traiterMessage(appel(1, 'aiad_specs_list'), { projetDir: dir, deps });
    const [spec] = r.result.structuredContent.specs;
    assert.equal(spec.id, 'SPEC-900-1');
    assert.equal(spec.titre, 'Spec de démonstration');
    assert.equal(spec.statut, 'draft');
    assert.equal(spec.etat_gate, 'ouverte');
  });
});

test('aiad_gate_precheck juge une SPEC sans module injecté', async () => {
  await avecProjet(async (dir) => {
    const r = await traiterMessage(appel(1, 'aiad_gate_precheck', { spec: 'SPEC-900-1' }), { projetDir: dir });
    assert.equal(r.result.isError, undefined);
    assert.ok(['PASS', 'FAIL', 'JNSP'].includes(r.result.structuredContent.verdict));
  });
});

test('aiad_human_decisions donne les commandes que l\'humain lance lui-même', async () => {
  const r = await traiterMessage(appel(1, 'aiad_human_decisions'), { projetDir: '/x' });
  const t = texte(r);
  assert.match(t, /aiad-sdd gate open <SPEC> --by <nom> --sqs <n>/);
  assert.match(t, /aiad-sdd mission approve <ID> --by <nom>/);
  assert.match(t, /aiad-sdd mission checkpoint <ID> <vague> --by <nom>/);
});

test('une action bornée appelle le module voisin injecté', async () => {
  await avecProjet(async (dir) => {
    const vus = [];
    const deps = { verify: { executerVerify: (p, cible, o) => { vus.push([cible, o]); return { code: 0, verdict: 'PASS', motifs: [], preuve: { x: 1 } }; } } };
    const r = await traiterMessage(appel(1, 'aiad_verify_run', { spec: 'SPEC-900-1' }), { projetDir: dir, deps });
    assert.equal(r.result.structuredContent.verdict, 'PASS');
    assert.ok(vus[0][0].endsWith('SPEC-900-1-demo.md'), 'le module reçoit le chemin résolu sous .aiad/specs');
  });
});

test('aiad_mission_log refuse une consommation négative', async () => {
  const deps = { mission: { consigner: () => assert.fail('ne doit pas être appelé') } };
  const r = await traiterMessage(appel(1, 'aiad_mission_log', { mission: 'M-1', tokens: -5 }), { projetDir: '/x', deps });
  assert.equal(r.result.isError, true);
  assert.match(texte(r), /tokens/);
});

// ─── Erreurs ────────────────────────────────────────────────────────────────

test('un outil inconnu rend -32602', async () => {
  const r = await traiterMessage(appel(1, 'aiad_gate_open'), { projetDir: '/x' });
  assert.equal(r.error.code, -32602);
  assert.match(r.error.message, /Outil inconnu/);
});

test('un argument requis manquant ou inconnu rend isError', async () => {
  const manque = await traiterMessage(appel(1, 'aiad_intent_get', {}), { projetDir: '/x' });
  assert.equal(manque.result.isError, true);
  assert.match(texte(manque), /id/);
  const inconnu = await traiterMessage(appel(2, 'aiad_intents_list', { force: true }), { projetDir: '/x' });
  assert.equal(inconnu.result.isError, true);
});

test('un argument qui sort de .aiad/ est refusé, sans lire le fichier visé', async () => {
  await avecProjet(async (dir) => {
    const cas = [
      ['aiad_intent_get', { id: '../../etc/passwd' }],
      ['aiad_intent_get', { id: '/etc/passwd' }],
      ['aiad_spec_get', { spec: '../../etc/passwd' }],
      ['aiad_spec_get', { spec: '../secret.txt' }],
      ['aiad_spec_get', { spec: join(dir, 'secret.txt') }],
      ['aiad_spec_get', { spec: 'secret.txt' }],
      ['aiad_gate_precheck', { spec: '../../etc/passwd' }],
      ['aiad_verify_run', { spec: '/etc/passwd' }],
      ['aiad_mission_status', { mission: '../../etc' }],
    ];
    for (const [nom, args] of cas) {
      const r = await traiterMessage(appel(1, nom, args), { projetDir: dir });
      assert.equal(r.result.isError, true, `${nom} ${JSON.stringify(args)}`);
      assert.doesNotMatch(texte(r), /SECRET-HORS-AIAD|root:/);
    }
    const r = await traiterMessage(appel(2, 'aiad_intent_get', { id: '../../etc/passwd' }), { projetDir: dir });
    assert.match(texte(r), /refusé/);
  });
});

test('un module voisin absent rend isError avec un texte lisible, sans pile', async () => {
  const absent = Object.assign(new Error("Cannot find module '/x/lib/mission.js'\n    at nowhere"), { code: 'ERR_MODULE_NOT_FOUND' });
  const deps = { importer: async () => { throw absent; } };
  const r = await traiterMessage(appel(1, 'aiad_missions_list'), { projetDir: '/x', deps });
  assert.equal(r.result.isError, true);
  assert.match(texte(r), /lib\/mission\.js n'est pas disponible/);
  assert.doesNotMatch(texte(r), /at nowhere/);
});

test('une SPEC listée sans module de Gate disponible signale l\'indisponibilité au lieu d\'échouer', async () => {
  await avecProjet(async (dir) => {
    const absent = Object.assign(new Error('absent'), { code: 'ERR_MODULE_NOT_FOUND' });
    const r = await traiterMessage(appel(1, 'aiad_specs_list'), { projetDir: dir, deps: { importer: async () => { throw absent; } } });
    assert.equal(r.result.isError, undefined);
    assert.equal(r.result.structuredContent.specs[0].etat_gate, null);
    assert.match(r.result.structuredContent.gate_indisponible, /gate-record/);
  });
});

test('une exception d\'un outil rend isError sans pile d\'appels', async () => {
  const deps = { mission: { listerMissions: () => { throw new Error('boum interne\n    at Object.<anonymous> (/secret/chemin.js:1:1)'); } } };
  const journal = new PassThrough();
  const r = await traiterMessage(appel(1, 'aiad_missions_list'), { projetDir: '/x', deps, journal });
  assert.equal(r.result.isError, true);
  assert.match(texte(r), /boum interne/);
  assert.doesNotMatch(JSON.stringify(r), /chemin\.js|at Object/);
});

test('un texte trop long est coupé avec mention de la coupe', async () => {
  await avecProjet(async (dir) => {
    writeFileSync(join(dir, '.aiad', 'intents', 'INTENT-901-long.md'), `# INTENT-901\n\n${'x'.repeat(PLAFOND_TEXTE + 5000)}`);
    const r = await traiterMessage(appel(1, 'aiad_intent_get', { id: 'INTENT-901' }), { projetDir: dir });
    assert.ok(texte(r).length < PLAFOND_TEXTE + 200);
    assert.match(texte(r), /texte coupé/);
  });
});

test('serialiser échappe U+2028 et U+2029 pour tenir sur une seule ligne', () => {
  const ligne = serialiser({ t: 'a\u2028b\u2029c\nd' });
  assert.ok(!/[\u2028\u2029\n]/.test(ligne));
  assert.equal(JSON.parse(ligne).t, 'a\u2028b\u2029c\nd');
});

// ─── Boucle stdio en mémoire ────────────────────────────────────────────────

function lancerEnMemoire(dir, deps) {
  const entree = new PassThrough();
  const sortie = new PassThrough();
  const journal = new PassThrough();
  let brut = '';
  sortie.on('data', (c) => { brut += c; });
  const fin = demarrerServeur({ projetDir: dir, entree, sortie, journal, deps });
  return { entree, fin, lignes: () => brut };
}

test('la boucle répond ligne à ligne, dans l\'ordre, et ne sort que du JSON', async () => {
  await avecProjet(async (dir) => {
    const s = lancerEnMemoire(dir);
    s.entree.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' })}\n`);
    s.entree.write(`${JSON.stringify(appel(2, 'aiad_intents_list'))}\n`);
    s.entree.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
    s.entree.write(`${JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'ping' })}\n`);
    s.entree.end();
    await s.fin;
    const lignes = s.lignes().split('\n').filter(Boolean);
    assert.equal(lignes.length, 3, 'la notification n\'a pas de réponse');
    assert.deepEqual(lignes.map((l) => JSON.parse(l).id), [1, 2, 3]);
    assert.ok(lignes.every((l) => JSON.parse(l).jsonrpc === '2.0'));
  });
});

test('un JSON invalide rend -32700 et le serveur continue', async () => {
  await avecProjet(async (dir) => {
    const s = lancerEnMemoire(dir);
    s.entree.write('{ pas du json\n');
    s.entree.write(`${JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'ping' })}\n`);
    s.entree.end();
    await s.fin;
    const [a, b] = s.lignes().split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.equal(a.error.code, -32700);
    assert.equal(a.id, null);
    assert.deepEqual(b, { jsonrpc: '2.0', id: 7, result: {} });
  });
});

test('une réponse ne contient aucun saut de ligne interne, même si le texte en contient', async () => {
  await avecProjet(async (dir) => {
    const s = lancerEnMemoire(dir);
    s.entree.write(`${JSON.stringify(appel(1, 'aiad_intent_get', { id: 'INTENT-900' }))}\n`);
    s.entree.end();
    await s.fin;
    const lignes = s.lignes().split('\n').filter(Boolean);
    assert.equal(lignes.length, 1);
    assert.match(JSON.parse(lignes[0]).result.content[0].text, /\n/);
  });
});

test('la boucle s\'arrête proprement quand l\'entrée se ferme sans rien recevoir', async () => {
  const s = lancerEnMemoire('/x');
  s.entree.end();
  await s.fin;
  assert.equal(s.lignes(), '');
});

// ─── Bout en bout : un vrai processus ───────────────────────────────────────

test('bout en bout : un processus Node répond à deux requêtes sur stdio', async () => {
  await avecProjet(async (dir) => {
    const lanceur = join(dir, 'lanceur.mjs');
    const module = join(RACINE, 'lib', 'mcp-server.js');
    writeFileSync(lanceur, `import { demarrerServeur } from ${JSON.stringify(`file://${module}`)};\nawait demarrerServeur({ projetDir: ${JSON.stringify(dir)} });\n`);
    const enfant = spawn(process.execPath, [lanceur], { stdio: ['pipe', 'pipe', 'pipe'] });
    let erreur = '';
    enfant.stderr.on('data', (c) => { erreur += c; });
    const lecteur = createInterface({ input: enfant.stdout });
    const recues = [];
    const deuxReponses = new Promise((ok) => lecteur.on('line', (l) => { recues.push(l); if (recues.length === 2) ok(); }));
    const delai = setTimeout(() => enfant.kill(), 20000);
    try {
      enfant.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } })}\n`);
      enfant.stdin.write(`${JSON.stringify(appel(2, 'aiad_intents_list'))}\n`);
      await deuxReponses;
      const [a, b] = recues.map((l) => JSON.parse(l));
      assert.equal(a.id, 1);
      assert.equal(a.result.serverInfo.name, 'aiad-sdd');
      assert.equal(b.id, 2);
      assert.equal(b.result.structuredContent.intents[0].id, 'INTENT-900');
      const code = new Promise((ok) => enfant.on('close', ok));
      enfant.stdin.end();
      assert.equal(await code, 0, `arrêt propre à la fermeture de stdin (stderr : ${erreur})`);
      assert.match(erreur, /prêt \(stdio\)/, 'les journaux vont sur stderr');
    } finally {
      clearTimeout(delai);
      enfant.kill();
    }
  });
});
