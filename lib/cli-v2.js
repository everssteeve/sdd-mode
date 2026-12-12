// AIAD SDD Mode — Commandes CLI de la 2.0 : gate, verify, evidence, mission, mcp.
//
// **Cap stratégique** : les modules `gate-record`, `verify`, `evidence`,
// `mission` et `mcp-server` rendent des verdicts ; ce module est le seul
// endroit qui les branche sur la ligne de commande. Il ne décide de rien :
// il lit les arguments déjà analysés par `bin/aiad-sdd.js`, appelle le module,
// affiche le résultat et rend le code de sortie du verdict (PASS 0, FAIL 1,
// JNSP 2 — `lib/verdict.js`). Les décisions humaines (ouvrir ou fermer une
// Gate, approuver une mission, franchir un point, reprendre, abandonner)
// restent refusées par les modules en session d'agent ; rien n'est
// contourné ici. La composition du contrat d'un brouillon (mission lot,
// budget, stop-criteria, checkpoint-plan, plan) est de la préparation : elle
// n'est pas refusée aux agents.
//
// **Contrat** : aucune fonction n'appelle `process.exit` ; `executerCommandeV2`
// rend un code. Les flux (`sortie`, `erreur`, `entree`), l'environnement et le
// dossier du projet sont injectables : les tests n'ont besoin ni de console
// ni de variables de la machine. Avec `--json`, tout résultat part sur la
// sortie standard. Sans `--json`, un verdict qui n'est pas un succès part sur
// la sortie d'erreur.
//
// **Erreur d'usage** (sous-commande inconnue, argument manquant) : code 1.
//
// **Zero-dep**.
//
// @intent INTENT-040
// @spec SPEC-040-1-enregistrement-gate
// @spec SPEC-040-2-preuves-verify
// @spec SPEC-040-3-missions
// @spec SPEC-040-4-serveur-mcp
// @verified-by test/cli-v2.test.js
//
// Documentation : https://aiad.ovh

import { codeSortie } from './verdict.js';

/** Commandes prises en charge par ce module. */
export const COMMANDES_V2 = Object.freeze(['gate', 'verify', 'evidence', 'mission', 'mcp']);

const USAGES = {
  gate: [
    'aiad-sdd gate open <SPEC> --by <nom> --sqs <0-5> [--note <texte>]',
    'aiad-sdd gate status <SPEC> [--git]        (alias : gate verify)',
    'aiad-sdd gate close <SPEC> --by <nom> [--note <motif>]',
    'aiad-sdd gate list',
  ],
  verify: ['aiad-sdd verify <SPEC> [--only <id,id>]'],
  evidence: ['aiad-sdd evidence pack <SPEC>', 'aiad-sdd evidence check <SPEC>'],
  mission: [
    'aiad-sdd mission new --title <titre> --intent <INTENT-NNN> --by <auteur>',
    'aiad-sdd mission approve|resume <MISSION-ID> --by <nom> [--note <texte>]',
    'aiad-sdd mission suspend|abandon <MISSION-ID> --by <nom> --note <motif>',
    'aiad-sdd mission lot add <MISSION-ID> <LOT-ID> --spec <SPEC-ID> [--title <t>] [--after <LOT,LOT>]',
    'aiad-sdd mission lot remove <MISSION-ID> <LOT-ID>',
    'aiad-sdd mission budget <MISSION-ID> [--tokens n] [--hours n] [--cost n]',
    'aiad-sdd mission stop-criteria <MISSION-ID> --failures <n>',
    'aiad-sdd mission checkpoint-plan <MISSION-ID> <vague> [--remove]',
    'aiad-sdd mission plan <MISSION-ID>',
    'aiad-sdd mission status|next <MISSION-ID>',
    'aiad-sdd mission start|submit <MISSION-ID> <LOT-ID>',
    'aiad-sdd mission log <MISSION-ID> [--tokens n] [--hours n] [--cost n] [--note <texte>]',
    'aiad-sdd mission checkpoint <MISSION-ID> <vague> --by <nom> [--note <texte>]',
    'aiad-sdd mission list',
  ],
  mcp: ['aiad-sdd mcp    (serveur MCP, stdio : rien d\'autre que du JSON-RPC sur la sortie standard)'],
};

// ─── Affichage ──────────────────────────────────────────────────────────────

