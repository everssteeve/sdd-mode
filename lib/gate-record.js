// AIAD SDD Mode — Enregistrement de Gate (2.0).
//
// **Cap stratégique** : jusqu'ici, « Gate ouverte » était une ligne de Markdown
// (`ready`) que n'importe quel processus pouvait écrire. L'ouverture devient un
// ENREGISTREMENT : `.aiad/gates/<SPEC-ID>.json`, produit par une décision
// humaine (SQS saisi par la personne qui ouvre), lié à l'empreinte de la SPEC
// approuvée et invalidé dès que celle-ci change. En profil `regule`, celui qui
// approuve n'est pas l'auteur de la SPEC (séparation des tâches, RTS (UE)
// 2024/1774 art. 17(1)(b)).
//
// **Limites assumées** :
//   - la détection de session d'agent lit des variables d'environnement : elle
//     écarte l'erreur honnête, pas un processus qui les efface ;
//   - le contrôle opposable est `verifierGate(..., { git: true })`, rejoué en
//     intégration continue : il lit l'auteur, le message et la signature du
//     dernier commit qui a touché l'enregistrement ;
//   - la reconnaissance d'un agent par motif de nom est une heuristique (un humain
//     prénommé « Devin » est pris pour un agent) ;
//   - la signature de commit dépend de la configuration de l'équipe ;
//   - le SQS reste un jugement : le module enregistre la note, il ne la calcule pas.
//
// Aucune fonction n'appelle `process.exit` : elles retournent `{ code, verdict, ... }`.
//
// **Zero-dep**.
//
// @intent INTENT-040
// @spec SPEC-040-1-enregistrement-gate
// @verified-by test/gate-record.test.js
//
// Documentation : https://aiad.ovh

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative, sep } from 'node:path';
import { appendEvenement, hashFichier } from './audit.js';
import {
  SEUIL_SQS,
  detecterSessionAgent,
  empreinteSpec,
  enteteSpec,
  identifiantSpec,
  lireProfil,
  memePersonne,
  refusSessionAgent,
} from './controle-humain.js';
import { calculerPrecheck, resoudreSpec } from './gate-precheck.js';
import { VERDICT_EXIT } from './verdict.js';

/** Version du format d'enregistrement. */
export const SCHEMA_ENREGISTREMENT = 'aiad-gate/1';

/** Motifs (sans casse) qui désignent un agent dans un nom, un courriel ou un trailer. */
export const MOTIFS_AGENT = Object.freeze([
  'claude', 'anthropic', 'copilot', 'cursor', 'codex', 'kilo', 'opencode', 'gemini', 'devin', '[bot]',
]);

const SEPARATEUR_LOG = '\x1f';

/** Motifs courts, qui n'ont de sens qu'en mot entier (« Kilian », « Devine » ne sont pas des agents). */
const MOTIFS_MOT_ENTIER = new Set(['kilo', 'devin']);

// ─── Fonctions pures ────────────────────────────────────────────────────────

function resultat(verdict, motifs, extra = {}) {
  return { code: VERDICT_EXIT[verdict], verdict, motifs, ...extra };
}

function versSlash(chemin) {
  return chemin.split(sep).join('/');
}

function contientMotifAgent(texte) {
  const t = String(texte ?? '').toLowerCase();
  return MOTIFS_AGENT.find((m) => (MOTIFS_MOT_ENTIER.has(m) ? new RegExp(`(?<![a-z0-9])${m}(?![a-z0-9])`).test(t) : t.includes(m))) ?? null;
}

/** Trailers `Co-Authored-By` d'un message de commit. */
function trailersCoAuteur(message) {
  return String(message ?? '').split('\n').filter((l) => /^\s*co-authored-by\s*:/i.test(l)).map((l) => l.trim());
}

/**
 * Analyse un commit (sortie de `git log`) et énumère ce qui rend
 * l'enregistrement irrégulier. Pure.
 *
 * @param {{ auteurNom: string, auteurCourriel: string, signature: string, message: string }} commit
 * @param {'noyau'|'regule'} profil
 * @returns {string[]} motifs lisibles par un auditeur (vide si régulier)
 */
export function irregularitesCommit(commit, profil) {
  const motifs = [];
  for (const trailer of trailersCoAuteur(commit.message)) {
    const m = contientMotifAgent(trailer);
    if (m) motifs.push(`Le commit de l'enregistrement est co-signé par un agent (« ${trailer} », motif « ${m} ») : une Gate ouverte avec un agent n'est pas une décision humaine.`);
  }
  const m = contientMotifAgent(commit.auteurNom) || contientMotifAgent(commit.auteurCourriel);
  if (m) motifs.push(`Le commit de l'enregistrement a pour auteur « ${commit.auteurNom} <${commit.auteurCourriel}> », qui correspond à un agent (motif « ${m} »).`);
  if (profil === 'regule' && !['G', 'U'].includes(commit.signature)) {
    motifs.push(`En profil régulé, le commit de l'enregistrement doit porter une signature valide ; état lu : « ${commit.signature || 'absente'} » (attendu : G ou U).`);
  }
  return motifs;
}

