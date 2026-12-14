// Tests de la composition du contrat d'une Mission : lots, budget, arrêts,
// points humains, plan. Dossiers temporaires nettoyés ; horloge injectée.
//
// @intent INTENT-040
// @spec SPEC-040-3-missions
// @verified-by test/mission-contrat.test.js
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { approuverMission, creerMission, dossierMission, lireMission } from '../lib/mission.js';
import {
  ajouterLot, declarerPointHumain, fixerArret, fixerBudget, modifierContrat, planContrat, retirerLot, retirerPointHumain,
} from '../lib/mission-contrat.js';
import { validerContrat } from '../lib/mission-graphe.js';

const maintenant = () => new Date('2026-12-12T09:00:00.000Z');
let dir;
let id;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'aiad-mission-contrat-'));
  mkdirSync(join(dir, '.aiad', 'intents'), { recursive: true });
  mkdirSync(join(dir, '.aiad', 'specs'), { recursive: true });
  writeFileSync(join(dir, '.aiad', 'intents', 'INTENT-040-ambition.md'), '# INTENT-040\n');
  for (const s of ['SPEC-040-1-socle', 'SPEC-040-2-api']) writeFileSync(join(dir, '.aiad', 'specs', `${s}.md`), `# ${s}\n`);
  id = creerMission(dir, { titre: 'Essai', intent: 'INTENT-040', auteur: 'Alice', maintenant }).id;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const lots = () => lireMission(dir, id).lots.map((l) => l.id);
const journal = () => readFileSync(join(dossierMission(dir, id), 'journal.md'), 'utf-8');

/** Compose un contrat complet : L2 (SPEC-040-1), L3 (SPEC-040-2, après L2), budget, retrait du lot d'exemple. */
function composerComplet() {
  assert.equal(ajouterLot(dir, id, { id: 'L2', spec: 'SPEC-040-1', titre: 'socle', maintenant }).verdict, 'PASS');
  assert.equal(ajouterLot(dir, id, { id: 'L3', spec: 'SPEC-040-2', apres: ['L2'], maintenant }).verdict, 'PASS');
  assert.equal(retirerLot(dir, id, 'L1', { maintenant }).verdict, 'PASS');
  assert.equal(fixerBudget(dir, id, { tokens: 1000, duree_h: 8, maintenant }).verdict, 'PASS');
}

test('ajouterLot : ajoute le lot avec ses dépendances, son état initial et une ligne de journal', () => {
  const r = ajouterLot(dir, id, { id: 'L2', spec: 'SPEC-040-1', titre: 'socle', apres: ['L1', 'L1'], par: 'agent', maintenant });
  assert.equal(r.verdict, 'PASS', r.motifs.join(' '));
  const m = lireMission(dir, id);
  assert.deepEqual(m.lots[1], { id: 'L2', spec: 'SPEC-040-1', titre: 'socle', depend: ['L1'] });
  assert.equal(m.etats.L2, 'a-faire');
  assert.match(journal(), /Contrat \(brouillon\) : lot L2 \(SPEC-040-1\) ajouté, après L1 — par agent/);
});

