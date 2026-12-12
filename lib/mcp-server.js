// AIAD SDD Mode — Serveur MCP local, transport stdio (2.0).
//
// **Cap stratégique** : n'importe quel harness agentique lance
// `aiad-sdd mcp` et lit l'état de la démarche (Intents, SPEC, Gates,
// preuves, missions) pour savoir quoi faire ensuite. L'humain décide : les
// outils (`lib/mcp-outils.js`) n'ouvrent aucune Gate et n'approuvent rien.
//
// **Protocole — ce qui a été vérifié le 2026-12-12** (Context7, spécification
// publiée sur modelcontextprotocol.io) :
//   - révisions 2025-11-25 et 2026-07-28 consultées ; 2026-07-28 est la plus
//     récente que j'ai pu lire. 2025-06-18 est le socle connu, non relu ;
//   - stdio : un message JSON par ligne, sans saut de ligne interne ; rien
//     d'autre que du JSON-RPC sur stdout ; journaux libres sur stderr (2025-11-25) ;
//   - 2026-07-28 rend le cœur sans état : plus d'`initialize` ni de
//     `notifications/initialized` ; chaque requête porte `_meta`
//     (`io.modelcontextprotocol/protocolVersion`, …) ; le serveur DOIT offrir
//     `server/discover` (résultat : `resultType`, `supportedVersions`,
//     `capabilities`, `instructions`, `ttlMs`, `cacheScope`) ; version non
//     gérée : erreur -32022 avec `data: { supported, requested }` ;
//   - `tools/call` : `content`, `structuredContent`, `isError` ; une erreur
//     d'outil est un résultat `isError: true`, pas une erreur JSON-RPC ;
//     annotations d'outil `readOnlyHint`, `destructiveHint`, `idempotentHint`,
//     `openWorldHint`.
//
// **Tolérance** : répond à `initialize` (clients 2025-xx), répond à
// `server/discover` (clients 2026-07-28) et accepte `tools/list` /
// `tools/call` sans handshake préalable.
//
// **Non vérifié** : la disposition exacte des champs de 2026-07-28 hors des
// extraits lus (ex. `tasks`, `resultType` autres que `complete`, en-têtes
// HTTP) ; la révision 2025-06-18 n'a pas été relue ; aucun client réel
// (Kilo Code, OpenCode, Claude Code, Cursor, Codex) n'a été essayé.
//
// **Limites assumées** : stdio seulement (pas de Streamable HTTP) ; aucune
// notification serveur → client, aucune ressource ni invite ; pas de batch
// JSON-RPC (retiré en 2025-06-18) ; les requêtes sont traitées une à une,
// dans l'ordre d'arrivée ; pas de contre-pression sur la sortie.
//
// **Zero-dep**, pas de SDK MCP. Pas de `process.exit` : la promesse de
// `demarrerServeur` se résout à la fermeture de l'entrée.
//
// @intent INTENT-040
// @spec SPEC-040-4-serveur-mcp
// @verified-by test/mcp-server.test.js
//
// Documentation : https://aiad.ovh

import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { OUTILS, ErreurOutil, plafonner } from './mcp-outils.js';

/** Version la plus récente vérifiée (voir l'en-tête). */
export const VERSION_PROTOCOLE = '2026-07-28';

/** Révisions que ce serveur accepte, de la plus récente à la plus ancienne. */
export const VERSIONS_SUPPORTEES = Object.freeze(['2026-07-28', '2025-11-25', '2025-06-18']);

/** Dernière révision avec handshake `initialize` : réponse aux clients dont la version est inconnue. */
export const VERSION_AVEC_HANDSHAKE = '2025-11-25';

/** Codes d'erreur JSON-RPC (et -32022 : version de protocole non gérée, 2026-07-28). */
export const CODES = Object.freeze({
  JSON_INVALIDE: -32700,
  REQUETE_INVALIDE: -32600,
  METHODE_INCONNUE: -32601,
  PARAMETRES_INVALIDES: -32602,
  ERREUR_INTERNE: -32603,
  VERSION_NON_GEREE: -32022,
});