// ─── Accès aux fichiers ─────────────────────────────────────────────────────

/** Chemin de l'enregistrement d'une SPEC : `.aiad/gates/<SPEC-ID>.json`. */
export function cheminEnregistrement(projetDir, specId) {
  return join(projetDir, '.aiad', 'gates', `${specId}.json`);
}

/**
 * Lit un enregistrement. JSON absent ou illisible → `null`, jamais d'exception.
 *
 * @returns {object|null}
 */
export function lireEnregistrement(projetDir, specId) {
  try {
    const valeur = JSON.parse(readFileSync(cheminEnregistrement(projetDir, specId), 'utf-8'));
    return valeur && typeof valeur === 'object' && !Array.isArray(valeur) ? valeur : null;
  } catch {
    return null;
  }
}

function ecrireEnregistrement(chemin, enregistrement) {
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(chemin, `${JSON.stringify(enregistrement, null, 2)}\n`, 'utf-8');
}

/** Identité git (`nom`, `courriel`) si `projetDir` est dans un dépôt, sinon `null`. */
function lireIdentiteGit(projetDir) {
  const git = (...args) => spawnSync('git', args, { cwd: projetDir, encoding: 'utf-8' });
  try {
    if (git('rev-parse', '--is-inside-work-tree').stdout?.trim() !== 'true') return null;
    const nom = git('config', 'user.name').stdout?.trim() ?? '';
    const courriel = git('config', 'user.email').stdout?.trim() ?? '';
    return nom || courriel ? { nom, courriel } : null;
  } catch {
    return null;
  }
}

/** Journalise sans jamais faire échouer l'opération appelante. */
function journaliser(projetDir, action, cheminRel, hashAvant, par, maintenant, env) {
  try {
    appendEvenement(
      projetDir,
      { action, artifact: cheminRel, hashAvant, hashApres: hashFichier(projetDir, cheminRel), actor: par, ts: maintenant.toISOString() },
      { secret: env?.AIAD_AUDIT_SECRET },
    );
    return true;
  } catch {
    return false;
  }
}

function identifier(spec) {
  return identifiantSpec(spec.path, spec.contenu);
}

// ─── Ouverture ──────────────────────────────────────────────────────────────

/**
 * Ouvre la Gate d'une SPEC : écrit l'enregistrement si — et seulement si — tous
 * les contrôles passent.
 *
 * @param {string} projetDir
 * @param {string} cible — identifiant ou chemin de SPEC
 * @param {{ par?: string, sqs?: number, note?: string, env?: object, maintenant?: Date, profil?: 'noyau'|'regule' }} [opts]
 * @returns {{ code: 0|1|2, verdict: string, motifs: string[], enregistrement?: object, chemin?: string }}
 */
