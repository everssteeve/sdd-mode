// AIAD SDD Mode — Dossier de preuves par changement (2.0).
//
// **Cap stratégique** : un auditeur doit pouvoir relire, pour un changement, la
// chaîne Intent → SPEC → Gate (décision humaine) → preuve d'exécution, avec une
// empreinte par pièce, sans croire personne sur parole. `assemblerDossier`
// réunit ces pièces dans `.aiad/evidence/<SPEC-ID>/dossier.json` ;
// `verifierDossier` recalcule les empreintes et dit quelle pièce a changé.
//
// Forme motivée par le RTS (UE) 2024/1774, art. 16(2)-(3) (tests et revue avant
// usage) et art. 12 (journalisation protégée contre l'altération). Elle n'en
// atteste pas la conformité : un dossier n'est pas une preuve de conformité.
//
// **Complet** = Intent présent + SPEC présente + Gate valide + preuve valide.
// Un dossier incomplet est écrit quand même (c'est une information) avec le
// verdict FAIL et la liste de ce qui manque en phrases.
//
// **Limites assumées**
//   - La signature est un HMAC-SHA-256 : elle prouve l'intégrité à qui détient
//     la clé. Ce n'est ni une signature à clé publique, ni une attestation
//     SLSA ou in-toto. Quiconque détient la clé peut re-signer un dossier.
//   - Sans clé (≥ 16 caractères), le dossier n'est protégé que contre l'oubli,
//     pas contre quelqu'un qui réécrit le dossier ET les pièces.
//   - La pièce « spec » porte l'empreinte de la SPEC normalisée
//     (`empreinteSpec`) : statut, SQS reporté et cases cochées sont hors empreinte.
//   - Le contenu de l'enregistrement de Gate est lu par `lib/gate-record.js`
//     (injecté, import dynamique par défaut) ; ce module n'en juge pas la validité.
//
// **Zero-dep**.
//
// @intent INTENT-040
// @spec SPEC-040-2-preuves-verify
// @verified-by test/evidence.test.js
//
// Documentation : https://aiad.ovh

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { hmacSign, sha256 } from './audit.js';
import { empreinteSpec, enteteSpec, identifiantSpec, lireProfil } from './controle-humain.js';
import { resoudreSpec } from './gate-precheck.js';
import { codeSortie } from './verdict.js';
import { etatPreuve, lirePreuve } from './verify.js';

/** Schéma du dossier. */
export const SCHEMA_DOSSIER = 'aiad-dossier/1';
/** Longueur minimale d'un secret de signature. */
export const SECRET_MIN = 16;

const posix = (p) => p.split('\\').join('/');

// ─── Fonctions pures ────────────────────────────────────────────────────────

/** Empreinte du dossier : JSON canonique des pièces triées par rôle. */
export function empreinteDossier(pieces) {
  const triees = [...pieces]
    .sort((a, b) => (a.role < b.role ? -1 : a.role > b.role ? 1 : 0))
    .map((p) => ({ role: p.role, chemin: p.chemin, sha256: p.sha256, present: p.present }));
  return sha256(JSON.stringify(triees));
}

/** Corps signé : tout le dossier sauf la signature elle-même. */
export function corpsSigne(d) {
  return JSON.stringify({
    schema: d.schema, spec: d.spec, intent: d.intent, date: d.date, profil: d.profil,
    pieces: d.pieces, gate: d.gate, preuve: d.preuve, manquants: d.manquants,
    complet: d.complet, empreinte_dossier: d.empreinte_dossier,
  });
}

/** Résumé d'un enregistrement de Gate (champs lus avec tolérance). */
export function resumerGate(etat, enr) {
  const e = enr && typeof enr === 'object' ? enr : {};
  return {
    etat: etat ?? null,
    ouvert_par: e.ouvert_par ?? e.ouvertPar ?? null,
    date: e.date ?? e.ouvert_le ?? null,
    sqs: e.sqs ?? null,
  };
}

