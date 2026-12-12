// AIAD SDD Mode — Exécuteur déterministe de preuves (`verify`, 2.0).
//
// **Cap stratégique** : jusqu'ici, « les tests passent » était une affirmation
// de l'agent ou une relecture par un modèle, sans trace conservée. Ce module
// lance les contrôles **déclarés par l'équipe** (`.aiad/verify.json` : tests,
// lint, analyse statique, dépendances, secrets), dans l'ordre, sans modèle, et
// conserve pour chacun la sortie complète (ou plafonnée), le code retour, la
// durée et une empreinte SHA-256 de la sortie complète. Le tout est consigné
// dans `.aiad/evidence/<SPEC-ID>/<horodatage>/preuve.json`, copié vers
// `derniere.json`. Le dossier de preuves (`lib/evidence.js`) s'appuie dessus.
//
// Forme motivée par le RTS (UE) 2024/1774, art. 16(2)-(3) (tests et revue avant
// usage) et art. 12 (journalisation protégée contre l'altération). Elle n'en
// atteste pas la conformité.
//
// **Verdict** : FAIL si un contrôle obligatoire rend un code non nul ou
// dépasse son délai ; CONDITIONAL si seuls des contrôles facultatifs échouent ;
// PASS sinon ; JNSP quand rien n'a pu être vérifié (SPEC introuvable,
// configuration invalide, aucun contrôle déclaré, exécution partielle). Un
// PASS n'est JAMAIS rendu quand rien n'a tourné.
//
// **Limites assumées**
//   - Une preuve atteste qu'une commande a rendu tel code à tel instant, sur
//     tel commit : pas que les tests sont bons ni qu'ils couvrent la SPEC.
//   - Les commandes viennent du dépôt (`.aiad/verify.json`) et sont exécutées
//     par un shell, exactement comme des scripts npm : même niveau de confiance,
//     à relire en revue comme du code. Un dépôt hostile exécute du code à
//     `verify`, comme à `npm test`.
//   - Le fichier de preuve n'est pas signé ici : son intégrité se constate par
//     l'empreinte portée dans le dossier (`lib/evidence.js`) et, si l'équipe
//     détient une clé, par le journal d'audit.
//   - stdout et stderr sont concaténés (l'entrelacement exact est perdu).
//
// **Pureté** : calculs purs (verdict, plafonnement, validation) séparés des
// effets (processus, fichiers, git). Aucune fonction n'appelle `process.exit` :
// elles retournent `{ code, verdict, … }`.
//
// **Zero-dep**.
//
// @intent INTENT-040
// @spec SPEC-040-2-preuves-verify
// @verified-by test/verify.test.js
//
// Documentation : https://aiad.ovh

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendEvenement, sha256 } from './audit.js';
import { empreinteSpec, enteteSpec, identifiantSpec } from './controle-humain.js';
import { resoudreSpec } from './gate-precheck.js';
import { codeSortie } from './verdict.js';

/** Schéma du fichier de preuve. */
export const SCHEMA_PREUVE = 'aiad-preuve/1';
/** Délai par défaut d'un contrôle (secondes). */
export const DELAI_DEFAUT_S = 900;
/** Taille maximale d'un journal conservé (octets) ; au-delà, début et fin sont gardés. */
export const PLAFOND_JOURNAL = 1024 * 1024;

const MAX_BUFFER = 64 * 1024 * 1024;
const FORMAT_ID = /^[a-z0-9-]+$/;

// ─── Fonctions pures ────────────────────────────────────────────────────────

/**
 * Horodatage UTC compact, sûr comme nom de dossier : `20261212T101500Z`.
 *
 * @param {Date} date
 * @returns {string}
 */
export function horodatageCompact(date) {
  return date.toISOString().replace(/\.\d+Z$/, 'Z').replace(/[-:]/g, '');
}

/**
 * Plafonne une sortie à {@link PLAFOND_JOURNAL} octets en gardant le début et
 * la fin, avec une ligne qui dit combien d'octets ont été omis.
 *
 * @param {string} sortie
 * @returns {{ texte: string, tronque: boolean }}
 */
export function plafonnerSortie(sortie) {
  const tampon = Buffer.from(String(sortie ?? ''), 'utf-8');
  if (tampon.length <= PLAFOND_JOURNAL) return { texte: tampon.toString('utf-8'), tronque: false };
  const moitie = PLAFOND_JOURNAL / 2;
  const omis = tampon.length - PLAFOND_JOURNAL;
  const debut = tampon.subarray(0, moitie).toString('utf-8');
  const fin = tampon.subarray(tampon.length - moitie).toString('utf-8');
  return {
    texte: `${debut}\n[aiad-sdd] sortie tronquée : ${omis} octets omis (début et fin conservés)\n${fin}`,
    tronque: true,
  };
}

