// Indice di ricerca full-text (MiniSearch, vendorizzato in assets/).
// Espone window.Ricerca = { crea(frasi, tassonomia), cerca(q) -> Set<id> }.
(function () {
  'use strict';
  let indice = null;

  function crea(frasi, tassonomia) {
    const etichette = {};
    for (const m of tassonomia.macroaree) {
      for (const f of m.funzioni) etichette[f.id] = `${f.etichetta} ${f.descrizione}`;
    }
    indice = new MiniSearch({
      fields: ['testo', 'note', 'varianti', 'funzioni'],
      storeFields: [],
      searchOptions: {
        boost: { testo: 3, funzioni: 2 },
        prefix: true,
        fuzzy: 0.15,
        combineWith: 'AND',
      },
      processTerm: t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''),
    });
    indice.addAll(frasi.map(f => ({
      id: f.id,
      testo: [f.testo, ...(f.varianti || [])].join(' '),
      note: f.note || '',
      varianti: (f.varianti || []).join(' '),
      funzioni: f.funzione.map(id => etichette[id] || id).join(' '),
    })));
  }

  function cerca(q) {
    if (!indice || !q.trim()) return null; // null = nessun filtro di ricerca
    return new Set(indice.search(q).map(r => r.id));
  }

  window.Ricerca = { crea, cerca };
})();
