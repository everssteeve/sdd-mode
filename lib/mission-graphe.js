// AIAD SDD Mode — Graphe d'une Mission : lots, vagues, empreinte, règles d'arrêt (2.0).
//
// **Cap stratégique** : une longue exécution agentique tient si elle est
// découpée en graphe, exécutée par vagues, bornée AVANT de commencer (budget,
// critères d'arrêt) et si l'avancement ne peut pas être déclaré par l'agent.
// Ce module est le calcul PUR de la Mission (contrat d'exécution d'un Intent
// ambitieux) : aucune lecture de disque, aucune horloge, aucun effet. Les
// effets (stockage, journal, Gate, preuves) sont dans `lib/mission.js`.
//
// **Limites assumées** : la consommation (tokens, durée, coût) que ce module
// compare au budget est DÉCLARÉE par qui la consigne ; il ne la mesure pas.
// L'empreinte détecte qu'un contrat a changé depuis l'approbation, pas qui l'a
// changé. Un lot n'est « vérifié » que si l'appelant lui fournit un état issu
// d'une preuve : ce module ne juge pas la preuve.
//
// **Zero-dep**. Fonctions pures.
//
// @intent INTENT-040
// @spec SPEC-040-3-missions
// @verified-by test/mission-graphe.test.js
//
// Documentation : https://aiad.ovh

import { createHash } from 'node:crypto';

/** Format d'un identifiant de lot : libre (`L1`, `schema-db`, `A_2`…). */
export const FORMAT_ID_LOT = /^[A-Za-z0-9_-]+$/;

/** Erreur d'un contrat sans lot : une incomplétude (brouillon à remplir), pas une incohérence. */
export const ERREUR_AUCUN_LOT = 'Aucun lot : une mission porte au moins un lot (une SPEC).';

/** Dimensions du budget : clé du plafond, clé de la consommation, libellé. */
export const DIMENSIONS_BUDGET = Object.freeze([
  Object.freeze({ plafond: 'tokens_max', conso: 'tokens', libelle: 'tokens' }),
  Object.freeze({ plafond: 'duree_max_h', conso: 'duree_h', libelle: 'durée (heures)' }),
  Object.freeze({ plafond: 'cout_max_eur', conso: 'cout_eur', libelle: 'coût (euros)' }),
]);

const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const estPlafond = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const listeDe = (v) => (Array.isArray(v) ? v : []);

/**
 * Cherche un cycle de dépendances. Retourne le chemin fermé
 * (`['L1', 'L2', 'L1']` : L1 dépend de L2, qui dépend de L1) ou `null`.
 * Les dépendances inconnues sont ignorées ; `ignorerBoucles` ignore aussi
 * l'auto-dépendance (signalée à part).
 */
function trouverCycle(lots, { ignorerBoucles = false } = {}) {
  const deps = new Map();
  for (const lot of lots) if (estObjet(lot) && typeof lot.id === 'string') deps.set(lot.id, listeDe(lot.depend));
  const couleur = new Map();
  const pile = [];
  const visiter = (id) => {
    couleur.set(id, 1);
    pile.push(id);
    for (const d of deps.get(id)) {
      if (!deps.has(d) || (ignorerBoucles && d === id)) continue;
      if (couleur.get(d) === 1) return [...pile.slice(pile.indexOf(d)), d];
      if (!couleur.has(d)) {
        const trouve = visiter(d);
        if (trouve) return trouve;
      }
    }
    pile.pop();
    couleur.set(id, 2);
    return null;
  };
  for (const id of deps.keys()) {
    if (couleur.has(id)) continue;
    const trouve = visiter(id);
    if (trouve) return trouve;
  }
  return null;
}

/**
 * Couches topologiques : la vague 1 réunit les lots sans dépendance ; un lot
 * est dans la vague qui suit la plus tardive de ses dépendances. Ordre stable
 * (ordre de déclaration). Lève une erreur explicite sur un cycle ou une
 * dépendance inconnue.
 *
 * @param {Array<{ id: string, depend?: string[] }>} lots
 * @returns {string[][]}
 */
export function calculerVagues(lots) {
  const liste = listeDe(lots);
  const parId = new Map(liste.map((l) => [l.id, l]));
  const cycle = trouverCycle(liste);
  if (cycle) throw new Error(`Cycle de dépendances : ${cycle.join(' → ')}`);
  for (const lot of liste) {
    for (const d of listeDe(lot.depend)) {
      if (!parId.has(d)) throw new Error(`Le lot ${lot.id} dépend d'un lot inconnu : ${d}`);
    }
  }
  const rang = new Map();
  const rangDe = (id) => {
    if (!rang.has(id)) {
      const deps = listeDe(parId.get(id).depend);
      rang.set(id, deps.length === 0 ? 1 : 1 + Math.max(...deps.map(rangDe)));
    }
    return rang.get(id);
  };
  const vagues = [];
  for (const lot of liste) {
    const r = rangDe(lot.id);
    while (vagues.length < r) vagues.push([]);
    vagues[r - 1].push(lot.id);
  }
  return vagues;
}