/** Retire les caractères de contrôle (ESC, etc.) d'un texte issu d'un fichier. */
function propre(texte) {
  return String(texte ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
}

/**
 * Affiche un résultat et rend son code. `details` : lignes d'information
 * avant les motifs.
 */
function afficher(ctx, titre, r, details = []) {
  if (ctx.json) {
    ctx.sortie.write(`${JSON.stringify(r, null, 2)}\n`);
    return r.code;
  }
  const flux = r.code === 0 ? ctx.sortie : ctx.erreur;
  const lignes = ['', `  ${propre(titre)}`];
  for (const d of details) lignes.push(`    ${propre(d)}`);
  for (const m of r.motifs ?? []) lignes.push(`    • ${propre(m)}`);
  lignes.push(`  Verdict : ${r.verdict}`, '');
  flux.write(`${lignes.join('\n')}\n`);
  return r.code;
}

/** Erreur d'usage : message sur la sortie d'erreur, code 1 (ou JSON avec `--json`). */
function usage(ctx, commande, message) {
  const r = { code: 1, verdict: 'FAIL', motifs: [message], usage: USAGES[commande] };
  if (ctx.json) {
    ctx.sortie.write(`${JSON.stringify(r, null, 2)}\n`);
    return 1;
  }
  ctx.erreur.write(`\n  ${message}\n\n  Usage :\n${USAGES[commande].map((u) => `    ${u}`).join('\n')}\n\n`);
  return 1;
}

const nombre = (v) => (v === undefined ? undefined : Number(v));

/** Verdict et code d'un état de Gate. */
function verdictGate(etat) {
  const verdict = etat === 'ouverte' ? 'PASS' : etat === 'inconnue' ? 'JNSP' : 'FAIL';
  return { verdict, code: codeSortie(verdict) };
}

// ─── gate ───────────────────────────────────────────────────────────────────

async function commandeGate(ctx) {
  const { args, values, projetDir } = ctx;
  const sub = args[0];
  const cible = args[1];
  const gate = await import('./gate-record.js');
  const exigeCible = () => (cible ? null : usage(ctx, 'gate', `SPEC manquante : aiad-sdd gate ${sub} <SPEC>.`));

  switch (sub) {
    case 'open': {
      const manque = exigeCible();
      if (manque !== null) return manque;
      const r = gate.ouvrirGate(projetDir, cible, { par: values.by, sqs: nombre(values.sqs), note: values.note, env: ctx.env });
      return afficher(ctx, `Gate open — ${cible}`, r);
    }
    case 'status':
    case 'verify': {
      const manque = exigeCible();
      if (manque !== null) return manque;
      const v = gate.verifierGate(projetDir, cible, { git: Boolean(values.git) });
      const r = { ...verdictGate(v.etat), ...v };
      return afficher(ctx, `Gate ${v.spec?.id ?? cible} : ${v.etat}${values.git ? ' (contrôle git)' : ''}`, r);
    }
    case 'close': {
      const manque = exigeCible();
      if (manque !== null) return manque;
      const r = gate.fermerGate(projetDir, cible, { par: values.by, motif: values.note, env: ctx.env });
      return afficher(ctx, `Gate close — ${cible}`, r);
    }
    case 'list': {
      const gates = gate.listerGates(projetDir);
      const r = { code: 0, verdict: 'PASS', gates, motifs: [] };
      if (ctx.json) return afficher(ctx, '', r);
      const lignes = gates.map((g) => `${g.spec.padEnd(34)} ${g.etat.padEnd(12)} ${g.ouvert_par ?? '-'}${g.sqs === null ? '' : ` (SQS ${g.sqs}/5)`}`);
      ctx.sortie.write(`\n  Gates (${gates.length})\n${lignes.map((l) => `    ${propre(l)}`).join('\n')}${lignes.length ? '\n' : '    aucune SPEC\n'}\n`);
      return 0;
    }
    default:
      return usage(ctx, 'gate', sub ? `Sous-commande inconnue : gate ${sub}.` : 'Sous-commande manquante.');
  }
}

// ─── verify et evidence ─────────────────────────────────────────────────────

async function commandeVerify(ctx) {
  const cible = ctx.args[0];
  if (!cible) return usage(ctx, 'verify', 'SPEC manquante : aiad-sdd verify <SPEC>.');
  const { executerVerify } = await import('./verify.js');
  const seulement = ctx.values.only ? ctx.values.only.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
  const r = executerVerify(ctx.projetDir, cible, { seulement });
  const details = (r.preuve?.controles ?? []).map((c) => `${c.id} : code ${c.code === null ? 'aucun' : c.code}${c.expire ? ' (délai dépassé)' : ''}${c.obligatoire ? '' : ' (facultatif)'}`);
  if (r.dossier) details.push(`preuve : ${r.dossier}`);
  return afficher(ctx, `Verify — ${cible}`, r, details);
}

async function commandeEvidence(ctx) {
  const sub = ctx.args[0];
  const cible = ctx.args[1];
  if (sub !== 'pack' && sub !== 'check') {
    return usage(ctx, 'evidence', sub ? `Sous-commande inconnue : evidence ${sub}.` : 'Sous-commande manquante.');
  }
  if (!cible) return usage(ctx, 'evidence', `SPEC manquante : aiad-sdd evidence ${sub} <SPEC>.`);
  const evidence = await import('./evidence.js');
  if (sub === 'pack') {
    const r = await evidence.assemblerDossier(ctx.projetDir, cible);
    const r2 = { ...r, motifs: r.manquants };
    return afficher(ctx, `Evidence pack — ${cible} : dossier ${r.complet ? 'complet' : 'incomplet'}`, r2, r.chemin ? [`dossier : ${r.chemin}`] : []);
  }
  return afficher(ctx, `Evidence check — ${cible}`, evidence.verifierDossier(ctx.projetDir, cible));
}

// ─── mission ────────────────────────────────────────────────────────────────

function detailsEtat(r) {
  const lignes = [];
  if (r.mission) lignes.push(`${r.mission.id} — ${r.mission.titre} (${r.mission.intent}) : ${r.mission.statut}`);
  if (r.approbation) lignes.push(r.approbation.valide ? `approuvée par ${r.approbation.par} le ${r.approbation.date}` : 'non approuvée (ou contrat modifié depuis)');
  if (r.progression) lignes.push(`avancement : ${JSON.stringify(r.progression)}`);
  for (const [cle, c] of Object.entries(r.consommation ?? {})) lignes.push(`${cle} : ${c.valeur}${c.plafond ? ` / ${c.plafond} (${c.pourcentage} %)` : ''}`);
  for (const p of r.prochains ?? []) lignes.push(`à lancer : ${p.id} (${p.spec}, vague ${p.vague}) — ${p.pret ? 'prêt' : p.attend}`);
  for (const a of r.anomalies ?? []) lignes.push(`anomalie : ${a}`);
  return lignes;
}

function detailsProchains(r) {
  return (r.lots ?? []).map((l) => `${l.id} (${l.spec}, vague ${l.vague}) : ${l.pret ? 'prêt' : l.attend}`);
}

function detailsPlan(r) {
  const lignes = [];
  if (r.mission) lignes.push(`${r.mission.id} — ${r.mission.titre} (${r.mission.intent}) : ${r.mission.statut}`);
  for (const v of r.vagues ?? []) {
    lignes.push(`vague ${v.numero}${v.point_humain ? ' — point humain après cette vague' : ''}`);
    for (const l of v.lots) lignes.push(`  ${l.id} (${l.spec})${l.titre ? ` ${l.titre}` : ''}${l.depend.length ? ` ← ${l.depend.join(', ')}` : ''}`);
  }
  const b = r.budget ?? {};
  lignes.push(`budget : tokens ${b.tokens_max ?? '-'}, heures ${b.duree_max_h ?? '-'}, coût ${b.cout_max_eur ?? '-'} €`);
  lignes.push(`points humains : ${(r.points_humains ?? []).length ? r.points_humains.join(', ') : 'aucun'}`);
  lignes.push(`arrêt après ${r.arret?.echecs_consecutifs_max ?? '?'} échec(s) consécutif(s)`);
  return lignes;
}

/** Composition du contrat : détails d'un résultat de modification (résumé puis erreurs restantes). */
function detailsComposition(r) {
  if (r.verdict !== 'PASS') return [];
  return [r.resume, ...(r.valide ? ['contrat complet : prêt pour l\'approbation humaine'] : (r.restant ?? []).map((e) => `reste à faire : ${e}`))];
}

async function commandeLot(ctx) {
  const { args, values, projetDir } = ctx;
  const [, action, id, lot] = args;
  const c = await import('./mission-contrat.js');
  if (action !== 'add' && action !== 'remove') {
    return usage(ctx, 'mission', action ? `Sous-commande inconnue : mission lot ${action}.` : 'Sous-commande manquante : mission lot add|remove.');
  }
  if (!id || !lot) return usage(ctx, 'mission', `Mission ou lot manquant : aiad-sdd mission lot ${action} <MISSION-ID> <LOT-ID>.`);
  if (action === 'remove') {
    const r = c.retirerLot(projetDir, id, lot, { par: values.by });
    return afficher(ctx, `Mission lot remove — ${id} ${lot}`, r, detailsComposition(r));
  }
  const apres = values.after ? values.after.split(',').map((x) => x.trim()).filter(Boolean) : [];
  const r = c.ajouterLot(projetDir, id, { id: lot, spec: values.spec, titre: values.title, apres, par: values.by });
  return afficher(ctx, `Mission lot add — ${id} ${lot}`, r, detailsComposition(r));
}

/** Sous-commandes de composition du contrat (brouillon seulement) ; `null` si `sub` n'en est pas une. */
async function commandeComposition(ctx, sub, id) {
  const { args, values, projetDir } = ctx;
  const c = await import('./mission-contrat.js');
  const par = values.by;
  switch (sub) {
    case 'budget': {
      const r = c.fixerBudget(projetDir, id, { tokens: nombre(values.tokens), duree_h: nombre(values.hours), cout_eur: nombre(values.cost), par });
      return afficher(ctx, `Mission budget — ${id}`, r, detailsComposition(r));
    }
    case 'stop-criteria': {
      const r = c.fixerArret(projetDir, id, { echecs_consecutifs_max: nombre(values.failures), par });
      return afficher(ctx, `Mission stop-criteria — ${id}`, r, detailsComposition(r));
    }
    case 'checkpoint-plan': {
      const vague = args[2];
      if (!vague) return usage(ctx, 'mission', 'Vague manquante : aiad-sdd mission checkpoint-plan <MISSION-ID> <vague> [--remove].');
      const f = values.remove ? c.retirerPointHumain : c.declarerPointHumain;
      const r = f(projetDir, id, vague, { par });
      return afficher(ctx, `Mission checkpoint-plan${values.remove ? ' --remove' : ''} — ${id} vague ${vague}`, r, detailsComposition(r));
    }
    default: {
      const r = c.planContrat(projetDir, id);
      return afficher(ctx, `Mission plan — ${id}`, r, detailsPlan(r));
    }
  }
}

async function commandeMission(ctx) {
  const { args, values, projetDir, env, deps } = ctx;
  const sub = args[0];
  const id = args[1];
  const m = await import('./mission.js');
  const par = values.by;
  const note = values.note;
  const exigeId = () => (id ? null : usage(ctx, 'mission', `Identifiant de mission manquant : aiad-sdd mission ${sub} <MISSION-ID>.`));

  if (sub === 'new') {
    const r = m.creerMission(projetDir, { titre: values.title, intent: values.intent, auteur: par });
    return afficher(ctx, `Mission new${r.id ? ` — ${r.id}` : ''}`, r, r.chemin ? [`dossier : ${r.chemin}`, 'le contrat créé est un gabarit à remplir avant approbation : mission lot add, budget, checkpoint-plan, stop-criteria ; mission plan montre ce qui reste'] : []);
  }
  if (sub === 'list') {
    const missions = m.listerMissions(projetDir);
    if (ctx.json) return afficher(ctx, '', { code: 0, verdict: 'PASS', missions, motifs: [] });
    const lignes = missions.map((x) => `${x.id.padEnd(12)} ${String(x.statut).padEnd(11)} ${x.intent ?? '-'}  ${x.titre ?? '(illisible)'} (${x.lots} lot${x.lots > 1 ? 's' : ''})`);
    ctx.sortie.write(`\n  Missions (${missions.length})\n${lignes.map((l) => `    ${propre(l)}`).join('\n')}${lignes.length ? '\n' : '    aucune mission\n'}\n`);
    return 0;
  }
  if (sub === 'lot') return commandeLot(ctx);
  const composition = ['budget', 'stop-criteria', 'checkpoint-plan', 'plan'];
  const manque = ['approve', 'status', 'next', 'start', 'submit', 'log', 'checkpoint', 'suspend', 'resume', 'abandon', ...composition].includes(sub) ? exigeId() : null;
  if (manque !== null) return manque;
  if (composition.includes(sub)) return commandeComposition(ctx, sub, id);

  switch (sub) {
    case 'approve':
      return afficher(ctx, `Mission approve — ${id}`, m.approuverMission(projetDir, id, { par, env }));
    case 'status': {
      const r = await m.etatMission(projetDir, id, deps);
      return afficher(ctx, `Mission status — ${id}`, r, detailsEtat(r));
    }
    case 'next': {
      const r = await m.prochainsLots(projetDir, id, deps);
      return afficher(ctx, `Mission next — ${id}`, r, detailsProchains(r));
    }
    case 'start':
    case 'submit': {
      const lot = args[2];
      if (!lot) return usage(ctx, 'mission', `Lot manquant : aiad-sdd mission ${sub} <MISSION-ID> <LOT-ID>.`);
      const f = sub === 'start' ? m.demarrerLot : m.soumettreLot;
      return afficher(ctx, `Mission ${sub} — ${id} ${lot}`, await f(projetDir, id, lot, deps));
    }
    case 'log': {
      const conso = { note };
      if (values.tokens !== undefined) conso.tokens = Number(values.tokens);
      if (values.hours !== undefined) conso.duree_h = Number(values.hours);
      if (values.cost !== undefined) conso.cout_eur = Number(values.cost);
      const r = m.consigner(projetDir, id, conso);
      const c = r.consommation;
      return afficher(ctx, `Mission log — ${id}`, r, c ? [`consommation déclarée au total : ${c.tokens} tokens, ${c.duree_h} h, ${c.cout_eur} €`] : []);
    }
    case 'checkpoint': {
      const vague = args[2];
      if (!vague) return usage(ctx, 'mission', 'Vague manquante : aiad-sdd mission checkpoint <MISSION-ID> <vague> --by <nom>.');
      return afficher(ctx, `Mission checkpoint — ${id} vague ${vague}`, await m.franchirPoint(projetDir, id, vague, { par, note, env, deps }));
    }
    case 'suspend':
      return afficher(ctx, `Mission suspend — ${id}`, m.suspendreMission(projetDir, id, { par, motif: note }));
    case 'resume':
      return afficher(ctx, `Mission resume — ${id}`, m.reprendreMission(projetDir, id, { par, motif: note, env }));
    case 'abandon':
      return afficher(ctx, `Mission abandon — ${id}`, m.abandonnerMission(projetDir, id, { par, motif: note, env }));
    default:
      return usage(ctx, 'mission', sub ? `Sous-commande inconnue : mission ${sub}.` : 'Sous-commande manquante.');
  }
}

// ─── mcp ────────────────────────────────────────────────────────────────────

async function commandeMcp(ctx) {
  const { demarrerServeur } = await import('./mcp-server.js');
  await demarrerServeur({ projetDir: ctx.projetDir, entree: ctx.entree, sortie: ctx.sortie, journal: ctx.erreur, deps: ctx.deps });
  return 0;
}

// ─── Point d'entrée ─────────────────────────────────────────────────────────

const HANDLERS = { gate: commandeGate, verify: commandeVerify, evidence: commandeEvidence, mission: commandeMission, mcp: commandeMcp };

/**
 * Exécute une commande v2 et rend son code de sortie.
 *
 * @param {'gate'|'verify'|'evidence'|'mission'|'mcp'} commande
 * @param {{ positionals?: string[], values?: object, projetDir?: string, env?: object,
 *           sortie?: { write: Function }, erreur?: { write: Function }, entree?: NodeJS.ReadableStream, deps?: object }} [options]
 *   `positionals` : arguments positionnels APRÈS le nom de la commande.
 * @returns {Promise<number>} 0 (PASS, CONDITIONAL), 1 (FAIL, erreur d'usage), 2 (JNSP)
 */
export async function executerCommandeV2(commande, {
  positionals = [], values = {}, projetDir = process.cwd(), env = process.env,
  sortie = process.stdout, erreur = process.stderr, entree = process.stdin, deps,
} = {}) {
  const handler = HANDLERS[commande];
  if (!handler) throw new Error(`Commande v2 inconnue : ${commande}`);
  return handler({ args: positionals, values, projetDir, env, sortie, erreur, entree, deps, json: Boolean(values.json) });
}

// Alias EN
export { executerCommandeV2 as runV2Command, COMMANDES_V2 as V2_COMMANDS };