export function ouvrirGate(projetDir, cible, { par, sqs, note, env = process.env, maintenant = new Date(), profil } = {}) {
  const spec = resoudreSpec(projetDir, cible);
  if (!spec) return resultat('JNSP', [`SPEC introuvable : ${String(cible ?? '')}.`]);
  const id = identifier(spec);
  if (!id) return resultat('JNSP', [`Identifiant de SPEC illisible : ${relative(projetDir, spec.path)}.`]);

  const approbateur = String(par ?? '').trim();
  if (!approbateur) return resultat('FAIL', ["Approbateur absent : indique qui ouvre la Gate (`par`)."]);
  if (typeof sqs !== 'number' || !Number.isInteger(sqs) || sqs < 0 || sqs > 5) {
    return resultat('FAIL', ['SQS absent ou invalide : un entier de 0 à 5 saisi par l\'humain qui ouvre.']);
  }
  if (sqs < SEUIL_SQS) {
    return resultat('FAIL', [`SQS ${sqs}/5 inférieur au seuil ${SEUIL_SQS}/5 : la Gate reste fermée.`]);
  }

  const precheck = calculerPrecheck(spec.contenu);
  if (precheck.verdict !== 'PASS') {
    const motifs = [...precheck.manques, ...precheck.lignesAbsentes.map((l) => `Ligne absente du périmètre d'exécution : ${l}.`)];
    return resultat(precheck.verdict, motifs.length ? motifs : [`Le pré-contrôle déterministe rend ${precheck.verdict}.`]);
  }

  const session = detecterSessionAgent(env);
  if (session.agent) return resultat('FAIL', [refusSessionAgent(session.indices)]);

  const profilEffectif = profil ?? lireProfil(projetDir);
  const { auteur, intent } = enteteSpec(spec.contenu);
  if (profilEffectif === 'regule') {
    if (!auteur) return resultat('JNSP', ["Profil régulé : auteur de la SPEC absent, la séparation des tâches ne peut pas être vérifiée."]);
    if (memePersonne(approbateur, auteur)) {
      return resultat('FAIL', [`Séparation des tâches : l'approbateur n'est pas l'auteur (« ${approbateur} » a écrit la SPEC).`]);
    }
  }

  const chemin = cheminEnregistrement(projetDir, id);
  const cheminRel = versSlash(relative(projetDir, chemin));
  const existant = existsSync(chemin);
  const hashAvant = existant ? hashFichier(projetDir, cheminRel) : null;
  const enregistrement = {
    schema: SCHEMA_ENREGISTREMENT,
    spec: id,
    chemin: versSlash(relative(projetDir, spec.path)),
    empreinte_spec: empreinteSpec(spec.contenu),
    intent,
    auteur_spec: auteur,
    sqs,
    ouvert_par: approbateur,
    date: maintenant.toISOString(),
    profil: profilEffectif,
    identite_git: lireIdentiteGit(projetDir),
    precheck: 'PASS',
    note: note ? String(note) : null,
  };
  ecrireEnregistrement(chemin, enregistrement);
  journaliser(projetDir, existant ? 'modified' : 'created', cheminRel, hashAvant, approbateur, maintenant, env);
  return resultat('PASS', [`Gate ouverte pour ${id} par ${approbateur} (SQS ${sqs}/5).`], { enregistrement, chemin });
}

// ─── Vérification ───────────────────────────────────────────────────────────

function runnerGit(args, { cwd }) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf-8' });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/** Motifs d'irrégularité du dernier commit qui a touché le fichier d'enregistrement. */
function controlerGit(projetDir, cheminRel, profil, runner) {
  const r = runner(['log', '-1', `--format=%an${SEPARATEUR_LOG}%ae${SEPARATEUR_LOG}%G?${SEPARATEUR_LOG}%B`, '--', cheminRel], { cwd: projetDir });
  const sortie = String(r?.stdout ?? '');
  if (r?.status !== 0 || sortie.trim() === '') {
    return [`L'enregistrement ${cheminRel} n'est pas encore commité : aucun commit ne l'établit, donc aucune décision opposable.`];
  }
  const [auteurNom = '', auteurCourriel = '', signature = '', ...reste] = sortie.replace(/\n$/, '').split(SEPARATEUR_LOG);
  const motifs = irregularitesCommit({ auteurNom, auteurCourriel, signature: signature.trim(), message: reste.join(SEPARATEUR_LOG) }, profil);
  // Le dernier commit n'établit que la version commitée : un fichier modifié depuis n'est pas la décision opposable.
  const etat = runner(['status', '--porcelain', '--', cheminRel], { cwd: projetDir });
  if (etat?.status !== 0) {
    motifs.push(`L'état de ${cheminRel} dans l'arbre de travail n'a pas pu être lu (git status en échec) : impossible de garantir qu'il est identique au commit.`);
  } else if (String(etat.stdout ?? '').trim() !== '') {
    motifs.push(`L'enregistrement ${cheminRel} a été modifié après son dernier commit : le fichier lu n'est pas celui que le commit établit.`);
  }
  return motifs;
}

/**
 * Vérifie l'état de la Gate d'une SPEC.
 *
 * @param {string} projetDir
 * @param {string} cible
 * @param {{ profil?: string, git?: boolean, runner?: (args: string[], opts: { cwd: string }) => { status: number, stdout: string } }} [opts]
 * @returns {{ valide: boolean, etat: 'ouverte'|'absente'|'invalidee'|'irreguliere'|'fermee'|'inconnue', motifs: string[], enregistrement: object|null, spec: { id: string|null, chemin: string }|null }}
 */