/**
 * Valide le contrat d'une mission (lots, budget, arrêts, points humains).
 * Retourne la liste des erreurs lisibles ; vide si le contrat est valide.
 *
 * @param {object} mission
 * @returns {string[]}
 */
export function validerContrat(mission) {
  const erreurs = [];
  if (!estObjet(mission)) return ['La mission est absente ou illisible.'];
  const lots = listeDe(mission.lots);

  if (lots.length === 0) erreurs.push(ERREUR_AUCUN_LOT);

  const vus = new Set();
  lots.forEach((lot, i) => {
    if (!estObjet(lot)) { erreurs.push(`Lot n°${i + 1} : entrée illisible.`); return; }
    const nom = typeof lot.id === 'string' && lot.id !== '' ? lot.id : `n°${i + 1}`;
    if (typeof lot.id !== 'string' || !FORMAT_ID_LOT.test(lot.id)) {
      erreurs.push(`Lot ${nom} : identifiant hors format (lettres, chiffres, « _ » et « - » seulement).`);
    } else if (vus.has(lot.id)) {
      erreurs.push(`Lot ${lot.id} : identifiant en double.`);
    }
    if (typeof lot.id === 'string') vus.add(lot.id);
    if (typeof lot.spec !== 'string' || lot.spec.trim() === '') {
      erreurs.push(`Lot ${nom} : aucune SPEC (champ « spec » vide).`);
    } else if (!FORMAT_ID_LOT.test(lot.spec.trim())) {
      erreurs.push(`Lot ${nom} : identifiant de SPEC hors format (« ${lot.spec} »).`);
    }
    if (lot.depend !== undefined && !Array.isArray(lot.depend)) {
      erreurs.push(`Lot ${nom} : « depend » doit être une liste d'identifiants de lots.`);
    }
  });

  const connus = new Set(lots.filter(estObjet).map((l) => l.id));
  for (const lot of lots.filter(estObjet)) {
    for (const d of listeDe(lot.depend)) {
      if (d === lot.id) erreurs.push(`Lot ${lot.id} : dépend de lui-même.`);
      else if (!connus.has(d)) erreurs.push(`Lot ${lot.id} : dépendance inconnue « ${d} ».`);
    }
  }
  const cycle = trouverCycle(lots, { ignorerBoucles: true });
  if (cycle) erreurs.push(`Cycle de dépendances : ${cycle.join(' → ')} (chaque lot dépend du suivant).`);

  // Budget : au moins une dimension fixée, chaque dimension fixée strictement positive.
  const budget = mission.budget;
  if (!estObjet(budget)) {
    erreurs.push('Budget absent : fixe au moins un plafond (tokens_max, duree_max_h ou cout_max_eur).');
  } else {
    let fixees = 0;
    for (const { plafond } of DIMENSIONS_BUDGET) {
      const v = budget[plafond];
      if (v === null || v === undefined) continue;
      if (estPlafond(v)) fixees += 1;
      else erreurs.push(`Budget : « ${plafond} » doit être un nombre strictement positif (reçu ${JSON.stringify(v)}).`);
    }
    if (fixees === 0 && !erreurs.some((e) => e.startsWith('Budget :'))) {
      erreurs.push('Budget non fixé : au moins une des trois dimensions (tokens_max, duree_max_h, cout_max_eur) doit être positive.');
    }
  }

  const max = mission.arret?.echecs_consecutifs_max;
  if (!Number.isInteger(max) || max < 1) {
    erreurs.push(`Arrêt : « echecs_consecutifs_max » doit être un entier supérieur ou égal à 1 (reçu ${JSON.stringify(max)}).`);
  }

  const points = mission.points_humains === undefined ? [] : mission.points_humains;
  if (!Array.isArray(points)) {
    erreurs.push('Points humains : « points_humains » doit être une liste de numéros de vague.');
  } else {
    let nbVagues = null;
    if (!cycle && erreurs.every((e) => !/dépendance inconnue|dépend de lui-même/.test(e)) && lots.length > 0) {
      try { nbVagues = calculerVagues(lots.filter(estObjet)).length; } catch { nbVagues = null; }
    }
    for (const p of points) {
      if (!Number.isInteger(p) || p < 1) erreurs.push(`Point humain : « ${JSON.stringify(p)} » n'est pas un numéro de vague (entier ≥ 1).`);
      else if (nbVagues !== null && p > nbVagues) {
        erreurs.push(`Point humain : la vague ${p} n'existe pas (le contrat compte ${nbVagues} vague${nbVagues > 1 ? 's' : ''}).`);
      }
    }
  }
  return erreurs;
}

/** JSON canonique : clés triées récursivement, sans espace. */
function canonique(valeur) {
  if (Array.isArray(valeur)) return valeur.map(canonique);
  if (estObjet(valeur)) {
    return Object.fromEntries(Object.keys(valeur).sort().map((k) => [k, canonique(valeur[k])]));
  }
  return valeur === undefined ? null : valeur;
}

