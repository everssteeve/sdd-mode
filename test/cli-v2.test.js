// Tests `lib/cli-v2.js` — commandes gate, verify, evidence, mission, mcp.
//
// Le CLI est lancé en sous-processus avec un environnement construit de zéro
// (aucune variable d'agent, HOME jetable) : la session qui lance les tests
// peut être une session d'agent, ce qui ne doit pas les fausser. Aucune
// écriture hors des dossiers temporaires créés par chaque test.
//
// @intent INTENT-040
// @spec SPEC-040-1-enregistrement-gate
// @spec SPEC-040-2-preuves-verify
// @spec SPEC-040-3-missions
// @spec SPEC-040-4-serveur-mcp
// @verified-by test/cli-v2.test.js

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executerCommandeV2 } from '../lib/cli-v2.js';
import { INDICES_SESSION_AGENT } from '../lib/controle-humain.js';

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'aiad-sdd.js');
const ID = 'SPEC-900-1';

const SPEC = [
  '---', `id: ${ID}`, 'title: Fixture', 'parent_intent: INTENT-900', 'status: draft', 'author: Alice Martin', '---', '',
  `# ${ID}-essai`, '', '**Statut** : draft', '',
  '## 1. Contexte', '', 'Cette fixture décrit un comportement suffisamment long pour être jugée rédigée par le pré-contrôle.', '',
  "## 3. Critères d'Acceptation", '', '- [ ] CA-001 — Le comportement attendu est observable.', '',
  '## Historique des modifications', '', '| Date | Changement |', '|------|------------|',
].join('\n');

/** Projet jetable : Intent, SPEC et contrôle trivial. Rend le dossier et un nettoyeur. */
function projet() {
  const racine = mkdtempSync(join(tmpdir(), 'aiad-cli-v2-'));
  const dir = join(racine, 'projet');
  mkdirSync(join(dir, '.aiad', 'intents'), { recursive: true });
  mkdirSync(join(dir, '.aiad', 'specs'), { recursive: true });
  mkdirSync(join(racine, 'home'));
  writeFileSync(join(dir, '.aiad', 'intents', 'INTENT-900-essai.md'), '# INTENT-900\n');
  writeFileSync(join(dir, '.aiad', 'specs', `${ID}-essai.md`), SPEC);
  writeFileSync(join(dir, '.aiad', 'verify.json'), JSON.stringify({ controles: [{ id: 'trivial', commande: 'node --version' }] }));
  return { dir, home: join(racine, 'home'), nettoyer: () => rmSync(racine, { recursive: true, force: true }) };
}

/** Environnement humain : construit de zéro, sans aucun indice de session d'agent. */
function envHumain(home, extra = {}) {
  const env = { PATH: process.env.PATH, HOME: home, USERPROFILE: home, ...extra };
  for (const cle of INDICES_SESSION_AGENT) if (!(cle in extra)) assert.equal(env[cle], undefined);
  return env;
}

