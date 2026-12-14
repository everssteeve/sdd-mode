// AIAD SDD Mode — Composition du contrat d'une Mission en ligne de commande (2.0).
//
// **Cap stratégique** : `mission new` crée un gabarit invalide ; sans ce module,
// lots, budget, points humains et arrêts ne se renseignent qu'en éditant
// `mission.json` à la main. Ces fonctions composent le contrat pas à pas, sous
// le contrôle de `validerContrat` (lib/mission-graphe.js).
//
// **Règles** :
//   1. seul un BROUILLON non approuvé se compose : l'empreinte du contrat
//      invaliderait l'approbation d'un contrat approuvé, et un contrat qui
//      s'est approuvé ne se modifie pas en douce (FAIL, rien n'est écrit) ;
//   2. un brouillon est incomplet par nature (budget vide, lot d'exemple) : une
//      opération n'est refusée que si elle INTRODUIT une erreur de contrat
//      (dépendance inconnue, doublon, vague inexistante, valeur invalide…) ;
//      retirer le dernier lot n'en est pas une (le brouillon redevient
//      incomplet), et le lot d'exemple se remplace en réutilisant son id ;
//      les erreurs qui restent sont rendues dans `restant`, et `approve` les
//      refuse tant qu'elles existent ;
//   3. ce sont des gestes de préparation, pas des décisions : ils ne sont pas
//      refusés en session d'agent (l'approbation, elle, reste humaine).
//
// **Zero-dep**. `modifierContrat` est pur (aucune lecture ni écriture) ; les
// fonctions d'écriture l'enveloppent. Elles retournent `{ code, verdict,
// motifs, … }` (contrat de `lib/verdict.js`), jamais d'exception ni de sortie.
//
// @intent INTENT-040
// @spec SPEC-040-3-missions
// @verified-by test/mission-contrat.test.js
//
// Documentation : https://aiad.ovh

import { DIMENSIONS_BUDGET, ERREUR_AUCUN_LOT, FORMAT_ID_LOT, calculerVagues, validerContrat } from './mission-graphe.js';
import { SPEC_EXEMPLE, chargerMission, ecrireMission, journaliserMission, missionIntrouvable, resultat, specExiste, texteNet } from './mission.js';

const estPositif = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

// ─── Calcul pur ─────────────────────────────────────────────────────────────

