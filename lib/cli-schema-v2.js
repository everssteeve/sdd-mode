// AIAD — Schémas `--json` des commandes 2.0 (gate, verify, evidence, mission).
//
// **Cap stratégique** : `lib/cli-schema.js` porte le catalogue de toutes les
// commandes et touche sa limite de taille. Les entrées des commandes de
// contrôle humain (SPEC-040) vivent ici et sont fusionnées dans `CATALOGUE`.
// Toutes rendent `code` (exit 0/1/2), `verdict` et `motifs`.
//
// @intent INTENT-040
// @spec SPEC-040-1-enregistrement-gate
// @verified-by test/cli-schema-v2.test.js

// (SPEC-040) mission lot add|remove, budget, stop-criteria, checkpoint-plan : résultat de composition d'un brouillon.
const SCHEMA_COMPOSITION = { type: 'object', required: ['code', 'verdict', 'motifs'], properties: { code: { type: 'integer', enum: [0, 1, 2] }, verdict: { type: 'string', enum: ['PASS', 'CONDITIONAL', 'FAIL', 'JNSP'] }, motifs: { type: 'array', items: { type: 'string' } }, mission: { type: 'object' }, resume: { type: 'string' }, valide: { type: 'boolean' }, restant: { type: 'array', items: { type: 'string' } } } };

