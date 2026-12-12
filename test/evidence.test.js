// Tests `lib/evidence.js` — dossier de preuves par changement.

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, appendFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  assemblerDossier, verifierDossier, empreinteDossier, SCHEMA_DOSSIER,
  // alias EN
  assembleDossier, verifyDossier,
} from '../lib/evidence.js';
import { executerVerify } from '../lib/verify.js';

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
const SECRET = 'un-secret-de-test-assez-long';
const dirs = [];

const gateOuverte = async () => ({
  valide: true, etat: 'ouverte', motifs: [],
  enregistrement: { ouvert_par: 'Steeve Evers', date: '2026-12-12T09:00:00Z', sqs: 4.5 },
});
const gateAbsente = async () => ({ valide: false, etat: 'absente', motifs: ['aucun enregistrement'], enregistrement: null });

function projet({ intent = true, gate = true, preuve = 'PASS' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'aiad-evidence-'));
  dirs.push(dir);
  mkdirSync(join(dir, '.aiad', 'specs'), { recursive: true });
  writeFileSync(join(dir, '.aiad', 'specs', 'SPEC-900-1-demo.md'), SPEC);
  if (intent) {
    mkdirSync(join(dir, '.aiad', 'intents'), { recursive: true });
    writeFileSync(join(dir, '.aiad', 'intents', 'INTENT-900-demo.md'), '# INTENT-900\nPourquoi.\n');
  }
  if (gate) {
    mkdirSync(join(dir, '.aiad', 'gates'), { recursive: true });
    writeFileSync(join(dir, '.aiad', 'gates', 'SPEC-900-1.json'), JSON.stringify({ spec: 'SPEC-900-1', ouvert_par: 'Steeve Evers' }));
  }
  if (preuve) {
    writeFileSync(join(dir, '.aiad', 'verify.json'), JSON.stringify({ controles: [{ id: 'tests', commande: 'npm test' }] }));
    const sortie = preuve === 'PASS' ? { code: 0 } : { code: 1 };
    executerVerify(dir, 'SPEC-900-1', {
      runner: () => ({ ...sortie, signal: null, sortie: 'résultat\n', expire: false, dureeMs: 3 }),
      maintenant: HORLOGE,
    });
  }
  return dir;
}

const assembler = (dir, extra = {}) => assemblerDossier(dir, 'SPEC-900-1', {
  maintenant: HORLOGE, secret: null, verifierGate: gateOuverte, ...extra,
});
const lireDossier = (dir) => JSON.parse(readFileSync(join(dir, '.aiad', 'evidence', 'SPEC-900-1', 'dossier.json'), 'utf-8'));
const ecrireDossier = (dir, d) => writeFileSync(join(dir, '.aiad', 'evidence', 'SPEC-900-1', 'dossier.json'), JSON.stringify(d, null, 2));
const specPath = (dir) => join(dir, '.aiad', 'specs', 'SPEC-900-1-demo.md');

test.after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

test('dossier complet → PASS, dossier.json écrit avec toutes les pièces', async () => {
  const dir = projet();
  const r = await assembler(dir);
  assert.equal(r.verdict, 'PASS');
  assert.equal(r.code, 0);
  assert.equal(r.complet, true);
  assert.deepEqual(r.manquants, []);
  assert.ok(existsSync(r.chemin));

  const d = lireDossier(dir);
  assert.equal(d.schema, SCHEMA_DOSSIER);
  assert.equal(d.spec, 'SPEC-900-1');
  assert.equal(d.intent, 'INTENT-900');
  assert.equal(d.profil, 'noyau');
  assert.equal(d.date, '2026-12-12T10:15:00.000Z');
  assert.deepEqual(d.pieces.map((p) => p.role), ['intent', 'spec', 'gate', 'preuve', 'journal:tests']);
  assert.ok(d.pieces.every((p) => p.present && /^sha256:[0-9a-f]{64}$/.test(p.sha256)));
  assert.equal(d.pieces[0].chemin, '.aiad/intents/INTENT-900-demo.md');
  assert.deepEqual(d.gate, { etat: 'ouverte', ouvert_par: 'Steeve Evers', date: '2026-12-12T09:00:00Z', sqs: 4.5 });
  assert.deepEqual(d.preuve, { verdict: 'PASS', date: '2026-12-12T10:15:00.000Z', commit: null });
  assert.equal(d.complet, true);
  assert.equal(d.signature, null);
  assert.equal(d.signe, false);
  assert.equal(d.empreinte_dossier, empreinteDossier(d.pieces));
});