function resumerPreuve(p) {
  return p ? { verdict: p.verdict ?? null, date: p.date ?? null, commit: p.commit ?? null } : null;
}

// ─── Effets : lecture des pièces ────────────────────────────────────────────

function trouverIntent(projetDir, intent) {
  if (!intent) return null;
  for (const dir of [join(projetDir, '.aiad', 'intents'), join(projetDir, '.aiad', 'intents', 'archive')]) {
    if (!existsSync(dir)) continue;
    const nom = readdirSync(dir).sort().find((f) => f.endsWith('.md') && (f === `${intent}.md` || f.startsWith(`${intent}-`)));
    if (nom) return join(dir, nom);
  }
  return null;
}

function piece(projetDir, role, chemin, empreinteur = sha256) {
  const rel = posix(relative(projetDir, chemin));
  if (!existsSync(chemin)) return { role, chemin: rel, sha256: null, present: false };
  return { role, chemin: rel, sha256: empreinteur(readFileSync(chemin, 'utf-8')), present: true };
}

async function verifierGateParDefaut(projetDir, cible, opts) {
  const mod = await import('./gate-record.js');
  return mod.verifierGate(projetDir, cible, opts);
}

// ─── Assemblage ─────────────────────────────────────────────────────────────

/**
 * Assemble et écrit le dossier de preuves d'une SPEC.
 *
 * Asynchrone : la vérification de la Gate (injectée ou importée) peut l'être.
 *
 * @param {string} projetDir
 * @param {string} cible
 * @param {{ maintenant?: Date, secret?: string, verifierGate?: Function }} [opts]
 * @returns {Promise<{ code: 0|1|2, verdict: string, complet: boolean, manquants: string[], dossier: object|null, chemin: string|null }>}
 */
