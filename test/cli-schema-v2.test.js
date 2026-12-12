// Tests `lib/cli-schema-v2.js` — schémas `--json` des commandes 2.0 (SPEC-040).

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { CATALOGUE_V2 } from '../lib/cli-schema-v2.js';
import { CATALOGUE } from '../lib/cli-schema.js';

const ATTENDUES = [
  'gate open', 'gate status', 'gate close', 'gate list',
  'verify', 'evidence pack', 'evidence check',
  'mission status', 'mission lot add', 'mission lot remove', 'mission budget',
  'mission stop-criteria', 'mission checkpoint-plan', 'mission plan', 'mission list',
];

test('CATALOGUE_V2 — décrit exactement les commandes 2.0 attendues', () => {
  assert.deepEqual(Object.keys(CATALOGUE_V2).sort(), [...ATTENDUES].sort());
});

test('CATALOGUE_V2 — chaque entrée porte un résumé et un schéma objet avec code, verdict et motifs', () => {
  for (const [cmd, entree] of Object.entries(CATALOGUE_V2)) {
    assert.ok(typeof entree.summary === 'string' && entree.summary.length > 0, `${cmd} : résumé`);
    assert.equal(entree.schema.type, 'object', `${cmd} : type`);
    for (const champ of ['code', 'verdict', 'motifs']) {
      assert.ok(entree.schema.required.includes(champ), `${cmd} : ${champ} requis`);
      assert.ok(entree.schema.properties[champ], `${cmd} : ${champ} décrit`);
    }
    assert.deepEqual(entree.schema.properties.code.enum, [0, 1, 2], `${cmd} : codes de sortie 0/1/2`);
  }
});

test('CATALOGUE — fusionne les entrées 2.0 sans en écraser ni en perdre', () => {
  for (const cmd of ATTENDUES) assert.equal(CATALOGUE[cmd], CATALOGUE_V2[cmd], cmd);
});
