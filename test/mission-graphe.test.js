// Tests du calcul pur d'une Mission : validation du contrat, vagues, empreinte,
// règles d'arrêt, progression. Aucun accès disque.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculerVagues, empreinteContrat, evaluerArret, progression, validerContrat } from '../lib/mission-graphe.js';

const losange = () => [
  { id: 'L1', spec: 'SPEC-1', titre: 'socle', depend: [] },
  { id: 'L2', spec: 'SPEC-2', titre: 'gauche', depend: ['L1'] },
  { id: 'L3', spec: 'SPEC-3', titre: 'droite', depend: ['L1'] },
  { id: 'L4', spec: 'SPEC-4', titre: 'fin', depend: ['L2', 'L3'] },
];

const contrat = (surcharge = {}) => ({
  id: 'MISSION-001',
  titre: 'Mission de test',
  intent: 'INTENT-040',
  statut: 'approuvee',
  lots: losange(),
  budget: { tokens_max: null, duree_max_h: 40, cout_max_eur: null },
  arret: { echecs_consecutifs_max: 3 },
  points_humains: [2],
  points_franchis: [],
  consommation: { tokens: 0, duree_h: 0, cout_eur: 0 },
  echecs_consecutifs: 0,
  ...surcharge,
});

test('calculerVagues : un losange donne trois vagues, dans l\'ordre de déclaration', () => {
  assert.deepEqual(calculerVagues(losange()), [['L1'], ['L2', 'L3'], ['L4']]);
});

test('calculerVagues : des lots indépendants tiennent dans une seule vague', () => {
  const lots = [{ id: 'A', spec: 'S', depend: [] }, { id: 'B', spec: 'S', depend: [] }, { id: 'C', spec: 'S' }];
  assert.deepEqual(calculerVagues(lots), [['A', 'B', 'C']]);
});

test('calculerVagues : un lot suit la plus tardive de ses dépendances', () => {
  const lots = [{ id: 'A', depend: ['C'] }, { id: 'B', depend: [] }, { id: 'C', depend: ['B'] }];
  assert.deepEqual(calculerVagues(lots), [['B'], ['C'], ['A']]);
});

test('calculerVagues : un cycle lève une erreur qui le nomme', () => {
  const lots = [{ id: 'A', depend: ['B'] }, { id: 'B', depend: ['C'] }, { id: 'C', depend: ['A'] }];
  assert.throws(() => calculerVagues(lots), /Cycle de dépendances : A → B → C → A/);
});

test('calculerVagues : une dépendance inconnue lève une erreur explicite', () => {
  assert.throws(() => calculerVagues([{ id: 'A', depend: ['Z'] }]), /lot inconnu : Z/);
});

test('validerContrat : un contrat correct ne produit aucune erreur', () => {
  assert.deepEqual(validerContrat(contrat()), []);
});

test('validerContrat : aucun lot', () => {
  assert.match(validerContrat(contrat({ lots: [], points_humains: [] })).join('\n'), /Aucun lot/);
});

test('validerContrat : identifiant de lot dupliqué ou hors format', () => {
  const doublon = validerContrat(contrat({ lots: [{ id: 'L1', spec: 'S-1' }, { id: 'L1', spec: 'S-2' }], points_humains: [] }));
  assert.ok(doublon.some((e) => /Lot L1 : identifiant en double/.test(e)));
  const format = validerContrat(contrat({ lots: [{ id: 'L 1/../x', spec: 'S-1' }], points_humains: [] }));
  assert.ok(format.some((e) => /hors format/.test(e)));
});

test('validerContrat : identifiant libre accepté (ni L<n> imposé)', () => {
  assert.deepEqual(validerContrat(contrat({ lots: [{ id: 'schema-db_2', spec: 'SPEC-9-1' }], points_humains: [] })), []);
});

test('validerContrat : lot sans SPEC', () => {
  const e = validerContrat(contrat({ lots: [{ id: 'L1', spec: '' }], points_humains: [] }));
  assert.ok(e.some((m) => /Lot L1 : aucune SPEC/.test(m)));
});

test('validerContrat : dépendance inconnue et dépendance sur soi-même', () => {
  const e = validerContrat(contrat({ lots: [{ id: 'L1', spec: 'S', depend: ['L1', 'Z'] }], points_humains: [] }));
  assert.ok(e.some((m) => /dépend de lui-même/.test(m)));
  assert.ok(e.some((m) => /dépendance inconnue « Z »/.test(m)));
});

test('validerContrat : un cycle est nommé', () => {
  const lots = [{ id: 'A', spec: 'S', depend: ['B'] }, { id: 'B', spec: 'S', depend: ['A'] }];
  const e = validerContrat(contrat({ lots, points_humains: [] }));
  assert.ok(e.some((m) => /Cycle de dépendances : A → B → A/.test(m)), e.join('\n'));
});

test('validerContrat : budget absent, vide ou non positif', () => {
  assert.ok(validerContrat(contrat({ budget: undefined })).some((e) => /Budget absent/.test(e)));
  const vide = { tokens_max: null, duree_max_h: null, cout_max_eur: null };
  assert.ok(validerContrat(contrat({ budget: vide })).some((e) => /Budget non fixé/.test(e)));
  assert.ok(validerContrat(contrat({ budget: { ...vide, tokens_max: 0 } })).some((e) => /tokens_max/.test(e)));
  assert.ok(validerContrat(contrat({ budget: { ...vide, cout_max_eur: -5 } })).some((e) => /cout_max_eur/.test(e)));
  assert.ok(validerContrat(contrat({ budget: { ...vide, duree_max_h: '40' } })).some((e) => /duree_max_h/.test(e)));
});