function cli(p, args, { env, input } = {}) {
  const r = spawnSync(process.execPath, [BIN, ...args], { cwd: p.dir, env: env ?? envHumain(p.home), encoding: 'utf-8', input, timeout: 60000 });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const avec = (fn) => async () => {
  const p = projet();
  try { await fn(p); } finally { p.nettoyer(); }
};

const json = (r) => JSON.parse(r.out);

/** Compose le contrat d'une mission par les commandes (le lot d'exemple L1 est remplacé par L2, seul lot). */
function composerContrat(p, idMission, { titre, budget }) {
  const mission = (...args) => cli(p, ['mission', ...args]);
  const lot = mission('lot', 'add', idMission, 'L2', '--spec', ID, '--title', titre);
  assert.equal(lot.code, 0, lot.err);
  assert.equal(mission('lot', 'remove', idMission, 'L1').code, 0);
  assert.equal(mission('budget', idMission, ...budget).code, 0);
  assert.equal(mission('stop-criteria', idMission, '--failures', '2').code, 0);
}

test('parcours complet : gate → verify → evidence → mission, en humain', avec((p) => {
  // Gate : absente (FAIL), ouverte par un humain, puis visible dans la liste.
  const avant = cli(p, ['gate', 'status', ID, '--json']);
  assert.equal(avant.code, 1);
  assert.equal(json(avant).etat, 'absente');

  const ouverture = cli(p, ['gate', 'open', ID, '--by', 'Bob Durand', '--sqs', '4', '--note', 'relue en entier']);
  assert.equal(ouverture.code, 0, ouverture.err);
  assert.match(ouverture.out, /Verdict : PASS/);
  assert.ok(existsSync(join(p.dir, '.aiad', 'gates', `${ID}.json`)));

  const statut = cli(p, ['gate', 'verify', ID, '--json']); // alias de status
  assert.equal(statut.code, 0);
  assert.deepEqual([json(statut).etat, json(statut).valide, json(statut).verdict], ['ouverte', true, 'PASS']);
  assert.deepEqual(json(cli(p, ['gate', 'list', '--json'])).gates.map((g) => [g.spec, g.etat, g.sqs]), [[ID, 'ouverte', 4]]);
  assert.match(cli(p, ['gate', 'list']).out, /SPEC-900-1\s+ouverte\s+Bob Durand \(SQS 4\/5\)/);

  // Mission : un brouillon invalide ne s'approuve pas ; une fois rempli, il s'approuve et propose le lot.
  const creation = cli(p, ['mission', 'new', '--title', 'Mission d\'essai', '--intent', 'INTENT-900', '--by', 'Alice Martin', '--json']);
  assert.equal(creation.code, 0, creation.err);
  const idMission = json(creation).id;
  assert.equal(idMission, 'MISSION-001');
  assert.equal(cli(p, ['mission', 'approve', idMission, '--by', 'Bob Durand']).code, 2); // contrat à remplir : JNSP

  composerContrat(p, idMission, { titre: 'lot unique', budget: ['--tokens', '1000'] });
  assert.equal(json(cli(p, ['mission', 'plan', idMission, '--json'])).verdict, 'PASS');

  assert.equal(cli(p, ['mission', 'approve', idMission, '--by', 'Bob Durand']).code, 0);
  assert.deepEqual(json(cli(p, ['mission', 'list', '--json'])).missions.map((x) => [x.id, x.statut]), [['MISSION-001', 'approuvee']]);

  // Approuvé, le contrat ne se compose plus : chaque commande de composition est refusée et rien n'est écrit.
  const fichier = join(p.dir, '.aiad', 'missions', readdirSync(join(p.dir, '.aiad', 'missions'))[0], 'mission.json');
  const approuve = readFileSync(fichier, 'utf-8');
  for (const args of [['lot', 'add', idMission, 'L2', '--spec', ID], ['lot', 'remove', idMission, 'L2'], ['budget', idMission, '--tokens', '9999'], ['stop-criteria', idMission, '--failures', '9'], ['checkpoint-plan', idMission, '1']]) {
    const r = cli(p, ['mission', ...args]);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, /ne se modifie plus/, args.join(' '));
  }
  assert.equal(readFileSync(fichier, 'utf-8'), approuve);
  assert.equal(json(cli(p, ['mission', 'plan', idMission, '--json'])).verdict, 'PASS'); // la lecture reste possible

  // Gate valide, preuve absente : le lot est proposé prêt.
  const suivant = cli(p, ['mission', 'next', idMission, '--json']);
  assert.equal(suivant.code, 0, suivant.err);
  assert.deepEqual(json(suivant).lots.map((l) => [l.id, l.pret]), [['L2', true]]);

  assert.equal(cli(p, ['mission', 'start', idMission, 'L2']).code, 0);

  // Verify : un contrôle trivial, preuve conservée.
  const verif = cli(p, ['verify', ID]);
  assert.equal(verif.code, 0, verif.err);
  assert.match(verif.out, /trivial : code 0/);
  assert.ok(existsSync(join(p.dir, '.aiad', 'evidence', ID, 'derniere.json')));
  assert.equal(json(cli(p, ['verify', ID, '--only', 'trivial', '--json'])).verdict, 'PASS');
  assert.equal(cli(p, ['verify', ID, '--only', 'inexistant']).code, 2); // JNSP : contrôle inconnu

  // Evidence : dossier complet puis vérifié.
  const pack = cli(p, ['evidence', 'pack', ID, '--json']);
  assert.equal(pack.code, 0, pack.err);
  assert.equal(json(pack).complet, true);
  assert.equal(cli(p, ['evidence', 'check', ID]).code, 0);
  assert.equal(cli(p, ['mission', 'log', idMission, '--tokens', '120', '--hours', '0.5', '--note', 'lot L2']).code, 0);
  assert.equal(json(cli(p, ['mission', 'status', idMission, '--json'])).consommation.tokens.valeur, 120);
  assert.equal(cli(p, ['mission', 'log', idMission, '--tokens', '-3']).code, 1); // une consommation ne se retranche pas
  const soumission = cli(p, ['mission', 'submit', idMission, 'L2', '--json']);
  assert.equal(soumission.code, 0, soumission.err);
  assert.equal(json(soumission).terminee, true);
  assert.match(cli(p, ['mission', 'status', idMission]).out, /terminee/);

  // Une pièce du dossier retouchée après l'assemblage est détectée.
  writeFileSync(join(p.dir, '.aiad', 'gates', `${ID}.json`), `${JSON.stringify({ ...JSON.parse(readFileSync(join(p.dir, '.aiad', 'gates', `${ID}.json`), 'utf-8')), sqs: 5 })}\n`);
  const retouche = cli(p, ['evidence', 'check', ID]);
  assert.equal(retouche.code, 1);
  assert.match(retouche.err, /pièce gate : modifiée/);

  // Fermeture de la Gate : état « fermee », donc FAIL.
  assert.equal(cli(p, ['gate', 'close', ID, '--by', 'Bob Durand', '--note', 'périmètre revu']).code, 0);
  const fermee = cli(p, ['gate', 'status', ID, '--json']);
  assert.equal(fermee.code, 1);
  assert.equal(json(fermee).etat, 'fermee');
}));

