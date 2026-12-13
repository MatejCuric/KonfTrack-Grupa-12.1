const userModel = require("../models/user.model");

// Dohvaća profil korisnika
async function dohvatiProfil(userId) {
  return await userModel.findProfileById(userId);
}

// Validira i sprema promjene profila
async function azurirajProfil(userId, podatci) {
  // Provjera tipova podataka prije obrade
  if (
    typeof podatci.ime !== "string" ||
    typeof podatci.prezime !== "string" ||
    typeof podatci.ustanova !== "string" ||
    typeof podatci.kljucneRijeci !== "string"
  ) {
    throw new Error("Poslani podaci profila nisu ispravni.");
  }

  // Uklanjanje nepotrebnih razmaka
  const ime = podatci.ime.trim();
  const prezime = podatci.prezime.trim();
  const ustanova = podatci.ustanova.trim() || null;

  // Ime i prezime su obvezni
  if (!ime || !prezime) {
    throw new Error("Ime i prezime su obvezni.");
  }

  // Provjera najveće duljine imena i prezimena
  if (ime.length > 100 || prezime.length > 100) {
    throw new Error("Ime i prezime ne smiju imati više od 100 znakova.");
  }

  // Provjera duljine ustanove
  if (ustanova && ustanova.length > 255) {
    throw new Error("Naziv ustanove ne smije imati više od 255 znakova.");
  }

  // Pretvaranje unesenih ključnih riječi u polje
  const kljucneRijeci = podatci.kljucneRijeci
    .split(",")
    .map((rijec) => rijec.trim())
    .filter((rijec) => rijec.length > 0);

  // Provjera duljine svake ključne riječi
  if (kljucneRijeci.some((rijec) => rijec.length > 150)) {
    throw new Error("Svaka ključna riječ smije imati najviše 150 znakova.");
  }

  // Uklanjanje duplikata, neovisno o velikim i malim slovima
  const jedinstveneRijeci = [
    ...new Map(
      kljucneRijeci.map((rijec) => [rijec.toLowerCase(), rijec]),
    ).values(),
  ];

  // Slanje validiranih podataka modelu
  return await userModel.updateProfile(userId, {
    ime,
    prezime,
    ustanova,
    kljucneRijeci: jedinstveneRijeci,
  });
}

// Izvoz funkcija servisa
module.exports = {
  dohvatiProfil,
  azurirajProfil,
};
