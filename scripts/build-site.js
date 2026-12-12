#!/usr/bin/env node
// AIAD — Générateur du site public (www.aiad.ovh).
//
// **Cap stratégique** : jusqu'à la 1.21, les 60 pages de `site/` étaient
// écrites à la main, en-tête et pied de page recopiés dans chacune. Changer un
// lien de navigation demandait 60 modifications, et rien ne garantissait
// qu'elles étaient faites. Ce script produit `site/` depuis `site-src/` :
//
//   site-src/site.json          navigation, pied de page, libellés (fr, en)
//   site-src/pages/<lang>/**    un fichier par page : bloc `<!--meta … -->`
//                               puis le contenu de `<main>`
//   (jeton `{{lateral}}` : barre latérale des pages de documentation, tirée de la navigation)
//   site-src/assets/**          CSS, JS, images, copiés tels quels
//
// Jetons remplacés dans les pages : `{{version}}` (version du paquet, posée
// dans une zone `VERSION:START/END` que `version-sync --check` contrôle) et
// `{{doctrine}}`.
//
// `--tolerant` écrit le site malgré des liens internes cassés (travail en cours).
// `--check` ne produit rien : il échoue (code 1) si `site/` diffère de ce que
// la génération produirait. C'est le contrôle de dérive du site.
//
// **Sobriété (RGESN)** : zéro dépendance, pages statiques, aucun appel tiers.
//
// @intent INTENT-040
// @spec SPEC-040-6-site-v2
// @verified-by test/build-site.test.js

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');

const echapper = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const versPosix = (p) => p.split(sep).join('/');

/** Liste récursive des fichiers d'un dossier, chemins relatifs en notation POSIX. */
export function listerFichiers(dossier, base = dossier) {
  if (!existsSync(dossier)) return [];
  return readdirSync(dossier).sort().flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (nom === '.DS_Store') return [];
    return statSync(chemin).isDirectory() ? listerFichiers(chemin, base) : [versPosix(relative(base, chemin))];
  });
}

/**
 * Sépare le bloc `<!--meta … -->` du contenu d'une page.
 * @returns {{ meta: Record<string,string>, corps: string }}
 */
export function lirePage(source) {
  const m = /^\s*<!--meta\n([\s\S]*?)\n-->\n?/.exec(source);
  if (!m) return { meta: {}, corps: source };
  const meta = {};
  for (const ligne of m[1].split('\n')) {
    const i = ligne.indexOf(':');
    if (i > 0) meta[ligne.slice(0, i).trim()] = ligne.slice(i + 1).trim();
  }
  return { meta, corps: source.slice(m[0].length) };
}

