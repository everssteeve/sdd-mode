// Tests `lib/verify.js` — exécuteur déterministe de preuves.

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  executerVerify, lireConfigVerify, lirePreuve, etatPreuve, plafonnerSortie, horodatageCompact,
  PLAFOND_JOURNAL, SCHEMA_PREUVE,
  // alias EN
  runVerify, readVerifyConfig, readEvidence, evidenceState,
} from '../lib/verify.js';
import { sha256 } from '../lib/audit.js';

const SPEC = `---
id: SPEC-900-1
title: Démo
parent_intent: INTENT-900
status: draft
---

# SPEC-900-1-demo

**Intent parent** : INTENT-900

## 3. Critères d'Acceptation

- [ ] CA-001 — ça marche
`;
const HORLOGE = new Date('2026-12-12T10:15:00Z');
const dirs = [];

function projet({ config, spec = SPEC } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'aiad-verify-'));
  dirs.push(dir);
  mkdirSync(join(dir, '.aiad', 'specs'), { recursive: true });
  writeFileSync(join(dir, '.aiad', 'specs', 'SPEC-900-1-demo.md'), spec);
  if (config !== undefined) {
    writeFileSync(join(dir, '.aiad', 'verify.json'), typeof config === 'string' ? config : JSON.stringify(config));
  }
  return dir;
}

const ctl = (id, extra = {}) => ({ id, commande: `echo ${id}`, ...extra });
const ok = (sortie = 'ok\n') => ({ code: 0, signal: null, sortie, expire: false, dureeMs: 5 });
const ko = (code = 1) => ({ code, signal: null, sortie: 'boom\n', expire: false, dureeMs: 7 });

test.after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

test('lireConfigVerify : fichier absent → aucun contrôle, aucune erreur', () => {
  const dir = projet();
  assert.deepEqual(lireConfigVerify(dir), { controles: [], erreurs: [] });
});

test('lireConfigVerify : valeurs par défaut (obligatoire=true, delai_s=900)', () => {
  const dir = projet({ config: { controles: [ctl('tests')] } });
  const { controles, erreurs } = lireConfigVerify(dir);
  assert.deepEqual(erreurs, []);
  assert.deepEqual(controles[0], { id: 'tests', commande: 'echo tests', obligatoire: true, delai_s: 900 });
});

test('lireConfigVerify : JSON invalide → erreur lisible', () => {
  const dir = projet({ config: '{ pas du json' });
  const { controles, erreurs } = lireConfigVerify(dir);
  assert.deepEqual(controles, []);
  assert.match(erreurs[0], /verify\.json : JSON invalide/);
});

test('lireConfigVerify : id invalide, doublon, commande vide, délai invalide', () => {
  const dir = projet({
    config: {
      controles: [
        { id: 'Tests', commande: 'x' },
        ctl('a'), ctl('a'),
        { id: 'b', commande: '  ' },
        { id: 'c', commande: 'x', delai_s: 0 },
        { id: 'd', commande: 'x', delai_s: 1.5 },
        { id: 'e', commande: 'x', obligatoire: 'oui' },
      ],
    },
  });
  const { erreurs } = lireConfigVerify(dir);
  assert.equal(erreurs.length, 6);
  assert.ok(erreurs.some((e) => /« id »/.test(e)));
  assert.ok(erreurs.some((e) => /en double/.test(e)));
  assert.ok(erreurs.some((e) => /« commande »/.test(e)));
  assert.equal(erreurs.filter((e) => /« delai_s »/.test(e)).length, 2);
  assert.ok(erreurs.some((e) => /« obligatoire »/.test(e)));
});