test('validerContrat : une seule dimension de budget suffit', () => {
  assert.deepEqual(validerContrat(contrat({ budget: { tokens_max: 1000000 } })), []);
});

test('validerContrat : echecs_consecutifs_max doit être un entier ≥ 1', () => {
  for (const mauvais of [0, 1.5, '3', null, undefined]) {
    const e = validerContrat(contrat({ arret: { echecs_consecutifs_max: mauvais } }));
    assert.ok(e.some((m) => /echecs_consecutifs_max/.test(m)), `valeur ${String(mauvais)}`);
  }
});

test('validerContrat : un point humain doit citer une vague existante', () => {
  const e = validerContrat(contrat({ points_humains: [2, 7] }));
  assert.ok(e.some((m) => /vague 7 n'existe pas \(le contrat compte 3 vagues\)/.test(m)), e.join('\n'));
  assert.ok(validerContrat(contrat({ points_humains: [0] })).some((m) => /numéro de vague/.test(m)));
});

test('validerContrat : mission illisible', () => {
  assert.equal(validerContrat(null).length, 1);
});

test('empreinteContrat : insensible à l\'avancement, à la consommation et à l\'ordre des clés', () => {
  const base = contrat();
  const avance = contrat({
    statut: 'en-cours', etats: { L1: 'verifie' }, consommation: { tokens: 9, duree_h: 3, cout_eur: 2 },
    echecs_consecutifs: 2, points_franchis: [{ vague: 2 }], approbation: { par: 'x' },
  });
  assert.equal(empreinteContrat(avance), empreinteContrat(base));
  const reordonne = { ...base, lots: base.lots.map((l) => ({ depend: [...l.depend].reverse(), titre: l.titre, spec: l.spec, id: l.id })) };
  assert.equal(empreinteContrat(reordonne), empreinteContrat(base));
  assert.match(empreinteContrat(base), /^sha256:[0-9a-f]{64}$/);
});

test('empreinteContrat : sensible au budget, à un lot ajouté, à un point humain retiré, aux arrêts', () => {
  const base = empreinteContrat(contrat());
  assert.notEqual(empreinteContrat(contrat({ budget: { tokens_max: null, duree_max_h: 80, cout_max_eur: null } })), base);
  assert.notEqual(empreinteContrat(contrat({ lots: [...losange(), { id: 'L5', spec: 'SPEC-5', depend: [] }] })), base);
  assert.notEqual(empreinteContrat(contrat({ points_humains: [] })), base);
  assert.notEqual(empreinteContrat(contrat({ arret: { echecs_consecutifs_max: 10 } })), base);
  assert.notEqual(empreinteContrat(contrat({ intent: 'INTENT-041' })), base);
});

const tous = (etat) => ({ L1: etat, L2: etat, L3: etat, L4: etat });

test('evaluerArret : aucun arrêt au départ', () => {
  assert.deepEqual(evaluerArret(contrat(), tous('a-faire')), []);
});

test('evaluerArret : budget atteint (consommation ≥ plafond), dimension par dimension', () => {
  const m = contrat({ budget: { tokens_max: 1000, duree_max_h: 40, cout_max_eur: null }, consommation: { tokens: 1000, duree_h: 39, cout_eur: 999 } });
  const r = evaluerArret(m, tous('a-faire'));
  assert.equal(r.length, 1);
  assert.equal(r[0].regle, 'budget');
  assert.match(r[0].motif, /tokens/);
});

test('evaluerArret : échecs consécutifs au seuil', () => {
  assert.deepEqual(evaluerArret(contrat({ echecs_consecutifs: 2 }), {}), []);
  assert.deepEqual(evaluerArret(contrat({ echecs_consecutifs: 3 }), {}).map((a) => a.regle), ['echecs']);
});

test('evaluerArret : point humain une fois la vague vérifiée, jusqu\'à son franchissement', () => {
  const m = contrat();
  assert.deepEqual(evaluerArret(m, { L1: 'verifie', L2: 'verifie', L3: 'a-verifier', L4: 'a-faire' }), []);
  const fin = { L1: 'verifie', L2: 'verifie', L3: 'verifie', L4: 'a-faire' };
  assert.deepEqual(evaluerArret(m, fin).map((a) => a.regle), ['point-humain']);
  assert.deepEqual(evaluerArret(contrat({ points_franchis: [{ vague: 2, par: 'h' }] }), fin), []);
});

test('evaluerArret : mission suspendue', () => {
  assert.deepEqual(evaluerArret(contrat({ statut: 'suspendue' }), {}).map((a) => a.regle), ['suspendue']);
});

test('progression : total, vérifiés, pourcentage et vagues', () => {
  const p = progression(contrat(), { L1: 'verifie', L2: 'en-cours', L3: 'verifie' });
  assert.equal(p.total, 4);
  assert.equal(p.verifies, 2);
  assert.equal(p.pourcentage, 50);
  assert.deepEqual(p.vagues.map((v) => [v.numero, v.terminee]), [[1, true], [2, false], [3, false]]);
  assert.deepEqual(p.vagues[1].lots, [{ id: 'L2', spec: 'SPEC-2', etat: 'en-cours' }, { id: 'L3', spec: 'SPEC-3', etat: 'verifie' }]);
  assert.equal(p.vagues[2].lots[0].etat, 'a-faire', 'un lot sans état est à faire');
});

test('progression : un contrat à cycle ne lève pas', () => {
  const m = contrat({ lots: [{ id: 'A', spec: 'S', depend: ['B'] }, { id: 'B', spec: 'S', depend: ['A'] }] });
  assert.deepEqual(progression(m, {}), { total: 2, verifies: 0, pourcentage: 0, vagues: [] });
});
