/** Tipi di attività da cercare su Google Maps, divisi per gruppo (si può sempre scrivere altro) */
export const CATEGORY_GROUPS: { group: string; items: string[] }[] = [
  {
    group: "Ristorazione",
    items: ["ristoranti", "pizzerie", "trattorie", "osterie", "sushi", "bar", "caffetterie", "pasticcerie", "gelaterie", "panifici", "pub", "birrerie", "enoteche", "wine bar", "rosticcerie", "kebab", "hamburgerie", "piadinerie", "catering", "food truck"],
  },
  {
    group: "Ospitalità e turismo",
    items: ["hotel", "bed and breakfast", "agriturismi", "case vacanza", "affittacamere", "campeggi", "ostelli", "agenzie di viaggio", "guide turistiche", "noleggio auto", "noleggio bici", "stabilimenti balneari"],
  },
  {
    group: "Bellezza e benessere",
    items: ["parrucchieri", "barbieri", "centri estetici", "centri benessere", "spa", "solarium", "onicotecniche", "tatuatori", "palestre", "centri pilates", "scuole di yoga", "personal trainer", "piscine", "scuole di danza", "arti marziali"],
  },
  {
    group: "Salute",
    items: ["studi dentistici", "studi medici", "poliambulatori", "fisioterapisti", "osteopati", "psicologi", "nutrizionisti", "logopedisti", "podologi", "ottici", "farmacie", "parafarmacie", "laboratori analisi", "veterinari", "cliniche veterinarie", "toelettature", "pensioni per animali"],
  },
  {
    group: "Negozi",
    items: ["negozi di abbigliamento", "boutique", "negozi di calzature", "gioiellerie", "orologerie", "profumerie", "erboristerie", "librerie", "cartolerie", "negozi di giocattoli", "negozi di elettronica", "negozi di telefonia", "negozi di informatica", "ferramenta", "colorifici", "negozi di arredamento", "mobilifici", "negozi di elettrodomestici", "negozi di articoli sportivi", "negozi di biciclette", "fioristi", "vivai", "garden center", "negozi di animali", "negozi di alimentari", "macellerie", "pescherie", "salumerie", "gastronomie", "frutta e verdura", "negozi bio", "tabaccherie", "negozi di casalinghi", "negozi di bomboniere", "negozi di intimo", "sartorie", "lavanderie", "calzolai", "negozi di strumenti musicali", "antiquari", "negozi dell'usato"],
  },
  {
    group: "Auto e moto",
    items: ["concessionarie auto", "autosaloni", "officine meccaniche", "carrozzerie", "elettrauto", "gommisti", "autolavaggi", "revisioni auto", "ricambi auto", "concessionarie moto", "officine moto", "autoscuole", "noleggio furgoni", "soccorso stradale"],
  },
  {
    group: "Casa ed edilizia",
    items: ["imprese edili", "ristrutturazioni", "idraulici", "elettricisti", "termoidraulici", "impianti fotovoltaici", "climatizzazione", "falegnamerie", "serramenti", "infissi", "fabbri", "vetrerie", "imbianchini", "pavimenti", "piastrelle", "giardinieri", "impresa di pulizie", "traslochi", "disinfestazioni", "porte blindate", "tende da sole", "cucine su misura", "materiali edili"],
  },
  {
    group: "Professionisti",
    items: ["studi commercialisti", "consulenti del lavoro", "avvocati", "notai", "studi di architettura", "studi di ingegneria", "geometri", "agenzie immobiliari", "amministratori di condominio", "agenzie assicurative", "consulenti finanziari", "agenzie di pratiche auto", "caf", "patronati", "traduttori", "investigatori privati"],
  },
  {
    group: "Servizi alle imprese",
    items: ["agenzie di marketing", "agenzie di comunicazione", "tipografie", "copisterie", "fotografi", "videomaker", "studi grafici", "agenzie per il lavoro", "formazione aziendale", "sicurezza sul lavoro", "corrieri", "trasporti", "logistica", "vigilanza", "noleggio attrezzature", "organizzazione eventi", "wedding planner", "allestimenti"],
  },
  {
    group: "Produzione e agricoltura",
    items: ["aziende agricole", "cantine", "frantoi", "caseifici", "birrifici artigianali", "pastifici", "aziende alimentari", "industrie meccaniche", "carpenterie metalliche", "lavorazione legno", "tessile", "ceramiche", "laboratori artigiani", "aziende manifatturiere"],
  },
  {
    group: "Istruzione e tempo libero",
    items: ["scuole private", "asili nido", "scuole di lingue", "doposcuola", "scuole di musica", "corsi di formazione", "associazioni sportive", "circoli", "teatri", "cinema", "sale giochi", "escape room", "bowling", "maneggi", "golf club"],
  },
  {
    group: "Altro",
    items: ["onoranze funebri", "studi fotografici", "centri revisione", "parcheggi", "self storage", "coworking", "lavanderie self service", "centri commerciali", "ottici optometristi"],
  },
];

export const CATEGORIES = CATEGORY_GROUPS.flatMap((g) => g.items.map((label) => ({ label, group: g.group })));