test('executerVerify : aucun contrôle déclaré → JNSP et aucun dossier de preuve', () => {
  const dir = projet();
  const r = executerVerify(dir, 'SPEC-900-1', { runner: () => assert.fail('ne doit rien lancer'), maintenant: HORLOGE });
  assert.equal(r.verdict, 'JNSP');
  assert.equal(r.code, 2);
  assert.match(r.motifs[0], /aucun contrôle déclaré dans \.aiad\/verify\.json : rien n'a été vérifié/);
  assert.equal(existsSync(join(dir, '.aiad', 'evidence')), false);
});

test('executerVerify : liste de contrôles vide → JNSP', () => {
  const dir = projet({ config: { controles: [] } });
  const r = executerVerify(dir, 'SPEC-900-1', { runner: () => ok(), maintenant: HORLOGE });
  assert.equal(r.verdict, 'JNSP');
  assert.equal(existsSync(join(dir, '.aiad', 'evidence')), false);
});

test('executerVerify : configuration invalide → JNSP avec les erreurs, rien n\'est lancé', () => {
  const dir = projet({ config: { controles: [{ id: 'X', commande: '' }] } });
  const r = executerVerify(dir, 'SPEC-900-1', { runner: () => assert.fail('ne doit rien lancer') });
  assert.equal(r.code, 2);
  assert.equal(r.motifs.length, 2);
  assert.equal(existsSync(join(dir, '.aiad', 'evidence')), false);
});

test('executerVerify : SPEC introuvable → JNSP', () => {
  const dir = projet({ config: { controles: [ctl('tests')] } });
  const r = executerVerify(dir, 'SPEC-999-9', { runner: () => ok() });
  assert.equal(r.verdict, 'JNSP');
  assert.match(r.motifs[0], /SPEC introuvable/);
});

test('executerVerify : tous verts → PASS, journaux, preuve.json et derniere.json écrits', () => {
  const dir = projet({ config: { controles: [ctl('tests'), ctl('lint')] } });
  const appels = [];
  const runner = (p) => { appels.push(p); return ok(`sortie ${p.commande}\n`); };
  const r = executerVerify(dir, 'SPEC-900-1', { runner, maintenant: HORLOGE });

  assert.equal(r.verdict, 'PASS');
  assert.equal(r.code, 0);
  assert.deepEqual(appels.map((a) => a.commande), ['echo tests', 'echo lint']);
  assert.ok(appels.every((a) => a.cwd === dir && a.delaiMs === 900000));

  const base = join(dir, '.aiad', 'evidence', 'SPEC-900-1');
  assert.ok(r.dossier.endsWith(join('SPEC-900-1', '20261212T101500Z')));
  assert.deepEqual(readdirSync(r.dossier).sort(), ['lint.log', 'preuve.json', 'tests.log']);
  assert.equal(readFileSync(join(r.dossier, 'tests.log'), 'utf-8'), 'sortie echo tests\n');

  const preuve = JSON.parse(readFileSync(join(r.dossier, 'preuve.json'), 'utf-8'));
  assert.deepEqual(JSON.parse(readFileSync(join(base, 'derniere.json'), 'utf-8')), preuve);
  assert.equal(preuve.schema, SCHEMA_PREUVE);
  assert.equal(preuve.spec, 'SPEC-900-1');
  assert.equal(preuve.intent, 'INTENT-900');
  assert.equal(preuve.date, '2026-12-12T10:15:00.000Z');
  assert.match(preuve.empreinte_spec, /^sha256:[0-9a-f]{64}$/);
  assert.equal(preuve.outil.nom, 'aiad-sdd');
  assert.match(preuve.outil.version, /^\d+\.\d+\.\d+/);
  assert.equal(preuve.controles[0].journal, '.aiad/evidence/SPEC-900-1/20261212T101500Z/tests.log');
  assert.equal(preuve.controles[0].empreinte_sortie, sha256('sortie echo tests\n'));
  assert.equal(preuve.controles[0].obligatoire, true);
  assert.equal(preuve.verdict, 'PASS');
  // Hors dépôt git : pas de commit, propreté inconnue.
  assert.equal(preuve.commit, null);
  assert.equal(preuve.arbre_propre, null);
});

test('executerVerify : contrôle obligatoire rouge → FAIL (exit 1), les suivants sont quand même lancés', () => {
  const dir = projet({ config: { controles: [ctl('tests'), ctl('lint')] } });
  const vus = [];
  const runner = (p) => { vus.push(p.commande); return p.commande.includes('tests') ? ko(3) : ok(); };
  const r = executerVerify(dir, 'SPEC-900-1', { runner, maintenant: HORLOGE });
  assert.equal(r.verdict, 'FAIL');
  assert.equal(r.code, 1);
  assert.deepEqual(vus, ['echo tests', 'echo lint']);
  assert.match(r.motifs[0], /« tests » en échec : code 3/);
  assert.equal(r.preuve.controles[0].code, 3);
});

test('executerVerify : contrôle facultatif rouge seul → CONDITIONAL (exit 0)', () => {
  const dir = projet({ config: { controles: [ctl('tests'), ctl('audit', { obligatoire: false })] } });
  const runner = (p) => (p.commande.includes('audit') ? ko(1) : ok());
  const r = executerVerify(dir, 'SPEC-900-1', { runner, maintenant: HORLOGE });
  assert.equal(r.verdict, 'CONDITIONAL');
  assert.equal(r.code, 0);
  assert.match(r.motifs[0], /facultatif « audit »/);
});

test('executerVerify : obligatoire rouge + facultatif rouge → FAIL', () => {
  const dir = projet({ config: { controles: [ctl('tests'), ctl('audit', { obligatoire: false })] } });
  const r = executerVerify(dir, 'SPEC-900-1', { runner: () => ko(), maintenant: HORLOGE });
  assert.equal(r.verdict, 'FAIL');
  assert.equal(r.motifs.length, 2);
});

test('executerVerify : expiration d\'un contrôle obligatoire → FAIL, même avec un code 0', () => {
  const dir = projet({ config: { controles: [ctl('tests', { delai_s: 5 })] } });
  let delai;
  const runner = (p) => { delai = p.delaiMs; return { code: 0, signal: 'SIGTERM', sortie: '', expire: true, dureeMs: 5000 }; };
  const r = executerVerify(dir, 'SPEC-900-1', { runner, maintenant: HORLOGE });
  assert.equal(delai, 5000);
  assert.equal(r.verdict, 'FAIL');
  assert.match(r.motifs[0], /délai dépassé/);
  assert.equal(r.preuve.controles[0].expire, true);
});

test('executerVerify : un exécuteur qui lève une exception → contrôle en échec (code null), pas de plantage', () => {
  const dir = projet({ config: { controles: [ctl('tests')] } });
  const r = executerVerify(dir, 'SPEC-900-1', { runner: () => { throw new Error('kaboom'); }, maintenant: HORLOGE });
  assert.equal(r.verdict, 'FAIL');
  assert.equal(r.preuve.controles[0].code, null);
  assert.match(readFileSync(join(r.dossier, 'tests.log'), 'utf-8'), /kaboom/);
});

test('executerVerify : sortie > 1 Mo plafonnée dans le journal, empreinte sur la sortie complète', () => {
  const dir = projet({ config: { controles: [ctl('tests')] } });
  const enorme = `DEBUT\n${'x'.repeat(3 * 1024 * 1024)}\nFIN\n`;
  const r = executerVerify(dir, 'SPEC-900-1', { runner: () => ok(enorme), maintenant: HORLOGE });
  const journal = readFileSync(join(r.dossier, 'tests.log'), 'utf-8');
  assert.ok(statSync(join(r.dossier, 'tests.log')).size <= PLAFOND_JOURNAL + 200);
  assert.ok(journal.startsWith('DEBUT'));
  assert.ok(journal.endsWith('FIN\n'));
  assert.match(journal, /\[aiad-sdd\] sortie tronquée : \d+ octets omis/);
  assert.equal(r.preuve.controles[0].empreinte_sortie, sha256(enorme));
  assert.notEqual(r.preuve.controles[0].empreinte_sortie, sha256(journal));
});

test('plafonnerSortie : une sortie courte est conservée telle quelle', () => {
  assert.deepEqual(plafonnerSortie('abc'), { texte: 'abc', tronque: false });
});

test('horodatageCompact : UTC, sans séparateurs ni millisecondes', () => {
  assert.equal(horodatageCompact(new Date('2026-12-12T10:15:00.789Z')), '20261212T101500Z');
});

test('executerVerify : deux exécutions à la même seconde ne s\'écrasent pas', () => {
  const dir = projet({ config: { controles: [ctl('tests')] } });
  const a = executerVerify(dir, 'SPEC-900-1', { runner: () => ok(), maintenant: HORLOGE });
  const b = executerVerify(dir, 'SPEC-900-1', { runner: () => ok(), maintenant: HORLOGE });
  assert.notEqual(a.dossier, b.dossier);
  assert.ok(existsSync(join(a.dossier, 'preuve.json')) && existsSync(join(b.dossier, 'preuve.json')));
});

test('executerVerify : « seulement » limite les contrôles ; un obligatoire non lancé → JNSP, derniere.json intacte', () => {
  const dir = projet({ config: { controles: [ctl('tests'), ctl('lint')] } });
  executerVerify(dir, 'SPEC-900-1', { runner: () => ok('complet\n'), maintenant: HORLOGE });
  const avant = readFileSync(join(dir, '.aiad', 'evidence', 'SPEC-900-1', 'derniere.json'), 'utf-8');

  const vus = [];
  const r = executerVerify(dir, 'SPEC-900-1', {
    runner: (p) => { vus.push(p.commande); return ok('partiel\n'); },
    maintenant: new Date('2026-12-12T11:00:00Z'),
    seulement: ['lint'],
  });
  assert.deepEqual(vus, ['echo lint']);
  assert.equal(r.verdict, 'JNSP');
  assert.match(r.motifs.join(' '), /exécution partielle.*tests/);
  assert.equal(readFileSync(join(dir, '.aiad', 'evidence', 'SPEC-900-1', 'derniere.json'), 'utf-8'), avant);

  const inconnu = executerVerify(dir, 'SPEC-900-1', { runner: () => ok(), seulement: ['nope'] });
  assert.equal(inconnu.verdict, 'JNSP');
});

test('executerVerify : événement ajouté au journal d\'audit', () => {
  const dir = projet({ config: { controles: [ctl('tests')] } });
  executerVerify(dir, 'SPEC-900-1', { runner: () => ok(), maintenant: HORLOGE });
  const lignes = readFileSync(join(dir, '.aiad', 'audit', 'audit.jsonl'), 'utf-8').trim().split('\n');
  const ev = JSON.parse(lignes[0]);
  assert.equal(ev.artifact, '.aiad/evidence/SPEC-900-1/20261212T101500Z/preuve.json');
  assert.match(ev.hashApres, /^sha256:/);
});

test('executerVerify : journal d\'audit inaccessible → la commande réussit quand même', () => {
  const dir = projet({ config: { controles: [ctl('tests')] } });
  // `.aiad/audit` est un fichier : l'ajout au journal échoue.
  writeFileSync(join(dir, '.aiad', 'audit'), 'je ne suis pas un dossier');
  const r = executerVerify(dir, 'SPEC-900-1', { runner: () => ok(), maintenant: HORLOGE });
  assert.equal(r.verdict, 'PASS');
});

test('etatPreuve : absente, valide, périmée après modification de la SPEC, échec', () => {
  const dir = projet({ config: { controles: [ctl('tests')] } });
  assert.equal(etatPreuve(dir, 'SPEC-900-1').etat, 'absente');
  assert.equal(etatPreuve(dir, 'SPEC-900-1').valide, false);
  assert.equal(lirePreuve(dir, 'SPEC-900-1'), null);

  executerVerify(dir, 'SPEC-900-1', { runner: () => ok(), maintenant: HORLOGE });
  const valide = etatPreuve(dir, 'SPEC-900-1');
  assert.equal(valide.etat, 'valide');
  assert.equal(valide.valide, true);
  assert.equal(valide.preuve.verdict, 'PASS');
  assert.equal(lirePreuve(dir, 'SPEC-900-1').spec, 'SPEC-900-1');

  // Une case cochée ou un statut modifié ne périme pas la preuve…
  const chemin = join(dir, '.aiad', 'specs', 'SPEC-900-1-demo.md');
  writeFileSync(chemin, SPEC.replace('status: draft', 'status: approved').replace('- [ ] CA-001', '- [x] CA-001'));
  assert.equal(etatPreuve(dir, 'SPEC-900-1').etat, 'valide');
  // …un changement de contenu, si.
  writeFileSync(chemin, SPEC.replace('ça marche', 'ça marche autrement'));
  const perimee = etatPreuve(dir, 'SPEC-900-1');
  assert.equal(perimee.etat, 'perimee');
  assert.match(perimee.motifs[0], /la SPEC a changé/);

  writeFileSync(chemin, SPEC);
  executerVerify(dir, 'SPEC-900-1', { runner: () => ko(), maintenant: new Date('2026-12-12T12:00:00Z') });
  assert.equal(etatPreuve(dir, 'SPEC-900-1').etat, 'echec');
});

test('etatPreuve : CONDITIONAL → valide avec un avertissement ; SPEC inconnue ; fichier corrompu', () => {
  const dir = projet({ config: { controles: [ctl('tests'), ctl('audit', { obligatoire: false })] } });
  executerVerify(dir, 'SPEC-900-1', { runner: (p) => (p.commande.includes('audit') ? ko() : ok()), maintenant: HORLOGE });
  const e = etatPreuve(dir, 'SPEC-900-1');
  assert.equal(e.etat, 'valide');
  assert.match(e.motifs.join(' '), /avertissement/);

  assert.equal(etatPreuve(dir, 'SPEC-999-9').etat, 'inconnue');
  writeFileSync(join(dir, '.aiad', 'evidence', 'SPEC-900-1', 'derniere.json'), '{ cassé');
  assert.equal(etatPreuve(dir, 'SPEC-900-1').etat, 'inconnue');
});

test('etatPreuve et git : commit courant différent → motif informatif sans invalider', () => {
  const dir = projet({ config: { controles: [ctl('tests')] } });
  const g = (...args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: dir, encoding: 'utf-8' });
  assert.equal(g('init', '-q').status, 0);
  g('add', '.aiad/specs/SPEC-900-1-demo.md', '.aiad/verify.json');
  assert.equal(g('commit', '-q', '-m', 'init').status, 0);

  const r = executerVerify(dir, 'SPEC-900-1', { runner: () => ok(), maintenant: HORLOGE });
  assert.match(r.preuve.commit, /^[0-9a-f]{40}$/);
  assert.equal(r.preuve.arbre_propre, true, '.aiad/evidence est ignoré du calcul');

  writeFileSync(join(dir, 'autre.txt'), 'x');
  g('add', 'autre.txt');
  assert.equal(g('commit', '-q', '-m', 'suite').status, 0);
  const e = etatPreuve(dir, 'SPEC-900-1');
  assert.equal(e.etat, 'valide');
  assert.match(e.motifs.join(' '), /HEAD est/);

  writeFileSync(join(dir, 'sale.txt'), 'y');
  const r2 = executerVerify(dir, 'SPEC-900-1', { runner: () => ok(), maintenant: new Date('2026-12-12T13:00:00Z') });
  assert.equal(r2.preuve.arbre_propre, false);
});

