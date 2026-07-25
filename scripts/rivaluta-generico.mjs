// Ricalcola per tutte le frasi l'ammissibilità dell'ambito "generico" a
// partire dalle attestazioni in provenienza.json. Rieseguibile: quando il
// corpus si allarga a nuovi ambiti, i "generico" di ieri possono cadere
// (e qualche frase ristretta può salire).
//
// Di default riporta soltanto. Con --applica scrive i declassamenti
// (generico → ambiti attestati); le promozioni a generico restano sempre
// una decisione umana e vengono solo segnalate.
//
// Uso: node scripts/rivaluta-generico.mjs [--applica]

import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { valutaGenerico } from './riviste.mjs';

const RADICE = join(dirname(fileURLToPath(import.meta.url)), '..');
const APPLICA = process.argv.includes('--applica');

const tassonomia = JSON.parse(readFileSync(join(RADICE, 'data', 'tassonomia.json'), 'utf8'));
const provenienza = JSON.parse(readFileSync(join(RADICE, 'data', 'provenienza.json'), 'utf8'));

let esaminate = 0, senzaProvenienza = 0, daDeclassare = 0, daPromuovere = 0, applicate = 0;

for (const macro of tassonomia.macroaree) {
  const percorso = join(RADICE, 'data', 'frasi', `${macro.id}.json`);
  const frasi = JSON.parse(readFileSync(percorso, 'utf8'));
  let modificato = false;

  for (const f of frasi) {
    esaminate++;
    const occ = provenienza[f.id];
    if (!occ?.length) {
      senzaProvenienza++;
      continue;
    }
    const v = valutaGenerico(occ);
    const èGenerico = f.ambito.includes('generico');

    if (èGenerico && !v.genericoAmmesso) {
      daDeclassare++;
      const proposta = v.ambiti.length ? v.ambiti.join(', ') : 'nessun ambito ricavabile: correggere a mano';
      console.log(`✗ ${f.id} — generico non più sostenuto (${v.riviste.length} riviste, ${v.ambiti.length} ambiti) → ${proposta}`);
      if (APPLICA && v.ambiti.length) {
        f.ambito = v.ambiti;
        modificato = true;
        applicate++;
      }
    } else if (!èGenerico && v.genericoAmmesso) {
      daPromuovere++;
      console.log(`↑ ${f.id} — le attestazioni sosterrebbero generico (ora: ${f.ambito.join(', ')}); decisione umana`);
    }
  }

  if (modificato) writeFileSync(percorso, JSON.stringify(frasi, null, 2) + '\n', 'utf8');
}

console.log(`\n${esaminate} frasi esaminate — ${daDeclassare} da declassare, ${daPromuovere} promuovibili, ${senzaProvenienza} senza provenienza (ignorate).`);
if (APPLICA) console.log(`Declassamenti applicati: ${applicate}. Poi: node scripts/valida.mjs && node scripts/costruisci.mjs`);
else if (daDeclassare > 0) console.log('Nessuna modifica scritta: riesegui con --applica per i declassamenti.');