/**
 * Valide la configuration brute de `.aiad/verify.json`.
 *
 * @param {unknown} brut
 * @returns {{ controles: object[], erreurs: string[] }}
 */
export function validerConfigVerify(brut) {
  const erreurs = [];
  const controles = [];
  if (!brut || typeof brut !== 'object' || Array.isArray(brut) || !Array.isArray(brut.controles)) {
    return { controles, erreurs: ['.aiad/verify.json : l\'objet doit porter un tableau « controles »'] };
  }
  const vus = new Set();
  brut.controles.forEach((c, i) => {
    const nom = `controles[${i}]`;
    if (!c || typeof c !== 'object' || Array.isArray(c)) {
      erreurs.push(`${nom} : objet attendu`);
      return;
    }
    let ok = true;
    if (typeof c.id !== 'string' || !FORMAT_ID.test(c.id)) {
      erreurs.push(`${nom} : « id » doit correspondre à [a-z0-9-]+`);
      ok = false;
    } else if (vus.has(c.id)) {
      erreurs.push(`${nom} : id « ${c.id} » en double`);
      ok = false;
    } else {
      vus.add(c.id);
    }
    if (typeof c.commande !== 'string' || c.commande.trim() === '') {
      erreurs.push(`${nom} : « commande » doit être une chaîne non vide`);
      ok = false;
    }
    if (c.obligatoire !== undefined && typeof c.obligatoire !== 'boolean') {
      erreurs.push(`${nom} : « obligatoire » doit être un booléen`);
      ok = false;
    }
    if (c.delai_s !== undefined && !(Number.isInteger(c.delai_s) && c.delai_s > 0)) {
      erreurs.push(`${nom} : « delai_s » doit être un entier > 0`);
      ok = false;
    }
    if (ok) {
      controles.push({
        id: c.id,
        commande: c.commande,
        obligatoire: c.obligatoire ?? true,
        delai_s: c.delai_s ?? DELAI_DEFAUT_S,
      });
    }
  });
  return { controles, erreurs };
}

/**
 * Verdict d'une exécution : FAIL si un obligatoire échoue, CONDITIONAL si seuls
 * des facultatifs échouent, PASS sinon.
 *
 * @param {Array<{ id: string, obligatoire: boolean, code: number|null, expire: boolean }>} resultats
 * @returns {{ verdict: 'PASS'|'CONDITIONAL'|'FAIL', motifs: string[] }}
 */
export function calculerVerdict(resultats) {
  const echoue = (r) => r.expire || r.code !== 0;
  const decrire = (r) => (r.expire ? 'délai dépassé' : `code ${r.code === null ? 'inconnu (signal)' : r.code}`);
  const obligatoires = resultats.filter((r) => r.obligatoire && echoue(r));
  const facultatifs = resultats.filter((r) => !r.obligatoire && echoue(r));
  const motifs = [
    ...obligatoires.map((r) => `contrôle obligatoire « ${r.id} » en échec : ${decrire(r)}`),
    ...facultatifs.map((r) => `contrôle facultatif « ${r.id} » en échec : ${decrire(r)}`),
  ];
  if (obligatoires.length) return { verdict: 'FAIL', motifs };
  if (facultatifs.length) return { verdict: 'CONDITIONAL', motifs };
  return { verdict: 'PASS', motifs };
}

// ─── Effets : lecture ───────────────────────────────────────────────────────

/**
 * Lit `.aiad/verify.json`. Fichier absent → aucun contrôle, sans erreur.
 *
 * @param {string} projetDir
 * @returns {{ controles: object[], erreurs: string[] }}
 */
export function lireConfigVerify(projetDir) {
  const chemin = join(projetDir, '.aiad', 'verify.json');
  if (!existsSync(chemin)) return { controles: [], erreurs: [] };
  let brut;
  try {
    brut = JSON.parse(readFileSync(chemin, 'utf-8'));
  } catch (e) {
    return { controles: [], erreurs: [`.aiad/verify.json : JSON invalide (${e.message})`] };
  }
  return validerConfigVerify(brut);
}

/** Version du paquet, lue dans son `package.json`. */
export function versionOutil() {
  try {
    const pkg = join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
    return JSON.parse(readFileSync(pkg, 'utf-8')).version ?? null;
  } catch {
    return null;
  }
}

