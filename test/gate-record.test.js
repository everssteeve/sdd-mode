// Tests `lib/gate-record.js` — enregistrement de Gate lié à l'empreinte de la SPEC.
//
// @intent INTENT-040
// @spec SPEC-040-1-enregistrement-gate

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  cheminEnregistrement,
  fermerGate,
  irregularitesCommit,
  lireEnregistrement,
  listerGates,
  ouvrirGate,
  verifierGate,
  openGate,
} from '../lib/gate-record.js';
import { empreinteSpec } from '../lib/controle-humain.js';
import { lireLog } from '../lib/audit.js';

const ENV = {}; // environnement injecté : jamais celui de la machine
const MAINTENANT = new Date('2026-12-12T10:00:00.000Z');
const ID = 'SPEC-900-1';

function specContenu({ auteur = 'Alice Martin', extra = '' } = {}) {
  return [
    '---', `id: ${ID}`, 'title: Fixture', 'parent_intent: INTENT-900', 'status: draft', `author: ${auteur}`, '---', '',
    `# ${ID}-fixture`, '', '**Statut** : draft', '',
    '## 1. Contexte', '', 'Cette fixture décrit un comportement suffisamment long pour être jugée rédigée par le pré-contrôle.', '',
    "## 3. Critères d'Acceptation", '', '- [ ] CA-001 — Le comportement attendu est observable.', extra, '',
    '## Historique des modifications', '', '| Date | Changement |', '|------|------------|',
  ].join('\n');
}

function projet(contenu = specContenu(), nomFichier = `${ID}-fixture.md`) {
  const dir = mkdtempSync(join(tmpdir(), 'gate-record-'));
  mkdirSync(join(dir, '.aiad', 'specs'), { recursive: true });
  writeFileSync(join(dir, '.aiad', 'specs', nomFichier), contenu);
  return dir;
}

