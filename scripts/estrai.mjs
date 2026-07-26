// Estrae dal corpus i candidati fraseologici. Tre passaggi complementari,
// tutti con lo stesso cancello (≥ --min articoli distinti):
//   A. n-grammi contigui di 4–8 parole → connettivi fissi
//      (con etichetta sui marcatori discorsivi noti);
//   B. firme lessicali da data/firme.json → impalcature proposte a mano,
//      con flessioni e sinonimi negli slot, attestate meccanicamente;
//   C. skip-gram (1–2 posizioni libere) scoperti dal corpus → le formule
//      che nessuno pensa di cercare. È il passaggio che impedisce al
//      progetto di confermare soltanto le attese di chi lo cura.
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
const impronte = new Map(); // frase -> chiave del primo articolo che la contiene
let duplicati = 0;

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
    const testo = pulisci(grezzo);
    const frasi = inFrasi(testo)
      .map(originale => ({ originale, tokens: tokenizza(originale) }))
      .filter(f => f.tokens.length >= 4);
    // gli archivi contengono ristampe, anche non identiche al byte: se un
    // articolo condivide gran parte delle frasi con uno già acquisito è un
    // duplicato, e un duplicato non è un'attestazione indipendente — non
    // deve gonfiare il conteggio degli articoli distinti, che è il cancello
    // di tutto il metodo
    const condivise = new Map();
    for (const f of frasi) {
      const origine = impronte.get(f.originale);
      if (origine) condivise.set(origine, (condivise.get(origine) ?? 0) + 1);
    }
    const [gemello, comuni] = [...condivise.entries()].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    if (frasi.length > 0 && comuni >= Math.max(5, frasi.length * 0.7)) {
      duplicati++;
      console.error(`  duplicato scartato: ${chiave} ≈ ${gemello} (${comuni}/${frasi.length} frasi in comune)`);
      continue;
    }
    for (const f of frasi) if (!impronte.has(f.originale)) impronte.set(f.originale, chiave);
    documenti.push({ chiave, rivista: rivista.id, frasi });
  }
}

const totaleFrasi = documenti.reduce((n, d) => n + d.frasi.length, 0);
console.log(`Corpus: ${documenti.length} articoli (${duplicati} duplicati scartati), ${totaleFrasi} frasi utilizzabili.`);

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

// ===========================================================================
// Passaggio B — firme lessicali (data/firme.json)
// ===========================================================================

const percorsoFirme = join(RADICE, 'data', 'firme.json');
if (existsSync(percorsoFirme)) {
  const { firme } = JSON.parse(readFileSync(percorsoFirme, 'utf8'));
  const esiti = [];
  for (const firma of firme) {
    const rePiena = new RegExp(firma.piena, 'i');
    const reParz = firma.parziale ? new RegExp(firma.parziale, 'i') : null;
    const articoli = new Map(); // chiave -> conteggio (piena)
    const parzialiArt = new Set();
    const esempi = [];
    for (const doc of documenti) {
      let n = 0;
      for (const frase of doc.frasi) {
        if (rePiena.test(frase.originale)) {
          n++;
          if (esempi.length < 4 && !esempi.some(e => e.articolo === doc.chiave)) {
            esempi.push({ articolo: doc.chiave, frase: frase.originale });
          }
        } else if (reParz && reParz.test(frase.originale)) {
          parzialiArt.add(doc.chiave);
        }
      }
      if (n > 0) articoli.set(doc.chiave, n);
    }
    const riviste = [...new Set([...articoli.keys()].map(c => c.split('/')[0]))].sort();
    const valutazione = valutaGenerico(riviste.map(r => ({ rivista: r })));
    esiti.push({
      tipo: 'firma',
      funzione: firma.funzione,
      nome: firma.nome,
      piena: firma.piena,
      articoli: articoli.size,
      articoli_parziale: parzialiArt.size,
      riviste,
      ambiti: valutazione.ambiti,
      generico_ammesso: valutazione.genericoAmmesso,
      per_articolo: Object.fromEntries(articoli),
      esempi: esempi.map(e => {
        const m = metadati.get(e.articolo);
        return { articolo: e.articolo, anno: m?.anno ?? null, url: m?.url ?? null, frase: e.frase };
      }),
    });
  }
  esiti.sort((a, b) => a.funzione.localeCompare(b.funzione) || b.articoli - a.articoli);
  writeFileSync(join(dirOut, 'firme.jsonl'), esiti.map(e => JSON.stringify(e)).join('\n') + '\n', 'utf8');

  const sopra = esiti.filter(e => e.articoli >= MIN_ARTICOLI);
  console.log(`--- Passaggio B: ${esiti.length} firme sondate, ${sopra.length} attestate (≥${MIN_ARTICOLI} art.) → firme.jsonl ---`);
  for (const e of esiti) {
    const spia = e.generico_ammesso ? 'G' : e.ambiti.map(a => a[0]).join('') || '?';
    const esito = e.articoli >= MIN_ARTICOLI ? ' ' : '✗';
    console.log(`  ${esito} ${String(e.articoli).padStart(3)} art. ${e.riviste.length} riv. [${spia}] ${e.funzione} · ${e.nome}`);
  }
  console.log('');
}