export const INSTRUCTIONS = [
  "Partez toujours d'un Intent écrit par un humain : lisez-le (aiad_intents_list, aiad_intent_get) avant de toucher à une SPEC.",
  "N'écrivez pas de code tant que la Gate de la SPEC n'est pas ouverte (aiad_gate_status), puis prouvez votre travail avec aiad_verify_run.",
  "Pour toute décision réservée à un humain (ouvrir une Gate, approuver une mission, franchir un point de contrôle), arrêtez-vous et demandez-la : aiad_human_decisions donne la commande qu'il lance lui-même.",
].join(' ');

const CLE_VERSION = 'io.modelcontextprotocol/protocolVersion';
const CLE_SERVEUR = 'io.modelcontextprotocol/serverInfo';

// ─── Fonctions pures ────────────────────────────────────────────────────────

/** Version du paquet, lue dans son `package.json`. */
export function lireVersionPaquet() {
  try {
    const brut = readFileSync(new URL('../package.json', import.meta.url), 'utf-8');
    return JSON.parse(brut).version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

/** Réponse d'erreur JSON-RPC. */
export function erreurRpc(id, code, message, data) {
  const error = data === undefined ? { code, message } : { code, message, data };
  return { jsonrpc: '2.0', id: id ?? null, error };
}

function succes(id, result) {
  return { jsonrpc: '2.0', id, result };
}

/** Version négociée à `initialize` : celle du client si gérée, sinon la dernière avec handshake. */
export function negocierVersion(demandee) {
  return VERSIONS_SUPPORTEES.includes(demandee) ? demandee : VERSION_AVEC_HANDSHAKE;
}

/** Version annoncée dans `_meta` d'une requête (clients 2026-07-28), ou null. */
export function versionDeLaRequete(params) {
  const v = params?._meta?.[CLE_VERSION];
  return typeof v === 'string' ? v : null;
}

/** Le descripteur d'un outil tel que renvoyé par `tools/list`. */
export function descripteurOutil(outil) {
  return {
    name: outil.name,
    title: outil.title,
    description: outil.description,
    inputSchema: outil.inputSchema,
    annotations: outil.annotations,
  };
}

/** Vérifie les arguments d'un appel contre le `inputSchema` (types simples, champs requis). */
export function verifierArguments(schema, args) {
  const erreurs = [];
  for (const nom of schema.required ?? []) {
    if (args[nom] === undefined) erreurs.push(`argument requis manquant : « ${nom} »`);
  }
  for (const [nom, def] of Object.entries(schema.properties ?? {})) {
    const v = args[nom];
    if (v === undefined) continue;
    if (def.type === 'string' && typeof v !== 'string') erreurs.push(`« ${nom} » doit être une chaîne`);
    if (def.type === 'number' && (typeof v !== 'number' || !Number.isFinite(v))) erreurs.push(`« ${nom} » doit être un nombre`);
  }
  if (schema.additionalProperties === false) {
    for (const nom of Object.keys(args)) {
      if (!(nom in (schema.properties ?? {}))) erreurs.push(`argument inconnu : « ${nom} »`);
    }
  }
  return erreurs;
}

/** Résultat `tools/call` en erreur d'outil : un texte lisible, jamais de pile d'appels. */
export function resultatErreur(texte) {
  return { content: [{ type: 'text', text: plafonner(texte, 4000) }], isError: true };
}

/** Message lisible d'une exception : première ligne, sans pile. */
export function messageLisible(e) {
  const brut = String(e?.message ?? e ?? 'erreur inconnue').split('\n')[0].trim();
  return brut === '' ? 'erreur inconnue' : brut;
}

/** Sérialise un message sur une seule ligne (U+2028/2029 échappés). */
export function serialiser(message) {
  return JSON.stringify(message).replace(/[\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);
}

// ─── Traitement d'un message ────────────────────────────────────────────────

function infoServeur(contexte) {
  return { name: 'aiad-sdd', title: 'AIAD SDD Mode', version: contexte.version ?? lireVersionPaquet() };
}

function surCouche(resultat, params, contexte, extra = {}) {
  if (versionDeLaRequete(params) === null) return resultat;
  return {
    resultType: 'complete',
    ...resultat,
    ...extra,
    _meta: { ...(resultat._meta ?? {}), [CLE_SERVEUR]: infoServeur(contexte) },
  };
}

async function appelerOutil(params, contexte) {
  const outil = OUTILS.find((o) => o.name === params.name);
  if (!outil) return { erreur: [CODES.PARAMETRES_INVALIDES, `Outil inconnu : ${String(params.name).slice(0, 80)}`] };
  const args = params.arguments ?? {};
  if (typeof args !== 'object' || Array.isArray(args)) return { erreur: [CODES.PARAMETRES_INVALIDES, "« arguments » doit être un objet"] };
  const defauts = verifierArguments(outil.inputSchema, args);
  if (defauts.length > 0) return { resultat: resultatErreur(`Arguments invalides pour ${outil.name} : ${defauts.join(' ; ')}`) };
  try {
    const sortie = await outil.executer(contexte.projetDir, args, contexte.deps ?? {});
    const content = [{ type: 'text', text: plafonner(sortie.texte) }];
    return { resultat: sortie.donnees === undefined ? { content } : { content, structuredContent: sortie.donnees } };
  } catch (e) {
    contexte.journal?.write?.(`[aiad-sdd mcp] ${outil.name} : ${messageLisible(e)}\n`);
    const lisible = e instanceof ErreurOutil ? messageLisible(e) : `${outil.name} a échoué : ${messageLisible(e)}`;
    return { resultat: resultatErreur(lisible) };
  }
}

/**
 * Traite un message JSON-RPC déjà décodé.
 *
 * @param {unknown} message
 * @param {{ projetDir: string, deps?: object, version?: string, journal?: { write: Function } }} contexte
 * @returns {Promise<object|null>} réponse JSON-RPC, ou `null` pour une notification
 */
export async function traiterMessage(message, contexte) {
  if (message === null || typeof message !== 'object' || Array.isArray(message)) {
    return erreurRpc(null, CODES.REQUETE_INVALIDE, 'Requête invalide : un objet JSON-RPC est attendu (les lots ne sont pas gérés)');
  }
  const estReponse = message.method === undefined && ('result' in message || 'error' in message);
  if (estReponse) return null;
  const estNotification = message.id === undefined || (message.id === null && String(message.method).startsWith('notifications/'));
  if (typeof message.method !== 'string') {
    return estNotification ? null : erreurRpc(message.id, CODES.REQUETE_INVALIDE, 'Requête invalide : « method » manquant');
  }
  if (estNotification) return null;

  const { id, method } = message;
  const params = message.params ?? {};
  if (typeof params !== 'object' || Array.isArray(params)) return erreurRpc(id, CODES.PARAMETRES_INVALIDES, '« params » doit être un objet');

  const demandee = versionDeLaRequete(params);
  if (demandee !== null && !VERSIONS_SUPPORTEES.includes(demandee)) {
    return erreurRpc(id, CODES.VERSION_NON_GEREE, 'Unsupported protocol version', { supported: [...VERSIONS_SUPPORTEES], requested: demandee });
  }

  switch (method) {
    case 'initialize': {
      if (typeof params.protocolVersion !== 'string') return erreurRpc(id, CODES.PARAMETRES_INVALIDES, '« protocolVersion » (chaîne) est requis');
      return succes(id, {
        protocolVersion: negocierVersion(params.protocolVersion),
        capabilities: { tools: { listChanged: false } },
        serverInfo: infoServeur(contexte),
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return succes(id, {});
    case 'server/discover':
      return succes(id, {
        resultType: 'complete',
        supportedVersions: [...VERSIONS_SUPPORTEES],
        capabilities: { tools: { listChanged: false } },
        instructions: INSTRUCTIONS,
        ttlMs: 300000,
        cacheScope: 'public',
        _meta: { [CLE_SERVEUR]: infoServeur(contexte) },
      });
    case 'tools/list':
      return succes(id, surCouche({ tools: OUTILS.map(descripteurOutil) }, params, contexte, { ttlMs: 300000, cacheScope: 'public' }));
    case 'tools/call': {
      if (typeof params.name !== 'string' || params.name === '') return erreurRpc(id, CODES.PARAMETRES_INVALIDES, '« name » (chaîne) est requis');
      const r = await appelerOutil(params, contexte);
      if (r.erreur) return erreurRpc(id, r.erreur[0], r.erreur[1]);
      return succes(id, surCouche(r.resultat, params, contexte));
    }
    default:
      return erreurRpc(id, CODES.METHODE_INCONNUE, `Méthode inconnue : ${method.slice(0, 80)}`);
  }
}

// ─── Boucle stdio ───────────────────────────────────────────────────────────

/**
 * Lit l'entrée ligne à ligne, répond ligne à ligne, dans l'ordre. Se résout
 * quand l'entrée est fermée. Seul du JSON-RPC part sur `sortie`.
 *
 * @param {{ projetDir: string, entree?: NodeJS.ReadableStream, sortie?: { write: Function }, journal?: { write: Function }, deps?: object }} options
 * @returns {Promise<void>}
 */
export async function demarrerServeur({ projetDir, entree = process.stdin, sortie = process.stdout, journal = process.stderr, deps } = {}) {
  const contexte = { projetDir, deps, journal, version: lireVersionPaquet() };
  const ecrire = (message) => {
    try {
      sortie.write(`${serialiser(message)}\n`);
    } catch (e) {
      journal?.write?.(`[aiad-sdd mcp] écriture impossible : ${messageLisible(e)}\n`);
    }
  };
  sortie.on?.('error', (e) => journal?.write?.(`[aiad-sdd mcp] sortie : ${messageLisible(e)}\n`));
  journal?.write?.(`[aiad-sdd mcp] serveur ${contexte.version} prêt (stdio), projet : ${projetDir}\n`);

  const lecteur = createInterface({ input: entree, crlfDelay: Infinity });
  for await (const ligne of lecteur) {
    if (ligne.trim() === '') continue;
    let message;
    try {
      message = JSON.parse(ligne);
    } catch {
      ecrire(erreurRpc(null, CODES.JSON_INVALIDE, 'JSON invalide'));
      continue;
    }
    try {
      const reponse = await traiterMessage(message, contexte);
      if (reponse !== null) ecrire(reponse);
    } catch (e) {
      journal?.write?.(`[aiad-sdd mcp] erreur interne : ${messageLisible(e)}\n`);
      ecrire(erreurRpc(message?.id ?? null, CODES.ERREUR_INTERNE, 'Erreur interne du serveur'));
    }
  }
  journal?.write?.('[aiad-sdd mcp] entrée fermée, arrêt\n');
}

// ─── Aliases EN ─────────────────────────────────────────────────────────────

export {
  traiterMessage as handleMessage,
  demarrerServeur as startServer,
  erreurRpc as rpcError,
  negocierVersion as negotiateVersion,
  verifierArguments as validateArguments,
  VERSION_PROTOCOLE as PROTOCOL_VERSION,
  VERSIONS_SUPPORTEES as SUPPORTED_VERSIONS,
  INSTRUCTIONS as SERVER_INSTRUCTIONS,
  CODES as ERROR_CODES,
};
