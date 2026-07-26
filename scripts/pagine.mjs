// Genera le pagine statiche per funzione (sito/funzioni/*.html), l'indice,
// la sitemap e il robots.txt. Servono a due cose: farsi trovare dai motori
// di ricerca (l'app è JavaScript, queste pagine no) e offrire una
// consultazione dignitosa anche senza JavaScript.
// Output deterministico (niente date): la CI verifica l'allineamento col diff.
// Mostra solo le frasi verificate, come l'app.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://frasario-accademico.practicalhumanism.workers.dev';
const DIR = join(RADICE, 'sito', 'funzioni');
mkdirSync(DIR, { recursive: true });

const { tassonomia, frasi } = JSON.parse(readFileSync(join(RADICE, 'data', 'frasario.json'), 'utf8'));
const verificate = frasi.filter(f => f.stato === 'verificata');

const eti = {};
for (const gruppo of [tassonomia.sezioni, tassonomia.ambiti, tassonomia.tipi_testo, tassonomia.registri]) {
  for (const v of gruppo) eti[v.id] = v.etichetta;
}
const etichettaFn = {}, descrFn = {}, macroDi = {};
for (const m of tassonomia.macroaree) {
  for (const f of m.funzioni) {
    etichettaFn[f.id] = f.etichetta; descrFn[f.id] = f.descrizione; macroDi[f.id] = m;
  }
}

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const conSlot = (testo, frase) => {
  const descr = {};
  for (const v of frase.variabili || []) descr[v.nome] = v.descrizione;
  return testo.split(/(\{[^{}]+\})/).map(p => {
    const m = p.match(/^\{([^{}]+)\}$/);
    if (m) return `<mark class="slot"${descr[m[1]] ? ` title="${esc(descr[m[1]])}"` : ''}>${esc(m[1])}</mark>`;
    return esc(p);
  }).join('');
};

const testa = (titolo, descrizione, percorso) => `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titolo)}</title>
<meta name="description" content="${esc(descrizione)}">
<link rel="canonical" href="${BASE}${percorso}">
<link rel="stylesheet" href="../stile.css">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='10' fill='%232244BB'/%3E%3Ctext x='32' y='44' font-size='34' font-family='Georgia,serif' fill='%23FFE45C' text-anchor='middle'%3E{x}%3C/text%3E%3C/svg%3E">
</head>
<body>`;

const piede = `<footer class="fondo">
<p><a href="index.html">Tutte le funzioni</a> · <a href="../index.html">Consultazione interattiva</a> · <a href="../../data/frasario.json" download>Scarica il dataset</a> (CC BY-SA 4.0)</p>
<p>Formule estratte da riviste accademiche italiane ad accesso aperto e attestate in almeno tre articoli distinti. Nessun cookie, nessun tracciamento.</p>
</footer>
</body>
</html>`;

function schedaHTML(f) {
  const varianti = (f.varianti || []).map(v => `<p class="variante">${conSlot(v, f)}</p>`).join('\n');
  const nota = f.note ? `<p class="nota">${esc(f.note)}</p>` : '';
  const altre = f.funzione.map(fn => `<a class="chip" href="${fn}.html">${esc(etichettaFn[fn] || fn)}</a>`).join(' ');
  const meta = `<span class="chip chip-muta">${esc(eti[f.registro] || f.registro)} · ${esc(f.ambito.map(a => eti[a] || a).join(', '))}</span>`;
  return `<li class="frase">
<p class="testo">${conSlot(f.testo, f)}</p>
${varianti}${nota}
<div class="piede-frase">${altre} ${meta}</div>
</li>`;
}

// --- una pagina per funzione ------------------------------------------------
const urls = [`${BASE}/`, `${BASE}/sito/`, `${BASE}/sito/funzioni/`];
let generate = 0;
for (const m of tassonomia.macroaree) {
  for (const fn of m.funzioni) {
    const mie = verificate.filter(f => f.funzione.includes(fn.id));
    if (mie.length === 0) continue;
    const titolo = `${fn.etichetta}: ${mie.length} formule — Frasario accademico italiano`;
    const descrizione = `${fn.descrizione} ${mie.length} formule dell'italiano accademico con note d'uso, attestate in riviste reali. Es.: ${mie.slice(0, 2).map(f => `«${f.testo}»`).join(' ')}`.slice(0, 300);
    const percorso = `/sito/funzioni/${fn.id}`; // Cloudflare serve gli asset senza estensione
    const html = `${testa(titolo, descrizione, percorso)}
<div class="statico">
<header class="testata-statica">
<p class="briciole"><a href="../index.html">Frasario accademico italiano</a> → ${esc(m.etichetta)}</p>
<h1>${esc(fn.etichetta)}</h1>
<p class="motto">${esc(fn.descrizione)}</p>
<p><a class="scarica" href="../index.html?funzione=${fn.id}">Apri nella consultazione interattiva (ricerca, filtri, copia)</a></p>
</header>
<ol class="lista">
${mie.map(schedaHTML).join('\n')}
</ol>
${piede}
</div>`;
    writeFileSync(join(DIR, `${fn.id}.html`), html, 'utf8');
    urls.push(`${BASE}${percorso}`);
    generate++;
  }
}

// --- indice delle funzioni ---------------------------------------------------
const sezioniIndice = tassonomia.macroaree.map(m => {
  const voci = m.funzioni
    .map(fn => ({ fn, n: verificate.filter(f => f.funzione.includes(fn.id)).length }))
    .filter(v => v.n > 0)
    .map(v => `<li><a href="${v.fn.id}.html">${esc(v.fn.etichetta)}</a> <span class="conta">${v.n}</span> — ${esc(v.fn.descrizione)}</li>`);
  return voci.length ? `<h2>${esc(m.etichetta)}</h2>\n<ul class="indice-funzioni">\n${voci.join('\n')}\n</ul>` : '';
}).join('\n');

writeFileSync(join(DIR, 'index.html'), `${testa(
  'Tutte le funzioni — Frasario accademico italiano',
  `${verificate.length} formule dell'italiano accademico organizzate per funzione retorica: attenuare, obiettare, concedere, sintetizzare. Estratte da riviste reali, con note d'uso. Dataset aperto CC BY-SA 4.0.`,
  '/sito/funzioni/')}
<div class="statico">
<header class="testata-statica">
<p class="briciole"><a href="../index.html">Frasario accademico italiano</a></p>
<h1>Le funzioni del frasario</h1>
<p class="motto">${verificate.length} formule per scrivere tesi e articoli, organizzate per quello che devi <em>fare</em>. Ogni funzione ha la sua pagina; per cercare e copiare usa la <a href="../index.html">consultazione interattiva</a>.</p>
</header>
${sezioniIndice}
${piede}
</div>`, 'utf8');

// --- sitemap e robots --------------------------------------------------------
writeFileSync(join(RADICE, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map(u => `  <url><loc>${u}</loc></url>`).join('\n') + '\n</urlset>\n', 'utf8');
writeFileSync(join(RADICE, 'robots.txt'),
  `User-agent: *\nAllow: /\nDisallow: /corpus/\n\nSitemap: ${BASE}/sitemap.xml\n`, 'utf8');

console.log(`✓ ${generate} pagine funzione + indice, sitemap (${urls.length} URL), robots.txt`);