export async function assemblerDossier(projetDir, cible, {
  maintenant = new Date(),
  secret = process.env.AIAD_AUDIT_SECRET,
  verifierGate = verifierGateParDefaut,
} = {}) {
  const spec = resoudreSpec(projetDir, cible);
  const specId = spec ? identifiantSpec(spec.path, spec.contenu) : null;
  if (!spec || !specId) {
    return {
      code: codeSortie('JNSP'), verdict: 'JNSP', complet: false,
      manquants: [`SPEC introuvable : ${String(cible ?? '')}`], dossier: null, chemin: null,
    };
  }
  const { intent } = enteteSpec(spec.contenu);
  const manquants = [];

  const cheminIntent = trouverIntent(projetDir, intent);
  const pieceIntent = cheminIntent
    ? piece(projetDir, 'intent', cheminIntent)
    : { role: 'intent', chemin: intent ? `.aiad/intents/${intent}-*.md` : '.aiad/intents/', sha256: null, present: false };
  if (!pieceIntent.present) {
    manquants.push(intent ? `Intent absent : aucun fichier ${intent}-*.md` : 'Intent parent non déclaré dans la SPEC');
  }

  const pieceSpec = piece(projetDir, 'spec', spec.path, empreinteSpec);

  let etatGate = 'inconnue';
  let enregistrement = null;
  let gateValide = false;
  let motifsGate = [];
  try {
    const g = await verifierGate(projetDir, cible, {});
    etatGate = g?.etat ?? 'inconnue';
    enregistrement = g?.enregistrement ?? null;
    gateValide = g?.valide === true;
    motifsGate = Array.isArray(g?.motifs) ? g.motifs : [];
  } catch (e) {
    motifsGate = [`vérification de la Gate indisponible (${e.code ?? e.message})`];
  }
  const pieceGate = piece(projetDir, 'gate', join(projetDir, '.aiad', 'gates', `${specId}.json`));
  if (!gateValide) {
    manquants.push(etatGate === 'absente'
      ? 'Gate absente'
      : `Gate non valide (${etatGate})${motifsGate.length ? ` : ${motifsGate.join(' ; ')}` : ''}`);
  }

  const ep = etatPreuve(projetDir, cible);
  const piecePreuve = piece(projetDir, 'preuve', join(projetDir, '.aiad', 'evidence', specId, 'derniere.json'));
  if (!ep.valide) {
    const phrase = {
      absente: 'preuve absente : aucune exécution de verify conservée',
      perimee: 'preuve périmée : la SPEC a changé depuis l\'exécution',
      echec: `preuve en échec : la dernière exécution a rendu ${ep.preuve?.verdict}`,
      inconnue: `preuve illisible ou inattendue : ${ep.motifs.join(' ; ')}`,
    };
    manquants.push(phrase[ep.etat] ?? `preuve non valide (${ep.etat})`);
  }

  const journaux = (lirePreuve(projetDir, specId)?.controles ?? [])
    .filter((c) => c && typeof c.journal === 'string' && c.id)
    .map((c) => piece(projetDir, `journal:${c.id}`, resolve(projetDir, c.journal)));
  for (const j of journaux) if (!j.present) manquants.push(`journal ${j.role.slice(8)} absent : ${j.chemin}`);

  const pieces = [pieceIntent, pieceSpec, pieceGate, piecePreuve, ...journaux];
  const complet = pieceIntent.present && pieceSpec.present && gateValide && ep.valide && manquants.length === 0;

  const dossier = {
    schema: SCHEMA_DOSSIER,
    spec: specId,
    intent,
    date: maintenant.toISOString(),
    profil: lireProfil(projetDir),
    pieces,
    gate: pieceGate.present || etatGate !== 'inconnue' ? resumerGate(etatGate, enregistrement) : null,
    preuve: resumerPreuve(ep.preuve),
    manquants,
    complet,
    empreinte_dossier: empreinteDossier(pieces),
    signature: null,
    signe: false,
  };
  if (typeof secret === 'string' && secret.length >= SECRET_MIN) {
    dossier.signature = hmacSign(corpsSigne(dossier), secret);
    dossier.signe = true;
  }

  const dir = join(projetDir, '.aiad', 'evidence', specId);
  mkdirSync(dir, { recursive: true });
  const chemin = join(dir, 'dossier.json');
  writeFileSync(chemin, `${JSON.stringify(dossier, null, 2)}\n`, 'utf-8');

  const verdict = complet ? 'PASS' : 'FAIL';
  return { code: codeSortie(verdict), verdict, complet, manquants, dossier, chemin };
}

// ─── Vérification ───────────────────────────────────────────────────────────

const ROLES_ATTENDUS = ['intent', 'spec', 'gate', 'preuve'];

/**
 * Recalcule les empreintes d'un dossier écrit et dit ce qui a changé.
 *
 * @param {string} projetDir
 * @param {string} cible
 * @param {{ secret?: string }} [opts]
 * @returns {{ code: 0|1|2, verdict: string, motifs: string[] }}
 */