test('mission : suspend puis resume, abandon, checkpoint refusé hors point humain', avec((p) => {
  const idMission = json(cli(p, ['mission', 'new', '--title', 'Autre', '--intent', 'INTENT-900', '--by', 'Alice', '--json'])).id;
  composerContrat(p, idMission, { titre: 'lot', budget: ['--tokens', '10'] });
  assert.equal(cli(p, ['mission', 'approve', idMission, '--by', 'Bob']).code, 0);

  assert.equal(cli(p, ['mission', 'suspend', idMission, '--by', 'Bob']).code, 1); // motif obligatoire
  assert.equal(cli(p, ['mission', 'suspend', idMission, '--by', 'Bob', '--note', 'doute sur le périmètre']).code, 0);
  assert.equal(cli(p, ['mission', 'resume', idMission, '--by', 'Bob']).code, 0);
  assert.equal(cli(p, ['mission', 'checkpoint', idMission, '1', '--by', 'Bob']).code, 1); // pas un point humain
  assert.equal(cli(p, ['mission', 'abandon', idMission, '--by', 'Bob', '--note', 'plus utile']).code, 0);
  assert.equal(json(cli(p, ['mission', 'list', '--json'])).missions[0].statut, 'abandonnee');
  assert.equal(cli(p, ['mission', 'status', 'MISSION-404']).code, 2); // introuvable : JNSP
}));

