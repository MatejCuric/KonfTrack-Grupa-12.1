const conferenceModel = require("../models/conference.model");

function dohvatiDanasnjiDatum() {
  const danas = new Date();

  const godina = danas.getFullYear();
  const mjesec = String(danas.getMonth() + 1).padStart(2, "0");
  const dan = String(danas.getDate()).padStart(2, "0");

  return `${godina}-${mjesec}-${dan}`;
}

// Dodaje informaciju o tome je li prijava radova otvorena
function pripremiKonferenciju(konferencija) {
  const danas = new Date(dohvatiDanasnjiDatum());

  const prijavaOtvorena =
    konferencija.rokPredaja >= danas && konferencija.pocetak >= danas;

  return {
    ...konferencija,
    // Dodaje se atribut id radi kompatibilnosti s postojećim dijelovima sustava koji očekuju taj naziv
    id: konferencija.conference_id,
    prijavaOtvorena,
  };
}

// Dohvaća sve konferencije
async function dohvatiSveKonferencije() {
  const konferencije = await conferenceModel.dohvatiSveKonferencije();

  return Promise.all(
    konferencije.map(async (konferencija) => {
      const teme = await conferenceModel.dohvatiTemeKonferencije(
        konferencija.conference_id,
      );

      return {
        ...pripremiKonferenciju(konferencija),
        teme,
      };
    }),
  );
}

// Dohvaća konferenciju prema ID-u
async function dohvatiKonferencijuPoId(id) {
  const konferencija = await conferenceModel.dohvatiKonferencijuPoId(id);

  if (!konferencija) {
    return null;
  }

  const teme = await conferenceModel.dohvatiTemeKonferencije(id);

  return {
    ...pripremiKonferenciju(konferencija),
    teme,
  };
}

// Dohvaća konferencije kod kojih je prijava radova otvorena
async function dohvatiOtvoreneKonferencije() {
  const konferencije = await dohvatiSveKonferencije();

  return konferencije.filter((konferencija) => konferencija.prijavaOtvorena);
}

// Dohvaća konferencije kojima upravlja određeni predsjednik
async function dohvatiKonferencijePredsjednika(predsjednikId) {
  const konferencije =
    await conferenceModel.dohvatiKonferencijePredsjednika(predsjednikId);

  // Priprema podatke svake dohvaćene konferencije za prikaz
  return konferencije.map((konferencija) => {
    return {
      ...pripremiKonferenciju(konferencija),

      status: konferencija.odobrena ? "Odobrena" : "Čeka odobrenje",
    };
  });
}

function pripremiZahtjev(body = {}) {
  const teme = [];

  for (const unos of [body.teme].flat()) {
    const tema = unos?.trim();


    if (tema && !teme.some((t) => t.toLowerCase() === tema.toLowerCase())) {
      teme.push(tema);
    }
  }

  return {
    naziv: body.naziv?.trim(),
    opis:body.opis?.trim(),
    mjesto: body.mjesto?.trim(),
    pocetak: body.pocetak,
    zavrsetak: body.zavrsetak,
    vremZona: body.vremZona,
    rokPredaja: body.rokPredaja,
    rokRecenzija: body.rokRecenzija,
    rokObavijest: body.rokObavijest,
    rokKonacna: body.rokKonacna,
    teme,
  };
}

async function posaljiZahtjev(body, podositeljId) {
  const vrijednosti = pripremiZahtjev(body);
  const greske = {}

  const obveznaPolja = [
    "naziv", "mjesto", "pocetak", "zavrsetak",
    "vremZona", "rokPredaja", "rokRecenzija",
    "rokObavijest", "rokKonacna",
  ];

  if (obveznaPolja.some((polje) => !vrijednosti[polje])) {
    greske.obvezna = "Ispunite sva obvezna polja.";
  }

  if (vrijednosti.zavrsetak < vrijednosti.pocetak) {
    greske.zavrsetak = "Završetak ne smije biti prije početka.";
  }

  if (vrijednosti.teme.length === 0) {
    greske.teme = "Unesite barem jednu temu."
  }

  return {vrijednosti, greske};
}

module.exports = {
  dohvatiSveKonferencije,
  dohvatiKonferencijuPoId,
  dohvatiOtvoreneKonferencije,
  dohvatiKonferencijePredsjednika,
  posaljiZahtjev,
};
