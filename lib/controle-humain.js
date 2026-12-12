// AIAD SDD Mode — Socle commun du contrôle humain (2.0).
//
// **Cap stratégique** : trois briques partagées par l'enregistrement de Gate
// (`lib/gate-record.js`), l'exécuteur de preuves (`lib/verify.js`) et les
// missions (`lib/mission.js`) :
//
//   1. l'**empreinte d'une SPEC** — ce qui a été approuvé, et rien d'autre ;
//   2. le **profil** du projet — `noyau` ou `regule` (`.aiad/config.yml`) ;
//   3. la **détection d'une session d'agent** — un enregistrement humain n'est
//      pas produit depuis une session pilotée par un agent.
//
// **Limite assumée** : la détection de session lit des variables
// d'environnement. Elle écarte l'erreur honnête, pas la fraude : un processus
// peut les effacer. Le contrôle opposable reste celui rejoué en intégration
// continue (`gate verify --git`), qui lit l'auteur et la signature du commit.
//
// **Zero-dep**. Fonctions pures, sauf `lireProfil` (lecture seule).
//
// @intent INTENT-040
// @spec SPEC-040-1-enregistrement-gate
// @verified-by test/controle-humain.test.js
//
// Documentation : https://aiad.ovh

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseFrontmatter } from './frontmatter.js';
import { parseYaml } from './org-config.js';

/** Profils reconnus. `noyau` : équipe courante. `regule` : séparation des tâches et preuves exigées. */
export const PROFILS = Object.freeze(['noyau', 'regule']);

/** Seuil SQS d'ouverture de la Gate (doctrine : SQS ≥ 4/5). */
export const SEUIL_SQS = 4;

/**
 * Variables d'environnement qui signalent une session pilotée par un agent.
 * `AIAD_AGENT_SESSION=1` permet à tout harness de se déclarer.
 */
export const INDICES_SESSION_AGENT = Object.freeze([
  'AIAD_AGENT_SESSION',
  'CLAUDECODE',
  'CLAUDE_CODE_ENTRYPOINT',
  'CURSOR_AGENT',
  'KILO',
  'KILOCODE',
  'OPENCODE',
  'CODEX_SANDBOX',
  'GEMINI_CLI',
  'AIDER_MODEL',
]);

// Lignes qui changent légitimement après l'ouverture de la Gate : le statut,
// le score reporté et l'historique. Elles sont hors de l'empreinte.
const LIGNE_VOLATILE = /^(status\s*:|sqs\s*:|\*\*Statut\*\*\s*:|\*\*SQS\*\*\s*:)/i;
const TITRE_HISTORIQUE = /^##\s+Historique des modifications\b/i;

/**
 * Normalise le contenu d'une SPEC avant empreinte : fins de ligne, lignes de
 * statut, cases cochées (les critères se cochent à la validation), historique.
 *
 * @param {string} contenu
 * @returns {string}
 */
export function normaliserSpec(contenu) {
  const lignes = String(contenu ?? '').replace(/\r\n?/g, '\n').split('\n');
  const gardees = [];
  for (const brute of lignes) {
    if (TITRE_HISTORIQUE.test(brute)) break;
    if (LIGNE_VOLATILE.test(brute.trim())) continue;
    gardees.push(brute.replace(/^(\s*[-*]\s*)\[[xX ]\]/, '$1[ ]').replace(/\s+$/, ''));
  }
  while (gardees.length && gardees[gardees.length - 1] === '') gardees.pop();
  return gardees.join('\n');
}

/**
 * Empreinte SHA-256 de ce qui a été approuvé dans une SPEC.
 *
 * @param {string} contenu
 * @returns {string} `sha256:<hex>`
 */
export function empreinteSpec(contenu) {
  return `sha256:${createHash('sha256').update(normaliserSpec(contenu), 'utf-8').digest('hex')}`;
}

/**
 * Identifiant canonique d'une SPEC (`SPEC-040-1`), lu dans le frontmatter
 * (`id:`) puis, à défaut, dans le nom du fichier.
 *
 * @param {string} chemin
 * @param {string} contenu
 * @returns {string|null}
 */
export function identifiantSpec(chemin, contenu) {
  let id = null;
  try { id = parseFrontmatter(contenu)?.data?.id ?? null; } catch { /* frontmatter illisible */ }
  const source = typeof id === 'string' && id.trim() ? id.trim() : basename(String(chemin ?? ''));
  const m = /SPEC-\d+(?:-\d+[a-z]?)?/i.exec(source);
  return m ? m[0].toUpperCase() : null;
}

/**
 * Champs d'en-tête d'une SPEC utiles au contrôle humain.
 *
 * @param {string} contenu
 * @returns {{ auteur: string|null, intent: string|null }}
 */
export function enteteSpec(contenu) {
  let data = {};
  try { data = parseFrontmatter(contenu)?.data ?? {}; } catch { /* idem */ }
  const texte = String(contenu ?? '');
  const lire = (libelle) => {
    const m = new RegExp(`^\\*\\*${libelle}\\*\\*\\s*:\\s*(.+)$`, 'mi').exec(texte);
    return m ? m[1].replace(/\*\(.*?\)\*/g, '').trim() : null;
  };
  const brutIntent = data.parent_intent || lire('Intent parent');
  const intent = /INTENT-\d+/i.exec(String(brutIntent ?? ''));
  const auteur = data.author || lire('Auteur');
  return {
    auteur: auteur ? String(auteur).trim() : null,
    intent: intent ? intent[0].toUpperCase() : null,
  };
}

/**
 * Deux noms désignent-ils la même personne ? Comparaison sans casse, accents
 * ni espaces superflus.
 */
export function memePersonne(a, b) {
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  return norm(a) !== '' && norm(a) === norm(b);
}

/**
 * Lit le profil du projet dans `.aiad/config.yml` (clé `profil`).
 * Absent, illisible ou inconnu → `noyau`.
 *
 * @param {string} projetDir
 * @returns {'noyau'|'regule'}
 */
export function lireProfil(projetDir) {
  const chemin = join(projetDir, '.aiad', 'config.yml');
  if (!existsSync(chemin)) return 'noyau';
  try {
    const valeur = String(parseYaml(readFileSync(chemin, 'utf-8'))?.profil ?? '').trim().toLowerCase();
    if (valeur === 'régulé' || valeur === 'regulated') return 'regule';
    return PROFILS.includes(valeur) ? valeur : 'noyau';
  } catch {
    return 'noyau';
  }
}

/**
 * La commande est-elle lancée depuis une session pilotée par un agent ?
 *
 * @param {Record<string, string|undefined>} [env]
 * @returns {{ agent: boolean, indices: string[] }}
 */
export function detecterSessionAgent(env = process.env) {
  const indices = INDICES_SESSION_AGENT.filter((cle) => {
    const v = env?.[cle];
    return v !== undefined && v !== '' && v !== '0' && v !== 'false';
  });
  return { agent: indices.length > 0, indices };
}

/** Message commun quand un enregistrement humain est demandé depuis une session d'agent. */
export function refusSessionAgent(indices) {
  return `Cette décision appartient à un humain : lance la commande toi-même, dans ton terminal, hors de la session de l'agent (indices : ${indices.join(', ')}).`;
}

// Alias EN
export {
  empreinteSpec as specFingerprint,
  identifiantSpec as specId,
  lireProfil as readProfile,
  detecterSessionAgent as detectAgentSession,
};