test('mission : le contrat se compose par les commandes (lots, budget, point humain, arrêt), y compris en session d\'agent', avec((p) => {
  const agent = envHumain(p.home, { CLAUDECODE: '1' });
  const m = (...args) => cli(p, ['mission', ...args], { env: agent });
  const idMission = json(cli(p, ['mission', 'new', '--title', 'Composée', '--intent', 'INTENT-900', '--by', 'Alice', '--json'])).id;
  assert.match(cli(p, ['mission', 'new', '--title', 'Y', '--intent', 'INTENT-900', '--by', 'Alice']).out, /mission lot add/); // le gabarit indique la suite

  assert.equal(m('plan', idMission).code, 2); // gabarit : contrat incomplet
  assert.equal(m('lot', 'add', idMission, 'A', '--spec', ID, '--title', 'socle').code, 0);
  assert.equal(m('lot', 'add', idMission, 'B', '--spec', ID, '--after', 'A').code, 0);
  assert.equal(m('lot', 'add', idMission, 'C', '--spec', ID, '--after', 'A, B').code, 0);
  assert.equal(m('lot', 'add', idMission, 'D', '--spec', ID, '--after', 'inconnu').code, 1);
  assert.equal(m('lot', 'remove', idMission, 'A').code, 1); // B et C l'attendent
  assert.equal(m('lot', 'remove', idMission, 'L1').code, 0);
  assert.equal(m('checkpoint-plan', idMission, '4').code, 1); // il n'y a que 3 vagues
  assert.equal(m('checkpoint-plan', idMission, '2').code, 0);
  assert.equal(m('checkpoint-plan', idMission, '2', '--remove').code, 0);
  assert.equal(m('checkpoint-plan', idMission, '2', '--remove').code, 1); // plus déclaré
  assert.equal(m('checkpoint-plan', idMission, '3').code, 0);
  assert.equal(m('budget', idMission).code, 1); // aucune dimension
  assert.equal(m('budget', idMission, '--tokens', 'beaucoup').code, 1);
  assert.equal(m('budget', idMission, '--tokens', '5000', '--cost', '12.5').code, 0);
  assert.equal(m('stop-criteria', idMission, '--failures', '0').code, 1);
  assert.equal(m('stop-criteria', idMission, '--failures', '4').code, 0);
  for (const args of [['lot'], ['lot', 'add'], ['lot', 'add', idMission, 'E'], ['lot', 'inconnue', idMission, 'E'], ['budget'], ['checkpoint-plan', idMission], ['plan']]) {
    const r = m(...args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, /Usage|SPEC manquante|SPEC/, args.join(' '));
  }

  const plan = json(m('plan', idMission, '--json'));
  assert.equal(plan.verdict, 'PASS');
  assert.deepEqual(plan.vagues.map((v) => [v.numero, v.point_humain, v.lots.map((l) => l.id)]), [[1, false, ['A']], [2, false, ['B']], [3, true, ['C']]]);
  assert.deepEqual([plan.budget.tokens_max, plan.budget.cout_max_eur, plan.arret.echecs_consecutifs_max], [5000, 12.5, 4]);
  assert.match(m('plan', idMission).out, /vague 3 — point humain après cette vague/);

  // L'agent prépare, l'humain approuve : l'approbation reste refusée à l'agent.
  assert.equal(m('approve', idMission, '--by', 'Bob').code, 1);
  assert.equal(cli(p, ['mission', 'approve', idMission, '--by', 'Bob']).code, 0);
  assert.equal(m('budget', idMission, '--tokens', '9').code, 1);
}));

test('session d\'agent : les décisions humaines sont refusées, sans fichier écrit', avec((p) => {
  const agent = envHumain(p.home, { CLAUDECODE: '1' });
  const refus = cli(p, ['gate', 'open', ID, '--by', 'Bob Durand', '--sqs', '4'], { env: agent });
  assert.equal(refus.code, 1);
  assert.match(refus.err, /CLAUDECODE/);
  assert.match(refus.err, /appartient à un humain/);
  assert.equal(existsSync(join(p.dir, '.aiad', 'gates')), false);

  // La même commande, depuis un humain, ouvre la Gate ; l'agent ne peut alors ni la fermer ni approuver une mission.
  assert.equal(cli(p, ['gate', 'open', ID, '--by', 'Bob Durand', '--sqs', '4']).code, 0);
  const fermeture = cli(p, ['gate', 'close', ID, '--by', 'Bob Durand'], { env: agent });
  assert.equal(fermeture.code, 1);
  assert.equal(json(cli(p, ['gate', 'status', ID, '--json'])).etat, 'ouverte');

  const idMission = json(cli(p, ['mission', 'new', '--title', 'X', '--intent', 'INTENT-900', '--by', 'Alice', '--json'])).id;
  for (const sous of ['approve', 'resume', 'abandon']) {
    const r = cli(p, ['mission', sous, idMission, '--by', 'Bob', '--note', 'raison'], { env: agent });
    assert.equal(r.code, 1, sous);
    assert.match(r.err, /CLAUDECODE/, sous);
  }
  assert.equal(cli(p, ['mission', 'checkpoint', idMission, '1', '--by', 'Bob'], { env: agent }).code, 1);
}));