export const CATALOGUE_V2 = {
  // (SPEC-040) gate, verify, evidence, mission — lib/cli-v2.js. Tous portent code (exit 0/1/2), verdict et motifs.
  'gate open': {
    summary: 'Ouverture de la Gate d\'une SPEC par un humain (enregistrement .aiad/gates/<SPEC>.json)',
    schema: { type: 'object', required: ['code', 'verdict', 'motifs'], properties: { code: { type: 'integer', enum: [0, 1, 2] }, verdict: { type: 'string', enum: ['PASS', 'CONDITIONAL', 'FAIL', 'JNSP'] }, motifs: { type: 'array', items: { type: 'string' } }, enregistrement: { type: 'object' }, chemin: { type: 'string' } } },
  },
  'gate status': {
    summary: 'État de la Gate d\'une SPEC (alias gate verify ; --git rejoue le contrôle du commit)',
    schema: { type: 'object', required: ['code', 'verdict', 'motifs'], properties: { code: { type: 'integer', enum: [0, 1, 2] }, verdict: { type: 'string', enum: ['PASS', 'CONDITIONAL', 'FAIL', 'JNSP'] }, motifs: { type: 'array', items: { type: 'string' } }, valide: { type: 'boolean' }, etat: { type: 'string', enum: ['ouverte', 'absente', 'invalidee', 'irreguliere', 'fermee', 'inconnue'] }, enregistrement: { type: ['object', 'null'] }, spec: { type: ['object', 'null'] } } },
  },
  'gate close': {
    summary: 'Fermeture de la Gate d\'une SPEC par un humain',
    schema: { type: 'object', required: ['code', 'verdict', 'motifs'], properties: { code: { type: 'integer', enum: [0, 1, 2] }, verdict: { type: 'string', enum: ['PASS', 'CONDITIONAL', 'FAIL', 'JNSP'] }, motifs: { type: 'array', items: { type: 'string' } }, enregistrement: { type: 'object' }, chemin: { type: 'string' } } },
  },
  'gate list': {
    summary: 'État de la Gate de chaque SPEC',
    schema: { type: 'object', required: ['code', 'verdict', 'motifs'], properties: { code: { type: 'integer', enum: [0, 1, 2] }, verdict: { type: 'string', enum: ['PASS', 'CONDITIONAL', 'FAIL', 'JNSP'] }, motifs: { type: 'array', items: { type: 'string' } }, gates: { type: 'array', items: { type: 'object', properties: { spec: { type: 'string' }, etat: { type: 'string' }, ouvert_par: { type: ['string', 'null'] }, date: { type: ['string', 'null'] }, sqs: { type: ['integer', 'null'] } } } } } },
  },
  verify: {
    summary: 'Exécution des contrôles de .aiad/verify.json et conservation de la preuve (exit 0/1/2)',
    schema: { type: 'object', required: ['code', 'verdict', 'motifs'], properties: { code: { type: 'integer', enum: [0, 1, 2] }, verdict: { type: 'string', enum: ['PASS', 'CONDITIONAL', 'FAIL', 'JNSP'] }, motifs: { type: 'array', items: { type: 'string' } }, preuve: { type: 'object' }, dossier: { type: 'string' } } },
  },
  'evidence pack': {
    summary: 'Assemblage du dossier de preuves d\'une SPEC (Intent, SPEC, Gate, preuve)',
    schema: { type: 'object', required: ['code', 'verdict', 'motifs'], properties: { code: { type: 'integer', enum: [0, 1, 2] }, verdict: { type: 'string', enum: ['PASS', 'CONDITIONAL', 'FAIL', 'JNSP'] }, motifs: { type: 'array', items: { type: 'string' } }, complet: { type: 'boolean' }, manquants: { type: 'array', items: { type: 'string' } }, dossier: { type: ['object', 'null'] }, chemin: { type: ['string', 'null'] } } },
  },
  'evidence check': {
    summary: 'Vérification des empreintes du dossier de preuves',
    schema: { type: 'object', required: ['code', 'verdict', 'motifs'], properties: { code: { type: 'integer', enum: [0, 1, 2] }, verdict: { type: 'string', enum: ['PASS', 'CONDITIONAL', 'FAIL', 'JNSP'] }, motifs: { type: 'array', items: { type: 'string' } } } },
  },
  'mission status': {
    summary: 'Synthèse d\'une mission : contrat, approbation, avancement, consommation, arrêts, lots à lancer',
    schema: { type: 'object', required: ['code', 'verdict', 'motifs'], properties: { code: { type: 'integer', enum: [0, 1, 2] }, verdict: { type: 'string', enum: ['PASS', 'CONDITIONAL', 'FAIL', 'JNSP'] }, motifs: { type: 'array', items: { type: 'string' } }, mission: { type: 'object' }, approbation: { type: 'object' }, progression: { type: 'object' }, consommation: { type: 'object' }, arrets: { type: 'array', items: { type: 'object' } }, prochains: { type: 'array', items: { type: 'object' } }, anomalies: { type: 'array', items: { type: 'string' } } } },
  },
  'mission lot add': { summary: 'Ajoute un lot (une SPEC, dépendances facultatives) au contrat d\'un brouillon ; remplace le lot d\'exemple du gabarit s\'il porte le même identifiant', schema: SCHEMA_COMPOSITION },
  'mission lot remove': { summary: 'Retire un lot du contrat d\'un brouillon (refusé si un autre lot en dépend)', schema: SCHEMA_COMPOSITION },
  'mission budget': { summary: 'Fixe les plafonds du budget d\'un brouillon (tokens, heures, coût)', schema: SCHEMA_COMPOSITION },
  'mission stop-criteria': { summary: 'Fixe le nombre d\'échecs consécutifs qui arrête la mission (brouillon)', schema: SCHEMA_COMPOSITION },
  'mission checkpoint-plan': { summary: 'Déclare ou retire (--remove) un point humain après une vague (brouillon)', schema: SCHEMA_COMPOSITION },
  'mission plan': {
    summary: 'Plan du contrat : vagues calculées, budget, points humains, erreurs de contrat restantes',
    schema: { type: 'object', required: ['code', 'verdict', 'motifs'], properties: { code: { type: 'integer', enum: [0, 1, 2] }, verdict: { type: 'string', enum: ['PASS', 'CONDITIONAL', 'FAIL', 'JNSP'] }, motifs: { type: 'array', items: { type: 'string' } }, vagues: { type: 'array', items: { type: 'object' } }, budget: { type: ['object', 'null'] }, points_humains: { type: 'array', items: { type: 'integer' } }, arret: { type: ['object', 'null'] }, erreurs: { type: 'array', items: { type: 'string' } }, specs_absentes: { type: 'array', items: { type: 'string' } } } },
  },
  'mission list': {
    summary: 'Missions du projet',
    schema: { type: 'object', required: ['code', 'verdict', 'motifs'], properties: { code: { type: 'integer', enum: [0, 1, 2] }, verdict: { type: 'string', enum: ['PASS', 'CONDITIONAL', 'FAIL', 'JNSP'] }, motifs: { type: 'array', items: { type: 'string' } }, missions: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, dossier: { type: 'string' }, titre: { type: ['string', 'null'] }, intent: { type: ['string', 'null'] }, statut: { type: 'string' }, lots: { type: 'integer' } } } } } },
  },
};
