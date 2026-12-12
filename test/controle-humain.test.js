// Tests `lib/controle-humain.js` — socle du contrôle humain (empreinte de SPEC,
// profil, détection de session d'agent).
//
// @intent INTENT-040
// @spec SPEC-040-1-enregistrement-gate

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  PROFILS,
  SEUIL_SQS,
  detecterSessionAgent,
  empreinteSpec,
  enteteSpec,
  identifiantSpec,
  lireProfil,
  memePersonne,
  normaliserSpec,
  refusSessionAgent,
  specFingerprint,
} from '../lib/controle-humain.js';

const SPEC = [
  '---', 'id: SPEC-900-1', 'status: draft', '---', '',
  '**Statut** : draft', '**SQS** : 4', '',
  '## Critères', '', '- [ ] CA-001 — Premier critère', '',
  '## Historique des modifications', '', '| 2026-01-01 | création |',
].join('\n');

function avecProjet(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'controle-humain-'));
  try { fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('normaliserSpec retire statut, SQS, historique et décoche les critères', () => {
  const n = normaliserSpec(SPEC);
  assert.ok(!n.includes('status:'));
  assert.ok(!n.includes('**Statut**'));
  assert.ok(!n.includes('**SQS**'));
  assert.ok(!n.includes('Historique'));
  assert.ok(n.includes('- [ ] CA-001'));
  assert.equal(normaliserSpec('- [x] a\n  * [X] b\n'), '- [ ] a\n  * [ ] b');
});

test('empreinteSpec est stable entre fins de ligne CRLF et LF', () => {
  assert.equal(empreinteSpec(SPEC.replace(/\n/g, '\r\n')), empreinteSpec(SPEC));
  assert.match(empreinteSpec(SPEC), /^sha256:[0-9a-f]{64}$/);
  assert.equal(specFingerprint, empreinteSpec);
});

test('empreinteSpec ignore statut et cases cochées mais pas un critère ajouté', () => {
  const base = empreinteSpec(SPEC);
  assert.equal(empreinteSpec(SPEC.replace('status: draft', 'status: ready')), base);
  assert.equal(empreinteSpec(SPEC.replace('- [ ] CA-001', '- [x] CA-001')), base);
  assert.notEqual(empreinteSpec(SPEC.replace('- [ ] CA-001 — Premier critère', '- [ ] CA-001 — Premier critère\n- [ ] CA-002 — Second')), base);
});

test('identifiantSpec lit le frontmatter puis le nom de fichier', () => {
  assert.equal(identifiantSpec('/x/SPEC-111-9-autre.md', SPEC), 'SPEC-900-1');
  assert.equal(identifiantSpec('/x/SPEC-040-1-enregistrement-gate.md', '# sans frontmatter'), 'SPEC-040-1');
  assert.equal(identifiantSpec('/x/notes.md', '# rien'), null);
});

test('enteteSpec lit le frontmatter author et parent_intent', () => {
  const contenu = '---\nid: SPEC-1-1\nauthor: Alice Martin\nparent_intent: INTENT-007\n---\n\ncorps';
  assert.deepEqual(enteteSpec(contenu), { auteur: 'Alice Martin', intent: 'INTENT-007' });
});

test('enteteSpec lit la forme **Auteur** et ignore le suffixe de rédaction', () => {
  const contenu = '# T\n\n**Intent parent** : INTENT-040\n**Auteur** : Steeve Evers *(rédaction : agent, 2026-12-12)*\n';
  assert.deepEqual(enteteSpec(contenu), { auteur: 'Steeve Evers', intent: 'INTENT-040' });
  assert.deepEqual(enteteSpec('rien'), { auteur: null, intent: null });
});

test('memePersonne ignore accents, casse et espaces superflus', () => {
  assert.equal(memePersonne('Éloïse  Dupont', 'eloise dupont'), true);
  assert.equal(memePersonne('Alice', 'Bob'), false);
  assert.equal(memePersonne('', ''), false);
  assert.equal(memePersonne(null, 'Alice'), false);
});

test('lireProfil : absent, regule, régulé, inconnu', () => {
  avecProjet((dir) => {
    assert.equal(lireProfil(dir), 'noyau');
    mkdirSync(join(dir, '.aiad'), { recursive: true });
    const ecrire = (c) => writeFileSync(join(dir, '.aiad', 'config.yml'), c);
    ecrire('profil: regule\n');
    assert.equal(lireProfil(dir), 'regule');
    ecrire('profil: régulé\n');
    assert.equal(lireProfil(dir), 'regule');
    ecrire('profil: n-importe-quoi\n');
    assert.equal(lireProfil(dir), 'noyau');
  });
  assert.deepEqual([...PROFILS], ['noyau', 'regule']);
  assert.equal(SEUIL_SQS, 4);
});

test('detecterSessionAgent : CLAUDECODE=1 détecté, valeur 0 ignorée', () => {
  assert.deepEqual(detecterSessionAgent({ CLAUDECODE: '1' }), { agent: true, indices: ['CLAUDECODE'] });
  assert.deepEqual(detecterSessionAgent({ CLAUDECODE: '0' }), { agent: false, indices: [] });
  assert.deepEqual(detecterSessionAgent({}), { agent: false, indices: [] });
  assert.equal(detecterSessionAgent({ AIAD_AGENT_SESSION: '1' }).agent, true);
  assert.match(refusSessionAgent(['CLAUDECODE']), /humain.*CLAUDECODE/s);
});
