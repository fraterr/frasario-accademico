// Valida i file in data/frasi/ contro le regole del formato (documentate in
// data/schema.json) e la coerenza con data/tassonomia.json.
// Zero dipendenze: i controlli che contano — valori di tassonomia, univocità
// globale degli id, corrispondenza segnaposto/variabili, coerenza prefisso/file —
// uno schema JSON da solo non può esprimerli comunque.
// Esce con codice 1 al primo insieme di errori trovato; la CI lo esegue a ogni push.

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR_FRASI = join(RADICE, 'data', 'frasi');
const MAX_FUNZIONI_TASSONOMIA = 45;

const leggiJson = (percorso, fallback) =>
  existsSync(percorso) ? JSON.parse(readFileSync(percorso, 'utf8')) : fallback;

const tassonomia = JSON.parse(readFileSync(join(RADICE, 'data', 'tassonomia.json'), 'utf8'));
const provenienza = leggiJson(join(RADICE, 'data', 'provenienza.json'), {});
const dismessi = new Set(leggiJson(join(RADICE, 'data', 'id-dismessi.json'), []));

const errori = [];
const errore = (file, rif, msg) => errori.push(`${file} · ${rif}: ${msg}`);

// --- coerenza interna della tassonomia -------------------------------------

const funzioniValide = new Set();
const funzioniPerPrefisso = new Map();
for (const macro of tassonomia.macroaree) {
  const proprie = new Set();
  for (const f of macro.funzioni) {
    if (funzioniValide.has(f.id)) errore('tassonomia.json', f.id, 'funzione duplicata tra macroaree');
    funzioniValide.add(f.id);
    proprie.add(f.id);
  }
  funzioniPerPrefisso.set(macro.prefisso, proprie);
}
if (funzioniValide.size > MAX_FUNZIONI_TASSONOMIA) {
  errore('tassonomia.json', '—', `${funzioniValide.size} funzioni: oltre il tetto di ${MAX_FUNZIONI_TASSONOMIA}. Non si estende senza discuterne.`);
}

const ambitiValidi = new Set(tassonomia.ambiti.map(x => x.id));
const sezioniValide = new Set(tassonomia.sezioni.map(x => x.id));
const tipiTestoValidi = new Set(tassonomia.tipi_testo.map(x => x.id));
const registriValidi = new Set(tassonomia.registri.map(x => x.id));
const statiValidi = new Set(['bozza', 'verificata']);

