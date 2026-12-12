// AIAD SDD Mode — Outils du serveur MCP (2.0).
//
// **Cap stratégique** : n'importe quel harness agentique (Kilo Code, OpenCode,
// Claude Code, Cursor, Codex…) lit l'état de la démarche et sait quoi faire
// ensuite, sans commande slash propriétaire. Ce module définit les outils
// (`OUTILS`) et leur exécution ; le protocole et la boucle stdio sont dans
// `lib/mcp-server.js`.
//
// **Doctrine — l'humain décide** : aucun outil n'ouvre une Gate, n'approuve
// une mission, ne franchit un point humain ni ne modifie un Intent. Un agent
// peut lire, demander quoi faire, lancer la vérification déterministe,
// déclarer sa consommation et soumettre un lot. `aiad_human_decisions` dit à
// l'agent ce qu'il doit demander à l'humain, au lieu de chercher un
// contournement.
//
// **Limites assumées** :
//   - Le serveur est une interface, pas une barrière : un agent qui dispose
//     d'un shell peut appeler le CLI lui-même. Les barrières sont
//     l'enregistrement humain de la Gate et le contrôle rejoué en CI.
//   - Toute entrée est confinée à `.aiad/` (identifiants validés, chemins
//     résolus puis comparés, liens symboliques résolus) ; ce confinement
//     protège contre l'erreur et l'injection, pas contre un processus qui
//     lit déjà le disque.
//   - Les modules voisins (`gate-record`, `verify`, `evidence`, `mission`)
//     sont importés à la demande : absent, l'outil répond une erreur lisible.
//
// **Zero-dep**. Fonctions pures séparées des lectures de fichiers.
//
// @intent INTENT-040
// @spec SPEC-040-4-serveur-mcp
// @verified-by test/mcp-server.test.js
//
// Documentation : https://aiad.ovh

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, relative, isAbsolute } from 'node:path';
import { parseFrontmatter } from './frontmatter.js';

/** Plafond des textes renvoyés à l'agent (caractères). */
export const PLAFOND_TEXTE = 60000;

/** Décisions réservées à un humain, avec la commande qu'il lance lui-même. */
export const DECISIONS_HUMAINES = Object.freeze([
  Object.freeze({
    decision: "Ouvrir l'Execution Gate d'une SPEC",
    commande: 'aiad-sdd gate open <SPEC> --by <nom> --sqs <n>',
    pourquoi: "Seul un humain atteste que la SPEC est assez précise (SQS ≥ 4) pour qu'un agent écrive du code.",
  }),
  Object.freeze({
    decision: 'Approuver une mission',
    commande: 'aiad-sdd mission approve <ID> --by <nom>',
    pourquoi: "Une mission engage du temps et de la consommation : l'humain en fixe le périmètre avant tout lot.",
  }),
  Object.freeze({
    decision: 'Franchir un point de contrôle humain',
    commande: 'aiad-sdd mission checkpoint <ID> <vague> --by <nom>',
    pourquoi: "Entre deux vagues, l'humain relit ce qui a été produit avant d'autoriser la suite.",
  }),
  Object.freeze({
    decision: 'Écrire ou modifier un Intent',
    commande: '(édition manuelle de .aiad/intents/INTENT-NNN-*.md par la personne qui porte l\'intention)',
    pourquoi: "L'Intent est la parole de l'humain : un agent ne le rédige ni ne le reformule.",
  }),
]);

/** Erreur dont le message est lisible tel quel par l'agent. */
export class ErreurOutil extends Error {
  constructor(message) {
    super(message);
    this.name = 'ErreurOutil';
  }
}

// ─── Fonctions pures ────────────────────────────────────────────────────────

/** Tronque un texte au plafond, en le disant. */
export function plafonner(texte, plafond = PLAFOND_TEXTE) {
  const s = String(texte ?? '');
  if (s.length <= plafond) return s;
  return `${s.slice(0, plafond)}\n\n[… texte coupé : ${s.length - plafond} caractères omis sur ${s.length}]`;
}

