// Copertura del dataset: quante frasi per funzione, ambito, sezione, stato.
// Serve a vedere i buchi, non a fare bella figura: le funzioni a zero sono
// l'informazione più importante che stampa.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');

const tassonomia = JSON.parse(readFileSync(join(RADICE, 'data', 'tassonomia.json'), 'utf8'));

const frasi = [];
for (const macro of tassonomia.macroaree) {
  frasi.push(...JSON.parse(readFileSync(join(RADICE, 'data', 'frasi', `${macro.id}.json`), 'utf8')));
}

const conta = (chiavi) => {
  const m = new Map();
  for (const f of frasi) {
    for (const k of chiavi(f)) {
      const voce = m.get(k) ?? { totale: 0, verificate: 0 };
      voce.totale++;
      if (f.stato === 'verificata') voce.verificate++;
      m.set(k, voce);
    }
  }
  return m;
};

const perFunzione = conta(f => f.funzione ?? []);
const perAmbito = conta(f => f.ambito ?? []);
const perSezione = conta(f => f.sezione ?? []);

const verificate = frasi.filter(f => f.stato === 'verificata').length;
console.log(`Totale: ${frasi.length} frasi — ${verificate} verificate, ${frasi.length - verificate} in bozza\n`);

let coperte = 0;
let totFunzioni = 0;
for (const macro of tassonomia.macroaree) {
  console.log(`${macro.etichetta} (${macro.prefisso})`);
  for (const f of macro.funzioni) {
    totFunzioni++;
    const v = perFunzione.get(f.id);
    if (v) coperte++;
    const riga = v ? `${String(v.totale).padStart(3)}  (${v.verificate} verificate)` : '  0  ← scoperta';
    console.log(`  ${f.id.padEnd(34)} ${riga}`);
  }
}
console.log(`\nFunzioni coperte: ${coperte}/${totFunzioni}`);

const generico = perAmbito.get('generico')?.totale ?? 0;
if (frasi.length > 0) {
  console.log(`Ambito generico: ${generico}/${frasi.length} frasi (${Math.round((generico / frasi.length) * 100)}% — obiettivo 50–60%)`);
  const specifici = [...perAmbito].filter(([k]) => k !== 'generico');
  if (specifici.length > 0) {
    console.log('Ambiti specifici: ' + specifici.map(([k, v]) => `${k} ${v.totale}`).join(', '));
  }
  console.log('Sezioni: ' + [...perSezione].map(([k, v]) => `${k} ${v.totale}`).join(', '));
}