const prefissi = tassonomia.macroaree.map(m => m.prefisso);
const RE_ID = new RegExp(`^(${prefissi.join('|')})-[a-z]+(?:-[a-z]+)*-\\d{3}$`);
const RE_SEGNAPOSTO = /\{([^{}]+)\}/g;
const RE_NOME_VARIABILE = /^[A-Z][A-Za-z0-9]*$/;
const RE_PUNTEGGIATURA_FINALE = /[.!?…]["'»)\]]*$/;

const CAMPI_NOTI = new Set(['id', 'testo', 'variabili', 'funzione', 'sezione', 'ambito', 'tipo_testo', 'registro', 'note', 'varianti', 'esemplari', 'stato']);
const CAMPI_OBBLIGATORI = ['id', 'testo', 'funzione', 'sezione', 'ambito', 'tipo_testo', 'registro', 'stato'];

const estraiSegnaposto = testo => [...testo.matchAll(RE_SEGNAPOSTO)].map(m => m[1]);

function validaLista(file, rif, campo, valore, validi, { min = 1, max = Infinity } = {}) {
  if (!Array.isArray(valore) || valore.some(v => typeof v !== 'string')) {
    errore(file, rif, `${campo} deve essere un array di stringhe`);
    return null;
  }
  if (valore.length < min) errore(file, rif, `${campo} richiede almeno ${min} valore/i`);
  if (valore.length > max) errore(file, rif, `${campo} ammette al massimo ${max} valori (se ne servono di più, la frase è troppo generica)`);
  if (new Set(valore).size !== valore.length) errore(file, rif, `${campo} contiene duplicati`);
  for (const v of valore) if (!validi.has(v)) errore(file, rif, `${campo} "${v}" non presente in tassonomia`);
  return valore;
}

// --- validazione dei file di frasi -----------------------------------------

const fileAttesi = tassonomia.macroaree.map(m => `${m.id}.json`);
const filePresenti = readdirSync(DIR_FRASI).filter(f => f.endsWith('.json')).sort();

for (const nome of fileAttesi) {
  if (!filePresenti.includes(nome)) errore(nome, '—', 'file mancante: ogni macroarea ha il suo file, anche vuoto');
}
for (const nome of filePresenti) {
  if (!fileAttesi.includes(nome)) errore(nome, '—', 'file non previsto dalla tassonomia');
}

const idVisti = new Map();
let totale = 0;

for (const macro of tassonomia.macroaree) {
  const nome = `${macro.id}.json`;
  if (!filePresenti.includes(nome)) continue;

  let frasi;
  try {
    frasi = JSON.parse(readFileSync(join(DIR_FRASI, nome), 'utf8'));
  } catch (e) {
    errore(nome, '—', `JSON non valido: ${e.message}`);
    continue;
  }
  if (!Array.isArray(frasi)) {
    errore(nome, '—', 'il file deve contenere un array di frasi');
    continue;
  }

  frasi.forEach((frase, i) => {
    const rif = frase && typeof frase.id === 'string' ? frase.id : `voce #${i}`;
    if (typeof frase !== 'object' || frase === null || Array.isArray(frase)) {
      errore(nome, rif, 'ogni voce deve essere un oggetto');
      return;
    }
    totale++;

    for (const campo of Object.keys(frase)) {
      if (!CAMPI_NOTI.has(campo)) errore(nome, rif, `campo sconosciuto "${campo}"`);
    }
    for (const campo of CAMPI_OBBLIGATORI) {
      if (!(campo in frase)) errore(nome, rif, `campo obbligatorio mancante "${campo}"`);
    }

    if (typeof frase.id === 'string') {
      if (!RE_ID.test(frase.id)) {
        errore(nome, rif, 'id non conforme al formato {prefisso}-{funzione-abbreviata}-{NNN}');
      } else if (frase.id.split('-')[0] !== macro.prefisso) {
        errore(nome, rif, `prefisso "${frase.id.split('-')[0]}" non coerente con il file (atteso "${macro.prefisso}")`);
      }
      if (idVisti.has(frase.id)) errore(nome, rif, `id duplicato (già presente in ${idVisti.get(frase.id)})`);
      else idVisti.set(frase.id, nome);
      if (dismessi.has(frase.id)) errore(nome, rif, 'id dismesso: un id scartato non si riusa mai');
    } else if ('id' in frase) {
      errore(nome, rif, 'id deve essere una stringa');
    }

    if ('testo' in frase) {
      if (typeof frase.testo !== 'string' || frase.testo.trim() === '') {
        errore(nome, rif, 'testo mancante o vuoto');
      } else {
        if (!RE_PUNTEGGIATURA_FINALE.test(frase.testo.trim())) errore(nome, rif, 'testo senza punteggiatura finale');
        const spogliato = frase.testo.replace(RE_SEGNAPOSTO, '');
        if (spogliato.includes('{') || spogliato.includes('}')) errore(nome, rif, 'graffe non bilanciate nel testo');
      }
    }

    // varianti (validate prima, perché concorrono al conto dei segnaposto)
    const varianti = frase.varianti ?? [];
    if (!Array.isArray(varianti) || varianti.some(v => typeof v !== 'string' || v.trim() === '')) {
      errore(nome, rif, 'varianti deve essere un array di stringhe non vuote');
    } else {
      if (new Set(varianti).size !== varianti.length) errore(nome, rif, 'varianti contiene duplicati');
      for (const v of varianti) {
        if (!RE_PUNTEGGIATURA_FINALE.test(v.trim())) errore(nome, rif, `variante senza punteggiatura finale: «${v}»`);
      }
    }

    // segnaposto ↔ variabili (in entrambe le direzioni, su testo e varianti)
    const usati = new Set([
      ...(typeof frase.testo === 'string' ? estraiSegnaposto(frase.testo) : []),
      ...(Array.isArray(varianti) ? varianti.filter(v => typeof v === 'string').flatMap(estraiSegnaposto) : []),
    ]);
    const variabili = frase.variabili ?? [];
    if (!Array.isArray(variabili)) {
      errore(nome, rif, 'variabili deve essere un array');
    } else {
      const dichiarate = new Set();
      for (const v of variabili) {
        if (typeof v !== 'object' || v === null || typeof v.nome !== 'string' || typeof v.descrizione !== 'string' || v.descrizione.trim() === '') {
          errore(nome, rif, 'ogni variabile richiede "nome" e "descrizione" non vuoti');
          continue;
        }
        for (const extra of Object.keys(v)) {
          if (extra !== 'nome' && extra !== 'descrizione') errore(nome, rif, `campo sconosciuto "${extra}" in una variabile`);
        }
        if (!RE_NOME_VARIABILE.test(v.nome)) errore(nome, rif, `nome di variabile non valido "${v.nome}" (maiuscola iniziale, solo lettere e cifre)`);
        if (dichiarate.has(v.nome)) errore(nome, rif, `variabile duplicata "${v.nome}"`);
        dichiarate.add(v.nome);
      }
      for (const s of usati) if (!dichiarate.has(s)) errore(nome, rif, `segnaposto {${s}} senza variabile corrispondente`);
      for (const n of dichiarate) if (!usati.has(n)) errore(nome, rif, `variabile "${n}" dichiarata ma mai usata in testo o varianti`);
    }

    // assi tassonomici
    const funzioni = validaLista(nome, rif, 'funzione', frase.funzione, funzioniValide, { max: 3 });
    if (funzioni && funzioni.every(f => funzioniValide.has(f))) {
      const proprie = funzioniPerPrefisso.get(macro.prefisso);
      if (!funzioni.some(f => proprie.has(f))) {
        errore(nome, rif, `nessuna funzione appartiene alla macroarea del file ("${macro.id}")`);
      }
    }
    const sezioni = validaLista(nome, rif, 'sezione', frase.sezione, sezioniValide);
    if (sezioni && sezioni.includes('qualsiasi') && sezioni.length > 1) {
      errore(nome, rif, '"qualsiasi" in sezione deve essere l\'unico valore');
    }
    const ambiti = validaLista(nome, rif, 'ambito', frase.ambito, ambitiValidi);
    if (ambiti && ambiti.includes('generico') && ambiti.length > 1) {
      errore(nome, rif, '"generico" in ambito deve essere l\'unico valore');
    }
    validaLista(nome, rif, 'tipo_testo', frase.tipo_testo, tipiTestoValidi);

    if ('registro' in frase && !registriValidi.has(frase.registro)) {
      errore(nome, rif, `registro "${frase.registro}" non valido (uno solo tra: ${[...registriValidi].join(', ')})`);
    }
    if ('note' in frase && (typeof frase.note !== 'string' || frase.note.trim() === '')) {
      errore(nome, rif, 'note, se presente, deve essere una stringa non vuota');
    }
    if ('stato' in frase && !statiValidi.has(frase.stato)) {
      errore(nome, rif, `stato "${frase.stato}" non valido (bozza | verificata)`);
    }
    if (frase.stato === 'verificata' && typeof frase.id === 'string') {
      const occ = provenienza[frase.id];
      if (!Array.isArray(occ) || occ.length === 0) {
        errore(nome, rif, 'frase verificata senza occorrenze in data/provenienza.json');
      }
    }
    // ogni frase nasce da frasi reali del corpus; se ha segnaposto, servono
    // ALMENO DUE esemplari da articoli distinti (riempimenti diversi dello
    // stesso slot), o lo slot è contenuto congelato
    const haVariabili = Array.isArray(frase.variabili) && frase.variabili.length > 0;
    if ('esemplari' in frase) {
      const es = frase.esemplari;
      if (!Array.isArray(es) || es.length === 0) {
        errore(nome, rif, 'esemplari deve essere un array non vuoto');
      } else {
        for (const e of es) {
          if (typeof e !== 'object' || e === null || Array.isArray(e) ||
              typeof e.articolo !== 'string' || e.articolo.trim() === '' ||
              typeof e.frase !== 'string' || e.frase.trim() === '' ||
              Object.keys(e).some(c => c !== 'articolo' && c !== 'frase')) {
            errore(nome, rif, 'ogni esemplare deve avere esattamente "articolo" e "frase", non vuoti');
          }
        }
        const articoliDistinti = new Set(es.map(e => e.articolo)).size;
        const frasiDistinte = new Set(es.map(e => e.frase)).size;
        if (haVariabili && (es.length < 2 || articoliDistinti < 2 || frasiDistinte < 2)) {
          errore(nome, rif, 'frase con segnaposto: servono almeno 2 esemplari distinti da articoli distinti');
        }
      }
    } else if (frase.stato === 'bozza' || haVariabili) {
      errore(nome, rif, 'esemplari mancanti: ogni frase nasce da frasi reali del corpus');
    }
  });
}

// --- registro di provenienza -------------------------------------------------

for (const [id, occ] of Object.entries(provenienza)) {
  if (!idVisti.has(id) && !dismessi.has(id)) {
    errore('provenienza.json', id, 'id inesistente (né in uso né dismesso)');
  }
  if (!Array.isArray(occ) || occ.length === 0) {
    errore('provenienza.json', id, 'ogni voce deve essere un array non vuoto di occorrenze');
    continue;
  }
  const articoli = new Set();
  for (const o of occ) {
    if (typeof o !== 'object' || o === null || typeof o.rivista !== 'string' || o.rivista.trim() === '' || !Number.isInteger(o.anno)) {
      errore('provenienza.json', id, 'ogni occorrenza richiede "rivista" (stringa) e "anno" (intero)');
      continue;
    }
    for (const campo of Object.keys(o)) {
      if (!['rivista', 'anno', 'articolo', 'conteggio', 'url', 'nota'].includes(campo)) {
        errore('provenienza.json', id, `campo sconosciuto "${campo}" in un'occorrenza`);
      }
    }
    if ('conteggio' in o && (!Number.isInteger(o.conteggio) || o.conteggio < 1)) {
      errore('provenienza.json', id, '"conteggio" deve essere un intero ≥ 1');
    }
    if ('articolo' in o) {
      if (typeof o.articolo !== 'string' || o.articolo.trim() === '') {
        errore('provenienza.json', id, '"articolo" deve essere una stringa non vuota');
      } else if (articoli.has(`${o.rivista}/${o.articolo}`)) {
        errore('provenienza.json', id, `articolo "${o.rivista}/${o.articolo}" ripetuto: un'occorrenza per articolo distinto, il conteggio interno va in "conteggio"`);
      } else {
        articoli.add(`${o.rivista}/${o.articolo}`);
      }
    }
  }
}

// --- esito ------------------------------------------------------------------

if (errori.length > 0) {
  console.error(`✗ ${errori.length} error${errori.length === 1 ? 'e' : 'i'} su ${totale} frasi:\n`);
  for (const e of errori) console.error('  ' + e);
  process.exit(1);
}
console.log(`✓ ${totale} frasi valide in ${filePresenti.length} file, ${funzioniValide.size} funzioni in tassonomia`);
