// Registro delle riviste del corpus, condiviso da raccogli.mjs, estrai.mjs e
// cura.mjs. Ogni testata è stata verificata a mano prima dell'inclusione:
// endpoint OAI-PMH vivo, PDF scaricabile, prevalenza di italiano, licenza
// aperta, robots.txt e tdmrep.json senza riserve TDM. Dettagli, motivazioni
// ed esclusioni (Argomenti: opt-out AI nel robots; Moneta e Credito: TLS
// irraggiungibile; Cambio: dominio dismesso) in docs/metodo-fonti.md.

export const RIVISTE = [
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

export const AMBITO_DI_RIVISTA = new Map(RIVISTE.map(r => [r.id, r.ambito]));

// Regola concordata per l'etichetta "generico": una frase può dirsi
// trasversale solo se attestata in almeno 3 riviste distinte E in almeno
// 2 ambiti diversi. Sotto soglia, si tagga con gli ambiti attestati.
export function valutaGenerico(occorrenze) {
  const riviste = new Set((occorrenze ?? []).map(o => o.rivista));
  const ambiti = new Set(
    [...riviste].map(r => AMBITO_DI_RIVISTA.get(r)).filter(Boolean)
  );
  return {
    riviste: [...riviste].sort(),
    ambiti: [...ambiti].sort(),
    genericoAmmesso: riviste.size >= 3 && ambiti.size >= 2,
  };
}