export function verifierDossier(projetDir, cible, { secret = process.env.AIAD_AUDIT_SECRET } = {}) {
  const spec = resoudreSpec(projetDir, cible);
  const specId = spec ? identifiantSpec(spec.path, spec.contenu) : null;
  const specIdBrut = specId ?? (/SPEC-\d+(?:-\d+[a-z]?)?/i.exec(String(cible ?? ''))?.[0]?.toUpperCase() ?? null);
  if (!specIdBrut) return { code: codeSortie('JNSP'), verdict: 'JNSP', motifs: [`SPEC introuvable : ${String(cible ?? '')}`] };

  const chemin = join(projetDir, '.aiad', 'evidence', specIdBrut, 'dossier.json');
  if (!existsSync(chemin)) {
    return { code: codeSortie('JNSP'), verdict: 'JNSP', motifs: [`dossier absent : ${posix(relative(projetDir, chemin))}`] };
  }
  let d;
  try {
    d = JSON.parse(readFileSync(chemin, 'utf-8'));
  } catch (e) {
    return { code: codeSortie('FAIL'), verdict: 'FAIL', motifs: [`dossier illisible (${e.message})`] };
  }
  if (!d || d.schema !== SCHEMA_DOSSIER || !Array.isArray(d.pieces) || d.spec !== specIdBrut) {
    return { code: codeSortie('FAIL'), verdict: 'FAIL', motifs: ['dossier : schéma ou SPEC inattendus'] };
  }

  const fautes = [];
  for (const p of d.pieces) {
    const abs = typeof p?.chemin === 'string' ? resolve(projetDir, p.chemin) : null;
    if (!abs || isAbsolute(p.chemin) || !(abs + sep).startsWith(resolve(projetDir) + sep)) {
      fautes.push(`pièce ${p?.role} : chemin invalide ou hors du projet`);
      continue;
    }
    const existe = existsSync(abs);
    if (p.present === false) {
      if (existe) fautes.push(`pièce ${p.role} : absente à l'assemblage, présente maintenant (réassembler)`);
      continue;
    }
    if (!existe) { fautes.push(`pièce ${p.role} : supprimée (${p.chemin})`); continue; }
    const contenu = readFileSync(abs, 'utf-8');
    const actuelle = p.role === 'spec' ? empreinteSpec(contenu) : sha256(contenu);
    if (actuelle !== p.sha256) fautes.push(`pièce ${p.role} : modifiée depuis l'assemblage (${p.chemin})`);
  }

  if (empreinteDossier(d.pieces) !== d.empreinte_dossier) {
    fautes.push('dossier retouché : l\'empreinte du dossier ne correspond plus à ses pièces');
  }
  fautes.push(...incoherences(projetDir, d));

  const cleOk = typeof secret === 'string' && secret.length >= SECRET_MIN;
  const infos = [];
  if (d.signe === true) {
    if (!cleOk) infos.push('dossier signé : clé absente, signature non vérifiée');
    else if (typeof d.signature !== 'string' || hmacSign(corpsSigne(d), secret) !== d.signature) {
      fautes.push('signature invalide : mauvaise clé ou dossier retouché');
    }
  } else if (cleOk) {
    fautes.push('dossier non signé alors qu\'une clé est fournie (signature retirée ?)');
  } else {
    infos.push('dossier non signé : intégrité limitée à la cohérence des empreintes');
  }

  if (fautes.length) return { code: codeSortie('FAIL'), verdict: 'FAIL', motifs: fautes };
  if (infos[0]?.startsWith('dossier signé')) return { code: codeSortie('JNSP'), verdict: 'JNSP', motifs: infos };
  return { code: codeSortie('PASS'), verdict: 'PASS', motifs: infos };
}

/** Cohérence interne : un dossier retouché à la main sans toucher aux pièces. */
function incoherences(projetDir, d) {
  const fautes = [];
  const manquants = Array.isArray(d.manquants) ? d.manquants : [];
  const roles = new Map(d.pieces.map((p) => [p.role, p]));
  if (d.complet === true) {
    if (manquants.length) fautes.push('dossier retouché : « complet » alors que des pièces manquent');
    for (const r of ROLES_ATTENDUS) {
      if (!roles.get(r)?.present) fautes.push(`dossier retouché : « complet » sans la pièce ${r}`);
    }
    if (!d.gate || !d.preuve || !['PASS', 'CONDITIONAL'].includes(d.preuve.verdict)) {
      fautes.push('dossier retouché : « complet » sans Gate ou sans preuve valide');
    }
  } else if (manquants.length === 0) {
    fautes.push('dossier retouché : incomplet sans aucun manquant');
  }
  const p = roles.get('preuve');
  if (p?.present && d.preuve) {
    const reelle = lirePreuve(projetDir, d.spec);
    const attendu = JSON.stringify(resumerPreuve(reelle));
    if (reelle && JSON.stringify(d.preuve) !== attendu) fautes.push('dossier retouché : le résumé de la preuve ne correspond pas à derniere.json');
  }
  return fautes;
}

// Alias EN
export {
  assemblerDossier as assembleDossier,
  verifierDossier as verifyDossier,
  empreinteDossier as dossierFingerprint,
};
