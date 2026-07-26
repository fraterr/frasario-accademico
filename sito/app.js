// Frasario accademico italiano — consultazione client-side.
// Un solo fetch di frasario.json, poi tutto in memoria. Stato nei parametri
// dell'URL, così ogni ricerca è linkabile e condivisibile.
(function () {
  'use strict';

  const $ = sel => document.querySelector(sel);
  const lista = $('#lista'), vuoto = $('#vuoto'), statoLista = $('#stato-lista');
  const nav = $('#nav-funzioni'), q = $('#q');
  const selSezione = $('#f-sezione'), selRegistro = $('#f-registro');
  const selTipo = $('#f-tipo'), selAmbito = $('#f-ambito'), chkBozze = $('#f-bozze');

  let FRASI = [], TASSO = null;
  const etichetta = {}; // id -> etichetta per funzioni/sezioni/ambiti/tipi/registri
  const descrizioneFn = {};

  const stato = { q: '', funzione: '', sezione: '', registro: '', tipo: '', ambito: '', bozze: false };

  // ---- stato ↔ URL ----------------------------------------------------------
  function leggiURL() {
    const p = new URLSearchParams(location.search);
    for (const k of Object.keys(stato)) {
      if (k === 'bozze') stato.bozze = p.get('bozze') === '1';
      else stato[k] = p.get(k) || '';
    }
  }
  function scriviURL() {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(stato)) {
      if (k === 'bozze') { if (v) p.set('bozze', '1'); }
      else if (v) p.set(k, v);
    }
    const qs = p.toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  }

  // ---- resa -----------------------------------------------------------------
  function testoConSlot(frase, testo) {
    const descr = {};
    for (const v of frase.variabili || []) descr[v.nome] = v.descrizione;
    const el = document.createElement('span');
    testo.split(/(\{[^{}]+\})/).forEach(pezzo => {
      const m = pezzo.match(/^\{([^{}]+)\}$/);
      if (m) {
        const slot = document.createElement('mark');
        slot.className = 'slot';
        slot.textContent = m[1];
        if (descr[m[1]]) slot.title = descr[m[1]];
        el.appendChild(slot);
      } else if (pezzo) {
        el.appendChild(document.createTextNode(pezzo));
      }
    });
    return el;
  }

  function scheda(f) {
    const li = document.createElement('li');
    li.className = 'frase';

    const testo = document.createElement('p');
    testo.className = 'testo';
    testo.appendChild(testoConSlot(f, f.testo));
    li.appendChild(testo);

    for (const v of f.varianti || []) {
      const p = document.createElement('p');
      p.className = 'variante';
      p.appendChild(testoConSlot(f, v));
      li.appendChild(p);
    }

    if (f.note) {
      const p = document.createElement('p');
      p.className = 'nota';
      p.textContent = f.note;
      li.appendChild(p);
    }

    const piede = document.createElement('div');
    piede.className = 'piede-frase';
    for (const fn of f.funzione) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = etichetta[fn] || fn;
      b.title = descrizioneFn[fn] || '';
      b.addEventListener('click', () => { stato.funzione = fn; aggiorna(); });
      piede.appendChild(b);
    }
    const meta = document.createElement('span');
    meta.className = 'chip chip-muta';
    meta.textContent = [etichetta[f.registro] || f.registro,
      f.ambito.map(a => etichetta[a] || a).join(', ')].join(' · ');
    piede.appendChild(meta);
    if (f.stato === 'bozza') {
      const b = document.createElement('span');
      b.className = 'badge-bozza';
      b.textContent = 'bozza';
      piede.appendChild(b);
    }
    const copia = document.createElement('button');
    copia.className = 'copia';
    copia.textContent = 'Copia la frase';
    copia.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(f.testo);
        copia.textContent = 'Copiata ✓';
        copia.classList.add('fatto');
        setTimeout(() => { copia.textContent = 'Copia la frase'; copia.classList.remove('fatto'); }, 1600);
      } catch {
        copia.textContent = 'Selezionala e copia';
      }
    });
    piede.appendChild(copia);
    li.appendChild(piede);
    return li;
  }

  function filtra() {
    const daRicerca = window.Ricerca.cerca(stato.q);
    return FRASI.filter(f =>
      (stato.bozze || f.stato === 'verificata') &&
      (!daRicerca || daRicerca.has(f.id)) &&
      (!stato.funzione || f.funzione.includes(stato.funzione)) &&
      (!stato.sezione || f.sezione.includes(stato.sezione) || f.sezione.includes('qualsiasi')) &&
      (!stato.registro || f.registro === stato.registro) &&
      (!stato.tipo || f.tipo_testo.includes(stato.tipo)) &&
      (!stato.ambito || f.ambito.includes(stato.ambito) || f.ambito.includes('generico'))
    );
  }

  function aggiorna() {
    scriviURL();
    // sincronizza i controlli
    q.value = stato.q;
    selSezione.value = stato.sezione; selRegistro.value = stato.registro;
    selTipo.value = stato.tipo; selAmbito.value = stato.ambito;
    chkBozze.checked = stato.bozze;
    for (const b of nav.querySelectorAll('button[data-funzione]')) {
      b.setAttribute('aria-pressed', String(b.dataset.funzione === stato.funzione));
    }

    const trovate = filtra();
    lista.textContent = '';
    const frammento = document.createDocumentFragment();
    for (const f of trovate) frammento.appendChild(scheda(f));
    lista.appendChild(frammento);

    vuoto.hidden = trovate.length > 0;
    statoLista.textContent = trovate.length > 0
      ? `${trovate.length} formule${stato.funzione ? ' · ' + (etichetta[stato.funzione] || stato.funzione) : ''}`
      : '';
  }

  // ---- costruzione dell'interfaccia ----------------------------------------
  function costruisciNav() {
    const contaFn = {};
    for (const f of FRASI) {
      if (f.stato !== 'verificata') continue;
      for (const fn of f.funzione) contaFn[fn] = (contaFn[fn] || 0) + 1;
    }
    const tutte = document.createElement('button');
    tutte.dataset.funzione = '';
    tutte.innerHTML = `Tutte le funzioni <span class="conta">${FRASI.filter(f => f.stato === 'verificata').length}</span>`;
    tutte.addEventListener('click', () => { stato.funzione = ''; aggiorna(); });
    nav.appendChild(tutte);

    for (const m of TASSO.macroaree) {
      const conMateriale = m.funzioni.filter(f => contaFn[f.id]);
      if (conMateriale.length === 0) continue;
      const h = document.createElement('h2');
      h.textContent = m.etichetta;
      nav.appendChild(h);
      for (const f of conMateriale) {
        const b = document.createElement('button');
        b.dataset.funzione = f.id;
        b.title = f.descrizione;
        b.innerHTML = `${f.etichetta} <span class="conta">${contaFn[f.id]}</span>`;
        b.addEventListener('click', () => {
          stato.funzione = stato.funzione === f.id ? '' : f.id;
          aggiorna();
        });
        nav.appendChild(b);
      }
    }
  }

  function riempiSelect(sel, voci) {
    for (const v of voci) {
      const o = document.createElement('option');
      o.value = v.id; o.textContent = v.etichetta.toLowerCase();
      sel.appendChild(o);
    }
  }

  function avvia(dati) {
    TASSO = dati.tassonomia;
    FRASI = dati.frasi;
    const ordineFn = {};
    let posizione = 0;
    for (const m of TASSO.macroaree) for (const f of m.funzioni) {
      etichetta[f.id] = f.etichetta; descrizioneFn[f.id] = f.descrizione;
      ordineFn[f.id] = posizione++;
    }
    // ordina secondo la tassonomia, non per id: si parte dall'impostare
    FRASI.sort((a, b) =>
      (ordineFn[a.funzione[0]] - ordineFn[b.funzione[0]]) || a.id.localeCompare(b.id));
    for (const gruppo of [TASSO.sezioni, TASSO.ambiti, TASSO.tipi_testo, TASSO.registri]) {
      for (const v of gruppo) etichetta[v.id] = v.etichetta;
    }
    riempiSelect(selSezione, TASSO.sezioni.filter(s => s.id !== 'qualsiasi'));
    riempiSelect(selRegistro, TASSO.registri);
    riempiSelect(selTipo, TASSO.tipi_testo);
    riempiSelect(selAmbito, TASSO.ambiti.filter(a => a.id !== 'generico'));

    window.Ricerca.crea(FRASI, TASSO);
    costruisciNav();
    leggiURL();

    let attesa = null;
    q.addEventListener('input', () => {
      clearTimeout(attesa);
      attesa = setTimeout(() => { stato.q = q.value; aggiorna(); }, 120);
    });
    selSezione.addEventListener('change', () => { stato.sezione = selSezione.value; aggiorna(); });
    selRegistro.addEventListener('change', () => { stato.registro = selRegistro.value; aggiorna(); });
    selTipo.addEventListener('change', () => { stato.tipo = selTipo.value; aggiorna(); });
    selAmbito.addEventListener('change', () => { stato.ambito = selAmbito.value; aggiorna(); });
    chkBozze.addEventListener('change', () => { stato.bozze = chkBozze.checked; aggiorna(); });
    for (const b of document.querySelectorAll('[data-suggerisci]')) {
      b.addEventListener('click', () => {
        Object.assign(stato, { q: '', sezione: '', registro: '', tipo: '', ambito: '' });
        stato.funzione = b.dataset.suggerisci;
        aggiorna();
      });
    }

    aggiorna();
  }

  fetch('../data/frasario.json')
    .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then(avvia)
    .catch(err => {
      statoLista.textContent = '';
      lista.innerHTML = '';
      vuoto.hidden = false;
      vuoto.innerHTML = `<p>Impossibile caricare il frasario (${err.message}).</p>
        <p><a href="../data/frasario.json">Scarica il dataset JSON</a> e consultalo direttamente.</p>`;
    });
})();