test('usage : sous-commande ou argument manquant → code 1 ; SPEC inconnue → JNSP (2)', avec((p) => {
  for (const args of [['gate'], ['gate', 'inconnue'], ['gate', 'open'], ['verify'], ['evidence'], ['evidence', 'pack'], ['mission'], ['mission', 'approve']]) {
    const r = cli(p, args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, /Usage/, args.join(' '));
  }
  assert.equal(cli(p, ['gate', 'status', 'SPEC-404-1']).code, 2);
  assert.equal(cli(p, ['verify', 'SPEC-404-1']).code, 2);
  assert.equal(cli(p, ['gate', 'open', ID, '--by', 'Bob', '--sqs', '3']).code, 1); // sous le seuil
  assert.equal(cli(p, ['gate', 'open', ID, '--by', 'Bob', '--sqs', 'quatre']).code, 1);
  assert.equal(cli(p, ['gate', 'open', ID, '--sqs', '4']).code, 1); // approbateur absent
  assert.equal(cli(p, ['--help']).code, 0);
}));

test('usage en processus : les flux et le dossier sont injectables, aucun process.exit', async () => {
  const p = projet();
  try {
    const flux = () => ({ buf: '', write(c) { this.buf += c; return true; } });
    const sortie = flux(); const erreur = flux();
    const code = await executerCommandeV2('gate', { positionals: ['open', ID], values: { by: 'Bob', sqs: '4' }, projetDir: p.dir, env: { AIAD_AGENT_SESSION: '1' }, sortie, erreur });
    assert.equal(code, 1);
    assert.equal(sortie.buf, '');
    assert.match(erreur.buf, /AIAD_AGENT_SESSION/);
    const ok = await executerCommandeV2('gate', { positionals: ['open', ID], values: { by: 'Bob', sqs: '4', json: true }, projetDir: p.dir, env: {}, sortie, erreur });
    assert.equal(ok, 0);
    assert.equal(JSON.parse(sortie.buf).verdict, 'PASS');
    await assert.rejects(() => executerCommandeV2('inconnue'), /inconnue/);
  } finally { p.nettoyer(); }
});

test('mcp : répond à tools/list sur stdin, uniquement du JSON-RPC sur stdout', avec((p) => {
  const requetes = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '0' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
  ];
  const r = cli(p, ['mcp'], { input: `${requetes.map((x) => JSON.stringify(x)).join('\n')}\n` });
  assert.equal(r.code, 0, r.err);
  const lignes = r.out.split('\n').filter((l) => l.trim() !== '');
  assert.equal(lignes.length, 2); // une réponse par requête (la notification n'en a pas) ; aucune autre sortie
  const reponses = lignes.map((l) => JSON.parse(l));
  assert.equal(reponses[0].id, 1);
  assert.equal(reponses[0].result.serverInfo.name, 'aiad-sdd');
  assert.equal(reponses[1].id, 2);
  assert.ok(Array.isArray(reponses[1].result.tools) && reponses[1].result.tools.length > 0);
  for (const outil of reponses[1].result.tools) assert.ok(outil.name && outil.inputSchema, outil.name);
  assert.match(r.err, /serveur .* prêt \(stdio\)/); // les journaux sont sur stderr
}));