test('vraie commande : `node -e "process.exit(0)"` → PASS', () => {
  const dir = projet({ config: { controles: [{ id: 'vrai-zero', commande: 'node -e "console.log(\'bonjour\'); process.exit(0)"' }] } });
  const r = executerVerify(dir, 'SPEC-900-1', { maintenant: HORLOGE });
  assert.equal(r.verdict, 'PASS');
  assert.equal(r.preuve.controles[0].code, 0);
  assert.match(readFileSync(join(r.dossier, 'vrai-zero.log'), 'utf-8'), /bonjour/);
});

test('vraie commande : `node -e "process.exit(3)"` → FAIL, code 3 conservé, stderr capté', () => {
  const dir = projet({ config: { controles: [{ id: 'vrai-trois', commande: 'node -e "console.error(\'erreur-stderr\'); process.exit(3)"' }] } });
  const r = executerVerify(dir, 'SPEC-900-1', { maintenant: HORLOGE });
  assert.equal(r.verdict, 'FAIL');
  assert.equal(r.code, 1);
  assert.equal(r.preuve.controles[0].code, 3);
  assert.match(readFileSync(join(r.dossier, 'vrai-trois.log'), 'utf-8'), /erreur-stderr/);
});

test('vraie commande : le délai est appliqué (expire=true)', () => {
  const dir = projet({ config: { controles: [{ id: 'lent', commande: 'node -e "setTimeout(()=>{}, 20000)"', delai_s: 1 }] } });
  const r = executerVerify(dir, 'SPEC-900-1', { maintenant: HORLOGE });
  assert.equal(r.verdict, 'FAIL');
  assert.equal(r.preuve.controles[0].expire, true);
});

test('alias EN pointent sur les mêmes fonctions', () => {
  assert.equal(runVerify, executerVerify);
  assert.equal(readVerifyConfig, lireConfigVerify);
  assert.equal(readEvidence, lirePreuve);
  assert.equal(evidenceState, etatPreuve);
});