// ===========================================================================
// Passaggio C — skip-gram: sequenze con 1–2 posizioni libere, scoperte dal
// corpus. Un pattern vale solo se le posizioni libere variano davvero:
// almeno 3 riempimenti diversi, nessuno sopra il 90% delle occorrenze
// (sennò è un n-gramma contiguo travestito, già colto dal passaggio A).
// ===========================================================================

// fianchi: solo bigrammi frequenti, per non far esplodere la memoria
const SOGLIA_FIANCO = 5;
const dfBigrammi = new Map();
for (const doc of documenti) {
  const visti = new Set();
  for (const frase of doc.frasi) {
    const t = frase.tokens;
    for (let i = 0; i + 2 <= t.length; i++) {
      const b = `${t[i]} ${t[i + 1]}`;
      if (!visti.has(b)) { visti.add(b); dfBigrammi.set(b, (dfBigrammi.get(b) ?? 0) + 1); }
    }
  }
}
const fianchi = new Set();
for (const [b, df] of dfBigrammi) if (df >= SOGLIA_FIANCO) fianchi.add(b);
dfBigrammi.clear();

const contenuto = tok => !GRAMMATICALI.has(tok) && tok.length >= 3;

const skip = new Map(); // pattern -> {articoli: Map, riempimenti: Map, esempi: Map}
for (const doc of documenti) {
  for (const frase of doc.frasi) {
    const t = frase.tokens;
    for (let i = 0; i + 4 <= t.length; i++) {
      const A = `${t[i]} ${t[i + 1]}`;
      if (!fianchi.has(A)) continue;
      for (let g = 1; g <= 2; g++) {
        const j = i + 2 + g;
        if (j + 2 > t.length) continue;
        const B = `${t[j]} ${t[j + 1]}`;
        if (!fianchi.has(B)) continue;
        // almeno una parola piena fra i termini fissi, o è rumore grammaticale
        if (![t[i], t[i + 1], t[j], t[j + 1]].some(contenuto)) continue;
        const pattern = `${A} ${'_ '.repeat(g)}${B}`;
        const riempimento = t.slice(i + 2, j).join(' ');
        let v = skip.get(pattern);
        if (!v) skip.set(pattern, v = { articoli: new Map(), riempimenti: new Map(), esempi: new Map() });
        v.articoli.set(doc.chiave, (v.articoli.get(doc.chiave) ?? 0) + 1);
        v.riempimenti.set(riempimento, (v.riempimenti.get(riempimento) ?? 0) + 1);
        if (v.esempi.size < 3 && !v.esempi.has(doc.chiave)) v.esempi.set(doc.chiave, frase.originale);
      }
    }
  }
}

const skipCandidati = [];
for (const [pattern, v] of skip) {
  if (v.articoli.size < MIN_ARTICOLI) continue;
  if (v.riempimenti.size < 3) continue; // senza variazione non è uno skip-gram
  const totale = [...v.riempimenti.values()].reduce((a, b) => a + b, 0);
  const dominante = Math.max(...v.riempimenti.values());
  if (dominante / totale >= 0.9) continue; // n-gramma contiguo travestito
  const riviste = [...new Set([...v.articoli.keys()].map(c => c.split('/')[0]))].sort();
  const valutazione = valutaGenerico(riviste.map(r => ({ rivista: r })));
  skipCandidati.push({
    tipo: 'skipgram',
    pattern,
    articoli: v.articoli.size,
    riviste,
    ambiti: valutazione.ambiti,
    generico_ammesso: valutazione.genericoAmmesso,
    riempimenti_distinti: v.riempimenti.size,
    riempimenti: Object.fromEntries([...v.riempimenti].sort((a, b) => b[1] - a[1]).slice(0, 6)),
    per_articolo: Object.fromEntries(v.articoli),
    esempi: [...v.esempi].map(([chiave, frase]) => {
      const m = metadati.get(chiave);
      return { articolo: chiave, anno: m?.anno ?? null, url: m?.url ?? null, frase };
    }),
  });
}
skipCandidati.sort((a, b) => b.articoli - a.articoli || b.riempimenti_distinti - a.riempimenti_distinti);
writeFileSync(join(dirOut, 'skipgrammi.jsonl'), skipCandidati.map(c => JSON.stringify(c)).join('\n') + '\n', 'utf8');

console.log(`--- Passaggio C: ${skipCandidati.length} skip-gram sopra soglia (≥${MIN_ARTICOLI} art., ≥3 riempimenti, nessuno ≥90%) → skipgrammi.jsonl ---`);
for (const c of skipCandidati.slice(0, 30)) {
  const spia = c.generico_ammesso ? 'G' : c.ambiti.map(a => a[0]).join('') || '?';
  const riemp = Object.entries(c.riempimenti).slice(0, 3).map(([r, n]) => `${r}(${n})`).join(', ');
  console.log(`  ${String(c.articoli).padStart(3)} art. ${c.riviste.length} riv. [${spia}] ${c.pattern}  ← ${riemp}`);
}
