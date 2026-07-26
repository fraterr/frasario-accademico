# Frasario accademico italiano

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.21597710.svg)](https://doi.org/10.5281/zenodo.21597710)

Una raccolta strutturata e aperta di formule fraseologiche dell'italiano
accademico, organizzate per **funzione retorica**: come si segnala una lacuna
nella letteratura, come si attenua una conclusione, come si introduce
un'obiezione. Per intento è l'equivalente italiano dell'Academic Phrasebank
dell'Università di Manchester — ma è costruito da zero su italiano accademico
reale, non tradotto dall'inglese.

Chi scrive una tesi o un articolo ha le idee; quello che spesso manca è il
repertorio per incastonarle. Le guide universitarie italiane coprono le norme
redazionali e non toccano la lingua: questo progetto copre la lingua.

**Stato del progetto**: 293 formule (42 funzioni su 44), tutte attestate nel
corpus con il cancello documentato in `docs/metodo-fonti.md`. Il sito statico
di consultazione è in `sito/` (nessuna dipendenza oltre a MiniSearch,
vendorizzata): si serve la radice del repository con un qualsiasi server
statico e si apre `/sito/`.

## Il dataset è il progetto

Il valore sta nei dati, non nel sito: il sito è una maschera di consultazione
sopra un file JSON. L'intero dataset — frasi, tassonomia, note d'uso — è in
[`data/frasario.json`](data/frasario.json), un unico file autodescrittivo,
scaricabile e riutilizzabile sotto licenza [CC BY-SA 4.0](LICENSE-DATI.md).

Tre righe per usarlo:

```js
const { frasi } = JSON.parse(fs.readFileSync('data/frasario.json', 'utf8'));
const lacune = frasi.filter(f => f.funzione.includes('segnalare-lacuna'));
lacune.forEach(f => console.log(f.testo));
```

## Com'è fatta una frase

```json
{
  "id": "let-lacuna-001",
  "testo": "La letteratura si è finora concentrata su {X}, mentre {Y} è rimasto ai margini dell'indagine.",
  "variabili": [
    { "nome": "X", "descrizione": "oggetto già studiato" },
    { "nome": "Y", "descrizione": "oggetto trascurato" }
  ],
  "funzione": ["segnalare-lacuna"],
  "sezione": ["introduzione", "stato-arte"],
  "ambito": ["generico"],
  "tipo_testo": ["articolo", "tesi", "progetto-ricerca"],
  "registro": "formale-standard",
  "note": "Efficace se {Y} è poi l'oggetto dichiarato del lavoro.",
  "varianti": ["Se la ricerca su {X} è ormai consolidata, {Y} non ha ricevuto pari attenzione."],
  "stato": "verificata"
}
```

Il formato è documentato in [`data/schema.json`](data/schema.json); i valori
ammessi per funzione, sezione, ambito e tipo di testo sono definiti in
[`data/tassonomia.json`](data/tassonomia.json) (8 macroaree, 44 funzioni).
Il campo `note` — quando usare la formula, quando no, quale errore evita — è
la parte che distingue la raccolta da una lista di frasi.

## Struttura del repository

```
data/
  schema.json        formato della frase (JSON Schema, documentazione)
  tassonomia.json    funzioni, ambiti, sezioni, registri
  frasi/*.json       i sorgenti, un file per macroarea
  frasario.json      GENERATO da scripts/costruisci.mjs — mai a mano
scripts/
  valida.mjs         valida i sorgenti contro schema e tassonomia
  costruisci.mjs     unisce i sorgenti in frasario.json
  statistiche.mjs    copertura per funzione, ambito, sezione
sito/                il sito statico di consultazione (in arrivo)
```

## Comandi

```bash
node scripts/valida.mjs       # controlla i sorgenti; esce con errore se qualcosa non torna
node scripts/costruisci.mjs   # rigenera data/frasario.json
node scripts/statistiche.mjs  # mostra la copertura del dataset
```

Nessuna dipendenza da installare: basta Node ≥ 18. La CI esegue validazione e
build a ogni push e verifica che `frasario.json` sia allineato ai sorgenti.

## Da dove vengono le frasi

Da italiano accademico reale, pubblicato e ad accesso aperto (riviste OJS
italiane raccolte via OAI-PMH). Mai tradotte da risorse protette, mai generate
in blocco da un modello linguistico: l'automazione può proporre candidati in
`bozza`, ma solo la curatela umana promuove una frase a `verificata`, e ogni
frase verificata ha le sue occorrenze documentate in `data/provenienza.json`.
Fonti, licenze, verifiche TDM ed esclusioni sono documentate testata per
testata in [docs/metodo-fonti.md](docs/metodo-fonti.md); i criteri di
ammissione sono in [CONTRIBUTING.md](CONTRIBUTING.md).

**Difetto misurato, non solo dichiarato**: il corpus attuale copre tre
degli otto ambiti della tassonomia (scienze umane, scienze sociali,
giurisprudenza). Un confronto con una lista di controllo di formule di
attenuazione ha mostrato che le impalcature tipiche della prosa
quantitativa («potrebbe concorrere a spiegare», «l'estensione resta da
dimostrare») sono proprio quelle assenti dal corpus: la mancanza di una
testata scientifica non è un'ipotesi di limite, è un buco osservato nei
dati. Economia, medicina, scienze naturali e ingegneria/informatica non
ricevono frasi attestate finché non entrano fonti adeguate.

## Contribuire

Solo via pull request — niente moduli web. La procedura, i criteri e due
esempi (una PR ben fatta e una da rifiutare) sono in
[CONTRIBUTING.md](CONTRIBUTING.md).

## Come citare

Il dataset è archiviato su Zenodo e ha un DOI:

> Frasario accademico italiano — contributori. *Frasario accademico
> italiano* [dataset]. Zenodo. https://doi.org/10.5281/zenodo.21597710

Il DOI qui sopra punta sempre all'ultima versione; per citare una versione
specifica (es. v1.0.0: `10.5281/zenodo.21597711`) usa il DOI di quella
release su Zenodo. I metadati completi sono in [`CITATION.cff`](CITATION.cff)
(GitHub mostra «Cite this repository» nella barra laterale).

## Licenze

- **Dati** (`data/`): [CC BY-SA 4.0](LICENSE-DATI.md) — chi arricchisce la
  raccolta la restituisce.
- **Codice**: [MIT](LICENSE-CODICE.md).