/** Lien relatif entre deux pages du site (chemins depuis la racine du site). */
export function lienRelatif(depuis, vers) {
  if (/^(https?:|mailto:|#)/.test(vers)) return vers;
  const [chemin, ancre] = vers.split('#');
  const rel = posix.relative(posix.dirname(depuis), chemin) || posix.basename(chemin);
  return ancre ? `${rel}#${ancre}` : rel;
}

const LOGO = '<svg class="logo" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><circle cx="16" cy="16" r="13.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16" cy="16" r="3.2" fill="currentColor"/><path d="M16 2.5v8.3M16 21.2v8.3M2.5 16h8.3M21.2 16h8.3M6.5 6.5l5.8 5.8M19.7 19.7l5.8 5.8M25.5 6.5l-5.8 5.8M12.3 19.7l-5.8 5.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

const FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%231b1d24'/%3E%3Ccircle cx='16' cy='16' r='9' fill='none' stroke='%23f6f3ec' stroke-width='2.4'/%3E%3Ccircle cx='16' cy='16' r='3' fill='%23d9482b'/%3E%3C/svg%3E";

function lienNav(item, page, lang, t) {
  const cible = /^https?:/.test(item.href) ? item.href : `${lang}/${item.href}`;
  const courant = cible === page ? ' aria-current="page"' : '';
  const marque = item.nouveau ? ` <span class="nav-new">${echapper(t.nouveau)}</span>` : '';
  return `<a href="${echapper(lienRelatif(page, cible))}"${courant}>${echapper(item.titre)}${marque}</a>`;
}

function rendreNav(page, lang, t, alt) {
  const entrees = t.nav.map((entree) => {
    if (!entree.items) return `        <li>${lienNav(entree, page, lang, t)}</li>`;
    const actif = entree.items.some((i) => `${lang}/${i.href}` === page) ? ' is-active' : '';
    const sous = entree.items.map((i) => `            <li>${lienNav(i, page, lang, t)}</li>`).join('\n');
    return `        <li class="has-menu${actif}">\n          <button class="menu-btn" aria-expanded="false">${echapper(entree.titre)}</button>\n          <ul class="submenu">\n${sous}\n          </ul>\n        </li>`;
  }).join('\n');
  const autre = lang === 'fr' ? 'en' : 'fr';
  const cibleAlt = alt || `${autre}/index.html`;
  const langues = ['fr', 'en'].map((l) => (l === lang
    ? `<a href="${echapper(posix.basename(page))}" hreflang="${l}" lang="${l}" aria-current="true">${l.toUpperCase()}</a>`
    : `<a href="${echapper(lienRelatif(page, cibleAlt))}" hreflang="${l}" lang="${l}">${l.toUpperCase()}</a>`)).join('\n          ');
  const demarrer = `${lang}/${t.demarrer.href}`;
  return `<header class="site-header">
  <div class="inner">
    <a class="brand" href="${echapper(lienRelatif(page, `${lang}/${t.accueil}`))}">
      ${LOGO}
      <span class="brand-name">${echapper(t.marque)}<span class="tag">${echapper(t.signature)}</span></span>
    </a>
    <button class="nav-toggle" aria-expanded="false" aria-controls="nav-principal">${echapper(t.menu)}</button>
    <nav class="site-nav" id="nav-principal" aria-label="${echapper(t.navLabel)}">
      <ul>
${entrees}
        <li class="nav-cta"><a class="btn btn-primary btn-small" href="${echapper(lienRelatif(page, demarrer))}"${demarrer === page ? ' aria-current="page"' : ''}>${echapper(t.demarrer.titre)}</a></li>
        <li class="lang-switch" aria-label="${echapper(t.langLabel)}">
          ${langues}
        </li>
      </ul>
    </nav>
  </div>
</header>`;
}

function rendreLateral(page, lang, t) {
  const groupes = t.nav.map((entree) => {
    const items = entree.items ?? [entree];
    const liens = items.map((i) => `        <li>${lienNav({ ...i, nouveau: false }, page, lang, t)}</li>`).join('\n');
    return `      <h2>${echapper(entree.items ? entree.titre : t.outil)}</h2>\n      <ul>\n${liens}\n      </ul>`;
  }).join('\n');
  return `<aside class="sidebar">\n    <nav aria-label="${echapper(t.lateralLabel)}">\n${groupes}\n    </nav>\n  </aside>`;
}

function rendrePied(page, lang, t, config, version) {
  const colonnes = t.pied.map((col) => {
    const liens = col.items.map((i) => `        <li>${lienNav(i, page, lang, t)}</li>`).join('\n');
    return `    <div>\n      <h2>${echapper(col.titre)}</h2>\n      <ul>\n${liens}\n      </ul>\n    </div>`;
  }).join('\n');
  return `<footer class="site-footer">
  <div class="inner">
${colonnes}
  </div>
  <p class="legal">${echapper(config.doctrine[lang])} · aiad-sdd v<!--VERSION:START-->${version}<!--VERSION:END--> · ${echapper(t.legal)}</p>
</footer>`;
}

/** Rend une page complète. `page` : chemin depuis la racine du site (`fr/index.html`). */
export function rendrePage(page, source, config, version) {
  const lang = page.split('/')[0];
  const t = config.langues[lang];
  const { meta, corps } = lirePage(source);
  const base = lienRelatif(page, 'assets/x').replace(/x$/, '');
  const autre = lang === 'fr' ? 'en' : 'fr';
  const styles = ['main', ...(meta.css ? meta.css.split(',') : [])]
    .map((c) => `<link rel="stylesheet" href="${base}css/${c.trim()}.css">`).join('\n');
  const scripts = ['main', ...(meta.js ? meta.js.split(',') : [])]
    .map((j) => `<script src="${base}js/${j.trim()}.js" defer></script>`).join('\n');
  const alternate = meta.alt ? `\n<link rel="alternate" hreflang="${autre}" href="${echapper(lienRelatif(page, meta.alt))}">` : '';
  const contenu = corps
    .replaceAll('{{version}}', `<!--VERSION:START-->${version}<!--VERSION:END-->`)
    .replaceAll('{{doctrine}}', echapper(config.doctrine[lang]))
    .replaceAll('{{lateral}}', rendreLateral(page, lang, t))
    .trimEnd();
  const classeMain = meta.gabarit ? ` class="gabarit-${echapper(meta.gabarit)}"` : '';
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${meta.title ?? ''}</title>
<meta name="description" content="${meta.description ?? ''}">
<meta name="color-scheme" content="light">
<meta property="og:title" content="${meta.title ?? ''}">
<meta property="og:description" content="${meta.description ?? ''}">
<meta property="og:type" content="website">
<meta property="og:url" content="${config.url}/${page}">
<link rel="canonical" href="${config.url}/${page}">${alternate}
${styles}
<link rel="icon" href="${FAVICON}">
</head>
<body>
<a class="skip-link" href="#contenu">${echapper(t.evitement)}</a>

${rendreNav(page, lang, t, meta.alt)}

<main id="contenu"${classeMain}>

${contenu}

</main>

${rendrePied(page, lang, t, config, version)}

${scripts}
</body>
</html>
`;
}

/** Calcule tous les fichiers du site : `{ chemin → contenu (string|Buffer) }`. */
export function calculerSite(racine = RACINE) {
  const src = join(racine, 'site-src');
  const config = JSON.parse(readFileSync(join(src, 'site.json'), 'utf-8'));
  const { version } = JSON.parse(readFileSync(join(racine, 'package.json'), 'utf-8'));
  const fichiers = new Map();
  for (const rel of listerFichiers(join(src, 'pages'))) {
    const source = readFileSync(join(src, 'pages', rel), 'utf-8');
    if (!rel.includes('/')) {
      fichiers.set(rel, source.replaceAll('{{version}}', `<!--VERSION:START-->${version}<!--VERSION:END-->`));
    } else {
      fichiers.set(rel, rendrePage(rel, source, config, version));
    }
  }
  for (const lang of Object.keys(config.langues)) {
    fichiers.set(`${lang}/search-index.json`, `${JSON.stringify(indexRecherche(fichiers, lang))}\n`);
  }
  for (const rel of listerFichiers(join(src, 'assets'))) fichiers.set(`assets/${rel}`, readFileSync(join(src, 'assets', rel)));
  for (const rel of listerFichiers(join(src, 'racine'))) fichiers.set(rel, readFileSync(join(src, 'racine', rel)));
  return fichiers;
}

const texteNu = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/** Index de recherche d'une langue : titre, description et titres de section de chaque page. */
export function indexRecherche(fichiers, lang) {
  const entrees = [];
  for (const [page, html] of fichiers) {
    if (!page.startsWith(`${lang}/`) || !page.endsWith('.html')) continue;
    const contenu = String(html);
    const main = /<main[^>]*>([\s\S]*?)<\/main>/.exec(contenu)?.[1] ?? '';
    const sections = [...main.matchAll(/<h[23][^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h[23]>/g)]
      .map((m) => ({ id: m[1], t: texteNu(m[2]) })).filter((x) => x.t);
    entrees.push({
      url: page.slice(lang.length + 1),
      title: texteNu(/<title>([\s\S]*?)<\/title>/.exec(contenu)?.[1] ?? '').replace(/\s*\|.*$/, ''),
      desc: texteNu(/<meta name="description" content="([^"]*)"/.exec(contenu)?.[1] ?? ''),
      sections,
    });
  }
  return entrees.sort((a, b) => a.url.localeCompare(b.url));
}

/** Liens internes d'une page qui ne mènent à aucun fichier généré. */
export function liensCasses(fichiers) {
  const casses = [];
  for (const [page, contenu] of fichiers) {
    if (!page.endsWith('.html')) continue;
    for (const m of String(contenu).matchAll(/(?:href|src)="([^"#?]+)(?:[#?][^"]*)?"/g)) {
      const lien = m[1];
      if (/^(https?:|mailto:|data:)/.test(lien)) continue;
      const cible = posix.normalize(posix.join(posix.dirname(page), lien));
      if (!fichiers.has(cible)) casses.push(`${page} → ${lien}`);
    }
  }
  return casses;
}

/** Écarts entre le site calculé et `site/` sur disque. */
export function ecarts(racine, fichiers) {
  const site = join(racine, 'site');
  const diffs = [];
  for (const [rel, contenu] of fichiers) {
    const cible = join(site, rel);
    if (!existsSync(cible)) diffs.push(`absent : ${rel}`);
    else if (!Buffer.from(contenu).equals(readFileSync(cible))) diffs.push(`différent : ${rel}`);
  }
  for (const rel of listerFichiers(site)) if (!fichiers.has(rel)) diffs.push(`en trop : ${rel}`);
  return diffs;
}

export function ecrireSite(racine, fichiers) {
  const site = join(racine, 'site');
  for (const rel of listerFichiers(site)) if (!fichiers.has(rel)) rmSync(join(site, rel));
  for (const [rel, contenu] of fichiers) {
    const cible = join(site, rel);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, contenu);
  }
}

function main() {
  const check = process.argv.includes('--check');
  const fichiers = calculerSite(RACINE);
  const casses = liensCasses(fichiers);
  if (casses.length) {
    console.error(`\n  ✗ ${casses.length} lien(s) interne(s) cassé(s) :`);
    for (const c of casses.slice(0, 40)) console.error(`      ${c}`);
    process.exitCode = 1;
    if (!check && !process.argv.includes('--tolerant')) return;
  }
  if (check) {
    const diffs = ecarts(RACINE, fichiers);
    if (diffs.length) {
      console.error(`\n  ✗ site/ n'est pas à jour (${diffs.length} écart(s)) — lancer : node scripts/build-site.js`);
      for (const d of diffs.slice(0, 40)) console.error(`      ${d}`);
      process.exitCode = 1;
    } else if (!casses.length) {
      console.log(`  ✓ site/ à jour (${fichiers.size} fichiers)`);
    }
    return;
  }
  ecrireSite(RACINE, fichiers);
  const pages = [...fichiers.keys()].filter((f) => f.endsWith('.html')).length;
  console.log(`  ✓ site/ généré : ${pages} pages, ${fichiers.size} fichiers`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