export function verifierGate(projetDir, cible, { profil, git = false, runner = runnerGit } = {}) {
  const spec = resoudreSpec(projetDir, cible);
  const id = spec ? identifier(spec) : null;
  if (!spec || !id) {
    return { valide: false, etat: 'inconnue', motifs: [`SPEC introuvable : ${String(cible ?? '')}.`], enregistrement: null, spec: null };
  }
  const infoSpec = { id, chemin: versSlash(relative(projetDir, spec.path)) };
  const retour = (etat, motifs, enregistrement) => ({ valide: etat === 'ouverte', etat, motifs, enregistrement, spec: infoSpec });

  const enregistrement = lireEnregistrement(projetDir, id);
  if (!enregistrement) {
    const present = existsSync(cheminEnregistrement(projetDir, id));
    return retour('absente', [present ? `Enregistrement de Gate illisible pour ${id} : la Gate est considérée absente.` : `Aucun enregistrement de Gate pour ${id} : la Gate n'a pas été ouverte par un humain.`], null);
  }
  if (enregistrement.fermee) {
    const f = enregistrement.fermee;
    return retour('fermee', [`Gate fermée par ${f.par ?? 'inconnu'} le ${f.date ?? 'date inconnue'}${f.motif ? ` : ${f.motif}` : ''}.`], enregistrement);
  }
  if (empreinteSpec(spec.contenu) !== enregistrement.empreinte_spec) {
    return retour('invalidee', [`La SPEC ${id} a changé depuis l'approbation (empreinte différente) : la Gate doit être rouverte par un humain.`], enregistrement);
  }
  if (git) {
    const profilEffectif = profil ?? enregistrement.profil ?? lireProfil(projetDir);
    const cheminRel = versSlash(relative(projetDir, cheminEnregistrement(projetDir, id)));
    const motifs = controlerGit(projetDir, cheminRel, profilEffectif, runner);
    if (motifs.length) return retour('irreguliere', motifs, enregistrement);
  }
  return retour('ouverte', [`Gate ouverte pour ${id} par ${enregistrement.ouvert_par} le ${enregistrement.date}.`], enregistrement);
}

// ─── Fermeture ──────────────────────────────────────────────────────────────

/**
 * Ferme une Gate ouverte : ajoute `fermee: { par, date, motif }`.
 *
 * @returns {{ code: 0|1|2, verdict: string, motifs: string[], enregistrement?: object, chemin?: string }}
 */
export function fermerGate(projetDir, cible, { par, motif, env = process.env, maintenant = new Date() } = {}) {
  const spec = resoudreSpec(projetDir, cible);
  const id = spec ? identifier(spec) : null;
  if (!spec || !id) return resultat('JNSP', [`SPEC introuvable : ${String(cible ?? '')}.`]);
  const ferme = String(par ?? '').trim();
  if (!ferme) return resultat('FAIL', ["Auteur de la fermeture absent : indique qui ferme la Gate (`par`)."]);
  const session = detecterSessionAgent(env);
  if (session.agent) return resultat('FAIL', [refusSessionAgent(session.indices)]);
  const enregistrement = lireEnregistrement(projetDir, id);
  if (!enregistrement) return resultat('FAIL', [`Aucun enregistrement de Gate pour ${id} : rien à fermer.`]);

  const chemin = cheminEnregistrement(projetDir, id);
  const cheminRel = versSlash(relative(projetDir, chemin));
  const hashAvant = hashFichier(projetDir, cheminRel);
  const mis = { ...enregistrement, fermee: { par: ferme, date: maintenant.toISOString(), motif: motif ? String(motif) : null } };
  ecrireEnregistrement(chemin, mis);
  journaliser(projetDir, 'modified', cheminRel, hashAvant, ferme, maintenant, env);
  return resultat('PASS', [`Gate fermée pour ${id} par ${ferme}.`], { enregistrement: mis, chemin });
}

// ─── Inventaire ─────────────────────────────────────────────────────────────

/**
 * État de la Gate de chaque SPEC de `.aiad/specs/` (hors `archive/`, gabarits `_*.md` et `spec-*template.md`).
 *
 * @returns {{ spec: string, etat: string, ouvert_par: string|null, date: string|null, sqs: number|null }[]}
 */
export function listerGates(projetDir) {
  const dir = join(projetDir, '.aiad', 'specs');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md') && !e.name.startsWith('_') && !/^spec-.*template\.md$/i.test(e.name))
    .map((e) => e.name)
    .sort()
    .map((nom) => {
      const v = verifierGate(projetDir, join(dir, nom));
      const e = v.enregistrement;
      return {
        spec: v.spec?.id ?? nom.replace(/\.md$/, ''),
        etat: v.etat,
        ouvert_par: e?.ouvert_par ?? null,
        date: e?.date ?? null,
        sqs: e?.sqs ?? null,
      };
    });
}

// Alias EN
export {
  ouvrirGate as openGate,
  verifierGate as verifyGate,
  fermerGate as closeGate,
  listerGates as listGates,
  lireEnregistrement as readGateRecord,
  cheminEnregistrement as gateRecordPath,
};