function git(args, cwd) {
  try {
    const r = spawnSync('git', args, { cwd, encoding: 'utf-8' });
    return r.status === 0 ? r.stdout.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Commit courant et propreté de l'arbre (`.aiad/evidence/` ignoré). Hors dépôt
 * git : `{ commit: null, arbre_propre: null }`.
 *
 * @param {string} projetDir
 * @returns {{ commit: string|null, arbre_propre: boolean|null }}
 */
export function etatGit(projetDir) {
  if (git(['rev-parse', '--is-inside-work-tree'], projetDir) !== 'true') {
    return { commit: null, arbre_propre: null };
  }
  const commit = git(['rev-parse', 'HEAD'], projetDir);
  const sale = git(['status', '--porcelain', '--', '.', ':(exclude).aiad/evidence'], projetDir);
  return { commit, arbre_propre: sale === null ? null : sale === '' };
}

/**
 * Exécuteur par défaut : `spawnSync` via le shell, dans `cwd`.
 *
 * @param {{ commande: string, cwd: string, delaiMs: number }} p
 * @returns {{ code: number|null, signal: string|null, sortie: string, expire: boolean, dureeMs: number }}
 */
export function runnerParDefaut({ commande, cwd, delaiMs }) {
  const debut = Date.now();
  const r = spawnSync(commande, { shell: true, cwd, timeout: delaiMs, encoding: 'utf-8', maxBuffer: MAX_BUFFER });
  const expire = r.error?.code === 'ETIMEDOUT';
  const message = r.error && !expire ? `\n[aiad-sdd] erreur d'exécution : ${r.error.message}\n` : '';
  return {
    code: r.status,
    signal: r.signal ?? null,
    sortie: `${r.stdout ?? ''}${r.stderr ?? ''}${message}`,
    expire,
    dureeMs: Date.now() - debut,
  };
}

// ─── Effets : exécution ─────────────────────────────────────────────────────

function lancer(runner, controle, cwd) {
  try {
    const r = runner({ commande: controle.commande, cwd, delaiMs: controle.delai_s * 1000 });
    return {
      code: typeof r.code === 'number' ? r.code : null,
      signal: r.signal ?? null,
      sortie: String(r.sortie ?? ''),
      expire: r.expire === true,
      dureeMs: Number.isFinite(r.dureeMs) ? Math.round(r.dureeMs) : 0,
    };
  } catch (e) {
    return { code: null, signal: null, sortie: `[aiad-sdd] exécuteur en erreur : ${e.message}\n`, expire: false, dureeMs: 0 };
  }
}

function dossierUnique(base, horodatage) {
  let nom = horodatage;
  for (let n = 2; existsSync(join(base, nom)); n += 1) nom = `${horodatage}-${n}`;
  return join(base, nom);
}

const posix = (p) => p.split('\\').join('/');

/**
 * Exécute les contrôles déclarés et conserve la preuve.
 *
 * @param {string} projetDir
 * @param {string} cible — identifiant ou chemin de SPEC
 * @param {{ runner?: Function, maintenant?: Date, seulement?: string[] }} [opts]
 * @returns {{ code: 0|1|2, verdict: string, motifs: string[], preuve?: object, dossier?: string }}
 */
export function executerVerify(projetDir, cible, { runner = runnerParDefaut, maintenant = new Date(), seulement } = {}) {
  const jnsp = (motifs) => ({ code: codeSortie('JNSP'), verdict: 'JNSP', motifs });

  const spec = resoudreSpec(projetDir, cible);
  if (!spec) return jnsp([`SPEC introuvable : ${String(cible ?? '')}`]);
  const specId = identifiantSpec(spec.path, spec.contenu);
  if (!specId) return jnsp([`Identifiant de SPEC illisible : ${relative(projetDir, spec.path)}`]);

  const config = lireConfigVerify(projetDir);
  if (config.erreurs.length) return jnsp(config.erreurs);
  if (config.controles.length === 0) {
    return jnsp(['aucun contrôle déclaré dans .aiad/verify.json : rien n\'a été vérifié']);
  }

  let aLancer = config.controles;
  if (Array.isArray(seulement) && seulement.length) {
    const inconnus = seulement.filter((id) => !config.controles.some((c) => c.id === id));
    if (inconnus.length) return jnsp(inconnus.map((id) => `contrôle inconnu dans « seulement » : ${id}`));
    aLancer = config.controles.filter((c) => seulement.includes(c.id));
  }
  const nonLances = config.controles.filter((c) => !aLancer.includes(c));

  const git0 = etatGit(projetDir);
  const base = join(projetDir, '.aiad', 'evidence', specId);
  const dossier = dossierUnique(base, horodatageCompact(maintenant));
  mkdirSync(dossier, { recursive: true });

  const controles = aLancer.map((c) => {
    const r = lancer(runner, c, projetDir);
    const fichier = join(dossier, `${c.id}.log`);
    writeFileSync(fichier, plafonnerSortie(r.sortie).texte, 'utf-8');
    return {
      id: c.id,
      commande: c.commande,
      obligatoire: c.obligatoire,
      code: r.code,
      signal: r.signal,
      expire: r.expire,
      duree_ms: r.dureeMs,
      empreinte_sortie: sha256(r.sortie),
      journal: posix(relative(projetDir, fichier)),
    };
  });

  let { verdict, motifs } = calculerVerdict(controles);
  const partielle = nonLances.some((c) => c.obligatoire);
  if (partielle) {
    verdict = 'JNSP';
    motifs = [
      ...motifs,
      `exécution partielle : contrôle obligatoire non lancé (${nonLances.filter((c) => c.obligatoire).map((c) => c.id).join(', ')})`,
    ];
  }

  const preuve = {
    schema: SCHEMA_PREUVE,
    spec: specId,
    empreinte_spec: empreinteSpec(spec.contenu),
    intent: enteteSpec(spec.contenu).intent,
    date: maintenant.toISOString(),
    commit: git0.commit,
    arbre_propre: git0.arbre_propre,
    controles,
    verdict,
    outil: { nom: 'aiad-sdd', version: versionOutil() },
  };
  const texte = `${JSON.stringify(preuve, null, 2)}\n`;
  writeFileSync(join(dossier, 'preuve.json'), texte, 'utf-8');
  // Une exécution partielle ne remplace pas la dernière preuve complète.
  if (!partielle) copyFileSync(join(dossier, 'preuve.json'), join(base, 'derniere.json'));

  try {
    appendEvenement(projetDir, {
      action: 'created',
      artifact: posix(relative(projetDir, join(dossier, 'preuve.json'))),
      hashApres: sha256(texte),
      ts: maintenant.toISOString(),
    });
  } catch {
    // Journal d'audit inaccessible : la preuve est écrite, la commande n'échoue pas pour autant.
  }

  return { code: codeSortie(verdict), verdict, motifs, preuve, dossier };
}

// ─── Lecture d'une preuve ───────────────────────────────────────────────────

function cheminDerniere(projetDir, specId) {
  return join(projetDir, '.aiad', 'evidence', specId, 'derniere.json');
}

/**
 * Contenu de `derniere.json`, ou `null` (absent ou illisible).
 *
 * @param {string} projetDir
 * @param {string} specId
 * @returns {object|null}
 */
export function lirePreuve(projetDir, specId) {
  try {
    const p = JSON.parse(readFileSync(cheminDerniere(projetDir, specId), 'utf-8'));
    return p && typeof p === 'object' && !Array.isArray(p) ? p : null;
  } catch {
    return null;
  }
}

/**
 * État de la dernière preuve d'une SPEC.
 *
 * @param {string} projetDir
 * @param {string} cible
 * @returns {{ etat: 'absente'|'perimee'|'echec'|'valide'|'inconnue', valide: boolean, motifs: string[], preuve: object|null }}
 */
export function etatPreuve(projetDir, cible) {
  const rendre = (etat, motifs, preuve = null) => ({ etat, valide: etat === 'valide', motifs, preuve });
  const spec = resoudreSpec(projetDir, cible);
  if (!spec) return rendre('inconnue', [`SPEC introuvable : ${String(cible ?? '')}`]);
  const specId = identifiantSpec(spec.path, spec.contenu);
  if (!specId) return rendre('inconnue', ['identifiant de SPEC illisible']);

  const preuve = lirePreuve(projetDir, specId);
  if (!preuve) {
    return existsSync(cheminDerniere(projetDir, specId))
      ? rendre('inconnue', ['derniere.json illisible ou invalide'])
      : rendre('absente', [`aucune preuve pour ${specId} : lancer « aiad-sdd verify ${specId} »`]);
  }
  if (preuve.schema !== SCHEMA_PREUVE || preuve.spec !== specId) {
    return rendre('inconnue', ['derniere.json : schéma ou SPEC inattendus'], preuve);
  }
  if (preuve.empreinte_spec !== empreinteSpec(spec.contenu)) {
    return rendre('perimee', ['preuve périmée : la SPEC a changé depuis l\'exécution'], preuve);
  }
  if (preuve.verdict !== 'PASS' && preuve.verdict !== 'CONDITIONAL') {
    return rendre('echec', [`la dernière exécution a rendu ${preuve.verdict}`], preuve);
  }
  const motifs = [];
  if (preuve.verdict === 'CONDITIONAL') motifs.push('avertissement : un contrôle facultatif était en échec (CONDITIONAL)');
  if (preuve.arbre_propre === false) motifs.push('information : la preuve a été produite sur un arbre non propre');
  const courant = etatGit(projetDir).commit;
  if (preuve.commit && courant && preuve.commit !== courant) {
    motifs.push(`information : la preuve date du commit ${preuve.commit.slice(0, 8)}, HEAD est ${courant.slice(0, 8)}`);
  }
  return rendre('valide', motifs, preuve);
}

// Alias EN
export {
  lireConfigVerify as readVerifyConfig,
  executerVerify as runVerify,
  lirePreuve as readEvidence,
  etatPreuve as evidenceState,
};
