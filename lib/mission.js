// AIAD SDD Mode — Missions : le contrat d'exécution d'un Intent ambitieux (2.0).
//
// **Cap stratégique** : l'Intent reste l'artefact humain (le pourquoi) ; la
// Mission est son plan d'exécution BORNÉ : des lots (= une SPEC chacun) en
// graphe de dépendances exécuté par vagues, un budget et des critères d'arrêt
// fixés AVANT, des points où un humain reprend la main, un journal qui permet
// de reprendre. Trois règles de doctrine y sont mécaniques :
//
//   1. l'humain décide : l'approbation du contrat et le franchissement d'un
//      point humain sont refusés depuis une session d'agent ;
//   2. chaque SPEC garde sa propre Gate, ouverte par un humain : un lot n'est
//      proposé « prêt » que si la Gate de sa SPEC est valide ;
//   3. un lot n'est « vérifié » que par une preuve : l'état faisant foi est
//      RECALCULÉ à chaque appel (Gate valide ET preuve valide) ; un « verifie »
//      écrit à la main dans mission.json est ignoré et signalé.
//
// Stockage : `.aiad/missions/<MISSION-NNN-slug>/mission.json` (contrat + état,
// en JSON parce qu'un agent le réécrit moins librement que du Markdown) et
// `journal.md` (une ligne horodatée par événement). L'approbation porte
// l'empreinte du contrat : élargir le budget ou retirer un point humain
// l'invalide. Le calcul pur (graphe, vagues, empreinte, arrêts) est dans
// `lib/mission-graphe.js` ; la composition du contrat d'un brouillon (lots,
// budget, points humains, arrêts) est dans `lib/mission-contrat.js`.
//
// **Limites assumées** :
//   - la consommation (tokens, durée, coût) est DÉCLARÉE par qui appelle
//     `consigner` (le harness ou l'humain) : l'outil ne la mesure pas ;
//   - l'outil ne lance aucun agent : il dit quoi lancer, vérifie et arrête ;
//   - la détection de session d'agent lit l'environnement (cf.
//     `lib/controle-humain.js`) : elle écarte l'erreur honnête, pas la fraude ;
//   - les fonctions qui consultent Gate et preuves sont asynchrones (import
//     dynamique de `gate-record.js` et `verify.js` par défaut, injectables).
//
// **Zero-dep**. Aucune fonction ne termine le processus : elles retournent
// `{ code, verdict, … }` (contrat de `lib/verdict.js`).
//
// @intent INTENT-040
// @spec SPEC-040-3-missions
// @verified-by test/mission.test.js
//
// Documentation : https://aiad.ovh

import { appendFileSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { detecterSessionAgent, lireProfil, memePersonne, refusSessionAgent } from './controle-humain.js';
import { calculerVagues, empreinteContrat, evaluerArret, progression, validerContrat, DIMENSIONS_BUDGET } from './mission-graphe.js';
import { codeSortie } from './verdict.js';

export const SCHEMA_MISSION = 'aiad-mission/1';
/** SPEC fictive du lot d'exemple posé par `mission new` : à remplacer avant l'approbation. */
export const SPEC_EXEMPLE = 'SPEC-XXX-N';
export const STATUTS_MISSION = Object.freeze(['brouillon', 'approuvee', 'en-cours', 'terminee', 'suspendue', 'abandonnee']);
export const ETATS_LOT = Object.freeze(['a-faire', 'en-cours', 'a-verifier', 'verifie', 'bloque']);

const FORMAT_ID_MISSION = /^MISSION-\d+$/i;
const FORMAT_ID_INTENT = /^INTENT-\d+$/i;

// ─── Utilitaires ────────────────────────────────────────────────────────────

const res = (verdict, extra = {}) => ({ code: codeSortie(verdict), verdict, ...extra });
const texte = (v) => (typeof v === 'string' ? v.trim() : '');
const dossierMissions = (projetDir) => join(projetDir, '.aiad', 'missions');

/** `maintenant` : `Date` ou fonction retournant une `Date` ; défaut : l'horloge système. */
function instant(maintenant) {
  const d = typeof maintenant === 'function' ? maintenant() : maintenant;
  return d instanceof Date && !Number.isNaN(d.getTime()) ? d : new Date();
}

function slug(titre) {
  const s = String(titre ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '');
  return s || 'mission';
}

function nomsDossiers(projetDir) {
  try {
    return readdirSync(dossierMissions(projetDir), { withFileTypes: true })
      .filter((e) => e.isDirectory() && /^MISSION-\d+/i.test(e.name)).map((e) => e.name).sort();
  } catch { return []; }
}

function lireJson(chemin) {
  try {
    const v = JSON.parse(readFileSync(chemin, 'utf-8'));
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch { return null; }
}

function ecrireMission(dossier, mission) {
  const cible = join(dossier, 'mission.json');
  const tmp = `${cible}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(mission, null, 2)}\n`);
  renameSync(tmp, cible);
}

function journaliser(dossier, maintenant, message) {
  const ligne = String(message).replace(/\s+/g, ' ').trim();
  appendFileSync(join(dossier, 'journal.md'), `- ${instant(maintenant).toISOString()} — ${ligne}\n`);
}

/** Dossier de la mission désignée par `MISSION-001` ou par son nom complet. */
export function dossierMission(projetDir, id) {
  const cle = texte(id);
  if (!cle) return null;
  const noms = nomsDossiers(projetDir);
  const exact = noms.find((n) => n.toLowerCase() === cle.toLowerCase());
  const nom = exact ?? (FORMAT_ID_MISSION.test(cle) ? noms.find((n) => n.toUpperCase().startsWith(`${cle.toUpperCase()}-`)) : undefined);
  return nom ? join(dossierMissions(projetDir), nom) : null;
}

function charger(projetDir, id) {
  const dossier = dossierMission(projetDir, id);
  if (!dossier) return null;
  const mission = lireJson(join(dossier, 'mission.json'));
  return mission ? { dossier, mission } : null;
}

const introuvable = (id, extra = {}) => res('JNSP', { motifs: [`Mission introuvable ou illisible : ${id}.`], ...extra });

function refusAgent(env) {
  const { agent, indices } = detecterSessionAgent(env ?? process.env);
  return agent ? res('FAIL', { motifs: [refusSessionAgent(indices)] }) : null;
}

// ─── Lecture ────────────────────────────────────────────────────────────────

/** Missions du projet : `[{ id, dossier, titre, intent, statut, lots }]`. */
export function listerMissions(projetDir) {
  return nomsDossiers(projetDir).map((nom) => {
    const m = lireJson(join(dossierMissions(projetDir), nom, 'mission.json'));
    return {
      id: m?.id ?? /^MISSION-\d+/i.exec(nom)[0].toUpperCase(),
      dossier: nom,
      titre: m?.titre ?? null,
      intent: m?.intent ?? null,
      statut: m?.statut ?? 'illisible',
      lots: Array.isArray(m?.lots) ? m.lots.length : 0,
    };
  });
}

/** Mission (JSON) ou `null` si absente ou illisible. */
export function lireMission(projetDir, id) {
  return charger(projetDir, id)?.mission ?? null;
}

/** Prochain numéro libre, sur trois chiffres (`001`). */
export function prochainNumero(projetDir) {
  const max = nomsDossiers(projetDir).reduce((acc, n) => Math.max(acc, Number(/^MISSION-(\d+)/i.exec(n)[1])), 0);
  return String(max + 1).padStart(3, '0');
}

// ─── Création et approbation ────────────────────────────────────────────────

function intentExiste(projetDir, intent) {
  try {
    return readdirSync(join(projetDir, '.aiad', 'intents'))
      .some((f) => f.endsWith('.md') && (f === `${intent}.md` || f.startsWith(`${intent}-`)));
  } catch { return false; }
}

function specExiste(projetDir, spec) {
  try {
    return readdirSync(join(projetDir, '.aiad', 'specs'))
      .some((f) => f.endsWith('.md') && (f === `${spec}.md` || f.startsWith(`${spec}-`)));
  } catch { return false; }
}

/**
 * Crée une mission au statut `brouillon`. Refuse sans Intent humain ou sans
 * auteur. Le gabarit est volontairement invalide (budget vide, lot d'exemple) :
 * l'humain doit le remplir avant de pouvoir l'approuver.
 */
export function creerMission(projetDir, { titre, intent, auteur, maintenant } = {}) {
  const motifs = [];
  const idIntent = texte(intent).toUpperCase();
  if (!texte(titre)) motifs.push('Titre de la mission manquant.');
  if (!texte(auteur)) motifs.push('Auteur manquant : une mission est écrite sous la responsabilité d\'une personne.');
  if (!FORMAT_ID_INTENT.test(idIntent)) motifs.push(`Intent invalide : « ${texte(intent)} » (attendu INTENT-NNN).`);
  else if (!intentExiste(projetDir, idIntent)) {
    motifs.push(`Aucun Intent ${idIntent} dans .aiad/intents/ : une mission sans Intent humain n'existe pas.`);
  }
  if (motifs.length) return res('FAIL', { motifs });

  const id = `MISSION-${prochainNumero(projetDir)}`;
  const nom = `${id}-${slug(titre)}`;
  const dossier = join(dossierMissions(projetDir), nom);
  const mission = {
    schema: SCHEMA_MISSION,
    id,
    titre: texte(titre),
    intent: idIntent,
    auteur: texte(auteur),
    date: instant(maintenant).toISOString().slice(0, 10),
    statut: 'brouillon',
    lots: [{ id: 'L1', spec: SPEC_EXEMPLE, titre: 'À REMPLACER : premier lot, une SPEC', depend: [] }],
    budget: { tokens_max: null, duree_max_h: null, cout_max_eur: null },
    arret: { echecs_consecutifs_max: 3 },
    points_humains: [],
    approbation: null,
    points_franchis: [],
    consommation: { tokens: 0, duree_h: 0, cout_eur: 0 },
    echecs_consecutifs: 0,
    etats: { L1: 'a-faire' },
  };
  mkdirSync(dossier, { recursive: true });
  ecrireMission(dossier, mission);
  writeFileSync(join(dossier, 'journal.md'), `# Journal — ${id} — ${mission.titre}\n\n`);
  journaliser(dossier, maintenant, `Mission créée par ${mission.auteur} (Intent ${idIntent}, brouillon).`);
  return res('PASS', { id, dossier: nom, chemin: dossier, motifs: [] });
}

/** L'approbation vaut-elle pour le contrat actuel ? */
export function etatApprobation(mission) {
  const a = mission?.approbation;
  if (!a || typeof a !== 'object' || !a.empreinte_contrat) {
    return { valide: false, motif: 'Le contrat n\'a pas été approuvé par un humain.' };
  }
  if (a.empreinte_contrat !== empreinteContrat(mission)) {
    return { valide: false, motif: 'Le contrat a changé depuis l\'approbation : lots, budget ou arrêts ont été modifiés ; une nouvelle approbation humaine est nécessaire.' };
  }
  return { valide: true, motif: null };
}

/** Approbation humaine du contrat (refusée depuis une session d'agent). */
export function approuverMission(projetDir, id, { par, env, maintenant } = {}) {
  const refus = refusAgent(env);
  if (refus) return refus;
  if (!texte(par)) return res('FAIL', { motifs: ['Le nom de la personne qui approuve est obligatoire (par).'] });
  const ch = charger(projetDir, id);
  if (!ch) return introuvable(id);
  const { dossier, mission } = ch;
  if (mission.statut === 'terminee' || mission.statut === 'abandonnee') {
    return res('FAIL', { id: mission.id, motifs: [`La mission est ${mission.statut} : elle ne s'approuve plus.`] });
  }
  const erreurs = validerContrat(mission);
  if (erreurs.length) return res('JNSP', { id: mission.id, motifs: ['Contrat invalide, rien n\'est approuvé :', ...erreurs] });
  const absentes = mission.lots.filter((l) => !specExiste(projetDir, l.spec)).map((l) => `Lot ${l.id} : la SPEC ${l.spec} n'existe pas dans .aiad/specs/.`);
  if (absentes.length) return res('FAIL', { id: mission.id, motifs: absentes });
  if (lireProfil(projetDir) === 'regule' && memePersonne(par, mission.auteur)) {
    return res('FAIL', { id: mission.id, motifs: ['Profil régulé : l\'approbation ne peut pas venir de l\'auteur de la mission (séparation des tâches).'] });
  }
  const date = instant(maintenant).toISOString().slice(0, 10);
  mission.approbation = { par: texte(par), date, empreinte_contrat: empreinteContrat(mission) };
  if (mission.statut === 'brouillon') mission.statut = 'approuvee';
  ecrireMission(dossier, mission);
  journaliser(dossier, maintenant, `Contrat approuvé par ${texte(par)} (${mission.approbation.empreinte_contrat}).`);
  return res('PASS', { id: mission.id, approbation: mission.approbation, statut: mission.statut, motifs: [] });
}

// ─── État faisant foi des lots ──────────────────────────────────────────────

async function resoudreDeps(deps) {
  let { verifierGate, etatPreuve } = deps ?? {};
  if (typeof verifierGate !== 'function') {
    try { ({ verifierGate } = await import('./gate-record.js')); } catch { verifierGate = null; }
  }
  if (typeof etatPreuve !== 'function') {
    try { ({ etatPreuve } = await import('./verify.js')); } catch { etatPreuve = null; }
  }
  const absent = (nom) => () => ({ valide: false, etat: 'inconnue', motifs: [`${nom} indisponible : état inconnu, traité comme non valide.`] });
  return { verifierGate: verifierGate ?? absent('Vérification de Gate'), etatPreuve: etatPreuve ?? absent('Vérification de preuve') };
}

async function interroger(fonction, projetDir, spec) {
  try {
    const r = (await fonction(projetDir, spec)) ?? {};
    return { ...r, valide: r.valide === true, etat: r.etat ?? 'inconnue', motifs: Array.isArray(r.motifs) ? r.motifs : [] };
  } catch (e) {
    return { valide: false, etat: 'inconnue', motifs: [`Vérification impossible : ${e?.message ?? e}`] };
  }
}

/**
 * État FAISANT FOI de chaque lot, recalculé à chaque appel : `verifie` si et
 * seulement si la Gate ET la preuve de la SPEC sont valides. Sinon l'état
 * déclaré, ramené au plus à `a-verifier`.
 *
 * @returns {Promise<{ etats: Record<string,string>, anomalies: string[], gates: object, preuves: object }>}
 */
export async function etatsDerives(projetDir, mission, deps) {
  const { verifierGate, etatPreuve } = await resoudreDeps(deps);
  const etats = {}; const gates = {}; const preuves = {}; const anomalies = [];
  for (const lot of Array.isArray(mission?.lots) ? mission.lots : []) {
    gates[lot.id] = await interroger(verifierGate, projetDir, lot.spec);
    preuves[lot.id] = await interroger(etatPreuve, projetDir, lot.spec);
    const declare = ETATS_LOT.includes(mission.etats?.[lot.id]) ? mission.etats[lot.id] : 'a-faire';
    if (gates[lot.id].valide && preuves[lot.id].valide) etats[lot.id] = 'verifie';
    else {
      etats[lot.id] = declare === 'verifie' ? 'a-verifier' : declare;
      if (declare === 'verifie') {
        anomalies.push(`Lot ${lot.id} (${lot.spec}) : état « verifie » déclaré dans mission.json sans Gate ni preuve valides — ignoré (Gate : ${gates[lot.id].etat} ; preuve : ${preuves[lot.id].etat}).`);
      }
    }
  }
  return { etats, anomalies, gates, preuves };
}

function arretsMission(mission, etats) {
  if (mission.statut === 'terminee') return [];
  const arrets = evaluerArret(mission, etats);
  if (mission.statut === 'abandonnee') arrets.push({ regle: 'abandonnee', motif: 'La mission est abandonnée.' });
  return arrets;
}

/** Précondition commune : contrat valide puis approbation valide ; sinon un résultat JNSP. */
function preconditionContrat(mission) {
  const erreurs = validerContrat(mission);
  if (erreurs.length) return res('JNSP', { id: mission.id, motifs: ['Contrat invalide :', ...erreurs] });
  const appro = etatApprobation(mission);
  if (!appro.valide) return res('JNSP', { id: mission.id, motifs: [appro.motif] });
  return null;
}

function proposer(mission, derives) {
  const vagues = calculerVagues(mission.lots);
  const numero = new Map(vagues.flatMap((ids, i) => ids.map((id) => [id, i + 1])));
  const franchis = new Set((mission.points_franchis ?? []).map((p) => p.vague));
  const enAttente = (mission.points_humains ?? []).filter((p) => !franchis.has(p));
  const lots = [];
  for (const lot of mission.lots) {
    const etat = derives.etats[lot.id];
    const vague = numero.get(lot.id);
    if (etat === 'verifie') continue;
    if ((lot.depend ?? []).some((d) => derives.etats[d] !== 'verifie')) continue;
    if (enAttente.some((p) => p < vague)) continue; // un point humain non franchi retient les vagues suivantes
    const gate = derives.gates[lot.id];
    let attend = null;
    if (etat === 'en-cours') attend = 'Lot déjà en cours : le soumettre (soumettreLot) quand il est terminé.';
    else if (etat === 'bloque') attend = 'Lot bloqué : un humain doit le débloquer.';
    else if (!gate.valide) attend = `Gate à ouvrir par un humain : aiad-sdd gate open ${lot.spec} …`;
    lots.push({ id: lot.id, spec: lot.spec, titre: lot.titre ?? null, vague, etat, gate: { valide: gate.valide, etat: gate.etat }, pret: attend === null, attend });
  }
  return lots;
}

function verdictArrets(arrets) {
  return arrets.some((a) => a.regle !== 'point-humain') ? 'FAIL' : 'CONDITIONAL';
}

/**
 * Lots à lancer maintenant. Plusieurs lots d'une même vague peuvent être prêts
 * en même temps (parallélisme). Rien n'est proposé sans approbation valide ni
 * pendant qu'une règle d'arrêt est déclenchée.
 */
export async function prochainsLots(projetDir, id, deps) {
  const vide = { lots: [], arrets: [] };
  const ch = charger(projetDir, id);
  if (!ch) return introuvable(id, vide);
  const { mission } = ch;
  const manque = preconditionContrat(mission);
  if (manque) return { ...manque, ...vide };
  if (mission.statut === 'terminee' || mission.statut === 'abandonnee') {
    return res('FAIL', { id: mission.id, ...vide, motifs: [`La mission est ${mission.statut} : rien à lancer.`] });
  }
  const derives = await etatsDerives(projetDir, mission, deps);
  const arrets = arretsMission(mission, derives.etats);
  if (arrets.length) return res(verdictArrets(arrets), { id: mission.id, lots: [], arrets, motifs: arrets.map((a) => a.motif) });
  return res('PASS', { id: mission.id, lots: proposer(mission, derives), arrets: [], motifs: [] });
}

// ─── Exécution ──────────────────────────────────────────────────────────────

/** Démarre un lot prêt : lot `en-cours`, mission `en-cours`. */
export async function demarrerLot(projetDir, id, lotId, deps, { maintenant } = {}) {
  const proposition = await prochainsLots(projetDir, id, deps);
  if (proposition.verdict !== 'PASS') {
    return res(proposition.verdict === 'JNSP' ? 'JNSP' : 'FAIL', { lot: lotId, arrets: proposition.arrets, motifs: proposition.motifs });
  }
  const lot = proposition.lots.find((l) => l.id === lotId);
  if (!lot) return res('FAIL', { lot: lotId, motifs: [`Le lot ${lotId} n'est pas proposé : inconnu, déjà vérifié, ou dépendances non vérifiées.`] });
  if (!lot.pret) return res('FAIL', { lot: lotId, motifs: [lot.attend] });
  const { dossier, mission } = charger(projetDir, id);
  mission.etats = { ...mission.etats, [lotId]: 'en-cours' };
  mission.statut = 'en-cours';
  ecrireMission(dossier, mission);
  journaliser(dossier, maintenant, `Lot ${lotId} (${lot.spec}) démarré, vague ${lot.vague}.`);
  return res('PASS', { id: mission.id, lot: lotId, spec: lot.spec, vague: lot.vague, motifs: [] });
}

const motifsDe = (etiquette, r) => (r.motifs.length ? r.motifs : [`état ${r.etat}`]).map((m) => `${etiquette} : ${m}`);

/**
 * Soumet un lot à la vérification : recalcule Gate et preuve. Valides → le lot
 * est `verifie` ; sinon `a-verifier` et le compteur d'échecs consécutifs
 * augmente. Tous les lots vérifiés → mission `terminee`.
 */
export async function soumettreLot(projetDir, id, lotId, deps, { maintenant } = {}) {
  const ch = charger(projetDir, id);
  if (!ch) return introuvable(id);
  const { dossier, mission } = ch;
  const manque = preconditionContrat(mission);
  if (manque) return manque;
  if (mission.statut !== 'approuvee' && mission.statut !== 'en-cours') {
    return res('FAIL', { id: mission.id, motifs: [`La mission est ${mission.statut} : aucun lot ne peut être soumis.`] });
  }
  const lot = mission.lots.find((l) => l.id === lotId);
  if (!lot) return res('FAIL', { id: mission.id, motifs: [`Lot inconnu : ${lotId}.`] });

  const { verifierGate, etatPreuve } = await resoudreDeps(deps);
  const gate = await interroger(verifierGate, projetDir, lot.spec);
  const preuve = await interroger(etatPreuve, projetDir, lot.spec);

  if (!(gate.valide && preuve.valide)) {
    mission.etats = { ...mission.etats, [lotId]: 'a-verifier' };
    mission.echecs_consecutifs = Number(mission.echecs_consecutifs ?? 0) + 1;
    ecrireMission(dossier, mission);
    const motifs = [...(gate.valide ? [] : motifsDe('Gate', gate)), ...(preuve.valide ? [] : motifsDe('Preuve', preuve))];
    journaliser(dossier, maintenant, `Lot ${lotId} (${lot.spec}) soumis : NON vérifié, échec consécutif n°${mission.echecs_consecutifs}. ${motifs.join(' ')}`);
    return res('FAIL', { id: mission.id, lot: lotId, etat: 'a-verifier', echecs_consecutifs: mission.echecs_consecutifs, motifs });
  }

  mission.etats = { ...mission.etats, [lotId]: 'verifie' };
  mission.echecs_consecutifs = 0;
  const derives = await etatsDerives(projetDir, mission, deps);
  const terminee = mission.lots.every((l) => derives.etats[l.id] === 'verifie');
  if (terminee) mission.statut = 'terminee';
  ecrireMission(dossier, mission);
  journaliser(dossier, maintenant, `Lot ${lotId} (${lot.spec}) soumis : vérifié (Gate et preuve valides).`);
  if (terminee) journaliser(dossier, maintenant, 'Tous les lots sont vérifiés : mission terminée.');
  return res('PASS', { id: mission.id, lot: lotId, etat: 'verifie', terminee, motifs: [] });
}

/** Additionne une consommation DÉCLARÉE (jamais mesurée par l'outil). */
export function consigner(projetDir, id, { tokens = 0, duree_h = 0, cout_eur = 0, note, maintenant } = {}) {
  const ch = charger(projetDir, id);
  if (!ch) return introuvable(id);
  const valeurs = { tokens, duree_h, cout_eur };
  const motifs = Object.entries(valeurs)
    .filter(([, v]) => typeof v !== 'number' || !Number.isFinite(v) || v < 0)
    .map(([cle, v]) => `Consommation « ${cle} » refusée : ${JSON.stringify(v)} (un nombre positif ou nul est attendu ; une consommation ne se retranche pas).`);
  if (motifs.length) return res('FAIL', { id: ch.mission.id, motifs });
  const { dossier, mission } = ch;
  const conso = { tokens: 0, duree_h: 0, cout_eur: 0, ...mission.consommation };
  for (const cle of Object.keys(valeurs)) conso[cle] = Math.round((Number(conso[cle]) + valeurs[cle]) * 1e6) / 1e6;
  mission.consommation = conso;
  ecrireMission(dossier, mission);
  journaliser(dossier, maintenant, `Consommation déclarée : +${tokens} tokens, +${duree_h} h, +${cout_eur} €${texte(note) ? ` — ${texte(note)}` : ''}.`);
  const arrets = evaluerArret(mission, {}).filter((a) => a.regle === 'budget');
  return res('PASS', { id: mission.id, consommation: conso, arrets, motifs: arrets.map((a) => a.motif) });
}

/** Franchissement d'un point humain (humain seulement, vague terminée). */
export async function franchirPoint(projetDir, id, vague, { par, note, env, maintenant, deps } = {}) {
  const refus = refusAgent(env);
  if (refus) return refus;
  if (!texte(par)) return res('FAIL', { motifs: ['Le nom de la personne qui franchit le point est obligatoire (par).'] });
  const ch = charger(projetDir, id);
  if (!ch) return introuvable(id);
  const { dossier, mission } = ch;
  const manque = preconditionContrat(mission);
  if (manque) return manque;
  const numero = Number(vague);
  if (!(mission.points_humains ?? []).includes(numero)) {
    return res('FAIL', { id: mission.id, motifs: [`La vague ${vague} n'est pas un point humain de cette mission.`] });
  }
  if ((mission.points_franchis ?? []).some((p) => p.vague === numero)) {
    return res('FAIL', { id: mission.id, motifs: [`Le point humain de la vague ${numero} est déjà franchi.`] });
  }
  const derives = await etatsDerives(projetDir, mission, deps);
  const terminee = calculerVagues(mission.lots)[numero - 1].every((l) => derives.etats[l] === 'verifie');
  if (!terminee) return res('FAIL', { id: mission.id, motifs: [`La vague ${numero} n'est pas terminée : tous ses lots doivent être vérifiés avant le point humain.`] });
  const date = instant(maintenant).toISOString().slice(0, 10);
  mission.points_franchis = [...(mission.points_franchis ?? []), { vague: numero, par: texte(par), date, note: texte(note) || null }];
  ecrireMission(dossier, mission);
  journaliser(dossier, maintenant, `Point humain de la vague ${numero} franchi par ${texte(par)}${texte(note) ? ` — ${texte(note)}` : ''}.`);
  return res('PASS', { id: mission.id, vague: numero, motifs: [] });
}

// ─── Suspension, reprise, abandon ───────────────────────────────────────────

/** Suspend la mission (n'importe qui peut freiner ; seul un humain reprend). */
export function suspendreMission(projetDir, id, { par, motif, maintenant } = {}) {
  if (!texte(par) || !texte(motif)) return res('FAIL', { motifs: ['La suspension demande qui suspend (par) et pourquoi (motif).'] });
  const ch = charger(projetDir, id);
  if (!ch) return introuvable(id);
  const { dossier, mission } = ch;
  if (!['approuvee', 'en-cours'].includes(mission.statut)) {
    return res('FAIL', { id: mission.id, motifs: [`Une mission ${mission.statut} ne se suspend pas.`] });
  }
  mission.statut_avant_suspension = mission.statut;
  mission.statut = 'suspendue';
  ecrireMission(dossier, mission);
  journaliser(dossier, maintenant, `Mission suspendue par ${texte(par)} : ${texte(motif)}.`);
  return res('PASS', { id: mission.id, statut: 'suspendue', motifs: [] });
}

/** Reprise humaine : lève la suspension et remet le compteur d'échecs à zéro. */
export function reprendreMission(projetDir, id, { par, motif, env, maintenant } = {}) {
  const refus = refusAgent(env);
  if (refus) return refus;
  if (!texte(par)) return res('FAIL', { motifs: ['La reprise demande qui reprend la main (par).'] });
  const ch = charger(projetDir, id);
  if (!ch) return introuvable(id);
  const { dossier, mission } = ch;
  if (!['suspendue', 'approuvee', 'en-cours'].includes(mission.statut)) {
    return res('FAIL', { id: mission.id, motifs: [`Une mission ${mission.statut} ne se reprend pas.`] });
  }
  if (mission.statut === 'suspendue') mission.statut = mission.statut_avant_suspension ?? 'approuvee';
  delete mission.statut_avant_suspension;
  mission.echecs_consecutifs = 0;
  ecrireMission(dossier, mission);
  journaliser(dossier, maintenant, `Reprise par ${texte(par)}${texte(motif) ? ` : ${texte(motif)}` : ''} (compteur d'échecs remis à zéro).`);
  return res('PASS', { id: mission.id, statut: mission.statut, motifs: [] });
}

/** Abandon humain, définitif. */
export function abandonnerMission(projetDir, id, { par, motif, env, maintenant } = {}) {
  const refus = refusAgent(env);
  if (refus) return refus;
  if (!texte(par) || !texte(motif)) return res('FAIL', { motifs: ['L\'abandon demande qui décide (par) et pourquoi (motif).'] });
  const ch = charger(projetDir, id);
  if (!ch) return introuvable(id);
  const { dossier, mission } = ch;
  if (mission.statut === 'terminee' || mission.statut === 'abandonnee') {
    return res('FAIL', { id: mission.id, motifs: [`La mission est déjà ${mission.statut}.`] });
  }
  mission.statut = 'abandonnee';
  ecrireMission(dossier, mission);
  journaliser(dossier, maintenant, `Mission abandonnée par ${texte(par)} : ${texte(motif)}.`);
  return res('PASS', { id: mission.id, statut: 'abandonnee', motifs: [] });
}

// ─── Synthèse ───────────────────────────────────────────────────────────────

function synthese(mission) {
  const conso = mission.consommation ?? {};
  return Object.fromEntries(DIMENSIONS_BUDGET.map(({ plafond, conso: cle }) => {
    const plafondFixe = mission.budget?.[plafond] ?? null;
    const valeur = Number(conso[cle] ?? 0);
    return [cle, { valeur, plafond: plafondFixe, pourcentage: plafondFixe ? Math.round((valeur / plafondFixe) * 100) : null }];
  }));
}

/** Synthèse d'une mission : contrat, approbation, avancement, consommation, arrêts, lots à lancer. */
export async function etatMission(projetDir, id, deps) {
  const ch = charger(projetDir, id);
  if (!ch) return introuvable(id);
  const { mission } = ch;
  const erreurs = validerContrat(mission);
  const appro = etatApprobation(mission);
  const derives = await etatsDerives(projetDir, mission, deps);
  const arrets = arretsMission(mission, derives.etats);
  const actif = erreurs.length === 0 && appro.valide && !['terminee', 'abandonnee'].includes(mission.statut);
  const prochains = actif && arrets.length === 0 ? proposer(mission, derives) : [];

  let verdict = 'PASS';
  if (erreurs.length || !appro.valide) verdict = 'JNSP';
  else if (arrets.some((a) => a.regle !== 'point-humain')) verdict = 'FAIL';
  else if (arrets.length) verdict = 'CONDITIONAL';
  const motifs = erreurs.length ? ['Contrat invalide :', ...erreurs] : appro.valide ? arrets.map((a) => a.motif) : [appro.motif];
  return res(verdict, {
    mission: { id: mission.id, titre: mission.titre, intent: mission.intent, statut: mission.statut },
    approbation: { valide: appro.valide, par: mission.approbation?.par ?? null, date: mission.approbation?.date ?? null, motif: appro.motif },
    progression: progression(mission, derives.etats),
    consommation: synthese(mission),
    echecs_consecutifs: Number(mission.echecs_consecutifs ?? 0),
    arrets,
    prochains,
    anomalies: derives.anomalies,
    motifs,
  });
}

// Internes partagés avec `lib/mission-contrat.js` (composition du contrat).
export { charger as chargerMission, ecrireMission, journaliser as journaliserMission, introuvable as missionIntrouvable, res as resultat, texte as texteNet, specExiste };

// Alias EN
export {
  listerMissions as listMissions,
  lireMission as readMission,
  prochainNumero as nextNumber,
  creerMission as createMission,
  approuverMission as approveMission,
  etatApprobation as approvalState,
  etatsDerives as derivedStates,
  prochainsLots as nextLots,
  demarrerLot as startLot,
  soumettreLot as submitLot,
  consigner as recordUsage,
  franchirPoint as crossHumanCheckpoint,
  suspendreMission as suspendMission,
  reprendreMission as resumeMission,
  abandonnerMission as abandonMission,
  etatMission as missionStatus,
};
