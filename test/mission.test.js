// Tests des Missions : création, approbation, état faisant foi, vagues, arrêts,
// journal. Dossiers temporaires nettoyés ; horloge, environnement, Gate et
// preuves injectés (aucune dépendance aux modules voisins).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  abandonnerMission, approuverMission, consigner, creerMission, demarrerLot, dossierMission, etatApprobation,
  etatMission, etatsDerives, franchirPoint, listerMissions, lireMission, prochainNumero, prochainsLots,
  reprendreMission, soumettreLot, suspendreMission,
} from '../lib/mission.js';

const HUMAIN = {};
const AGENT = { CLAUDECODE: '1' };
let horloge;
const maintenant = () => new Date(horloge);

let dir;
let gates;
let preuves;
const deps = () => ({
  verifierGate: (_d, spec) => (gates.has(spec) ? { valide: true, etat: 'ouverte', motifs: [] } : { valide: false, etat: 'absente', motifs: [`Aucune Gate pour ${spec}`] }),
  etatPreuve: (_d, spec) => (preuves.has(spec) ? { valide: true, etat: 'valide', motifs: [], preuve: {} } : { valide: false, etat: 'absente', motifs: [`Aucune preuve pour ${spec}`] }),
});

beforeEach(() => {
  horloge = '2026-12-12T09:00:00.000Z';
  gates = new Set();
  preuves = new Set();
  dir = mkdtempSync(join(tmpdir(), 'aiad-mission-'));
  mkdirSync(join(dir, '.aiad', 'intents'), { recursive: true });
  mkdirSync(join(dir, '.aiad', 'specs'), { recursive: true });
  writeFileSync(join(dir, '.aiad', 'intents', 'INTENT-040-ambition.md'), '# INTENT-040\n');
  for (const s of ['SPEC-040-1-socle', 'SPEC-040-2-api', 'SPEC-040-3']) writeFileSync(join(dir, '.aiad', 'specs', `${s}.md`), `# ${s}\n`);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const chemin = (id) => join(dossierMission(dir, id), 'mission.json');
const ecrire = (id, mission) => writeFileSync(chemin(id), JSON.stringify(mission, null, 2));
const journal = (id) => readFileSync(join(dossierMission(dir, id), 'journal.md'), 'utf-8');

/** Mission au contrat valide : vague 1 = L1, L2 ; vague 2 = L3 ; point humain après la vague 1. */
function missionValide() {
  const c = creerMission(dir, { titre: 'Mission d\'essai', intent: 'INTENT-040', auteur: 'Steeve Evers', maintenant });
  assert.equal(c.verdict, 'PASS');
  const m = lireMission(dir, c.id);
  m.lots = [
    { id: 'L1', spec: 'SPEC-040-1', titre: 'socle', depend: [] },
    { id: 'L2', spec: 'SPEC-040-2', titre: 'api', depend: [] },
    { id: 'L3', spec: 'SPEC-040-3', titre: 'ui', depend: ['L1', 'L2'] },
  ];
  m.etats = { L1: 'a-faire', L2: 'a-faire', L3: 'a-faire' };
  m.budget = { tokens_max: 1000, duree_max_h: 40, cout_max_eur: null };
  m.points_humains = [1];
  ecrire(c.id, m);
  return c.id;
}

function missionApprouvee() {
  const id = missionValide();
  assert.equal(approuverMission(dir, id, { par: 'Marie', env: HUMAIN, maintenant }).verdict, 'PASS');
  return id;
}

/** Fait vérifier une SPEC : Gate ouverte, preuve valide. */
const verifier = (...specs) => specs.forEach((s) => { gates.add(s); preuves.add(s); });

test('creerMission : refusée sans fichier d\'Intent, sans auteur ou sans titre', () => {
  const sansIntent = creerMission(dir, { titre: 'X', intent: 'INTENT-099', auteur: 'Steeve', maintenant });
  assert.equal(sansIntent.verdict, 'FAIL');
  assert.equal(sansIntent.code, 1);
  assert.match(sansIntent.motifs.join(' '), /INTENT-099/);
  assert.equal(creerMission(dir, { titre: 'X', intent: 'INTENT-040', auteur: '  ', maintenant }).verdict, 'FAIL');
  assert.equal(creerMission(dir, { titre: '', intent: 'INTENT-040', auteur: 'S', maintenant }).verdict, 'FAIL');
  assert.deepEqual(listerMissions(dir), []);
});

test('creerMission : crée un gabarit invalide, un journal, et numérote', () => {
  const r = creerMission(dir, { titre: 'Mon Ambition à Évaluer', intent: 'INTENT-040', auteur: 'Steeve', maintenant });
  assert.equal(r.verdict, 'PASS');
  assert.equal(r.id, 'MISSION-001');
  assert.equal(r.dossier, 'MISSION-001-mon-ambition-a-evaluer');
  const m = lireMission(dir, 'MISSION-001');
  assert.equal(m.schema, 'aiad-mission/1');
  assert.equal(m.statut, 'brouillon');
  assert.equal(m.date, '2026-12-12');
  assert.equal(m.approbation, null);
  assert.match(journal('MISSION-001'), /^- 2026-12-12T09:00:00\.000Z — Mission créée par Steeve/m);
  assert.equal(prochainNumero(dir), '002');
  assert.equal(creerMission(dir, { titre: 'Autre', intent: 'INTENT-040', auteur: 'S', maintenant }).id, 'MISSION-002');
  assert.deepEqual(listerMissions(dir).map((x) => [x.id, x.statut, x.lots]), [['MISSION-001', 'brouillon', 1], ['MISSION-002', 'brouillon', 1]]);
});

test('lireMission : accepte l\'identifiant court ou le nom du dossier ; null si absente ou JSON corrompu', () => {
  const id = missionValide();
  assert.equal(lireMission(dir, id).id, 'MISSION-001');
  assert.equal(lireMission(dir, 'MISSION-001-mission-d-essai').id, 'MISSION-001');
  assert.equal(lireMission(dir, 'MISSION-009'), null);
  assert.equal(lireMission(dir, '../../etc'), null);
  writeFileSync(chemin(id), '{ ceci n\'est pas du JSON');
  assert.equal(lireMission(dir, id), null);
  assert.equal(listerMissions(dir)[0].statut, 'illisible');
});

test('approuverMission : refusée depuis une session d\'agent, rien n\'est écrit', () => {
  const id = missionValide();
  const r = approuverMission(dir, id, { par: 'Marie', env: AGENT, maintenant });
  assert.equal(r.verdict, 'FAIL');
  assert.match(r.motifs[0], /appartient à un humain/);
  assert.equal(lireMission(dir, id).approbation, null);
  assert.equal(lireMission(dir, id).statut, 'brouillon');
});

test('approuverMission : JNSP sur un contrat invalide (le gabarit brut), avec les erreurs', () => {
  const c = creerMission(dir, { titre: 'Brut', intent: 'INTENT-040', auteur: 'S', maintenant });
  const r = approuverMission(dir, c.id, { par: 'Marie', env: HUMAIN, maintenant });
  assert.equal(r.verdict, 'JNSP');
  assert.equal(r.code, 2);
  assert.match(r.motifs.join('\n'), /Budget non fixé/);
  assert.equal(lireMission(dir, c.id).approbation, null);
});

test('approuverMission : refusée si une SPEC citée n\'existe pas', () => {
  const id = missionValide();
  const m = lireMission(dir, id);
  m.lots[0].spec = 'SPEC-777-1';
  ecrire(id, m);
  const r = approuverMission(dir, id, { par: 'Marie', env: HUMAIN, maintenant });
  assert.equal(r.verdict, 'FAIL');
  assert.match(r.motifs.join(' '), /SPEC-777-1 n'existe pas/);
});

test('approuverMission : résout une SPEC par fichier SPEC-xxx.md et ne confond pas SPEC-040-1 et SPEC-040-10', () => {
  const id = missionValide();
  const m = lireMission(dir, id);
  m.lots[0].spec = 'SPEC-040-10';
  ecrire(id, m);
  writeFileSync(join(dir, '.aiad', 'specs', 'SPEC-040-10-autre.md'), '#');
  assert.equal(approuverMission(dir, id, { par: 'Marie', env: HUMAIN, maintenant }).verdict, 'PASS');
  m.lots[0].spec = 'SPEC-040-1';
  rmSync(join(dir, '.aiad', 'specs', 'SPEC-040-1-socle.md'));
  ecrire(id, m);
  assert.equal(approuverMission(dir, id, { par: 'Marie', env: HUMAIN, maintenant }).verdict, 'FAIL');
});

test('approuverMission : écrit l\'approbation, le statut et le journal', () => {
  const id = missionValide();
  const r = approuverMission(dir, id, { par: 'Marie', env: HUMAIN, maintenant });
  assert.equal(r.verdict, 'PASS');
  const m = lireMission(dir, id);
  assert.equal(m.statut, 'approuvee');
  assert.equal(m.approbation.par, 'Marie');
  assert.equal(m.approbation.date, '2026-12-12');
  assert.match(m.approbation.empreinte_contrat, /^sha256:/);
  assert.deepEqual(etatApprobation(m), { valide: true, motif: null });
  assert.match(journal(id), /Contrat approuvé par Marie/);
});

test('approuverMission : profil régulé, l\'auteur ne s\'approuve pas lui-même', () => {
  const id = missionValide();
  writeFileSync(join(dir, '.aiad', 'config.yml'), 'profil: regule\n');
  const r = approuverMission(dir, id, { par: 'steeve  EVERS', env: HUMAIN, maintenant });
  assert.equal(r.verdict, 'FAIL');
  assert.match(r.motifs[0], /séparation des tâches/);
  assert.equal(approuverMission(dir, id, { par: 'Marie', env: HUMAIN, maintenant }).verdict, 'PASS');
});

test('etatApprobation : absente, puis invalidée quand l\'agent élargit le budget ou retire un point humain', () => {
  const id = missionValide();
  assert.equal(etatApprobation(lireMission(dir, id)).valide, false);
  approuverMission(dir, id, { par: 'Marie', env: HUMAIN, maintenant });

  const m = lireMission(dir, id);
  m.budget.tokens_max = 10_000_000;
  ecrire(id, m);
  const budget = etatApprobation(lireMission(dir, id));
  assert.equal(budget.valide, false);
  assert.match(budget.motif, /Le contrat a changé depuis l'approbation : lots, budget ou arrêts ont été modifiés/);

  m.budget.tokens_max = 1000;
  ecrire(id, m);
  assert.equal(etatApprobation(lireMission(dir, id)).valide, true, 'le contrat revenu à l\'identique redevient valide');
  m.points_humains = [];
  ecrire(id, m);
  assert.equal(etatApprobation(lireMission(dir, id)).valide, false);
});

test('l\'avancement et la consommation ne touchent pas l\'approbation', async () => {
  const id = missionApprouvee();
  consigner(dir, id, { tokens: 10, maintenant });
  gates.add('SPEC-040-1');
  assert.equal((await demarrerLot(dir, id, 'L1', deps(), { maintenant })).verdict, 'PASS');
  assert.equal(etatApprobation(lireMission(dir, id)).valide, true);
});

test('prochainsLots : JNSP sans approbation valide, et rien n\'est proposé', async () => {
  const id = missionValide();
  const r = await prochainsLots(dir, id, deps());
  assert.equal(r.verdict, 'JNSP');
  assert.deepEqual(r.lots, []);
  approuverMission(dir, id, { par: 'Marie', env: HUMAIN, maintenant });
  const m = lireMission(dir, id);
  m.budget.duree_max_h = 400;
  ecrire(id, m);
  assert.equal((await prochainsLots(dir, id, deps())).verdict, 'JNSP');
});

test('prochainsLots : JNSP si la mission est introuvable', async () => {
  assert.equal((await prochainsLots(dir, 'MISSION-042', deps())).verdict, 'JNSP');
});

test('prochainsLots : la vague 1 seulement au départ ; sans Gate, aucun lot n\'est prêt', async () => {
  const id = missionApprouvee();
  const r = await prochainsLots(dir, id, deps());
  assert.equal(r.verdict, 'PASS');
  assert.deepEqual(r.lots.map((l) => [l.id, l.vague, l.pret]), [['L1', 1, false], ['L2', 1, false]]);
  assert.match(r.lots[0].attend, /Gate à ouvrir par un humain : aiad-sdd gate open SPEC-040-1/);
  assert.deepEqual(r.lots[0].gate, { valide: false, etat: 'absente' });
});

test('prochainsLots : plusieurs lots d\'une même vague sont prêts ensemble (parallélisme)', async () => {
  const id = missionApprouvee();
  gates.add('SPEC-040-1');
  gates.add('SPEC-040-2');
  const r = await prochainsLots(dir, id, deps());
  assert.deepEqual(r.lots.filter((l) => l.pret).map((l) => l.id), ['L1', 'L2']);
});

test('demarrerLot : refuse un lot non prêt, démarre un lot prêt, refuse un lot hors vague', async () => {
  const id = missionApprouvee();
  const sansGate = await demarrerLot(dir, id, 'L1', deps(), { maintenant });
  assert.equal(sansGate.verdict, 'FAIL');
  assert.match(sansGate.motifs[0], /Gate à ouvrir/);
  gates.add('SPEC-040-1');
  assert.equal((await demarrerLot(dir, id, 'L1', deps(), { maintenant })).verdict, 'PASS');
  const m = lireMission(dir, id);
  assert.equal(m.etats.L1, 'en-cours');
  assert.equal(m.statut, 'en-cours');
  assert.match(journal(id), /Lot L1 \(SPEC-040-1\) démarré, vague 1/);
  const horsVague = await demarrerLot(dir, id, 'L3', deps(), { maintenant });
  assert.equal(horsVague.verdict, 'FAIL');
  assert.match(horsVague.motifs[0], /n'est pas proposé/);
  const encore = await prochainsLots(dir, id, deps());
  assert.equal(encore.lots.find((l) => l.id === 'L1').pret, false, 'un lot en cours n\'est pas relancé');
});

test('soumettreLot : FAIL sans preuve, compteur d\'échecs, puis PASS qui le remet à zéro', async () => {
  const id = missionApprouvee();
  gates.add('SPEC-040-1');
  await demarrerLot(dir, id, 'L1', deps(), { maintenant });
  const echec = await soumettreLot(dir, id, 'L1', deps(), { maintenant });
  assert.equal(echec.verdict, 'FAIL');
  assert.equal(echec.code, 1);
  assert.match(echec.motifs.join(' '), /Preuve : Aucune preuve pour SPEC-040-1/);
  assert.doesNotMatch(echec.motifs.join(' '), /Gate :/);
  assert.equal(lireMission(dir, id).echecs_consecutifs, 1);
  assert.equal(lireMission(dir, id).etats.L1, 'a-verifier');
  assert.equal((await soumettreLot(dir, id, 'L1', deps(), { maintenant })).echecs_consecutifs, 2);

  preuves.add('SPEC-040-1');
  const ok = await soumettreLot(dir, id, 'L1', deps(), { maintenant });
  assert.equal(ok.verdict, 'PASS');
  assert.equal(ok.etat, 'verifie');
  assert.equal(lireMission(dir, id).echecs_consecutifs, 0);
  assert.equal(lireMission(dir, id).etats.L1, 'verifie');
  assert.match(journal(id), /soumis : NON vérifié, échec consécutif n°2/);
  assert.match(journal(id), /soumis : vérifié/);
});

test('soumettreLot : sans Gate valide, la preuve seule ne suffit pas', async () => {
  const id = missionApprouvee();
  preuves.add('SPEC-040-1');
  const r = await soumettreLot(dir, id, 'L1', deps(), { maintenant });
  assert.equal(r.verdict, 'FAIL');
  assert.match(r.motifs.join(' '), /Gate : Aucune Gate/);
});

test('soumettreLot : lot inconnu, mission suspendue', async () => {
  const id = missionApprouvee();
  assert.equal((await soumettreLot(dir, id, 'L9', deps(), { maintenant })).verdict, 'FAIL');
  suspendreMission(dir, id, { par: 'Marie', motif: 'pause', maintenant });
  assert.equal((await soumettreLot(dir, id, 'L1', deps(), { maintenant })).verdict, 'FAIL');
});

test('etatsDerives : un « verifie » écrit à la main sans preuve est ignoré et signalé', async () => {
  const id = missionApprouvee();
  const m = lireMission(dir, id);
  m.etats = { L1: 'verifie', L2: 'a-faire', L3: 'verifie' };
  ecrire(id, m);
  const d = await etatsDerives(dir, lireMission(dir, id), deps());
  assert.deepEqual(d.etats, { L1: 'a-verifier', L2: 'a-faire', L3: 'a-verifier' });
  assert.equal(d.anomalies.length, 2);
  assert.match(d.anomalies[0], /Lot L1 \(SPEC-040-1\) : état « verifie » déclaré dans mission\.json sans Gate ni preuve valides — ignoré/);
  const s = await etatMission(dir, id, deps());
  assert.equal(s.progression.verifies, 0);
  assert.equal(s.anomalies.length, 2);
  const proposes = (await prochainsLots(dir, id, deps())).lots.map((l) => l.id);
  assert.ok(!proposes.includes('L3'), 'L3 ne profite pas de dépendances prétendument vérifiées');
});

test('etatsDerives : la vérité vient de la Gate et de la preuve, même si le JSON ne dit rien', async () => {
  const id = missionApprouvee();
  verifier('SPEC-040-1');
  const d = await etatsDerives(dir, lireMission(dir, id), deps());
  assert.equal(d.etats.L1, 'verifie');
  assert.deepEqual(d.anomalies, []);
  preuves.delete('SPEC-040-1');
  assert.equal((await etatsDerives(dir, lireMission(dir, id), deps())).etats.L1, 'a-faire');
});

test('etatsDerives : une vérification qui lève une exception vaut « non valide »', async () => {
  const id = missionApprouvee();
  const cassee = { verifierGate: () => { throw new Error('boum'); }, etatPreuve: async () => ({ valide: true, etat: 'valide', motifs: [] }) };
  const d = await etatsDerives(dir, lireMission(dir, id), cassee);
  assert.equal(d.etats.L1, 'a-faire');
  assert.match(d.gates.L1.motifs[0], /boum/);
});

test('point humain : CONDITIONAL quand la vague 1 est vérifiée, puis franchi par un humain ouvre la vague 2', async () => {
  const id = missionApprouvee();
  verifier('SPEC-040-1', 'SPEC-040-2', 'SPEC-040-3');
  gates.delete('SPEC-040-3');
  preuves.delete('SPEC-040-3');

  const bloque = await prochainsLots(dir, id, deps());
  assert.equal(bloque.verdict, 'CONDITIONAL');
  assert.equal(bloque.code, 0);
  assert.deepEqual(bloque.arrets.map((a) => a.regle), ['point-humain']);
  assert.deepEqual(bloque.lots, []);
  assert.equal((await demarrerLot(dir, id, 'L3', deps(), { maintenant })).verdict, 'FAIL');

  const parAgent = await franchirPoint(dir, id, 1, { par: 'Marie', env: AGENT, maintenant, deps: deps() });
  assert.equal(parAgent.verdict, 'FAIL');
  assert.equal((await prochainsLots(dir, id, deps())).verdict, 'CONDITIONAL');

  const humain = await franchirPoint(dir, id, 1, { par: 'Marie', note: 'revue faite', env: HUMAIN, maintenant, deps: deps() });
  assert.equal(humain.verdict, 'PASS');
  assert.deepEqual(lireMission(dir, id).points_franchis, [{ vague: 1, par: 'Marie', date: '2026-12-12', note: 'revue faite' }]);
  assert.equal(etatApprobation(lireMission(dir, id)).valide, true, 'franchir un point ne change pas le contrat');

  const apres = await prochainsLots(dir, id, deps());
  assert.equal(apres.verdict, 'PASS');
  assert.deepEqual(apres.lots.map((l) => [l.id, l.vague, l.pret]), [['L3', 2, false]]);
  assert.match(apres.lots[0].attend, /Gate à ouvrir/);
  gates.add('SPEC-040-3');
  assert.equal((await prochainsLots(dir, id, deps())).lots[0].pret, true);
  assert.match(journal(id), /Point humain de la vague 1 franchi par Marie — revue faite/);
});

test('franchirPoint : refuse une vague non terminée, qui n\'est pas un point humain, ou déjà franchie', async () => {
  const id = missionApprouvee();
  const nonTerminee = await franchirPoint(dir, id, 1, { par: 'Marie', env: HUMAIN, maintenant, deps: deps() });
  assert.equal(nonTerminee.verdict, 'FAIL');
  assert.match(nonTerminee.motifs[0], /n'est pas terminée/);
  assert.match((await franchirPoint(dir, id, 2, { par: 'Marie', env: HUMAIN, maintenant, deps: deps() })).motifs[0], /n'est pas un point humain/);
  verifier('SPEC-040-1', 'SPEC-040-2');
  assert.equal((await franchirPoint(dir, id, 1, { par: 'Marie', env: HUMAIN, maintenant, deps: deps() })).verdict, 'PASS');
  assert.match((await franchirPoint(dir, id, 1, { par: 'Marie', env: HUMAIN, maintenant, deps: deps() })).motifs[0], /déjà franchi/);
  assert.equal((await franchirPoint(dir, id, 1, { env: HUMAIN, maintenant, deps: deps() })).verdict, 'FAIL', 'sans nom');
});

test('un point humain non franchi retient une vague suivante même quand la vague du point n\'est pas finie', async () => {
  const id = missionApprouvee();
  const m = lireMission(dir, id);
  m.lots = [
    { id: 'L1', spec: 'SPEC-040-1', depend: [] },
    { id: 'L2', spec: 'SPEC-040-2', depend: [] },
    { id: 'L3', spec: 'SPEC-040-3', depend: ['L1'] },
  ];
  ecrire(id, m);
  approuverMission(dir, id, { par: 'Marie', env: HUMAIN, maintenant });
  verifier('SPEC-040-1', 'SPEC-040-3');
  gates.delete('SPEC-040-3');
  const r = await prochainsLots(dir, id, deps());
  assert.deepEqual(r.lots.map((l) => l.id), ['L2'], 'L3 attend le point humain de la vague 1');
});

test('arrêt sur 3 échecs consécutifs : FAIL, plus aucun lot proposé ; la reprise humaine remet le compteur à zéro', async () => {
  const id = missionApprouvee();
  gates.add('SPEC-040-1');
  for (let i = 0; i < 3; i += 1) await soumettreLot(dir, id, 'L1', deps(), { maintenant });
  assert.equal(lireMission(dir, id).echecs_consecutifs, 3);
  const r = await prochainsLots(dir, id, deps());
  assert.equal(r.verdict, 'FAIL');
  assert.deepEqual(r.arrets.map((a) => a.regle), ['echecs']);
  assert.match(r.motifs[0], /3 échecs consécutifs/);
  assert.equal((await etatMission(dir, id, deps())).verdict, 'FAIL');

  assert.equal(reprendreMission(dir, id, { par: 'Marie', env: AGENT, maintenant }).verdict, 'FAIL');
  assert.equal(reprendreMission(dir, id, { par: 'Marie', motif: 'cause trouvée', env: HUMAIN, maintenant }).verdict, 'PASS');
  assert.equal((await prochainsLots(dir, id, deps())).verdict, 'PASS');
});

test('consigner : additionne, refuse les valeurs négatives, journalise', () => {
  const id = missionApprouvee();
  assert.equal(consigner(dir, id, { tokens: 400, duree_h: 1.5, note: 'lot 1', maintenant }).verdict, 'PASS');
  const r = consigner(dir, id, { tokens: 100, duree_h: 0.25, cout_eur: 2.5, maintenant });
  assert.deepEqual(r.consommation, { tokens: 500, duree_h: 1.75, cout_eur: 2.5 });
  assert.deepEqual(lireMission(dir, id).consommation, { tokens: 500, duree_h: 1.75, cout_eur: 2.5 });
  const neg = consigner(dir, id, { tokens: -50, maintenant });
  assert.equal(neg.verdict, 'FAIL');
  assert.equal(lireMission(dir, id).consommation.tokens, 500);
  assert.equal(consigner(dir, id, { tokens: 'beaucoup', maintenant }).verdict, 'FAIL');
  assert.match(journal(id), /Consommation déclarée : \+400 tokens, \+1\.5 h, \+0 € — lot 1/);
  assert.equal(consigner(dir, 'MISSION-404', { tokens: 1 }).verdict, 'JNSP');
});

test('arrêt sur budget dépassé après consigner : FAIL, et rien n\'est proposé', async () => {
  const id = missionApprouvee();
  const r = consigner(dir, id, { tokens: 1000, maintenant });
  assert.equal(r.verdict, 'PASS', 'la consignation réussit ; l\'arrêt est signalé');
  assert.deepEqual(r.arrets.map((a) => a.regle), ['budget']);
  const p = await prochainsLots(dir, id, deps());
  assert.equal(p.verdict, 'FAIL');
  assert.deepEqual(p.arrets.map((a) => a.regle), ['budget']);
  assert.match(p.motifs[0], /tokens atteint/);
  const s = await etatMission(dir, id, deps());
  assert.equal(s.verdict, 'FAIL');
  assert.deepEqual(s.consommation.tokens, { valeur: 1000, plafond: 1000, pourcentage: 100 });
  assert.deepEqual(s.consommation.cout_eur, { valeur: 0, plafond: null, pourcentage: null });
});

test('mission terminée quand tous les lots sont vérifiés', async () => {
  const id = missionApprouvee();
  verifier('SPEC-040-1', 'SPEC-040-2');
  await soumettreLot(dir, id, 'L1', deps(), { maintenant });
  await soumettreLot(dir, id, 'L2', deps(), { maintenant });
  assert.notEqual(lireMission(dir, id).statut, 'terminee');
  await franchirPoint(dir, id, 1, { par: 'Marie', env: HUMAIN, maintenant, deps: deps() });
  verifier('SPEC-040-3');
  const dernier = await soumettreLot(dir, id, 'L3', deps(), { maintenant });
  assert.equal(dernier.verdict, 'PASS');
  assert.equal(dernier.terminee, true);
  assert.equal(lireMission(dir, id).statut, 'terminee');
  assert.match(journal(id), /mission terminée/);
  const s = await etatMission(dir, id, deps());
  assert.equal(s.verdict, 'PASS');
  assert.equal(s.progression.pourcentage, 100);
  assert.deepEqual(s.prochains, []);
  assert.equal((await prochainsLots(dir, id, deps())).verdict, 'FAIL');
});

test('etatMission : JNSP sur contrat invalide ou approbation invalide ; PASS sur une mission saine', async () => {
  const brut = creerMission(dir, { titre: 'Brut', intent: 'INTENT-040', auteur: 'S', maintenant });
  const invalide = await etatMission(dir, brut.id, deps());
  assert.equal(invalide.verdict, 'JNSP');
  assert.match(invalide.motifs.join('\n'), /Contrat invalide/);
  assert.equal(invalide.approbation.valide, false);

  const id = missionApprouvee();
  const sain = await etatMission(dir, id, deps());
  assert.equal(sain.verdict, 'PASS');
  assert.deepEqual(sain.mission, { id: 'MISSION-002', titre: 'Mission d\'essai', intent: 'INTENT-040', statut: 'approuvee' });
  assert.equal(sain.approbation.par, 'Marie');
  assert.equal(sain.progression.total, 3);
  assert.deepEqual(sain.prochains.map((l) => l.id), ['L1', 'L2']);

  const m = lireMission(dir, id);
  m.budget.tokens_max = 5;
  ecrire(id, m);
  const modifie = await etatMission(dir, id, deps());
  assert.equal(modifie.verdict, 'JNSP');
  assert.match(modifie.approbation.motif, /nouvelle approbation humaine/);
});

test('etatMission : CONDITIONAL quand un point humain attend, mission introuvable → JNSP', async () => {
  const id = missionApprouvee();
  verifier('SPEC-040-1', 'SPEC-040-2');
  const s = await etatMission(dir, id, deps());
  assert.equal(s.verdict, 'CONDITIONAL');
  assert.equal(s.code, 0);
  assert.deepEqual(s.arrets.map((a) => a.regle), ['point-humain']);
  assert.equal((await etatMission(dir, 'MISSION-777', deps())).verdict, 'JNSP');
});

test('suspendre, reprendre, abandonner : la reprise et l\'abandon sont humains', async () => {
  const id = missionApprouvee();
  assert.equal(suspendreMission(dir, id, { par: 'agent', motif: '' }).verdict, 'FAIL', 'sans motif');
  assert.equal(suspendreMission(dir, id, { par: 'agent', motif: 'doute sur le lot 2', maintenant }).verdict, 'PASS');
  assert.equal(lireMission(dir, id).statut, 'suspendue');
  const s = await etatMission(dir, id, deps());
  assert.equal(s.verdict, 'FAIL');
  assert.deepEqual(s.arrets.map((a) => a.regle), ['suspendue']);
  assert.equal((await prochainsLots(dir, id, deps())).verdict, 'FAIL');

  assert.equal(reprendreMission(dir, id, { par: 'Marie', env: AGENT, maintenant }).verdict, 'FAIL');
  assert.equal(lireMission(dir, id).statut, 'suspendue');
  assert.equal(reprendreMission(dir, id, { par: 'Marie', env: HUMAIN, maintenant }).verdict, 'PASS');
  assert.equal(lireMission(dir, id).statut, 'approuvee', 'retour au statut d\'avant la suspension');

  assert.equal(abandonnerMission(dir, id, { par: 'Marie', motif: 'plus pertinent', env: AGENT, maintenant }).verdict, 'FAIL');
  assert.equal(abandonnerMission(dir, id, { par: 'Marie', motif: 'plus pertinent', env: HUMAIN, maintenant }).verdict, 'PASS');
  assert.equal(lireMission(dir, id).statut, 'abandonnee');
  assert.equal((await prochainsLots(dir, id, deps())).verdict, 'FAIL');
  assert.equal(abandonnerMission(dir, id, { par: 'Marie', motif: 'encore', env: HUMAIN, maintenant }).verdict, 'FAIL');
  assert.match(journal(id), /Mission abandonnée par Marie : plus pertinent/);
});

test('journal : une ligne horodatée par événement, dans l\'ordre, horloge injectée', async () => {
  const id = missionApprouvee();
  horloge = '2026-12-13T08:30:00.000Z';
  gates.add('SPEC-040-1');
  await demarrerLot(dir, id, 'L1', deps(), { maintenant });
  consigner(dir, id, { tokens: 1, maintenant });
  const lignes = journal(id).split('\n').filter((l) => l.startsWith('- '));
  assert.equal(lignes.length, 4);
  assert.match(lignes[0], /^- 2026-12-12T09:00:00\.000Z — Mission créée/);
  assert.match(lignes[1], /^- 2026-12-12T09:00:00\.000Z — Contrat approuvé/);
  assert.match(lignes[2], /^- 2026-12-13T08:30:00\.000Z — Lot L1/);
  assert.match(lignes[3], /^- 2026-12-13T08:30:00\.000Z — Consommation/);
});

test('deps par défaut : modules voisins absents ou sans Gate → rien n\'est vérifié, sans exception', async () => {
  const id = missionApprouvee();
  const s = await etatMission(dir, id, undefined);
  assert.equal(s.progression.verifies, 0);
});