/**
 * Empreinte du contrat approuvé : `intent`, `titre`, `lots` (id, spec, titre,
 * dépendances triées), `budget`, `arret`, `points_humains`. Ni l'avancement,
 * ni la consommation, ni le journal : ils changent légitimement.
 *
 * @param {object} mission
 * @returns {string} `sha256:<hex>`
 */
export function empreinteContrat(mission) {
  const m = estObjet(mission) ? mission : {};
  const budget = estObjet(m.budget) ? m.budget : {};
  const contrat = {
    intent: m.intent ?? null,
    titre: m.titre ?? null,
    lots: listeDe(m.lots).map((l) => ({
      id: l?.id ?? null,
      spec: l?.spec ?? null,
      titre: l?.titre ?? null,
      depend: [...listeDe(l?.depend)].sort(),
    })),
    budget: Object.fromEntries(DIMENSIONS_BUDGET.map(({ plafond }) => [plafond, budget[plafond] ?? null])),
    arret: m.arret ?? null,
    points_humains: [...listeDe(m.points_humains)].sort((a, b) => a - b),
  };
  return `sha256:${createHash('sha256').update(JSON.stringify(canonique(contrat)), 'utf-8').digest('hex')}`;
}

/**
 * Règles d'arrêt déclenchées. `etatsLots` : état FAISANT FOI de chaque lot
 * (`{ L1: 'verifie', … }`), jamais l'état déclaré par l'agent.
 *
 * @param {object} mission
 * @param {Record<string, string>} etatsLots
 * @returns {Array<{ regle: 'budget'|'echecs'|'point-humain'|'suspendue', motif: string }>}
 */
export function evaluerArret(mission, etatsLots) {
  const arrets = [];
  const etats = etatsLots ?? {};
  const conso = mission?.consommation ?? {};
  for (const { plafond, conso: cle, libelle } of DIMENSIONS_BUDGET) {
    const max = mission?.budget?.[plafond];
    if (!estPlafond(max)) continue;
    const valeur = Number(conso[cle] ?? 0);
    if (valeur >= max) arrets.push({ regle: 'budget', motif: `Budget ${libelle} atteint : ${valeur} consommé pour un plafond de ${max}.` });
  }
  const maxEchecs = mission?.arret?.echecs_consecutifs_max;
  const echecs = Number(mission?.echecs_consecutifs ?? 0);
  if (Number.isInteger(maxEchecs) && maxEchecs >= 1 && echecs >= maxEchecs) {
    arrets.push({ regle: 'echecs', motif: `${echecs} échecs consécutifs de vérification (arrêt fixé à ${maxEchecs}) : un humain doit reprendre la main.` });
  }
  const franchis = new Set(listeDe(mission?.points_franchis).map((p) => p?.vague));
  let vagues = [];
  try { vagues = calculerVagues(listeDe(mission?.lots)); } catch { vagues = []; }
  for (const point of listeDe(mission?.points_humains)) {
    const lotsVague = vagues[point - 1];
    if (!lotsVague || franchis.has(point)) continue;
    if (lotsVague.every((id) => etats[id] === 'verifie')) {
      arrets.push({ regle: 'point-humain', motif: `Point humain : la vague ${point} est vérifiée ; un humain doit la revoir puis la franchir (hors session d'agent).` });
    }
  }
  if (mission?.statut === 'suspendue') arrets.push({ regle: 'suspendue', motif: 'La mission est suspendue : un humain doit la reprendre.' });
  return arrets;
}

/**
 * Avancement de la mission, par vague.
 *
 * @param {object} mission
 * @param {Record<string, string>} etatsLots
 * @returns {{ total: number, verifies: number, pourcentage: number, vagues: Array<{ numero: number, lots: Array<{ id: string, spec: string, etat: string }>, terminee: boolean }> }}
 */
export function progression(mission, etatsLots) {
  const lots = listeDe(mission?.lots);
  const etats = etatsLots ?? {};
  const etatDe = (id) => etats[id] ?? 'a-faire';
  const total = lots.length;
  const verifies = lots.filter((l) => etatDe(l.id) === 'verifie').length;
  let groupes = [];
  try { groupes = calculerVagues(lots); } catch { groupes = []; }
  const parId = new Map(lots.map((l) => [l.id, l]));
  const vagues = groupes.map((ids, i) => ({
    numero: i + 1,
    lots: ids.map((id) => ({ id, spec: parId.get(id).spec, etat: etatDe(id) })),
    terminee: ids.every((id) => etatDe(id) === 'verifie'),
  }));
  return { total, verifies, pourcentage: total === 0 ? 0 : Math.round((verifies / total) * 100), vagues };
}

// Alias EN
export {
  validerContrat as validateContract,
  calculerVagues as computeWaves,
  empreinteContrat as contractFingerprint,
  evaluerArret as evaluateStop,
  progression as progress,
};
