// Estrae dal corpus i candidati fraseologici. Due passaggi complementari:
//   1. n-grammi frequenti di 4–8 parole, indipendenti da qualsiasi lista —
//      pescano le formule multi-parola a struttura fissa;
//   2. i candidati che contengono un marcatore discorsivo noto vengono
//      etichettati, perché sono i più probabili portatori di funzione retorica.
//
// Il ranking è per NUMERO DI ARTICOLI DISTINTI, mai per frequenza grezza:
// dodici occorrenze nello stesso articolo sono un tic d'autore, non evidenza.
// Soglia minima: 3 articoli distinti (--min per cambiarla).
//
// L'etichetta "generico" segue la regola di scripts/riviste.mjs: ≥3 riviste
// e ≥2 ambiti, altrimenti si propongono gli ambiti attestati.
//
// Output: corpus/_estrazione/candidati.jsonl (fuori dal repository come tutto
// il corpus). I candidati NON entrano da soli in data/frasi/: la redazione
// delle bozze e la curatela restano passaggi umani.
//
// Richiede pdftotext nel PATH (arriva con Git for Windows). Il testo estratto
// è messo in cache in corpus/<rivista>/txt/.
//
// Uso: node scripts/estrai.mjs [--min 3]

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { RIVISTE, valutaGenerico } from './riviste.mjs';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');

const argomenti = process.argv.slice(2);
const opzione = (nome, fallback) => {
  const i = argomenti.indexOf(nome);
  return i >= 0 && argomenti[i + 1] ? argomenti[i + 1] : fallback;
};
const MIN_ARTICOLI = Number(opzione('--min', 3));

const MARCATORI = [
  'tuttavia', 'ne consegue', 'va rilevato', 'va osservato', 'giova osservare',
  'i dati suggeriscono', 'in questa sede', 'resta da chiarire',
  'occorre precisare', 'occorre osservare', 'occorre tuttavia',
  'in altri termini', "d'altra parte", "d'altro canto", 'per quanto riguarda',
  'alla luce di', 'in tal senso', 'a ben vedere', 'se da un lato',
  "dall'altro", 'ciò premesso', 'come si è visto', 'si può ipotizzare',
  'non a caso', 'in primo luogo', 'in secondo luogo', 'da ultimo',
  'sotto questo profilo', 'sul piano', 'per contro', 'del resto',
  'vale a dire', 'più precisamente', 'a tal proposito', 'in definitiva',
  'nei limiti di', 'con riferimento a', 'come è noto', "com'è noto",
];

// --- lettura e pulizia dei testi -------------------------------------------

function testoGrezzo(rivistaId, art) {
  const dirTxt = join(RADICE, 'corpus', rivistaId, 'txt');
  mkdirSync(dirTxt, { recursive: true });
  const percorsoTxt = join(dirTxt, `${art.articolo}.txt`);
  if (!existsSync(percorsoTxt)) {
    const percorsoPdf = join(RADICE, 'corpus', rivistaId, art.pdf);
    try {
      execFileSync('pdftotext', ['-enc', 'UTF-8', '-q', percorsoPdf, percorsoTxt]);
    } catch {
      return null;
    }
  }
  return existsSync(percorsoTxt) ? readFileSync(percorsoTxt, 'utf8') : null;
}

function pulisci(grezzo) {
  let t = grezzo.normalize('NFKC').replace(/­/g, '').replace(/[’‘]/g, "'");
  t = t.replace(/-\n(?=[a-zà-ÿ])/g, ''); // ricompone le parole sillabate a fine riga
  const righe = t.split('\n');
  const frequenzaRiga = new Map();
  for (const r of righe) {
    const k = r.trim();
    if (k) frequenzaRiga.set(k, (frequenzaRiga.get(k) ?? 0) + 1);
  }
  const tenute = [];
  for (const r of righe) {
    const k = r.trim();
    // testatine e piè di pagina: la stessa riga ripetuta a ogni pagina
    if (k && k.length > 5 && frequenzaRiga.get(k) >= 3) continue;
    // dalla bibliografia in poi non c'è prosa da estrarre
    if (/^(bibliografia|riferimenti bibliografici|opere citate|references)\b/i.test(k)) break;
    tenute.push(r);
  }
  return tenute.join(' ').replace(/\s+/g, ' ').trim();
}

