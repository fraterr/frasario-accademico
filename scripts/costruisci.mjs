// Unisce i file di data/frasi/ in data/frasario.json, includendo la tassonomia:
// il sito (e chiunque scarichi il dataset) fa una richiesta sola e ha tutto.
// L'output è deterministico — niente timestamp — così la CI può verificare con
// un diff che il file committato sia allineato ai sorgenti.
// frasario.json è GENERATO: non si modifica mai a mano.

import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');

const tassonomia = JSON.parse(readFileSync(join(RADICE, 'data', 'tassonomia.json'), 'utf8'));

const frasi = [];
for (const macro of tassonomia.macroaree) {
  const percorso = join(RADICE, 'data', 'frasi', `${macro.id}.json`);
  for (const frase of JSON.parse(readFileSync(percorso, 'utf8'))) {
    // gli esemplari servono alla curatela, non all'utente finale
    const { esemplari, ...pubblica } = frase;
    frasi.push(pubblica);
  }
}

const frasario = {
  nome: 'Frasario accademico italiano',
  descrizione: 'Formule fraseologiche dell’italiano accademico, organizzate per funzione retorica.',
  licenza: 'CC BY-SA 4.0',
  totale: frasi.length,
  verificate: frasi.filter(f => f.stato === 'verificata').length,
  tassonomia,
  frasi,
};

writeFileSync(join(RADICE, 'data', 'frasario.json'), JSON.stringify(frasario, null, 2) + '\n', 'utf8');
console.log(`✓ data/frasario.json generato: ${frasario.totale} frasi (${frasario.verificate} verificate)`);