/** Applique l'opération à la copie ; rend `{ motifs, resume }` (motifs non vides : refus). */
function appliquer(copie, op) {
  const lots = Array.isArray(copie.lots) ? copie.lots : [];
  const refus = (...motifs) => ({ motifs, resume: '' });
  switch (op.action) {
    case 'ajouter-lot': {
      const id = texteNet(op.id);
      const spec = texteNet(op.spec);
      const apres = Array.isArray(op.apres) ? op.apres.map(texteNet).filter(Boolean) : [];
      if (!id) return refus('Identifiant de lot manquant.');
      if (!spec) return refus(`Lot ${id} : SPEC manquante (une SPEC par lot).`);
      if (!FORMAT_ID_LOT.test(id)) return refus(`Lot ${id} : identifiant hors format (lettres, chiffres, « _ » et « - » seulement).`);
      // Le lot d'exemple du gabarit cède sa place : son identifiant se réutilise.
      const existant = lots.find((l) => l?.id === id);
      const remplace = existant?.spec === SPEC_EXEMPLE;
      if (existant && !remplace) return refus(`Lot ${id} : identifiant déjà pris.`);
      const lot = { id, spec, ...(texteNet(op.titre) ? { titre: texteNet(op.titre) } : {}), depend: [...new Set(apres)] };
      copie.lots = remplace ? lots.map((l) => (l === existant ? lot : l)) : [...lots, lot];
      copie.etats = { ...copie.etats, [id]: 'a-faire' };
      const suite = lot.depend.length ? `, après ${lot.depend.join(', ')}` : '';
      return { motifs: [], resume: `lot ${id} (${spec}) ${remplace ? 'ajouté à la place du lot d\'exemple' : 'ajouté'}${suite}` };
    }
    case 'retirer-lot': {
      const id = texteNet(op.id);
      if (!lots.some((l) => l?.id === id)) return refus(`Lot inconnu : ${id || '(vide)'}.`);
      const dependants = lots.filter((l) => Array.isArray(l?.depend) && l.depend.includes(id)).map((l) => l.id);
      if (dependants.length) return refus(`Lot ${id} : encore attendu par ${dependants.join(', ')} ; retire ces lots (ou leurs dépendances) d'abord.`);
      copie.lots = lots.filter((l) => l?.id !== id);
      const { [id]: _retire, ...etats } = copie.etats ?? {};
      copie.etats = etats;
      return { motifs: [], resume: `lot ${id} retiré` };
    }
    case 'fixer-budget': {
      const budget = { ...copie.budget };
      const fixes = [];
      for (const { plafond, conso, libelle } of DIMENSIONS_BUDGET) {
        const v = op[conso];
        if (v === undefined) continue;
        if (!estPositif(v)) return refus(`Budget « ${libelle} » refusé : ${String(v)} (un nombre strictement positif est attendu).`);
        budget[plafond] = v;
        fixes.push(`${plafond} = ${v}`);
      }
      if (fixes.length === 0) return refus('Aucune dimension de budget donnée (tokens, duree_h, cout_eur).');
      copie.budget = budget;
      return { motifs: [], resume: `budget fixé : ${fixes.join(', ')}` };
    }
    case 'fixer-arret': {
      const max = op.echecs_consecutifs_max;
      if (!Number.isInteger(max) || max < 1) return refus(`Arrêt « echecs_consecutifs_max » refusé : ${String(max)} (un entier supérieur ou égal à 1 est attendu).`);
      copie.arret = { ...copie.arret, echecs_consecutifs_max: max };
      return { motifs: [], resume: `arrêt après ${max} échec${max > 1 ? 's' : ''} consécutif${max > 1 ? 's' : ''}` };
    }
    case 'declarer-point':
    case 'retirer-point': {
      const vague = op.vague;
      if (!Number.isInteger(vague) || vague < 1) return refus(`Vague invalide : ${String(vague)} (un entier supérieur ou égal à 1 est attendu).`);
      const points = Array.isArray(copie.points_humains) ? copie.points_humains : [];
      const present = points.includes(vague);
      if (op.action === 'declarer-point') {
        if (present) return refus(`Le point humain de la vague ${vague} est déjà déclaré.`);
        copie.points_humains = [...points, vague].sort((a, b) => a - b);
        return { motifs: [], resume: `point humain déclaré après la vague ${vague}` };
      }
      if (!present) return refus(`Aucun point humain déclaré après la vague ${vague}.`);
      copie.points_humains = points.filter((p) => p !== vague);
      return { motifs: [], resume: `point humain retiré après la vague ${vague}` };
    }
    default:
      return refus(`Opération de contrat inconnue : ${String(op.action)}.`);
  }
}

/**
 * Applique une opération sur le contrat d'un brouillon, sans rien écrire.
 * Refus (FAIL) : mission non brouillon ou déjà approuvée, argument invalide,
 * ou opération qui introduit une erreur de `validerContrat`.
 *
 * @param {object} mission
 * @param {{ action: 'ajouter-lot'|'retirer-lot'|'fixer-budget'|'fixer-arret'|'declarer-point'|'retirer-point' } & object} op
 * @returns {{ code: number, verdict: string, motifs: string[], mission?: object, restant?: string[], valide?: boolean, resume?: string }}
 */
export function modifierContrat(mission, op) {
  if (mission === null || typeof mission !== 'object') return resultat('FAIL', { motifs: ['La mission est absente ou illisible.'] });
  if (mission.statut !== 'brouillon' || mission.approbation) {
    const etat = mission.approbation ? 'approuvée' : mission.statut;
    return resultat('FAIL', { id: mission.id, motifs: [`La mission est ${etat} : son contrat ne se modifie plus (l'approbation porte l'empreinte du contrat). Le contrat se compose tant que la mission est un brouillon.`] });
  }
  const copie = structuredClone(mission);
  const { motifs, resume } = appliquer(copie, op ?? {});
  if (motifs.length) return resultat('FAIL', { id: mission.id, motifs });
  const avant = new Set(validerContrat(mission));
  const restant = validerContrat(copie);
  // Retirer le dernier lot laisse le brouillon incomplet, pas incohérent : l'erreur
  // reste dans `restant` et `approve` la refuse.
  const tolere = (e) => op?.action === 'retirer-lot' && e === ERREUR_AUCUN_LOT;
  const nouvelles = restant.filter((e) => !avant.has(e) && !tolere(e));
  if (nouvelles.length) return resultat('FAIL', { id: mission.id, motifs: ['Refusé, le contrat deviendrait incohérent :', ...nouvelles] });
  return resultat('PASS', { id: mission.id, mission: copie, restant, valide: restant.length === 0, resume, motifs: [] });
}

// ─── Écriture ───────────────────────────────────────────────────────────────

