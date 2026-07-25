// Raccoglie il corpus da riviste italiane ad accesso aperto via OAI-PMH —
// l'interfaccia che le riviste espongono apposta per questo, niente scraping.
// Filtra gli articoli in italiano, scarica i PDF in corpus/<rivista>/ e annota
// i metadati in metadata.jsonl. Il corpus resta fuori dal repository
// (.gitignore): serve all'estrazione dei candidati, non alla pubblicazione.
//
// Riprende da dove si era interrotto: gli articoli già in metadata.jsonl non
// si riscaricano. Zero dipendenze (fetch nativo di Node ≥ 18).
//
// Uso: node scripts/raccogli.mjs [--max 25] [--rivista id]
//
// Le riviste sono state scelte verificando a mano, prima di inserirle qui:
// endpoint OAI-PMH funzionante, full text PDF scaricabile, prevalenza di
// italiano, licenza aperta dichiarata, robots.txt senza riserve TDM/AI.
// (Esclusa per questo "Argomenti" di Urbino: robots.txt con blocco esplicito
// dei crawler AI, che trattiamo come opt-out ex art. 70-quater.)

import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');

const RIVISTE = [
  {
    id: 'enthymema',
    nome: 'Enthymema (Univ. di Milano)',
    ambito: 'scienze-umane',
    oai: 'https://riviste.unimi.it/index.php/enthymema/oai',
    attesaMs: 10000, // robots.txt di riviste.unimi.it: Crawl-delay 10
    licenza: 'CC BY 4.0',
    da: '2015-01-01',
  },
  {
    id: 'statoechiese',
    nome: 'Stato, Chiese e pluralismo confessionale (Univ. di Milano)',
    ambito: 'giurisprudenza',
    oai: 'https://riviste.unimi.it/index.php/statoechiese/oai',
    attesaMs: 10000, // robots.txt di riviste.unimi.it: Crawl-delay 10
    licenza: 'CC BY-SA 4.0',
    da: '2015-01-01',
  },
  {
    id: 'rpd',
    nome: 'Ricerche di Pedagogia e Didattica (Univ. di Bologna)',
    ambito: 'scienze-umane',
    oai: 'https://rpd.unibo.it/oai',
    attesaMs: 2000,
    licenza: 'CC BY-NC-ND 4.0',
    da: '2015-01-01',
  },
  {
    id: 'smp',
    nome: 'SocietàMutamentoPolitica (Firenze Univ. Press)',
    ambito: 'scienze-sociali',
    oai: 'https://oajournals.fupress.net/index.php/smp/oai',
    attesaMs: 2000,
    licenza: 'CC BY 4.0',
    da: '2015-01-01',
  },
];

const UA = 'frasario-accademico/0.1 (raccolta corpus per text e data mining, art. 70-ter l. 633/1941; repository: frasario-accademico)';

const argomenti = process.argv.slice(2);
const opzione = (nome, fallback) => {
  const i = argomenti.indexOf(nome);
  return i >= 0 && argomenti[i + 1] ? argomenti[i + 1] : fallback;
};
const MAX = Number(opzione('--max', 25));
const SOLO = opzione('--rivista', null);

const dormi = ms => new Promise(r => setTimeout(r, ms));
const decodifica = s => s
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");
const campi = (xml, tag) =>
  [...xml.matchAll(new RegExp(`<dc:${tag}[^>]*>([^<]*)</dc:${tag}>`, 'g'))]
    .map(m => decodifica(m[1].trim())).filter(Boolean);

async function richiedi(url, attesaMs) {
  await dormi(attesaMs);
  return fetch(url, { headers: { 'User-Agent': UA } });
}