/** Lit un champ `**Nom** : valeur` du corps Markdown. */
export function lireChamp(contenu, nom) {
  const m = new RegExp(`^\\*\\*${nom}\\*\\*\\s*:\\s*(.+)$`, 'mi').exec(contenu);
  return m ? m[1].replace(/\*+/g, '').trim() : null;
}

/** Extrait les métadonnées d'un Intent (frontmatter ou champs en gras). */
export function resumerIntent(nomFichier, contenu) {
  const { data, body } = parseFrontmatter(contenu);
  const h1 = /^#\s+(.+)$/m.exec(body)?.[1]?.trim() ?? null;
  return {
    id: /^(INTENT-\d+)/i.exec(nomFichier)?.[1].toUpperCase() ?? nomFichier.replace(/\.md$/, ''),
    fichier: nomFichier,
    titre: lireChamp(body, 'Titre') ?? data.title ?? h1,
    statut: data.status ?? lireChamp(body, 'Statut'),
    auteur: data.author ?? lireChamp(body, 'Auteur'),
  };
}

/** Extrait les métadonnées d'une SPEC. */
export function resumerSpec(nomFichier, contenu) {
  const { data, body } = parseFrontmatter(contenu);
  const base = nomFichier.replace(/\.md$/, '');
  return {
    id: data.id ?? /^(SPEC-\d+(?:-\d+)?)/i.exec(base)?.[1] ?? base,
    fichier: nomFichier,
    titre: data.title ?? /^#\s+(.+)$/m.exec(body)?.[1]?.trim() ?? null,
    intent_parent: data.parent_intent ?? lireChamp(body, 'Intent parent'),
    statut: data.status ?? lireChamp(body, 'Statut'),
  };
}

/** Un identifiant d'artefact : lettres, chiffres, point, tiret, souligné. */
export function identifiantValide(valeur, prefixe) {
  const motif = prefixe ? new RegExp(`^${prefixe}-[A-Za-z0-9._-]{1,120}$`, 'i') : /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}$/;
  return typeof valeur === 'string' && motif.test(valeur) && !valeur.includes('..');
}

/** Refus lisible d'un argument qui sortirait de `.aiad/`. */
export function refuserHorsProjet(valeur) {
  const s = String(valeur ?? '');
  return s.includes('..') || s.includes('\0') || s.includes('\\') || isAbsolute(s) || s.startsWith('~') || s.includes('/');
}

/** Rend le résultat d'un outil : texte plafonné + données structurées. */
export function rendre(donnees, texte) {
  return { texte: plafonner(texte ?? JSON.stringify(donnees, null, 2)), donnees };
}

/** Enveloppe une liste dans un objet (le contenu structuré est un objet). */
export function enListe(nom, elements, extra = {}) {
  return { [nom]: elements, total: elements.length, ...extra };
}

// ─── Accès aux fichiers (confinés à .aiad/) ─────────────────────────────────

function dansDossier(racine, chemin) {
  const r = relative(racine, chemin);
  return r !== '' && !r.startsWith('..') && !isAbsolute(r);
}

function lireFichierSur(projetDir, chemin) {
  const racine = join(projetDir, '.aiad');
  const reel = realpathSync(chemin);
  if (!dansDossier(realpathSync(racine), reel)) {
    throw new ErreurOutil('fichier hors de .aiad/ refusé');
  }
  return readFileSync(reel, 'utf-8');
}

function fichiersMd(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md'))
    .map((e) => e.name)
    .sort();
}

/** Intents actifs (hors `archive/`). */
export function listerIntents(projetDir) {
  const dir = join(projetDir, '.aiad', 'intents');
  return fichiersMd(dir)
    .filter((n) => /^INTENT-\d+/i.test(n))
    .map((n) => resumerIntent(n, lireFichierSur(projetDir, join(dir, n))));
}

function fichiersSpecs(projetDir) {
  const dir = join(projetDir, '.aiad', 'specs');
  return fichiersMd(dir).filter((n) => /^SPEC-/i.test(n));
}

/** Cherche un fichier par identifiant exact ou préfixe `id-`. */
function trouverParId(noms, id) {
  const cle = id.replace(/\.md$/i, '').toLowerCase();
  return noms.find((n) => n.toLowerCase() === `${cle}.md`) ?? noms.find((n) => n.toLowerCase().startsWith(`${cle}-`)) ?? null;
}