function composer(projetDir, id, op, { par, maintenant } = {}) {
  const ch = chargerMission(projetDir, id);
  if (!ch) return missionIntrouvable(id);
  const r = modifierContrat(ch.mission, op);
  if (r.verdict !== 'PASS') return r;
  ecrireMission(ch.dossier, r.mission);
  journaliserMission(ch.dossier, maintenant, `Contrat (brouillon) : ${r.resume}${texteNet(par) ? ` — par ${texteNet(par)}` : ''}.`);
  return r;
}

/** Ajoute un lot `{ id, spec, titre?, apres?: string[] }` (`apres` : lots dont il dépend). */
export function ajouterLot(projetDir, id, { id: lotId, spec, titre, apres, par, maintenant } = {}) {
  return composer(projetDir, id, { action: 'ajouter-lot', id: lotId, spec, titre, apres }, { par, maintenant });
}

/** Retire un lot (refusé tant qu'un autre lot en dépend). */
export function retirerLot(projetDir, id, lotId, { par, maintenant } = {}) {
  return composer(projetDir, id, { action: 'retirer-lot', id: lotId }, { par, maintenant });
}

/** Fixe des dimensions du budget (`tokens`, `duree_h`, `cout_eur`) ; les autres restent inchangées. */
export function fixerBudget(projetDir, id, { tokens, duree_h, cout_eur, par, maintenant } = {}) {
  return composer(projetDir, id, { action: 'fixer-budget', tokens, duree_h, cout_eur }, { par, maintenant });
}

/** Fixe les critères d'arrêt du schéma : `echecs_consecutifs_max` (entier ≥ 1). */
export function fixerArret(projetDir, id, { echecs_consecutifs_max, par, maintenant } = {}) {
  return composer(projetDir, id, { action: 'fixer-arret', echecs_consecutifs_max }, { par, maintenant });
}

/** Déclare un point humain après la vague donnée. */
export function declarerPointHumain(projetDir, id, vague, { par, maintenant } = {}) {
  return composer(projetDir, id, { action: 'declarer-point', vague: Number(vague) }, { par, maintenant });
}

/** Retire le point humain déclaré après la vague donnée. */
export function retirerPointHumain(projetDir, id, vague, { par, maintenant } = {}) {
  return composer(projetDir, id, { action: 'retirer-point', vague: Number(vague) }, { par, maintenant });
}

// ─── Lecture ────────────────────────────────────────────────────────────────

/**
 * Plan du contrat : vagues calculées, budget, points humains, arrêts et erreurs
 * restantes. JNSP tant que le contrat est invalide, FAIL si une SPEC d'un lot
 * est absente de `.aiad/specs/`, PASS sinon (prêt à être approuvé par un humain).
 */
export function planContrat(projetDir, id) {
  const ch = chargerMission(projetDir, id);
  if (!ch) return missionIntrouvable(id);
  const { mission } = ch;
  const erreurs = validerContrat(mission);
  const lots = (Array.isArray(mission.lots) ? mission.lots : []).filter((l) => l !== null && typeof l === 'object');
  let groupes = [];
  try { groupes = calculerVagues(lots); } catch { groupes = []; }
  const parId = new Map(lots.map((l) => [l.id, l]));
  const points = Array.isArray(mission.points_humains) ? mission.points_humains : [];
  const vagues = groupes.map((ids, i) => ({
    numero: i + 1,
    point_humain: points.includes(i + 1),
    lots: ids.map((lid) => ({ id: lid, spec: parId.get(lid).spec, titre: parId.get(lid).titre ?? null, depend: parId.get(lid).depend ?? [] })),
  }));
  const specsAbsentes = lots.filter((l) => typeof l.spec === 'string' && !specExiste(projetDir, l.spec)).map((l) => `Lot ${l.id} : la SPEC ${l.spec} n'existe pas dans .aiad/specs/.`);
  const verdict = erreurs.length ? 'JNSP' : specsAbsentes.length ? 'FAIL' : 'PASS';
  const motifs = [...(erreurs.length ? ['Contrat invalide :', ...erreurs] : []), ...specsAbsentes];
  return resultat(verdict, {
    id: mission.id,
    mission: { id: mission.id, titre: mission.titre, intent: mission.intent, statut: mission.statut },
    vagues,
    budget: mission.budget ?? null,
    points_humains: points,
    arret: mission.arret ?? null,
    erreurs,
    specs_absentes: specsAbsentes,
    motifs,
  });
}

// Alias EN
export {
  modifierContrat as modifyContract,
  ajouterLot as addLot,
  retirerLot as removeLot,
  fixerBudget as setBudget,
  fixerArret as setStopCriteria,
  declarerPointHumain as declareHumanCheckpoint,
  retirerPointHumain as removeHumanCheckpoint,
  planContrat as contractPlan,
};
