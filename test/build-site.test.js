// @intent INTENT-040
// @spec SPEC-040-6-site-v2
// Tests du générateur du site public (scripts/build-site.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  lirePage, lienRelatif, rendrePage, calculerSite, liensCasses, ecarts, ecrireSite, indexRecherche,
} from '../scripts/build-site.js';

const CONFIG = {
  url: 'https://exemple.test',
  doctrine: { fr: 'Méthode 2.0', en: 'Method 2.0' },
  langues: {
    fr: {
      accueil: 'index.html', evitement: 'Aller au contenu', menu: 'Menu', navLabel: 'Navigation', langLabel: 'Langue',
      marque: 'AIAD', signature: 'sig', outil: 'Outil', lateralLabel: 'Doc', nouveau: 'nouveau', legal: 'MIT',
      demarrer: { titre: 'Démarrer', href: 'demarrer.html' },
      nav: [
        { titre: 'Méthode', items: [{ titre: 'La méthode', href: 'methode.html' }, { titre: 'Mission', href: 'concepts/mission.html', nouveau: true }] },
        { titre: 'Timonier', href: 'timonier.html' },
      ],
      pied: [{ titre: 'Projet', items: [{ titre: 'Code', href: 'https://exemple.test/code' }] }],
    },
  },
};
CONFIG.langues.en = { ...CONFIG.langues.fr, demarrer: { titre: 'Start', href: 'start.html' } };

function projet(pages) {
  const racine = mkdtempSync(join(tmpdir(), 'aiad-site-'));
  writeFileSync(join(racine, 'package.json'), JSON.stringify({ version: '9.8.7' }));
  mkdirSync(join(racine, 'site-src'), { recursive: true });
  writeFileSync(join(racine, 'site-src', 'site.json'), JSON.stringify(CONFIG));
  for (const [rel, contenu] of Object.entries(pages)) {
    const cible = join(racine, 'site-src', 'pages', rel);
    mkdirSync(join(cible, '..'), { recursive: true });
    writeFileSync(cible, contenu);
  }
  return racine;
}
const page = (titre, corps = '<h1>x</h1>') => `<!--meta\ntitle: ${titre}\ndescription: d\n-->\n${corps}\n`;

test('lirePage sépare les métadonnées du corps', () => {
  const { meta, corps } = lirePage('<!--meta\ntitle: Un titre : avec deux-points\ncss: a,b\n-->\n<p>x</p>');
  assert.equal(meta.title, 'Un titre : avec deux-points');
  assert.equal(meta.css, 'a,b');
  assert.equal(corps, '<p>x</p>');
  assert.deepEqual(lirePage('<p>y</p>'), { meta: {}, corps: '<p>y</p>' });
});

test('lienRelatif calcule le chemin entre deux pages et garde ancres et liens externes', () => {
  assert.equal(lienRelatif('fr/concepts/spec.html', 'fr/index.html'), '../index.html');
  assert.equal(lienRelatif('fr/index.html', 'fr/concepts/spec.html#x'), 'concepts/spec.html#x');
  assert.equal(lienRelatif('fr/index.html', 'fr/index.html'), 'index.html');
  assert.equal(lienRelatif('fr/a.html', 'https://exemple.test/'), 'https://exemple.test/');
});

test('rendrePage pose gabarit, navigation relative, page courante et zone de version', () => {
  const html = rendrePage('fr/concepts/mission.html', page('Mission', '<p>v{{version}} {{doctrine}}</p>\n{{lateral}}'), CONFIG, '9.8.7');
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /<title>Mission<\/title>/);
  assert.match(html, /href="\.\.\/\.\.\/assets\/css\/main\.css"/);
  assert.match(html, /<a href="mission\.html" aria-current="page">Mission/);
  assert.match(html, /<a href="\.\.\/methode\.html">La méthode<\/a>/);
  assert.match(html, /v<!--VERSION:START-->9\.8\.7<!--VERSION:END--> Méthode 2\.0/);
  assert.match(html, /<aside class="sidebar">/);
  assert.match(html, /class="has-menu is-active"/);
  assert.doesNotMatch(html, /\{\{/);
});

test('calculerSite produit pages, index de recherche, et détecte les liens cassés', () => {
  const racine = projet({
    'fr/index.html': page('Accueil', '<h1>A</h1><h2 id="s">Section &amp; suite</h2><a href="absente.html">x</a>'),
    'en/index.html': page('Home'),
    'index.html': '<!DOCTYPE html><p>v{{version}}</p>',
  });
  try {
    const fichiers = calculerSite(racine);
    assert.ok(fichiers.has('fr/index.html') && fichiers.has('en/index.html') && fichiers.has('fr/search-index.json'));
    assert.match(String(fichiers.get('index.html')), /VERSION:START-->9\.8\.7/);
    const index = indexRecherche(fichiers, 'fr');
    assert.deepEqual(index[0].sections, [{ id: 's', t: 'Section & suite' }]);
    const casses = liensCasses(fichiers);
    assert.ok(casses.some((c) => c === 'fr/index.html → absente.html'));
    assert.ok(casses.some((c) => c.includes('methode.html')), 'la navigation pointe vers des pages absentes');
  } finally { rmSync(racine, { recursive: true, force: true }); }
});

test('ecarts : site à jour après écriture, dérive détectée après édition manuelle ou fichier en trop', () => {
  const racine = projet({ 'fr/index.html': page('Accueil'), 'en/index.html': page('Home') });
  try {
    const fichiers = calculerSite(racine);
    assert.ok(ecarts(racine, fichiers).length > 0, 'site/ absent');
    ecrireSite(racine, fichiers);
    assert.deepEqual(ecarts(racine, fichiers), []);
    writeFileSync(join(racine, 'site', 'fr', 'index.html'), 'édité à la main');
    writeFileSync(join(racine, 'site', 'orphelin.html'), 'x');
    assert.deepEqual(ecarts(racine, fichiers).sort(), ['différent : fr/index.html', 'en trop : orphelin.html'].sort());
    ecrireSite(racine, fichiers);
    assert.deepEqual(ecarts(racine, fichiers), []);
  } finally { rmSync(racine, { recursive: true, force: true }); }
});
