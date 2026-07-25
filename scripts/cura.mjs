// Triage interattivo delle bozze: una frase alla volta, decidi, e il file è
// aggiornato subito — chiudere il terminale non perde nulla, alla prossima
// esecuzione la coda riparte dalle bozze rimaste. Zero dipendenze.
//
//   [v] promuovi a verificata (chiede la provenienza se manca)
//   [s] scarta — l'id finisce in data/id-dismessi.json e non si riusa mai
//   [m] modifica il testo (aggiorna anche le variabili)
//   [n] aggiungi o riscrivi la nota
//   [?] salta    [q] esci
//
// La provenienza vive in data/provenienza.json: id → elenco di occorrenze
// documentate. Resta fuori da frasario.json: serve alla curatela, non al sito.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');
const PERCORSO_PROVENIENZA = join(RADICE, 'data', 'provenienza.json');
const PERCORSO_DISMESSI = join(RADICE, 'data', 'id-dismessi.json');

const leggiJson = (percorso, fallback) =>
  existsSync(percorso) ? JSON.parse(readFileSync(percorso, 'utf8')) : fallback;
const scriviJson = (percorso, dati) =>
  writeFileSync(percorso, JSON.stringify(dati, null, 2) + '\n', 'utf8');
const conChiaviOrdinate = obj =>
  Object.fromEntries(Object.keys(obj).sort().map(k => [k, obj[k]]));

const tassonomia = leggiJson(join(RADICE, 'data', 'tassonomia.json'));
const provenienza = leggiJson(PERCORSO_PROVENIENZA, {});
const dismessi = leggiJson(PERCORSO_DISMESSI, []);

const sorgenti = tassonomia.macroaree.map(m => {
  const percorso = join(RADICE, 'data', 'frasi', `${m.id}.json`);
  return { percorso, frasi: leggiJson(percorso, []) };
});

const coda = [];
for (const s of sorgenti) {
  for (const f of s.frasi) if (f.stato === 'bozza') coda.push({ s, f });
}

if (coda.length === 0) {
  console.log('Nessuna bozza da esaminare.');
  process.exit(0);
}

const rl = readline.createInterface({ input: stdin, output: stdout });
const RE_SEGNAPOSTO = /\{([^{}]+)\}/g;
const segnaposto = t => [...new Set([...t.matchAll(RE_SEGNAPOSTO)].map(x => x[1]))];

function mostra(f, posizione) {
  console.log('\n' + '─'.repeat(72));
  console.log(`[${posizione}/${coda.length}] ${f.id}`);
  console.log(`  ${f.testo}`);
  for (const v of f.variabili ?? []) console.log(`    {${v.nome}} = ${v.descrizione}`);
  for (const va of f.varianti ?? []) console.log(`  variante: ${va}`);
  console.log(`  funzione: ${f.funzione.join(', ')} · registro: ${f.registro}`);
  console.log(`  sezione: ${f.sezione.join(', ')} · ambito: ${f.ambito.join(', ')} · tipo: ${f.tipo_testo.join(', ')}`);
  if (f.note) console.log(`  nota: ${f.note}`);
  const occ = provenienza[f.id];
  if (occ?.length) {
    console.log(`  provenienza (${occ.length} occorrenz${occ.length === 1 ? 'a' : 'e'}): ` +
      occ.map(o => `${o.rivista} ${o.anno}`).join('; '));
  } else {
    console.log('  ⚠ nessuna provenienza registrata');
  }
}

async function chiediProvenienza(id) {
  console.log('  Una frase verificata richiede occorrenze documentate. Inseriscile ora:');
  const occ = provenienza[id] ?? [];
  for (;;) {
    const rivista = (await rl.question('    rivista (vuoto per terminare): ')).trim();
    if (!rivista) break;
    const anno = Number((await rl.question('    anno: ')).trim());
    const url = (await rl.question('    url (facoltativo): ')).trim();
    const voce = { rivista, anno };
    if (url) voce.url = url;
    occ.push(voce);
  }
  if (occ.length > 0) {
    provenienza[id] = occ;
    scriviJson(PERCORSO_PROVENIENZA, conChiaviOrdinate(provenienza));
  }
  return occ.length > 0;
}

let i = 0;
let promosse = 0, scartate = 0, saltate = 0;

while (i < coda.length) {
  const { s, f } = coda[i];
  mostra(f, i + 1);
  const scelta = (await rl.question('[v]erificata  [s]carta  [m]odifica  [n]ota  [?] salta  [q] esci > '))
    .trim().toLowerCase();

  if (scelta === 'v') {
    if (!provenienza[f.id]?.length && !(await chiediProvenienza(f.id))) {
      console.log('  Senza provenienza non si promuove: frase saltata.');
      saltate++; i++;
      continue;
    }
    f.stato = 'verificata';
    scriviJson(s.percorso, s.frasi);
    console.log(`  ✓ ${f.id} promossa a verificata`);
    promosse++; i++;
  } else if (scelta === 's') {
    const conferma = (await rl.question(`  scartare ${f.id}? l'id resta dismesso per sempre [s/N] > `)).trim().toLowerCase();
    if (conferma === 's') {
      s.frasi.splice(s.frasi.indexOf(f), 1);
      scriviJson(s.percorso, s.frasi);
      dismessi.push(f.id);
      scriviJson(PERCORSO_DISMESSI, [...new Set(dismessi)].sort());
      console.log(`  ✗ ${f.id} scartata`);
      scartate++; i++;
    }
  } else if (scelta === 'm') {
    const nuovo = (await rl.question('  nuovo testo (vuoto per annullare): ')).trim();
    if (nuovo) {
      const variabili = [];
      for (const nome of segnaposto(nuovo)) {
        const esistente = (f.variabili ?? []).find(v => v.nome === nome);
        if (esistente) variabili.push(esistente);
        else {
          const descrizione = (await rl.question(`    descrizione di {${nome}}: `)).trim();
          variabili.push({ nome, descrizione: descrizione || 'da descrivere' });
        }
      }
      // conserva le variabili usate solo nelle varianti
      const inVarianti = new Set((f.varianti ?? []).flatMap(segnaposto));
      for (const v of f.variabili ?? []) {
        if (!variabili.some(x => x.nome === v.nome) && inVarianti.has(v.nome)) variabili.push(v);
      }
      f.testo = nuovo;
      if (variabili.length > 0) f.variabili = variabili;
      else delete f.variabili;
      scriviJson(s.percorso, s.frasi);
      console.log('  testo aggiornato');
    }
    // non avanza: la frase si ripresenta per la decisione
  } else if (scelta === 'n') {
    if (f.note) console.log(`  nota attuale: ${f.note}`);
    const nota = (await rl.question('  nuova nota (vuoto per annullare): ')).trim();
    if (nota) {
      f.note = nota;
      scriviJson(s.percorso, s.frasi);
      console.log('  nota aggiornata');
    }
  } else if (scelta === '?') {
    saltate++; i++;
  } else if (scelta === 'q') {
    break;
  }
}

rl.close();
console.log(`\nSessione: ${promosse} promosse, ${scartate} scartate, ${saltate} saltate, ${coda.length - i} non viste.`);
console.log('Poi: node scripts/valida.mjs && node scripts/costruisci.mjs');