/**
 * Résout un Intent par identifiant. Refuse tout ce qui ressemble à un chemin.
 * @returns {{ chemin: string, nom: string }}
 */
export function resoudreIntent(projetDir, id) {
  if (refuserHorsProjet(id)) throw new ErreurOutil(`argument refusé : « ${String(id).slice(0, 80)} » sort de .aiad/`);
  if (!identifiantValide(id, 'INTENT')) throw new ErreurOutil(`identifiant d'Intent invalide : « ${String(id).slice(0, 80)} » (attendu INTENT-NNN)`);
  const dir = join(projetDir, '.aiad', 'intents');
  const nom = trouverParId(fichiersMd(dir), id);
  if (!nom) throw new ErreurOutil(`Intent introuvable : ${id}`);
  return { chemin: join(dir, nom), nom };
}

/**
 * Résout une SPEC par identifiant (`.aiad/specs/` puis `archive/`). Le chemin
 * rendu est absolu et sous `.aiad/specs/` : c'est lui qu'on passe aux modules voisins.
 * @returns {{ chemin: string, nom: string, id: string }}
 */
export function resoudreSpecSure(projetDir, cible) {
  if (typeof cible !== 'string' || cible.trim() === '') throw new ErreurOutil('argument « spec » manquant');
  const brut = cible.trim();
  // Un chemin relatif est toléré s'il désigne un fichier de .aiad/specs/ ; on n'en garde que le nom.
  const nomSeul = brut.startsWith('.aiad/specs/') ? brut.slice('.aiad/specs/'.length) : brut;
  if (refuserHorsProjet(nomSeul)) throw new ErreurOutil(`argument refusé : « ${brut.slice(0, 80)} » sort de .aiad/specs/`);
  if (!identifiantValide(nomSeul, 'SPEC')) throw new ErreurOutil(`identifiant de SPEC invalide : « ${brut.slice(0, 80)} » (attendu SPEC-NNN-M)`);
  for (const dir of [join(projetDir, '.aiad', 'specs'), join(projetDir, '.aiad', 'specs', 'archive')]) {
    const nom = trouverParId(fichiersMd(dir), nomSeul);
    if (nom) {
      const chemin = join(dir, nom);
      if (!statSync(chemin).isFile()) continue;
      return { chemin, nom, id: resumerSpec(nom, lireFichierSur(projetDir, chemin)).id };
    }
  }
  throw new ErreurOutil(`SPEC introuvable : ${nomSeul}`);
}

function identifiantMission(valeur, libelle) {
  if (refuserHorsProjet(valeur)) throw new ErreurOutil(`argument « ${libelle} » refusé : « ${String(valeur).slice(0, 80)} » sort de .aiad/`);
  if (!identifiantValide(valeur)) throw new ErreurOutil(`argument « ${libelle} » invalide : « ${String(valeur ?? '').slice(0, 80)} »`);
  return valeur;
}

// ─── Modules voisins ────────────────────────────────────────────────────────

const MODULES = Object.freeze({
  gateRecord: './gate-record.js',
  verify: './verify.js',
  evidence: './evidence.js',
  mission: './mission.js',
  precheck: './gate-precheck.js',
});

const importerParDefaut = (specifier) => import(specifier);

/**
 * Charge un module voisin : d'abord l'injection `deps[nom]`, sinon import
 * dynamique (`deps.importer` pour les tests). Module absent → erreur lisible.
 */
export async function charger(deps, nom) {
  if (deps?.[nom]) return deps[nom];
  const specifier = MODULES[nom];
  try {
    return await (deps?.importer ?? importerParDefaut)(specifier);
  } catch (e) {
    const fichier = specifier.replace('./', 'lib/');
    if (e?.code === 'ERR_MODULE_NOT_FOUND' || e?.code === 'MODULE_NOT_FOUND') {
      throw new ErreurOutil(`${fichier} n'est pas disponible dans cette installation d'aiad-sdd : cet outil ne peut pas répondre.`);
    }
    throw new ErreurOutil(`${fichier} n'a pas pu être chargé : ${String(e?.message ?? e).split('\n')[0]}`);
  }
}