// Spie di note a piè di pagina e riferimenti bibliografici: pdftotext li
// mescola alla prosa, e una frase così inquinata non è materiale utilizzabile.
const RUMORE_CITAZIONE = /\b(trad\.|op\. cit\.|art\. cit\.|ibid|ivi,|cfr\.|vol\.|n\.|pp?\.\s*\d|a cura di|ed\.|eds\.|editore|università degli studi|isbn|issn|doi:)/i;
const PAROLE_INGLESI = /\b(the|and|of|for|with|that|this|which|from|their)\b/gi;

function inFrasi(testo) {
  return testo
    .split(/(?<=[.!?])\s+(?=[«"“A-ZÀ-Ý])/)
    .filter(f => {
      if (f.length < 40 || f.length > 400) return false;
      const lettere = (f.match(/[a-zà-ÿ]/gi) ?? []).length;
      if (lettere / f.length < 0.75) return false;
      if (/https?:|www\.|@/.test(f)) return false;
      if (RUMORE_CITAZIONE.test(f)) return false;
      // testo inglese: le riviste pubblicano abstract e saggi in inglese
      const parole = f.split(/\s+/).length;
      if (((f.match(PAROLE_INGLESI) ?? []).length) / parole > 0.08) return false;
      // residui di numerazione di note e pagine
      if (/(^|\s)\d{1,3}(\s|$)/.test(f.slice(0, 30))) return false;
      return true;
    });
}

const tokenizza = f =>
  f.toLowerCase().match(/[a-zà-öø-ÿ]+(?:'[a-zà-öø-ÿ]+)?/g) ?? [];

// --- caricamento corpus ----------------------------------------------------

const metadati = new Map(); // "rivista/articolo" -> voce di metadata.jsonl
const documenti = [];       // {chiave, rivista, frasi: [{originale, tokens}]}

for (const rivista of RIVISTE) {
  const percorsoMeta = join(RADICE, 'corpus', rivista.id, 'metadata.jsonl');
  if (!existsSync(percorsoMeta)) continue;
  for (const riga of readFileSync(percorsoMeta, 'utf8').split('\n')) {
    if (!riga.trim()) continue;
    const art = JSON.parse(riga);
    const chiave = `${rivista.id}/${art.articolo}`;
    metadati.set(chiave, art);
    const grezzo = testoGrezzo(rivista.id, art);
    if (!grezzo) {
      console.error(`  testo non estraibile: ${chiave}`);
      continue;
    }
    const frasi = inFrasi(pulisci(grezzo))
      .map(originale => ({ originale, tokens: tokenizza(originale) }))
      .filter(f => f.tokens.length >= 4);
    documenti.push({ chiave, rivista: rivista.id, frasi });
  }
}

const totaleFrasi = documenti.reduce((n, d) => n + d.frasi.length, 0);
console.log(`Corpus: ${documenti.length} articoli, ${totaleFrasi} frasi utilizzabili.`);

// --- conteggio n-grammi (4–8) con potatura apriori -------------------------
// Un (k+1)-gramma può superare la soglia solo se i suoi due k-grammi interni
// la superano: si contano solo le finestre i cui sotto-grammi sono frequenti.

const risultati = new Map(); // gram -> {articoli: Map<chiave,conteggio>, esempi: Map<chiave,frase>}
let frequentiPrecedenti = null;

for (let k = 4; k <= 8; k++) {
  const correnti = new Map();
  for (const doc of documenti) {
    for (const frase of doc.frasi) {
      const t = frase.tokens;
      for (let i = 0; i + k <= t.length; i++) {
        if (frequentiPrecedenti) {
          if (!frequentiPrecedenti.has(t.slice(i, i + k - 1).join(' ')) ||
              !frequentiPrecedenti.has(t.slice(i + 1, i + k).join(' '))) continue;
        }
        const gram = t.slice(i, i + k).join(' ');
        let v = correnti.get(gram);
        if (!v) correnti.set(gram, v = { articoli: new Map(), esempi: new Map(), iniziali: 0 });
        v.articoli.set(doc.chiave, (v.articoli.get(doc.chiave) ?? 0) + 1);
        if (i === 0) v.iniziali++; // l'impalcatura retorica tende ad aprire la frase
        if (v.esempi.size < 3 && !v.esempi.has(doc.chiave)) v.esempi.set(doc.chiave, frase.originale);
      }
    }
  }
  frequentiPrecedenti = new Set();
  for (const [gram, v] of correnti) {
    if (v.articoli.size >= MIN_ARTICOLI) {
      frequentiPrecedenti.add(gram);
      risultati.set(gram, v);
    }
  }
  console.log(`  ${k}-grammi sopra soglia (≥${MIN_ARTICOLI} articoli distinti): ${frequentiPrecedenti.size}`);
}

// preferisci i grammi massimali: un sotto-gramma che compare esattamente
// negli stessi articoli del gramma più lungo non aggiunge informazione
const daRimuovere = new Set();
for (const [gram, v] of risultati) {
  const t = gram.split(' ');
  if (t.length <= 4) continue;
  for (const sub of [t.slice(0, -1).join(' '), t.slice(1).join(' ')]) {
    const sv = risultati.get(sub);
    if (sv && sv.articoli.size === v.articoli.size) daRimuovere.add(sub);
  }
}

// --- accorpamento delle varianti flessive ----------------------------------
// "per quanto riguarda la / il / le / i" sono la stessa formula spezzata
// dall'articolo che segue: contate separate, occupano quattro righe e
// sottostimano ciascuna l'attestazione reale. Si accorpano sulla radice,
// cioè il gramma privato delle parole grammaticali ai margini.

const GRAMMATICALI = new Set([
  'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', "l'", "un'",
  'del', 'dello', 'della', 'dei', 'degli', 'delle', 'di', 'a', 'al', 'allo',
  'alla', 'ai', 'agli', 'alle', 'da', 'dal', 'dalla', 'dai', 'dalle', 'in',
  'nel', 'nello', 'nella', 'nei', 'negli', 'nelle', 'con', 'su', 'sul',
  'sulla', 'sui', 'sulle', 'per', 'tra', 'fra', 'e', 'che', 'si', 'è',
  'questo', 'questa', 'questi', 'queste', 'suo', 'sua', 'loro',
]);

const radiceDi = gram => {
  const t = gram.split(' ');
  while (t.length > 2 && GRAMMATICALI.has(t.at(-1))) t.pop();
  while (t.length > 2 && GRAMMATICALI.has(t[0])) t.shift();
  return t.join(' ');
};

const perRadice = new Map();
for (const [gram, v] of risultati) {
  if (daRimuovere.has(gram)) continue;
  const radice = radiceDi(gram);
  if (radice.split(' ').length < 3) continue; // sotto le tre parole non è una formula
  let g = perRadice.get(radice);
  if (!g) perRadice.set(radice, g = { articoli: new Map(), esempi: new Map(), iniziali: 0, occorrenze: 0, forme: new Set() });
  g.forme.add(gram);
  g.iniziali += v.iniziali;
  // stesso perimetro del numeratore: la somma su tutte le forme, non il
  // massimo per articolo, altrimenti l'apertura supera il 100%
  g.occorrenze += [...v.articoli.values()].reduce((a, b) => a + b, 0);
  for (const [chiave, n] of v.articoli) g.articoli.set(chiave, Math.max(g.articoli.get(chiave) ?? 0, n));
  for (const [chiave, frase] of v.esempi) if (g.esempi.size < 4) g.esempi.set(chiave, frase);
}

// --- candidati -------------------------------------------------------------

const contieneMarcatore = gram =>
  MARCATORI.some(m => ` ${gram} `.includes(` ${m} `));

const candidati = [...perRadice]
  .map(([gram, v]) => {
    const perArticolo = Object.fromEntries(
      [...v.articoli].map(([chiave, n]) => [chiave, n])
    );
    const rivisteAttestate = [...new Set([...v.articoli.keys()].map(c => c.split('/')[0]))].sort();
    const valutazione = valutaGenerico(rivisteAttestate.map(r => ({ rivista: r })));
    return {
      gram,
      forme: [...v.forme].sort(),
      parole: gram.split(' ').length,
      articoli: v.articoli.size,
      riviste: rivisteAttestate,
      ambiti: valutazione.ambiti,
      generico_ammesso: valutazione.genericoAmmesso,
      marcatore: contieneMarcatore(gram),
      apertura: Math.round((v.iniziali / v.occorrenze) * 100) / 100,
      per_articolo: perArticolo,
      esempi: [...v.esempi].map(([chiave, frase]) => {
        const m = metadati.get(chiave);
        return { articolo: chiave, anno: m?.anno ?? null, url: m?.url ?? null, frase };
      }),
    };
  })
  .filter(c => c.articoli >= MIN_ARTICOLI)
  // L'attestazione da sola premia il trasversale-ovvio («per quanto riguarda»),
  // che passa la soglia e fallisce il criterio di non ovvietà. La coda di
  // lavoro è: aperture di frase forti > marcatori discorsivi > il resto.
  .sort((a, b) => {
    const fascia = c => (c.apertura >= 0.4 ? 0 : c.marcatore ? 1 : 2);
    return fascia(a) - fascia(b) || b.articoli - a.articoli ||
      b.riviste.length - a.riviste.length || b.parole - a.parole;
  });

const dirOut = join(RADICE, 'corpus', '_estrazione');
mkdirSync(dirOut, { recursive: true });
writeFileSync(join(dirOut, 'candidati.jsonl'),
  candidati.map(c => JSON.stringify(c)).join('\n') + '\n', 'utf8');

// --- rapporto a video ------------------------------------------------------

const conMarcatore = candidati.filter(c => c.marcatore);
console.log(`\nCandidati totali: ${candidati.length} (${conMarcatore.length} con marcatore discorsivo)`);
console.log(`Scritti in corpus/_estrazione/candidati.jsonl\n`);

const stampa = (lista, titolo, n) => {
  console.log(`--- ${titolo} (primi ${Math.min(n, lista.length)}) ---`);
  for (const c of lista.slice(0, n)) {
    const spia = c.generico_ammesso ? 'G' : c.ambiti.map(a => a[0]).join('') || '?';
    const ap = c.apertura >= 0.2 ? ` ap.${Math.round(c.apertura * 100)}%` : '';
    console.log(`  ${String(c.articoli).padStart(3)} art. · ${c.riviste.length} riv. [${spia}]${ap} ${c.gram}`);
  }
  console.log('');
};
stampa(conMarcatore, 'Con marcatore discorsivo', 30);
stampa(candidati.filter(c => !c.marcatore), 'Senza marcatore (solo frequenza per articoli distinti)', 30);
// le formule che aprono la frase sono le più preziose per chi è fermo
// su un paragrafo: le mostriamo anche se non vincono sulla frequenza
stampa(
  candidati.filter(c => c.apertura >= 0.4 && c.articoli >= MIN_ARTICOLI + 2),
  'Aperture di frase (≥40% delle occorrenze a inizio frase)', 30
);
