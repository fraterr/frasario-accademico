# Kit di promozione

Materiali pronti per far conoscere il frasario. Le bozze parlano in prima
persona: sono da rileggere, adattare e inviare **a mano** — niente invii
automatici, niente spam.

## 1. DOI su Zenodo (da fare una volta, ~10 minuti)

Il DOI rende il dataset citabile in bibliografia: per il pubblico
accademico è la patente di serietà.

1. Vai su [zenodo.org](https://zenodo.org) → **Log in** → «Log in with GitHub».
2. In alto a destra: menu utente → **GitHub**. Compare l'elenco dei tuoi
   repository: attiva l'interruttore accanto a `frasario-accademico`.
3. Su GitHub: pagina del repo → **Releases** → «Create a new release» →
   tag `v1.0.0`, titolo «Prima pubblicazione: 309 formule, 44 funzioni» →
   **Publish release**.
4. Entro qualche minuto Zenodo archivia la release e assegna un DOI
   (più un «concept DOI» che vale per tutte le versioni future).
5. Copia il DOI in tre posti: nel `CITATION.cff` (campo `doi`), nel
   `README.md` (badge o riga «Come citare»), e nella pagina Zenodo
   verifica che licenza (CC BY-SA 4.0) e descrizione siano giuste.

Da lì in poi ogni release futura (v1.1.0, ...) riceve un DOI nuovo da sola.

## 2. Email per le biblioteche universitarie (bozza)

Destinatari: gli uffici «servizi agli utenti» o i bibliotecari che curano
le guide per tesisti (si trovano cercando «guida tesi biblioteca» + nome
ateneo). Oggetto corto, un solo link, nessun allegato.

> **Oggetto:** Una risorsa gratuita per chi scrive la tesi: frasario dell'italiano accademico
>
> Gentili bibliotecarie e bibliotecari,
>
> vi segnalo una risorsa gratuita e ad accesso aperto che potrebbe essere
> utile agli studenti che seguono le vostre guide per la tesi: il
> **Frasario accademico italiano** — l'equivalente italiano dell'Academic
> Phrasebank dell'Università di Manchester, costruito però da zero su
> riviste accademiche italiane ad accesso aperto.
>
> Raccoglie oltre 300 formule («Sembrerebbe lecito sostenere che...»,
> «Non è questa la sede per...») organizzate per funzione retorica —
> attenuare, obiettare, concedere, sintetizzare — ciascuna con una nota
> d'uso che spiega quando usarla e quale errore evita. Ogni formula è
> attestata in almeno tre articoli reali, con fonti documentate.
>
> Il sito non ha pubblicità, non traccia gli utenti e l'intero dataset è
> scaricabile con licenza CC BY-SA 4.0:
> [INDIRIZZO DEL SITO]
>
> Se lo ritenete utile, sarei felice che comparisse tra le risorse
> consigliate per i laureandi. Resto a disposizione per ogni domanda.
>
> Cordiali saluti,
> [NOME]

## 3. Post per Reddit (r/Universitaly e simili — bozza)

Da postare come persona, nei momenti giusti (marzo–aprile,
settembre–novembre). Rispondere ai commenti: è lì che si costruisce la
fiducia.

> **Titolo:** Ho costruito un "frasario accademico" gratuito per chi scrive la tesi in italiano — 300+ formule vere, prese da riviste accademiche
>
> Quando scrivevo, il problema non erano le idee: era *come si dice*.
> Come si attenua una conclusione senza sembrare insicuri? Come si
> introduce un'obiezione senza suonare aggressivi? In inglese esiste
> l'Academic Phrasebank di Manchester; in italiano non c'era niente.
>
> Così ne ho costruito uno: [INDIRIZZO DEL SITO]
>
> Com'è fatto:
> - **309 formule organizzate per funzione**: attenuare, concedere,
>   obiettare, tirare le fila... cerchi per quello che devi *fare*, non
>   per argomento;
> - ogni formula ha una **nota d'uso** (quando usarla, quando no, quale
>   errore evita);
> - niente frasi inventate: tutto è **estratto da riviste accademiche
>   italiane vere** e ogni formula è attestata in almeno tre articoli
>   diversi;
> - gratis, senza pubblicità, senza tracciamento, e l'intero dataset è
>   scaricabile con licenza aperta.
>
> È un progetto giovane: se trovate formule che suonano male o ne sentite
> la mancanza di qualcuna, ditemelo (o aprite una PR, il progetto è open
> source).

## 4. Post per LinkedIn (bozza, taglio open data / metodo)

> In italiano non esisteva un equivalente dell'Academic Phrasebank di
> Manchester: un repertorio delle formule con cui si scrive davvero un
> testo accademico. Ora c'è, ed è aperto: [INDIRIZZO DEL SITO]
>
> La parte di cui vado più fiero non è il sito, è il metodo. Nessuna
> frase è stata inventata: 800 articoli di riviste italiane ad accesso
> aperto (letteratura, diritto, sociologia, pedagogia, ingegneria),
> raccolti via OAI-PMH nel rispetto degli opt-out, e un cancello
> meccanico per l'ammissione — una formula entra solo se attestata in
> almeno 3 articoli distinti, con esemplari reali e provenienza
> documentata frase per frase.
>
> Il dataset (309 formule, 44 funzioni retoriche, note d'uso) è
> scaricabile in JSON con licenza CC BY-SA 4.0: chiunque può riusarlo,
> studiarlo, arricchirlo. Il codice è MIT. I contributi passano da pull
> request.
>
> Se conoscete laureandi, dottorandi, o chi insegna scrittura accademica:
> passate parola.

## 5. Contatti mirati (elenco di partenza)

- Biblioteche: iniziare dai 10–15 atenei più grandi + quelli con guide
  tesi già pubblicate online.
- ADI (Associazione Dottorandi e Dottori di Ricerca) — newsletter e sedi
  locali.
- Docenti di laboratori di scrittura / italiano accademico (anche L2:
  chi scrive la tesi in italiano da non madrelingua è il pubblico più
  affamato).
- SLI / GISCEL / ASLI per la comunità linguistica.
- Manchester Academic Phrasebank: una segnalazione cortese della
  risorsa parallela italiana può valere un link.

## Cosa non fare

- Pubblicità a pagamento: il pubblico è di nicchia e si raggiunge gratis.
- Invii di massa: dieci email personalizzate valgono più di mille uguali.
- Promettere ciò che il dataset non è (309 formule, non «tutte le
  formule»): la credibilità è l'unico capitale del progetto.