async function raccogli(rivista) {
  const dir = join(RADICE, 'corpus', rivista.id);
  mkdirSync(dir, { recursive: true });
  const percorsoMeta = join(dir, 'metadata.jsonl');

  const raccolti = new Set();
  if (existsSync(percorsoMeta)) {
    for (const riga of readFileSync(percorsoMeta, 'utf8').split('\n')) {
      if (riga.trim()) raccolti.add(JSON.parse(riga).articolo);
    }
  }
  console.log(`\n${rivista.nome} — già in corpus: ${raccolti.size}, obiettivo: ${MAX}`);

  let url = `${rivista.oai}?verb=ListRecords&metadataPrefix=oai_dc&from=${rivista.da}`;
  let nuovi = 0;

  while (url && raccolti.size < MAX) {
    const risposta = await richiedi(url, rivista.attesaMs);
    if (!risposta.ok) {
      console.log(`  interrotto: HTTP ${risposta.status} dall'endpoint OAI`);
      break;
    }
    const xml = await risposta.text();

    for (const [, record] of xml.matchAll(/<record>([\s\S]*?)<\/record>/g)) {
      if (raccolti.size >= MAX) break;
      if (/<header[^>]*status="deleted"/.test(record)) continue;

      const lingua = campi(record, 'language')[0] ?? '';
      if (!/^ita?$/.test(lingua)) continue;

      const galley = campi(record, 'relation')
        .map(r => r.match(/^(https?:\/\/.+\/article\/)view\/(\d+)\/(\d+)$/))
        .find(Boolean);
      if (!galley) continue;

      const articolo = `${galley[2]}-${galley[3]}`;
      if (raccolti.has(articolo)) continue;

      const pdfUrl = `${galley[1]}download/${galley[2]}/${galley[3]}`;
      const pdf = await richiedi(pdfUrl, rivista.attesaMs);
      const tipo = pdf.headers.get('content-type') ?? '';
      if (!pdf.ok || !tipo.includes('pdf')) {
        console.log(`  saltato ${articolo}: ${pdf.status} ${tipo.split(';')[0]}`);
        continue;
      }
      writeFileSync(join(dir, `${articolo}.pdf`), Buffer.from(await pdf.arrayBuffer()));

      const voce = {
        articolo,
        rivista: rivista.id,
        ambito: rivista.ambito,
        titolo: campi(record, 'title')[0] ?? '',
        anno: Number((campi(record, 'date')[0] ?? '').slice(0, 4)) || null,
        url: galley[0].replace('/article/', '/article/').replace(/download/, 'view'),
        pdf: `${articolo}.pdf`,
        licenza: rivista.licenza,
      };
      voce.url = `${galley[1]}view/${galley[2]}/${galley[3]}`;
      appendFileSync(percorsoMeta, JSON.stringify(voce) + '\n', 'utf8');
      raccolti.add(articolo);
      nuovi++;
      console.log(`  ✓ [${raccolti.size}/${MAX}] ${voce.anno ?? '????'} — ${voce.titolo.slice(0, 70)}`);
    }

    const token = xml.match(/<resumptionToken[^>]*>([^<]+)<\/resumptionToken>/);
    url = token ? `${rivista.oai}?verb=ListRecords&resumptionToken=${encodeURIComponent(token[1].trim())}` : null;
  }

  return { rivista: rivista.id, totale: raccolti.size, nuovi };
}

const daRaccogliere = RIVISTE.filter(r => !SOLO || r.id === SOLO);
if (daRaccogliere.length === 0) {
  console.error(`Rivista "${SOLO}" sconosciuta. Disponibili: ${RIVISTE.map(r => r.id).join(', ')}`);
  process.exit(1);
}

const esiti = [];
for (const rivista of daRaccogliere) {
  try {
    esiti.push(await raccogli(rivista));
  } catch (e) {
    console.error(`\n${rivista.nome}: errore — ${e.message}`);
    esiti.push({ rivista: rivista.id, totale: 0, nuovi: 0, errore: e.message });
  }
}

console.log('\n' + '─'.repeat(60));
for (const e of esiti) {
  console.log(`${e.rivista.padEnd(14)} ${e.totale} articoli in corpus (${e.nuovi} nuovi)${e.errore ? ' — ERRORE: ' + e.errore : ''}`);
}