test('Intent archivé : trouvé dans intents/archive', async () => {
  const dir = projet({ intent: false });
  mkdirSync(join(dir, '.aiad', 'intents', 'archive'), { recursive: true });
  writeFileSync(join(dir, '.aiad', 'intents', 'archive', 'INTENT-900-vieux.md'), '# vieux\n');
  const r = await assembler(dir);
  assert.equal(r.verdict, 'PASS');
  assert.equal(r.dossier.pieces[0].chemin, '.aiad/intents/archive/INTENT-900-vieux.md');
});

test('Gate absente → FAIL, dossier écrit quand même, manquant nommé', async () => {
  const dir = projet({ gate: false });
  const r = await assembler(dir, { verifierGate: gateAbsente });
  assert.equal(r.verdict, 'FAIL');
  assert.equal(r.code, 1);
  assert.equal(r.complet, false);
  assert.ok(r.manquants.includes('Gate absente'));
  assert.equal(lireDossier(dir).complet, false);
  assert.equal(lireDossier(dir).pieces.find((p) => p.role === 'gate').present, false);
});

test('Gate invalidée (présente mais non valide) → FAIL avec l\'état', async () => {
  const dir = projet();
  const r = await assembler(dir, {
    verifierGate: async () => ({ valide: false, etat: 'invalidee', motifs: ['la SPEC a changé'], enregistrement: { ouvert_par: 'S' } }),
  });
  assert.equal(r.verdict, 'FAIL');
  assert.match(r.manquants[0], /Gate non valide \(invalidee\) : la SPEC a changé/);
});

test('module gate-record indisponible et aucune injection → FAIL explicite, pas d\'exception', async () => {
  const dir = projet();
  const r = await assemblerDossier(dir, 'SPEC-900-1', {
    maintenant: HORLOGE, secret: null,
    verifierGate: async () => { throw new Error('indisponible'); },
  });
  assert.equal(r.verdict, 'FAIL');
  assert.match(r.manquants[0], /Gate non valide \(inconnue\).*indisponible/);
});

test('preuve périmée (SPEC modifiée après verify) → FAIL', async () => {
  const dir = projet();
  writeFileSync(specPath(dir), SPEC.replace('ça marche', 'ça marche autrement'));
  const r = await assembler(dir);
  assert.equal(r.verdict, 'FAIL');
  assert.ok(r.manquants.includes('preuve périmée : la SPEC a changé depuis l\'exécution'));
});

test('preuve absente et preuve en échec → FAIL', async () => {
  const sans = projet({ preuve: null });
  const a = await assembler(sans);
  assert.equal(a.verdict, 'FAIL');
  assert.match(a.manquants.join(' '), /preuve absente/);

  const rouge = projet({ preuve: 'FAIL' });
  const b = await assembler(rouge);
  assert.equal(b.verdict, 'FAIL');
  assert.match(b.manquants.join(' '), /preuve en échec : la dernière exécution a rendu FAIL/);
});

test('Intent absent ou non déclaré → FAIL', async () => {
  const dir = projet({ intent: false });
  const r = await assembler(dir);
  assert.equal(r.verdict, 'FAIL');
  assert.match(r.manquants[0], /Intent absent : aucun fichier INTENT-900-\*\.md/);
});

test('SPEC introuvable → JNSP, aucun dossier', async () => {
  const dir = projet();
  const r = await assemblerDossier(dir, 'SPEC-999-9', { maintenant: HORLOGE, secret: null, verifierGate: gateOuverte });
  assert.equal(r.verdict, 'JNSP');
  assert.equal(r.code, 2);
  assert.equal(r.dossier, null);
});