function avecProjet(fn, contenu) {
  const dir = projet(contenu);
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

const specPath = (dir) => join(dir, '.aiad', 'specs', `${ID}-fixture.md`);
const ouvrir = (dir, opts = {}) => ouvrirGate(dir, ID, { par: 'Bob Durand', sqs: 4, env: ENV, maintenant: MAINTENANT, ...opts });

// ─── Ouverture ──────────────────────────────────────────────────────────────

test('ouverture nominale : fichier écrit avec tous les champs et l\'empreinte de la SPEC', () => avecProjet((dir) => {
  const r = ouvrir(dir, { note: 'relue en entier' });
  assert.equal(r.code, 0);
  assert.equal(r.verdict, 'PASS');
  const chemin = cheminEnregistrement(dir, ID);
  assert.equal(r.chemin, chemin);
  const brut = readFileSync(chemin, 'utf-8');
  assert.ok(brut.endsWith('}\n'));
  assert.ok(brut.includes('\n  "schema"'));
  const e = JSON.parse(brut);
  assert.deepEqual(e, {
    schema: 'aiad-gate/1',
    spec: ID,
    chemin: `.aiad/specs/${ID}-fixture.md`,
    empreinte_spec: empreinteSpec(specContenu()),
    intent: 'INTENT-900',
    auteur_spec: 'Alice Martin',
    sqs: 4,
    ouvert_par: 'Bob Durand',
    date: '2026-12-12T10:00:00.000Z',
    profil: 'noyau',
    identite_git: null,
    precheck: 'PASS',
    note: 'relue en entier',
  });
  assert.deepEqual(lireEnregistrement(dir, ID), e);
  assert.equal(openGate, ouvrirGate);
}));

test('ouverture : un événement `created` est ajouté au journal d\'audit', () => avecProjet((dir) => {
  ouvrir(dir);
  const log = lireLog(dir);
  assert.equal(log.length, 1);
  assert.equal(log[0].action, 'created');
  assert.equal(log[0].artifact, `.aiad/gates/${ID}.json`);
  assert.equal(log[0].actor, 'Bob Durand');
  assert.equal(log[0].ts, '2026-12-12T10:00:00.000Z');
}));

test('ouverture : un journal inaccessible ne fait pas échouer l\'ouverture', () => avecProjet((dir) => {
  // `.aiad/audit` est un fichier : le journal ne peut pas être créé.
  writeFileSync(join(dir, '.aiad', 'audit'), 'pas un dossier');
  const r = ouvrir(dir);
  assert.equal(r.verdict, 'PASS');
  assert.ok(existsSync(cheminEnregistrement(dir, ID)));
}));

test('rouvrir une Gate déjà ouverte remplace l\'enregistrement (action `modified`)', () => avecProjet((dir) => {
  ouvrir(dir, { sqs: 4 });
  const r = ouvrir(dir, { sqs: 5, par: 'Carole Petit' });
  assert.equal(r.verdict, 'PASS');
  const e = lireEnregistrement(dir, ID);
  assert.equal(e.sqs, 5);
  assert.equal(e.ouvert_par, 'Carole Petit');
  assert.deepEqual(lireLog(dir).map((x) => x.action), ['created', 'modified']);
}));

test('l\'identité git est lue dans un dépôt jetable, null hors dépôt', () => avecProjet((dir) => {
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf-8' });
  git('init', '-q');
  git('config', 'user.name', 'Bob Durand');
  git('config', 'user.email', 'bob@example.test');
  ouvrir(dir);
  assert.deepEqual(lireEnregistrement(dir, ID).identite_git, { nom: 'Bob Durand', courriel: 'bob@example.test' });
}));

// ─── Refus ──────────────────────────────────────────────────────────────────

function refus(nom, opts, verdict, motif, contenu) {
  test(`refus : ${nom}`, () => avecProjet((dir) => {
    const r = ouvrir(dir, opts);
    assert.equal(r.verdict, verdict);
    assert.equal(r.code, verdict === 'FAIL' ? 1 : 2);
    assert.match(r.motifs.join(' '), motif);
    assert.equal(r.enregistrement, undefined);
    assert.equal(existsSync(cheminEnregistrement(dir, ID)), false);
  }, contenu));
}

refus('approbateur vide', { par: '  ' }, 'FAIL', /Approbateur absent/);
refus('SQS absent', { sqs: undefined }, 'FAIL', /SQS absent ou invalide/);
refus('SQS non entier', { sqs: 4.5 }, 'FAIL', /SQS absent ou invalide/);
refus('SQS hors plage', { sqs: 6 }, 'FAIL', /SQS absent ou invalide/);
refus('SQS en chaîne', { sqs: '4' }, 'FAIL', /SQS absent ou invalide/);
refus('SQS sous le seuil', { sqs: 3 }, 'FAIL', /la Gate reste fermée/);
refus('SPEC non rédigée (pré-contrôle FAIL)', {}, 'FAIL', /Gabarit non rempli|vide/, '---\nid: SPEC-900-1\n---\n\n# [NNN]\n');
refus('session d\'agent détectée', { env: { CLAUDECODE: '1' } }, 'FAIL', /humain.*CLAUDECODE/s);

test('refus : SPEC introuvable → JNSP, rien d\'écrit', () => avecProjet((dir) => {
  const r = ouvrirGate(dir, 'SPEC-404-1', { par: 'Bob', sqs: 5, env: ENV });
  assert.equal(r.code, 2);
  assert.equal(r.verdict, 'JNSP');
  assert.equal(existsSync(join(dir, '.aiad', 'gates')), false);
}));

test('refus : pré-contrôle JNSP (tableau de périmètre partiel) repris tel quel', () => {
  const partiel = specContenu({ extra: `\n## Périmètre d'exécution de l'agent\n\n| Élément | Déclaration |\n|---|---|\n| Isolation | conteneur |\n` });
  avecProjet((dir) => {
    const r = ouvrir(dir);
    assert.equal(r.verdict, 'JNSP');
    assert.equal(r.code, 2);
    assert.match(r.motifs.join(' '), /Ligne absente/);
    assert.equal(existsSync(cheminEnregistrement(dir, ID)), false);
  }, partiel);
});

test('profil régulé : approbateur = auteur refusé, approbateur distinct accepté', () => avecProjet((dir) => {
  const meme = ouvrir(dir, { profil: 'regule', par: 'alice  MARTIN' });
  assert.equal(meme.verdict, 'FAIL');
  assert.match(meme.motifs.join(' '), /séparation des tâches : l'approbateur n'est pas l'auteur/i);
  assert.equal(existsSync(cheminEnregistrement(dir, ID)), false);
  const autre = ouvrir(dir, { profil: 'regule', par: 'Bob Durand' });
  assert.equal(autre.verdict, 'PASS');
  assert.equal(lireEnregistrement(dir, ID).profil, 'regule');
}));

test('profil lu dans .aiad/config.yml quand l\'argument est absent', () => avecProjet((dir) => {
  writeFileSync(join(dir, '.aiad', 'config.yml'), 'profil: regule\n');
  assert.equal(ouvrir(dir, { par: 'Alice Martin' }).verdict, 'FAIL');
}));

test('profil noyau : l\'auteur peut ouvrir sa propre Gate', () => avecProjet((dir) => {
  assert.equal(ouvrir(dir, { par: 'Alice Martin' }).verdict, 'PASS');
}));

test('profil régulé sans auteur de SPEC → JNSP', () => avecProjet((dir) => {
  const r = ouvrir(dir, { profil: 'regule' });
  assert.equal(r.verdict, 'JNSP');
  assert.equal(existsSync(cheminEnregistrement(dir, ID)), false);
}, specContenu().replace('author: Alice Martin\n', '')));

// ─── Vérification ───────────────────────────────────────────────────────────

test('verifierGate : inconnue, absente, ouverte', () => avecProjet((dir) => {
  assert.equal(verifierGate(dir, 'SPEC-404-1').etat, 'inconnue');
  const absente = verifierGate(dir, ID);
  assert.deepEqual([absente.etat, absente.valide, absente.enregistrement], ['absente', false, null]);
  ouvrir(dir);
  const ok = verifierGate(dir, ID);
  assert.deepEqual([ok.etat, ok.valide], ['ouverte', true]);
  assert.equal(ok.spec.id, ID);
}));

test('SPEC modifiée après ouverture → invalidée, avec demande de réouverture humaine', () => avecProjet((dir) => {
  ouvrir(dir);
  writeFileSync(specPath(dir), specContenu({ extra: 'Une phrase ajoutée.' }));
  const v = verifierGate(dir, ID);
  assert.equal(v.etat, 'invalidee');
  assert.equal(v.valide, false);
  assert.match(v.motifs.join(' '), /a changé depuis l'approbation.*rouverte par un humain/);
}));

test('changer la ligne de statut ou cocher un critère laisse la Gate ouverte', () => avecProjet((dir) => {
  ouvrir(dir);
  const base = readFileSync(specPath(dir), 'utf-8');
  writeFileSync(specPath(dir), base.replace('status: draft', 'status: ready').replace('**Statut** : draft', '**Statut** : ready'));
  assert.equal(verifierGate(dir, ID).etat, 'ouverte');
  writeFileSync(specPath(dir), base.replace('- [ ] CA-001', '- [x] CA-001'));
  assert.equal(verifierGate(dir, ID).etat, 'ouverte');
}));

test('ajouter un critère d\'acceptation invalide la Gate', () => avecProjet((dir) => {
  ouvrir(dir);
  const base = readFileSync(specPath(dir), 'utf-8');
  writeFileSync(specPath(dir), base.replace('- [ ] CA-001 — Le comportement attendu est observable.', '- [ ] CA-001 — Le comportement attendu est observable.\n- [ ] CA-002 — Un second critère.'));
  assert.equal(verifierGate(dir, ID).etat, 'invalidee');
}));

test('JSON d\'enregistrement corrompu → lireEnregistrement null, état absente, aucune exception', () => avecProjet((dir) => {
  mkdirSync(join(dir, '.aiad', 'gates'), { recursive: true });
  writeFileSync(cheminEnregistrement(dir, ID), '{ pas du json');
  assert.equal(lireEnregistrement(dir, ID), null);
  const v = verifierGate(dir, ID);
  assert.equal(v.etat, 'absente');
  assert.match(v.motifs.join(' '), /illisible/);
}));

// ─── Vérification git (runner injecté) ──────────────────────────────────────

const SEP = '\x1f';
function runnerFixe(stdout, status = 0, porcelain = '') {
  const appels = [];
  // `git log` rend `stdout` ; `git status --porcelain` rend `porcelain` (arbre propre par défaut).
  const runner = (args, opts) => { appels.push({ args, opts }); return { status, stdout: args[0] === 'status' ? porcelain : stdout }; };
  runner.appels = appels;
  return runner;
}
const commit = ({ nom = 'Bob Durand', courriel = 'bob@example.test', sig = 'G', message = 'feat: open gate\n' } = {}) =>
  [nom, courriel, sig, message].join(SEP);

test('git: fichier non commité → irrégulière', () => avecProjet((dir) => {
  ouvrir(dir);
  const runner = runnerFixe('');
  const v = verifierGate(dir, ID, { git: true, runner });
  assert.equal(v.etat, 'irreguliere');
  assert.equal(v.valide, false);
  assert.match(v.motifs.join(' '), /pas encore commité/);
  assert.equal(runner.appels[0].args[0], 'log');
  assert.ok(runner.appels[0].args.includes(`.aiad/gates/${ID}.json`));
  assert.equal(runner.appels[0].opts.cwd, dir);
}));

test('git: commit co-signé par un agent → irrégulière', () => avecProjet((dir) => {
  ouvrir(dir);
  const message = 'feat: open gate\n\nCo-Authored-By: Claude Sonnet <noreply@anthropic.com>\n';
  const v = verifierGate(dir, ID, { git: true, runner: runnerFixe(commit({ message })) });
  assert.equal(v.etat, 'irreguliere');
  assert.match(v.motifs.join(' '), /co-signé par un agent/);
}));

test('git: auteur du commit correspondant à un agent → irrégulière', () => avecProjet((dir) => {
  ouvrir(dir);
  const v = verifierGate(dir, ID, { git: true, runner: runnerFixe(commit({ nom: 'dependabot[bot]', courriel: 'bot@example.test' })) });
  assert.equal(v.etat, 'irreguliere');
  assert.match(v.motifs.join(' '), /correspond à un agent/);
}));

test('git: un co-auteur humain ne rend pas la Gate irrégulière', () => avecProjet((dir) => {
  ouvrir(dir);
  const message = 'feat: open gate\n\nCo-Authored-By: Carole Petit <carole@example.test>\n';
  assert.equal(verifierGate(dir, ID, { git: true, runner: runnerFixe(commit({ message })) }).etat, 'ouverte');
}));

test('git: signature absente en profil régulé → irrégulière ; acceptée en noyau', () => avecProjet((dir) => {
  ouvrir(dir);
  const sortie = commit({ sig: 'N' });
  const regule = verifierGate(dir, ID, { git: true, profil: 'regule', runner: runnerFixe(sortie) });
  assert.equal(regule.etat, 'irreguliere');
  assert.match(regule.motifs.join(' '), /signature valide/);
  assert.equal(verifierGate(dir, ID, { git: true, profil: 'noyau', runner: runnerFixe(sortie) }).etat, 'ouverte');
  assert.equal(verifierGate(dir, ID, { git: true, profil: 'regule', runner: runnerFixe(commit({ sig: 'U' })) }).etat, 'ouverte');
}));

test('git: cas régulier → ouverte ; sans git:true le runner n\'est pas appelé', () => avecProjet((dir) => {
  ouvrir(dir);
  assert.equal(verifierGate(dir, ID, { git: true, runner: runnerFixe(commit()) }).etat, 'ouverte');
  const jamais = runnerFixe('');
  assert.equal(verifierGate(dir, ID, { runner: jamais }).etat, 'ouverte');
  assert.equal(jamais.appels.length, 0);
}));

test('git: l\'échec de git est signalé comme fichier non établi par un commit', () => avecProjet((dir) => {
  ouvrir(dir);
  assert.equal(verifierGate(dir, ID, { git: true, runner: runnerFixe('', 128) }).etat, 'irreguliere');
}));

test('git réel : commit d\'un dépôt jetable lu par le runner par défaut', () => avecProjet((dir) => {
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf-8' });
  git('init', '-q');
  git('config', 'user.name', 'Bob Durand');
  git('config', 'user.email', 'bob@example.test');
  git('config', 'commit.gpgsign', 'false');
  ouvrir(dir);
  assert.equal(verifierGate(dir, ID, { git: true }).etat, 'irreguliere'); // pas encore commité
  git('add', `.aiad/gates/${ID}.json`);
  git('commit', '-q', '-m', 'feat: open gate');
  assert.equal(verifierGate(dir, ID, { git: true }).etat, 'ouverte');
  assert.equal(verifierGate(dir, ID, { git: true, profil: 'regule' }).etat, 'irreguliere'); // non signé
}));

test('git: enregistrement modifié après son commit → irrégulière (runner injecté)', () => avecProjet((dir) => {
  ouvrir(dir);
  const runner = runnerFixe(commit(), 0, ` M .aiad/gates/${ID}.json\n`);
  const v = verifierGate(dir, ID, { git: true, runner });
  assert.equal(v.etat, 'irreguliere');
  assert.match(v.motifs.join(' '), /modifié après son dernier commit/);
  const statut = runner.appels.find((a) => a.args[0] === 'status');
  assert.deepEqual(statut.args, ['status', '--porcelain', '--', `.aiad/gates/${ID}.json`]);
  assert.equal(verifierGate(dir, ID, { git: true, runner: runnerFixe(commit(), 0) }).etat, 'ouverte');
}));

test('git: git status en échec → irrégulière (on ne présume pas l\'arbre propre)', () => avecProjet((dir) => {
  ouvrir(dir);
  const runner = (args) => (args[0] === 'status' ? { status: 128, stdout: '' } : { status: 0, stdout: commit() });
  const v = verifierGate(dir, ID, { git: true, runner });
  assert.equal(v.etat, 'irreguliere');
  assert.match(v.motifs.join(' '), /n'a pas pu être lu/);
}));

test('git réel : enregistrement commité puis modifié à la main → irrégulière', () => avecProjet((dir) => {
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf-8' });
  git('init', '-q');
  git('config', 'user.name', 'Bob Durand');
  git('config', 'user.email', 'bob@example.test');
  git('config', 'commit.gpgsign', 'false');
  ouvrir(dir);
  git('add', `.aiad/gates/${ID}.json`);
  git('commit', '-q', '-m', 'feat: open gate');
  assert.equal(verifierGate(dir, ID, { git: true }).etat, 'ouverte');
  const chemin = cheminEnregistrement(dir, ID);
  const enr = JSON.parse(readFileSync(chemin, 'utf-8'));
  writeFileSync(chemin, JSON.stringify({ ...enr, sqs: 5 }, null, 2) + '\n');
  const v = verifierGate(dir, ID, { git: true });
  assert.equal(v.etat, 'irreguliere');
  assert.match(v.motifs.join(' '), /modifié après son dernier commit/);
}));

test('irregularitesCommit : kilo et devin exigent une limite de mot (pas de faux positif sur un nom humain)', () => {
  const motifs = (nom, courriel = 'a@b.test') => irregularitesCommit({ auteurNom: nom, auteurCourriel: courriel, signature: 'G', message: '' }, 'noyau');
  for (const nom of ['Kilian Roux', 'Kilogram Labs', 'Devine Martin', 'Davina Devinette', 'Ana Kilometer']) {
    assert.deepEqual(motifs(nom), [], nom);
  }
  assert.deepEqual(motifs('Alice', 'kilian@example.test'), []);
  for (const nom of ['Kilo Code', 'kilo-bot', 'Devin AI', 'devin']) assert.equal(motifs(nom).length, 1, nom);
  assert.equal(motifs('Alice', 'devin@cognition.test').length, 1);
  const co = irregularitesCommit({ auteurNom: 'Alice', auteurCourriel: 'a@b.test', signature: 'G', message: 'x\n\nCo-Authored-By: Kilian Roux <k@x.test>\n' }, 'noyau');
  assert.deepEqual(co, []);
});

test('irregularitesCommit : motifs agent reconnus sans casse', () => {
  for (const nom of ['CLAUDE', 'GitHub Copilot', 'Cursor Agent', 'codex-bot', 'Kilo Code', 'OpenCode', 'Gemini', 'Devin AI', 'x[bot]']) {
    const m = irregularitesCommit({ auteurNom: nom, auteurCourriel: 'a@b.test', signature: 'G', message: '' }, 'noyau');
    assert.equal(m.length, 1, nom);
  }
  assert.deepEqual(irregularitesCommit({ auteurNom: 'Alice', auteurCourriel: 'a@b.test', signature: '', message: 'x' }, 'noyau'), []);
});

// ─── Fermeture ──────────────────────────────────────────────────────────────

test('fermerGate : ajoute `fermee`, la Gate passe à fermée, journalisé', () => avecProjet((dir) => {
  ouvrir(dir);
  const r = fermerGate(dir, ID, { par: 'Bob Durand', motif: 'périmètre revu', env: ENV, maintenant: new Date('2026-12-13T08:00:00.000Z') });
  assert.equal(r.verdict, 'PASS');
  assert.deepEqual(lireEnregistrement(dir, ID).fermee, { par: 'Bob Durand', date: '2026-12-13T08:00:00.000Z', motif: 'périmètre revu' });
  const v = verifierGate(dir, ID);
  assert.equal(v.etat, 'fermee');
  assert.equal(v.valide, false);
  assert.match(v.motifs.join(' '), /périmètre revu/);
  assert.deepEqual(lireLog(dir).map((x) => x.action), ['created', 'modified']);
}));

test('fermerGate : refusée sans enregistrement, sans auteur, ou depuis une session d\'agent', () => avecProjet((dir) => {
  assert.equal(fermerGate(dir, ID, { par: 'Bob', env: ENV }).verdict, 'FAIL');
  ouvrir(dir);
  const agent = fermerGate(dir, ID, { par: 'Bob', env: { CLAUDECODE: '1' } });
  assert.equal(agent.verdict, 'FAIL');
  assert.match(agent.motifs.join(' '), /CLAUDECODE/);
  assert.equal(fermerGate(dir, ID, { par: '', env: ENV }).verdict, 'FAIL');
  assert.equal(fermerGate(dir, 'SPEC-404-1', { par: 'Bob', env: ENV }).verdict, 'JNSP');
  assert.equal(lireEnregistrement(dir, ID).fermee, undefined);
}));

// ─── Inventaire ─────────────────────────────────────────────────────────────

test('listerGates : états de chaque SPEC, hors archive, gabarits et fichiers `_`', () => avecProjet((dir) => {
  const specs = join(dir, '.aiad', 'specs');
  const autre = specContenu().replaceAll(ID, 'SPEC-901-1');
  writeFileSync(join(specs, 'SPEC-901-1-autre.md'), autre);
  writeFileSync(join(specs, '_index.md'), '# index');
  writeFileSync(join(specs, 'spec-template.md'), '# gabarit');
  mkdirSync(join(specs, 'archive'));
  writeFileSync(join(specs, 'archive', 'SPEC-902-1-vieille.md'), autre.replaceAll('SPEC-901-1', 'SPEC-902-1'));
  ouvrir(dir);
  assert.deepEqual(listerGates(dir), [
    { spec: ID, etat: 'ouverte', ouvert_par: 'Bob Durand', date: '2026-12-12T10:00:00.000Z', sqs: 4 },
    { spec: 'SPEC-901-1', etat: 'absente', ouvert_par: null, date: null, sqs: null },
  ]);
}));

test('listerGates : projet sans SPEC → tableau vide', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gate-record-vide-'));
  try { assert.deepEqual(listerGates(dir), []); } finally { rmSync(dir, { recursive: true, force: true }); }
});