async function appeler(deps, nom, fonction, ...args) {
  const mod = await charger(deps, nom);
  if (typeof mod[fonction] !== 'function') {
    throw new ErreurOutil(`${MODULES[nom].replace('./', 'lib/')} ne fournit pas « ${fonction} » (version incompatible).`);
  }
  return mod[fonction](...args);
}

/** Exécute `fn` ; une indisponibilité devient une note, pas un échec. */
async function essayer(fn) {
  try {
    return { ok: true, valeur: await fn() };
  } catch (e) {
    return { ok: false, note: e instanceof ErreurOutil ? e.message : String(e?.message ?? e).split('\n')[0] };
  }
}

// ─── Schémas et annotations ─────────────────────────────────────────────────

const LECTURE = Object.freeze({ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
const ACTION = Object.freeze({ readOnlyHint: false, destructiveHint: false, openWorldHint: false });

function schema(proprietes = {}, requis = []) {
  return { type: 'object', properties: proprietes, required: requis, additionalProperties: false };
}

const P_SPEC = { spec: { type: 'string', description: 'Identifiant de la SPEC, par exemple SPEC-040-4.' } };
const P_MISSION = { mission: { type: 'string', description: 'Identifiant de la mission.' } };

function nombrePositif(valeur, nom) {
  if (valeur === undefined) return undefined;
  if (typeof valeur !== 'number' || !Number.isFinite(valeur) || valeur < 0) {
    throw new ErreurOutil(`« ${nom} » doit être un nombre positif ou nul.`);
  }
  return valeur;
}

// ─── Outils ─────────────────────────────────────────────────────────────────

async function gateDe(projetDir, spec, deps) {
  return essayer(() => appeler(deps, 'gateRecord', 'verifierGate', projetDir, spec.chemin));
}

/** Les outils exposés. */
export const OUTILS = Object.freeze([
  {
    name: 'aiad_intents_list',
    title: 'Lister les Intents',
    description: "Liste les Intents actifs (id, titre, statut, auteur). À appeler en premier : tout travail part d'un Intent écrit par un humain.",
    inputSchema: schema(),
    annotations: LECTURE,
    async executer(projetDir) {
      return rendre(enListe('intents', listerIntents(projetDir)));
    },
  },
  {
    name: 'aiad_intent_get',
    title: 'Lire un Intent',
    description: "Renvoie le texte d'un Intent. À appeler avant d'écrire ou de lire une SPEC, pour comprendre ce que l'humain veut. Lecture seule.",
    inputSchema: schema({ id: { type: 'string', description: 'Identifiant, par exemple INTENT-040.' } }, ['id']),
    annotations: LECTURE,
    async executer(projetDir, args) {
      const { chemin, nom } = resoudreIntent(projetDir, args.id);
      const texte = plafonner(lireFichierSur(projetDir, chemin));
      return { texte, donnees: { ...resumerIntent(nom, texte), texte } };
    },
  },
  {
    name: 'aiad_specs_list',
    title: 'Lister les SPEC',
    description: "Liste les SPEC (id, titre, Intent parent, statut, état de Gate). À appeler pour savoir où en est le travail et quelle SPEC a une Gate ouverte.",
    inputSchema: schema(),
    annotations: LECTURE,
    async executer(projetDir, _args, deps) {
      const specs = fichiersSpecs(projetDir)
        .filter((n) => !/^spec-.*template\.md$/i.test(n))
        .map((n) => resumerSpec(n, lireFichierSur(projetDir, join(projetDir, '.aiad', 'specs', n))));
      const gates = await essayer(() => appeler(deps, 'gateRecord', 'listerGates', projetDir));
      const parId = new Map((gates.ok ? gates.valeur : []).map((g) => [g.spec, g.etat]));
      const liste = specs.map((s) => ({ ...s, etat_gate: gates.ok ? (parId.get(s.id) ?? 'inconnu') : null }));
      return rendre(enListe('specs', liste, gates.ok ? {} : { gate_indisponible: gates.note }));
    },
  },
  {
    name: 'aiad_spec_get',
    title: 'Lire une SPEC',
    description: "Renvoie le texte d'une SPEC avec l'état de sa Gate et de sa preuve. À appeler avant d'implémenter : le code se fait seulement si la Gate est ouverte.",
    inputSchema: schema(P_SPEC, ['spec']),
    annotations: LECTURE,
    async executer(projetDir, args, deps) {
      const spec = resoudreSpecSure(projetDir, args.spec);
      const texte = plafonner(lireFichierSur(projetDir, spec.chemin));
      const gate = await gateDe(projetDir, spec, deps);
      const preuve = await essayer(() => appeler(deps, 'verify', 'etatPreuve', projetDir, spec.chemin));
      const donnees = {
        ...resumerSpec(spec.nom, texte),
        texte,
        gate: gate.ok ? { etat: gate.valeur.etat, valide: gate.valeur.valide, motifs: gate.valeur.motifs } : { indisponible: gate.note },
        preuve: preuve.ok ? { etat: preuve.valeur.etat, valide: preuve.valeur.valide, motifs: preuve.valeur.motifs } : { indisponible: preuve.note },
      };
      return { texte: plafonner(`${texte}\n\n---\nGate : ${donnees.gate.etat ?? donnees.gate.indisponible}\nPreuve : ${donnees.preuve.etat ?? donnees.preuve.indisponible}`), donnees };
    },
  },
  {
    name: 'aiad_gate_status',
    title: "État de la Gate d'une SPEC",
    description: "Dit si la Gate d'une SPEC est ouverte par un humain, et si la SPEC a changé depuis. À appeler avant d'écrire du code : sans Gate valide, ne pas coder, le demander à l'humain.",
    inputSchema: schema(P_SPEC, ['spec']),
    annotations: LECTURE,
    async executer(projetDir, args, deps) {
      const spec = resoudreSpecSure(projetDir, args.spec);
      const r = await appeler(deps, 'gateRecord', 'verifierGate', projetDir, spec.chemin);
      const donnees = { spec: spec.id, etat: r.etat, valide: r.valide, motifs: r.motifs ?? [], enregistrement: r.enregistrement ?? null };
      return rendre(donnees, `${spec.id} : Gate ${r.etat}${r.valide ? ' (valide)' : ' (non valide)'}\n${(r.motifs ?? []).map((m) => `- ${m}`).join('\n')}`.trim());
    },
  },
  {
    name: 'aiad_gate_precheck',
    title: 'Pré-contrôle déterministe de la Gate',
    description: "Vérifie sans modèle qu'une SPEC est rédigée et que son périmètre d'exécution est déclaré. À appeler pour préparer une SPEC avant de la proposer à l'humain.",
    inputSchema: schema(P_SPEC, ['spec']),
    annotations: LECTURE,
    async executer(projetDir, args, deps) {
      const spec = resoudreSpecSure(projetDir, args.spec);
      const contenu = lireFichierSur(projetDir, spec.chemin);
      const r = await appeler(deps, 'precheck', 'calculerPrecheck', contenu);
      const donnees = { spec: spec.id, ...r };
      const lignes = [...(r.manques ?? []), ...(r.lignesAbsentes ?? []), ...(r.avertissements ?? [])].map((m) => `- ${m}`);
      return rendre(donnees, `${spec.id} : ${r.verdict}\n${lignes.join('\n')}`.trim());
    },
  },
  {
    name: 'aiad_evidence_status',
    title: "État de la preuve d'exécution",
    description: "Dit si la dernière preuve de vérification d'une SPEC existe, est valide ou périmée. À appeler avant de déclarer un travail terminé.",
    inputSchema: schema(P_SPEC, ['spec']),
    annotations: LECTURE,
    async executer(projetDir, args, deps) {
      const spec = resoudreSpecSure(projetDir, args.spec);
      const r = await appeler(deps, 'verify', 'etatPreuve', projetDir, spec.chemin);
      const donnees = { spec: spec.id, etat: r.etat, valide: r.valide, motifs: r.motifs ?? [], preuve: r.preuve ?? null };
      return rendre(donnees, `${spec.id} : preuve ${r.etat}\n${(r.motifs ?? []).map((m) => `- ${m}`).join('\n')}`.trim());
    },
  },
  {
    name: 'aiad_missions_list',
    title: 'Lister les missions',
    description: "Liste les missions du projet avec leur état. À appeler pour savoir quelle mission est en cours ou en attente d'approbation humaine.",
    inputSchema: schema(),
    annotations: LECTURE,
    async executer(projetDir, _args, deps) {
      const r = await appeler(deps, 'mission', 'listerMissions', projetDir);
      return rendre(Array.isArray(r) ? enListe('missions', r) : { ...r });
    },
  },
  {
    name: 'aiad_mission_status',
    title: "État d'une mission",
    description: "Renvoie l'état détaillé d'une mission (approbation, vagues, lots, consommation). À appeler pour reprendre une mission en cours.",
    inputSchema: schema(P_MISSION, ['mission']),
    annotations: LECTURE,
    async executer(projetDir, args, deps) {
      const id = identifiantMission(args.mission, 'mission');
      const r = await appeler(deps, 'mission', 'etatMission', projetDir, id);
      return rendre(r && typeof r === 'object' && !Array.isArray(r) ? r : { mission: id, etat: r });
    },
  },
  {
    name: 'aiad_mission_next',
    title: 'Que faire ensuite dans une mission',
    description: "Donne les prochains lots à traiter et ce qui attend un humain. À appeler en début de session et après chaque lot : si un arrêt humain est signalé, s'arrêter et le demander.",
    inputSchema: schema(P_MISSION, ['mission']),
    annotations: LECTURE,
    async executer(projetDir, args, deps) {
      const id = identifiantMission(args.mission, 'mission');
      const r = await appeler(deps, 'mission', 'prochainsLots', projetDir, id);
      const arrets = r.arrets ?? [];
      const donnees = { mission: id, ...r, attente_humaine: arrets.length > 0, consigne: arrets.length > 0 ? 'Arrêtez-vous et demandez à un humain : voir aiad_human_decisions.' : null };
      const lignes = [`Mission ${id} : ${r.verdict ?? 'état inconnu'}`];
      for (const l of r.lots ?? []) lignes.push(`- lot à traiter : ${typeof l === 'string' ? l : (l.id ?? JSON.stringify(l))}`);
      for (const a of arrets) lignes.push(`- ATTEND UN HUMAIN : ${typeof a === 'string' ? a : JSON.stringify(a)}`);
      for (const m of r.motifs ?? []) lignes.push(`- ${m}`);
      return rendre(donnees, lignes.join('\n'));
    },
  },
  {
    name: 'aiad_verify_run',
    title: 'Lancer la vérification déterministe',
    description: "Lance les contrôles déclarés dans .aiad/verify.json pour une SPEC et conserve la preuve. À appeler après avoir écrit le code, avant de déclarer le travail fini.",
    inputSchema: schema(P_SPEC, ['spec']),
    annotations: ACTION,
    async executer(projetDir, args, deps) {
      const spec = resoudreSpecSure(projetDir, args.spec);
      const r = await appeler(deps, 'verify', 'executerVerify', projetDir, spec.chemin, {});
      const donnees = { spec: spec.id, code: r.code, verdict: r.verdict, motifs: r.motifs ?? [], preuve: r.preuve ?? null };
      return rendre(donnees, `${spec.id} : vérification ${r.verdict}\n${(r.motifs ?? []).map((m) => `- ${m}`).join('\n')}`.trim());
    },
  },
  {
    name: 'aiad_evidence_pack',
    title: 'Assembler le dossier de preuves',
    description: "Assemble le dossier de preuves d'une SPEC (Intent, Gate, preuve). À appeler quand la vérification est passée, pour préparer la revue humaine.",
    inputSchema: schema(P_SPEC, ['spec']),
    annotations: ACTION,
    async executer(projetDir, args, deps) {
      const spec = resoudreSpecSure(projetDir, args.spec);
      const r = await appeler(deps, 'evidence', 'assemblerDossier', projetDir, spec.chemin, {});
      const donnees = { spec: spec.id, code: r.code, verdict: r.verdict, complet: r.complet, manquants: r.manquants ?? [], chemin: r.chemin ?? null };
      const manques = (r.manquants ?? []).map((m) => `- manque : ${m}`).join('\n');
      return rendre(donnees, `${spec.id} : dossier ${r.complet ? 'complet' : 'incomplet'} (${r.verdict})${r.chemin ? `\n${r.chemin}` : ''}\n${manques}`.trim());
    },
  },
  {
    name: 'aiad_mission_submit_lot',
    title: 'Soumettre un lot à vérification',
    description: "Soumet un lot terminé d'une mission à la vérification déterministe. À appeler quand le lot est implémenté ; il ne franchit aucun point humain.",
    inputSchema: schema({ ...P_MISSION, lot: { type: 'string', description: 'Identifiant du lot.' } }, ['mission', 'lot']),
    annotations: ACTION,
    async executer(projetDir, args, deps) {
      const id = identifiantMission(args.mission, 'mission');
      const lot = identifiantMission(args.lot, 'lot');
      const r = await appeler(deps, 'mission', 'soumettreLot', projetDir, id, lot, deps?.missionDeps ?? {}, {});
      return rendre(r && typeof r === 'object' && !Array.isArray(r) ? { mission: id, lot, ...r } : { mission: id, lot, resultat: r });
    },
  },
  {
    name: 'aiad_mission_log',
    title: 'Déclarer la consommation',
    description: "Déclare la consommation d'une mission (tokens, durée, coût, note). À appeler en fin de lot, pour que l'humain voie ce que le travail a coûté.",
    inputSchema: schema({
      ...P_MISSION,
      tokens: { type: 'number', minimum: 0, description: 'Tokens consommés.' },
      duree_h: { type: 'number', minimum: 0, description: 'Durée en heures.' },
      cout_eur: { type: 'number', minimum: 0, description: 'Coût en euros.' },
      note: { type: 'string', description: 'Note libre.' },
    }, ['mission']),
    annotations: ACTION,
    async executer(projetDir, args, deps) {
      const id = identifiantMission(args.mission, 'mission');
      const decl = { tokens: nombrePositif(args.tokens, 'tokens'), duree_h: nombrePositif(args.duree_h, 'duree_h'), cout_eur: nombrePositif(args.cout_eur, 'cout_eur') };
      if (args.note !== undefined && typeof args.note !== 'string') throw new ErreurOutil('« note » doit être une chaîne.');
      if (args.note !== undefined) decl.note = args.note.slice(0, 2000);
      const r = await appeler(deps, 'mission', 'consigner', projetDir, id, decl);
      return rendre(r && typeof r === 'object' && !Array.isArray(r) ? { mission: id, ...r } : { mission: id, resultat: r ?? 'consigné' });
    },
  },
  {
    name: 'aiad_human_decisions',
    title: 'Décisions réservées à un humain',
    description: "Liste les décisions que seul un humain prend et la commande qu'il lance lui-même. À appeler quand une Gate ou une approbation manque : s'arrêter et le demander, ne pas chercher de contournement.",
    inputSchema: schema(),
    annotations: LECTURE,
    async executer() {
      const decisions = DECISIONS_HUMAINES.map((d) => ({ ...d }));
      const texte = [
        "Ces décisions appartiennent à un humain. Arrêtez-vous et demandez-lui de lancer la commande lui-même ; n'essayez pas de la contourner.",
        ...decisions.map((d) => `- ${d.decision} : ${d.commande}\n  ${d.pourquoi}`),
      ].join('\n');
      return { texte, donnees: enListe('decisions', decisions) };
    },
  },
]);

// ─── Aliases EN ─────────────────────────────────────────────────────────────

export {
  OUTILS as TOOLS,
  DECISIONS_HUMAINES as HUMAN_DECISIONS,
  ErreurOutil as ToolError,
  plafonner as capText,
  resoudreIntent as resolveIntent,
  resoudreSpecSure as resolveSpecSafely,
  listerIntents as listIntents,
  charger as loadNeighbour,
};