test('verifierDossier : dossier intact → PASS (non signé : information)', async () => {
  const dir = projet();
  await assembler(dir);
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'PASS');
  assert.equal(v.code, 0);
  assert.match(v.motifs[0], /non signé/);
});

test('verifierDossier : dossier absent → JNSP', () => {
  const dir = projet();
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'JNSP');
  assert.equal(v.code, 2);
});

test('verifierDossier : un journal modifié est détecté et nommé', async () => {
  const dir = projet();
  await assembler(dir);
  appendFileSync(join(dir, lireDossier(dir).pieces.find((p) => p.role === 'journal:tests').chemin), 'ligne ajoutée\n');
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'FAIL');
  assert.equal(v.code, 1);
  assert.ok(v.motifs.some((m) => m.startsWith('pièce journal:tests : modifiée')));
});

test('verifierDossier : un journal supprimé est détecté', async () => {
  const dir = projet();
  await assembler(dir);
  rmSync(join(dir, lireDossier(dir).pieces.find((p) => p.role === 'journal:tests').chemin));
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'FAIL');
  assert.ok(v.motifs.some((m) => m.startsWith('pièce journal:tests : supprimée')));
});

test('verifierDossier : SPEC modifiée → FAIL ; statut et cases cochées ne comptent pas', async () => {
  const dir = projet();
  await assembler(dir);
  writeFileSync(specPath(dir), SPEC.replace('status: draft', 'status: approved').replace('- [ ] CA-001', '- [x] CA-001'));
  assert.equal(verifierDossier(dir, 'SPEC-900-1', { secret: null }).verdict, 'PASS');
  writeFileSync(specPath(dir), SPEC.replace('ça marche', 'autre chose'));
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'FAIL');
  assert.ok(v.motifs.some((m) => m.startsWith('pièce spec : modifiée')));
});

test('verifierDossier : Intent et Gate modifiés → FAIL', async () => {
  const dir = projet();
  await assembler(dir);
  appendFileSync(join(dir, '.aiad', 'intents', 'INTENT-900-demo.md'), 'retouche\n');
  writeFileSync(join(dir, '.aiad', 'gates', 'SPEC-900-1.json'), '{"retouche":true}');
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'FAIL');
  assert.ok(v.motifs.some((m) => m.startsWith('pièce intent : modifiée')));
  assert.ok(v.motifs.some((m) => m.startsWith('pièce gate : modifiée')));
});

test('verifierDossier : preuve (derniere.json) modifiée → FAIL', async () => {
  const dir = projet({ preuve: 'FAIL' });
  await assembler(dir);
  const chemin = join(dir, '.aiad', 'evidence', 'SPEC-900-1', 'derniere.json');
  writeFileSync(chemin, readFileSync(chemin, 'utf-8').replace('"FAIL"', '"PASS"'));
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'FAIL');
  assert.ok(v.motifs.some((m) => m.startsWith('pièce preuve : modifiée')));
});

test('verifierDossier : dossier retouché à la main (empreinte de pièce changée) → FAIL', async () => {
  const dir = projet();
  await assembler(dir);
  const d = lireDossier(dir);
  d.pieces.find((p) => p.role === 'journal:tests').sha256 = `sha256:${'0'.repeat(64)}`;
  ecrireDossier(dir, d);
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'FAIL');
  assert.ok(v.motifs.some((m) => /empreinte du dossier/.test(m)));
});

test('verifierDossier : dossier incomplet retouché en « complet » → FAIL', async () => {
  const dir = projet({ gate: false });
  await assembler(dir, { verifierGate: gateAbsente });
  const d = lireDossier(dir);
  d.complet = true;
  ecrireDossier(dir, d);
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'FAIL');
  assert.ok(v.motifs.some((m) => /dossier retouché/.test(m)));
});