test('ajouterLot : le lot d\'exemple du gabarit se remplace en réutilisant son identifiant, une seule fois', () => {
  const r = ajouterLot(dir, id, { id: 'L1', spec: 'SPEC-040-1', titre: 'socle', maintenant });
  assert.equal(r.verdict, 'PASS', r.motifs.join(' '));
  const m = lireMission(dir, id);
  assert.deepEqual(m.lots, [{ id: 'L1', spec: 'SPEC-040-1', titre: 'socle', depend: [] }]);
  assert.deepEqual(m.etats, { L1: 'a-faire' });
  assert.match(journal(), /lot L1 \(SPEC-040-1\) ajouté à la place du lot d'exemple/);
  // Un vrai lot, lui, ne se remplace pas.
  const encore = ajouterLot(dir, id, { id: 'L1', spec: 'SPEC-040-2', maintenant });
  assert.equal(encore.verdict, 'FAIL');
  assert.match(encore.motifs[0], /identifiant déjà pris/);
  assert.equal(lireMission(dir, id).lots[0].spec, 'SPEC-040-1');
});

test('ajouterLot : remplacer le lot d\'exemple garde sa place et les lots qui l\'attendent', () => {
  assert.equal(ajouterLot(dir, id, { id: 'L2', spec: 'SPEC-040-2', apres: ['L1'], maintenant }).verdict, 'PASS');
  assert.equal(ajouterLot(dir, id, { id: 'L1', spec: 'SPEC-040-1', maintenant }).verdict, 'PASS');
  assert.deepEqual(lireMission(dir, id).lots.map((l) => [l.id, l.spec, l.depend]), [['L1', 'SPEC-040-1', []], ['L2', 'SPEC-040-2', ['L1']]]);
});

test('retirerLot : le dernier lot d\'un brouillon se retire, le contrat reste incomplet et non approuvable', () => {
  const r = retirerLot(dir, id, 'L1', { maintenant });
  assert.equal(r.verdict, 'PASS', r.motifs.join(' '));
  assert.equal(r.valide, false);
  assert.ok(r.restant.some((e) => /Aucun lot/.test(e)));
  assert.deepEqual(lots(), []);
  assert.equal(fixerBudget(dir, id, { tokens: 1000, maintenant }).verdict, 'PASS');
  const refus = approuverMission(dir, id, { par: 'Bob', env: {}, maintenant });
  assert.equal(refus.verdict, 'JNSP');
  assert.equal(lireMission(dir, id).approbation, null);
  assert.ok(refus.motifs.some((e) => /Aucun lot/.test(e)), refus.motifs.join(' '));
  assert.equal(ajouterLot(dir, id, { id: 'L1', spec: 'SPEC-040-1', maintenant }).verdict, 'PASS');
  assert.deepEqual(validerContrat(lireMission(dir, id)), []);
});

test('ajouterLot : refuse sans rien écrire un doublon, un id hors format, une dépendance inconnue ou une SPEC vide', () => {
  assert.equal(ajouterLot(dir, id, { id: 'L8', spec: 'SPEC-040-1', maintenant }).verdict, 'PASS');
  const avant = readFileSync(join(dossierMission(dir, id), 'mission.json'), 'utf-8');
  for (const lot of [{ id: 'L8', spec: 'SPEC-040-2' }, { id: 'a b', spec: 'SPEC-040-1' }, { id: 'L9', spec: 'SPEC-040-1', apres: ['L404'] }, { id: 'L9', spec: ' ' }, { id: 'L9', spec: 'SPEC-040-1', apres: ['L9'] }, { spec: 'SPEC-040-1' }]) {
    const r = ajouterLot(dir, id, { ...lot, maintenant });
    assert.equal(r.verdict, 'FAIL', JSON.stringify(lot));
    assert.equal(r.code, 1);
    assert.ok(r.motifs.length > 0);
  }
  assert.equal(readFileSync(join(dossierMission(dir, id), 'mission.json'), 'utf-8'), avant);
});

test('retirerLot : refuse un lot inconnu ou encore attendu par un autre, accepte sinon et nettoie l\'état', () => {
  composerComplet();
  assert.deepEqual(lots(), ['L2', 'L3']);
  const attendu = retirerLot(dir, id, 'L2', { maintenant });
  assert.equal(attendu.verdict, 'FAIL');
  assert.match(attendu.motifs.join(' '), /encore attendu par L3/);
  assert.equal(retirerLot(dir, id, 'L404', { maintenant }).verdict, 'FAIL');
  assert.equal(retirerLot(dir, id, 'L3', { maintenant }).verdict, 'PASS');
  assert.deepEqual(Object.keys(lireMission(dir, id).etats), ['L2']);
});

test('fixerBudget : ne change que les dimensions données ; refuse zéro, négatif, NaN et l\'absence de dimension', () => {
  assert.equal(fixerBudget(dir, id, { tokens: 500, maintenant }).verdict, 'PASS');
  assert.equal(fixerBudget(dir, id, { cout_eur: 12.5, maintenant }).verdict, 'PASS');
  assert.deepEqual(lireMission(dir, id).budget, { tokens_max: 500, duree_max_h: null, cout_max_eur: 12.5 });
  for (const v of [0, -1, Number.NaN, Infinity]) assert.equal(fixerBudget(dir, id, { tokens: v, maintenant }).verdict, 'FAIL', String(v));
  assert.equal(fixerBudget(dir, id, { maintenant }).verdict, 'FAIL');
  assert.equal(lireMission(dir, id).budget.tokens_max, 500);
});

test('fixerArret : fixe le nombre d\'échecs consécutifs, refuse un entier < 1 ou non entier', () => {
  assert.equal(fixerArret(dir, id, { echecs_consecutifs_max: 5, maintenant }).verdict, 'PASS');
  assert.deepEqual(lireMission(dir, id).arret, { echecs_consecutifs_max: 5 });
  for (const v of [0, 1.5, Number.NaN, undefined]) assert.equal(fixerArret(dir, id, { echecs_consecutifs_max: v, maintenant }).verdict, 'FAIL', String(v));
  assert.equal(lireMission(dir, id).arret.echecs_consecutifs_max, 5);
});

test('points humains : déclarés triés, jamais en double, refusés au-delà des vagues, retirables', () => {
  composerComplet(); // L2 puis L3 : deux vagues
  assert.equal(declarerPointHumain(dir, id, 2, { maintenant }).verdict, 'PASS');
  assert.equal(declarerPointHumain(dir, id, 1, { maintenant }).verdict, 'PASS');
  assert.deepEqual(lireMission(dir, id).points_humains, [1, 2]);
  assert.equal(declarerPointHumain(dir, id, 1, { maintenant }).verdict, 'FAIL'); // déjà déclaré
  const hors = declarerPointHumain(dir, id, 3, { maintenant });
  assert.equal(hors.verdict, 'FAIL');
  assert.match(hors.motifs.join(' '), /la vague 3 n'existe pas/);
  for (const v of ['x', 0, -2, 1.5]) assert.equal(declarerPointHumain(dir, id, v, { maintenant }).verdict, 'FAIL', String(v));
  // retirer un lot qui ferait disparaître une vague pointée est refusé tant que le point existe
  assert.equal(retirerLot(dir, id, 'L3', { maintenant }).verdict, 'FAIL');
  assert.equal(retirerPointHumain(dir, id, 2, { maintenant }).verdict, 'PASS');
  assert.equal(retirerPointHumain(dir, id, 2, { maintenant }).verdict, 'FAIL'); // plus déclaré
  assert.deepEqual(lireMission(dir, id).points_humains, [1]);
});

test('planContrat : JNSP tant que le contrat est incomplet, FAIL si une SPEC manque, PASS sinon ; vagues calculées', () => {
  const brouillon = planContrat(dir, id);
  assert.equal(brouillon.verdict, 'JNSP');
  assert.ok(brouillon.erreurs.some((e) => /Budget non fixé/.test(e)));
  composerComplet();
  declarerPointHumain(dir, id, 1, { maintenant });
  const plan = planContrat(dir, id);
  assert.equal(plan.verdict, 'PASS', plan.motifs.join(' '));
  assert.deepEqual(plan.vagues.map((v) => [v.numero, v.point_humain, v.lots.map((l) => l.id)]), [[1, true, ['L2']], [2, false, ['L3']]]);
  assert.deepEqual(plan.budget, { tokens_max: 1000, duree_max_h: 8, cout_max_eur: null });
  ajouterLot(dir, id, { id: 'L4', spec: 'SPEC-999-9', maintenant });
  assert.equal(planContrat(dir, id).verdict, 'FAIL');
  assert.deepEqual(planContrat(dir, id).specs_absentes, ['Lot L4 : la SPEC SPEC-999-9 n\'existe pas dans .aiad/specs/.']);
  assert.equal(planContrat(dir, 'MISSION-404').verdict, 'JNSP');
});

test('un contrat composé par ces fonctions est valide, s\'approuve, puis ne se modifie plus', () => {
  composerComplet();
  assert.deepEqual(validerContrat(lireMission(dir, id)), []);
  assert.equal(approuverMission(dir, id, { par: 'Bob', env: {}, maintenant }).verdict, 'PASS');
  const avant = readFileSync(join(dossierMission(dir, id), 'mission.json'), 'utf-8');
  const journalAvant = journal();
  const refus = [
    ajouterLot(dir, id, { id: 'L9', spec: 'SPEC-040-1', maintenant }),
    retirerLot(dir, id, 'L3', { maintenant }),
    fixerBudget(dir, id, { tokens: 9999, maintenant }),
    fixerArret(dir, id, { echecs_consecutifs_max: 9, maintenant }),
    declarerPointHumain(dir, id, 1, { maintenant }),
    retirerPointHumain(dir, id, 1, { maintenant }),
  ];
  for (const r of refus) {
    assert.equal(r.verdict, 'FAIL');
    assert.equal(r.code, 1);
    assert.match(r.motifs.join(' '), /ne se modifie plus/);
  }
  assert.equal(readFileSync(join(dossierMission(dir, id), 'mission.json'), 'utf-8'), avant);
  assert.equal(journal(), journalAvant);
});

test('un brouillon dont mission.json porte déjà une approbation n\'est pas recomposable', () => {
  composerComplet();
  const m = lireMission(dir, id);
  m.approbation = { par: 'Bob', date: '2026-12-12', empreinte_contrat: 'sha256:x' };
  assert.equal(modifierContrat(m, { action: 'fixer-budget', tokens: 1 }).verdict, 'FAIL');
});

test('modifierContrat est pur : la mission reçue n\'est pas modifiée ; opération inconnue refusée', () => {
  const m = lireMission(dir, id);
  const copie = structuredClone(m);
  const r = modifierContrat(m, { action: 'ajouter-lot', id: 'L2', spec: 'SPEC-040-1' });
  assert.equal(r.verdict, 'PASS');
  assert.deepEqual(m, copie);
  assert.equal(r.mission.lots.length, 2);
  assert.equal(modifierContrat(m, { action: 'inconnue' }).verdict, 'FAIL');
  assert.equal(modifierContrat(null, {}).verdict, 'FAIL');
});

test('mission introuvable : JNSP, sans exception', () => {
  assert.equal(ajouterLot(dir, 'MISSION-404', { id: 'L2', spec: 'SPEC-040-1' }).verdict, 'JNSP');
  assert.equal(fixerBudget(dir, 'MISSION-404', { tokens: 1 }).code, 2);
});