test('verifierDossier : résumé de preuve retouché (verdict) → FAIL', async () => {
  const dir = projet();
  await assembler(dir);
  const d = lireDossier(dir);
  d.preuve.verdict = 'CONDITIONAL';
  ecrireDossier(dir, d);
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'FAIL');
  assert.ok(v.motifs.some((m) => /résumé de la preuve/.test(m)));
});

test('verifierDossier : chemin de pièce hors du projet → FAIL', async () => {
  const dir = projet();
  await assembler(dir);
  const d = lireDossier(dir);
  d.pieces[0].chemin = '../../etc/passwd';
  d.empreinte_dossier = empreinteDossier(d.pieces);
  ecrireDossier(dir, d);
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'FAIL');
  assert.ok(v.motifs.some((m) => /hors du projet/.test(m)));
});

test('verifierDossier : JSON illisible → FAIL', async () => {
  const dir = projet();
  await assembler(dir);
  writeFileSync(join(dir, '.aiad', 'evidence', 'SPEC-900-1', 'dossier.json'), '{ cassé');
  assert.equal(verifierDossier(dir, 'SPEC-900-1', { secret: null }).verdict, 'FAIL');
});

test('signature : présente avec un secret, vérifiée avec la bonne clé', async () => {
  const dir = projet();
  await assembler(dir, { secret: SECRET });
  const d = lireDossier(dir);
  assert.equal(d.signe, true);
  assert.match(d.signature, /^hmac-sha256:[0-9a-f]{64}$/);
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: SECRET });
  assert.equal(v.verdict, 'PASS');
  assert.deepEqual(v.motifs, []);
});

test('signature : secret trop court → dossier non signé', async () => {
  const dir = projet();
  await assembler(dir, { secret: 'court' });
  assert.equal(lireDossier(dir).signe, false);
});

test('signature : mauvaise clé → FAIL', async () => {
  const dir = projet();
  await assembler(dir, { secret: SECRET });
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: 'une-autre-cle-tout-aussi-longue' });
  assert.equal(v.verdict, 'FAIL');
  assert.ok(v.motifs.some((m) => /signature invalide/.test(m)));
});

test('signature : champ retouché dans un dossier signé → FAIL ; signature retirée avec une clé fournie → FAIL', async () => {
  const dir = projet({ gate: false });
  await assembler(dir, { secret: SECRET, verifierGate: gateAbsente });
  const d = lireDossier(dir);
  d.manquants = [];
  d.complet = true;
  ecrireDossier(dir, d);
  assert.equal(verifierDossier(dir, 'SPEC-900-1', { secret: SECRET }).verdict, 'FAIL');

  const dir2 = projet();
  await assembler(dir2, { secret: SECRET });
  const d2 = lireDossier(dir2);
  d2.signature = null;
  d2.signe = false;
  ecrireDossier(dir2, d2);
  const v = verifierDossier(dir2, 'SPEC-900-1', { secret: SECRET });
  assert.equal(v.verdict, 'FAIL');
  assert.match(v.motifs.join(' '), /non signé/);
});

test('signature : dossier signé vérifié sans clé → JNSP (ne peut pas conclure), pas PASS', async () => {
  const dir = projet();
  await assembler(dir, { secret: SECRET });
  const v = verifierDossier(dir, 'SPEC-900-1', { secret: null });
  assert.equal(v.verdict, 'JNSP');
  assert.equal(v.code, 2);
});

test('assemblage avec le vrai module gate-record, s\'il existe (import dynamique par défaut)', async (t) => {
  if (!existsSync(new URL('../lib/gate-record.js', import.meta.url))) {
    t.skip('lib/gate-record.js pas encore livré');
    return;
  }
  const dir = projet();
  const r = await assemblerDossier(dir, 'SPEC-900-1', { maintenant: HORLOGE, secret: null });
  assert.ok(['PASS', 'FAIL'].includes(r.verdict));
  assert.ok(existsSync(r.chemin));
});

test('alias EN pointent sur les mêmes fonctions', () => {
  assert.equal(assembleDossier, assemblerDossier);
  assert.equal(verifyDossier, verifierDossier);
});
