const crypto = require("crypto");
const bcrypt = require("bcryptjs");

const userModel = require("../models/user.model");
const emailService = require("./email.service");

// Koliko dugo vrijedi poveznica za potvrdu nove e-mail adrese (24 sata)
const EMAIL_TOKEN_EXPIRATION = 1000 * 60 * 60 * 24;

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

// Pokreće postupak promjene e-mail adrese
async function zatraziPromjenuEmaila(userId, noviEmail) {
  // Normalizacija e-mail adrese
  const email = noviEmail?.trim().toLowerCase();

  if (!email) {
    throw new Error("Potrebno je unijeti e-mail adresu.");
  }

  // Provjera formata e-mail adrese
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailRegex.test(email)) {
    throw new Error("Unesite ispravnu e-mail adresu.");
  }

  // Provjera najveće duljine e-mail adrese
  if (email.length > 255) {
    throw new Error("E-mail adresa ne smije imati više od 255 znakova.");
  }

  // Dohvaćanje trenutno prijavljenog korisnika
  const korisnik = await userModel.findUserById(userId);

  if (!korisnik) {
    throw new Error("Korisnik ne postoji.");
  }

  // Ako je korisnik već verificirao istu adresu, nema potrebe za promjenom
  if (
    korisnik.email &&
    korisnik.email.toLowerCase() === email &&
    korisnik.email_verified
  ) {
    throw new Error("Unesena e-mail adresa već je povezana s vašim računom.");
  }

  // Provjera koristi li drugi korisnik već unesenu adresu
  const postojeciKorisnik = await userModel.findUserByEmail(email);

  if (
    postojeciKorisnik &&
    Number(postojeciKorisnik.user_id) !== Number(userId)
  ) {
    throw new Error("Taj e-mail već koristi drugi korisnik.");
  }

  // Generiranje sigurnog nasumičnog dijela tokena
  const nasumicniDio = crypto.randomBytes(32).toString("hex");

  // E-mail je dio tokena kako ga ne bismo morali spremati u novu kolonu baze
  const kodiraniEmail = Buffer.from(email).toString("base64url");

  const token = `${nasumicniDio}.${kodiraniEmail}`;

  // U bazu spremamo samo hash tokena, a ne originalni token
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  // Izračun vremena isteka tokena
  const expiresAt = new Date(Date.now() + EMAIL_TOKEN_EXPIRATION);

  // Koristimo postojeće stupce za verifikaciju e-maila
  // Postojeći e-mail se još uvijek ne mijenja
  await userModel.updateUser(userId, {
    email_verification_token_hash: tokenHash,
    email_verification_expires_at: expiresAt,
  });

  // Sastavljanje poveznice za potvrdu
  const baseUrl = process.env.APP_BASE_URL;
  const verificationUrl = `${baseUrl}/profil/potvrdi-email?token=${encodeURIComponent(token)}`;

  // Slanje poruke na novu e-mail adresu
  await emailService.sendEmailChangeVerificationEmail(email, verificationUrl);
}

// Potvrđuje novu e-mail adresu
async function potvrdiPromjenuEmaila(token) {
  if (!token || typeof token !== "string") {
    throw new Error("Poveznica za potvrdu nije ispravna.");
  }

  // Hashiranje tokena dobivenog iz poveznice
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  // Pronalazak korisnika prema spremljenom hashu tokena
  const korisnik =
    await userModel.findUserByEmailVerificationTokenHash(tokenHash);

  if (!korisnik) {
    throw new Error(
      "Poveznica za potvrdu nije ispravna ili je već iskorištena.",
    );
  }

  // Provjera isteka tokena
  if (
    !korisnik.email_verification_expires_at ||
    new Date(korisnik.email_verification_expires_at).getTime() < Date.now()
  ) {
    throw new Error("Poveznica za potvrdu je istekla.");
  }

  // Izdvajanje novog e-maila iz tokena
  const dijeloviTokena = token.split(".");

  if (dijeloviTokena.length !== 2) {
    throw new Error("Poveznica za potvrdu nije ispravna.");
  }

  let noviEmail;

  try {
    noviEmail = Buffer.from(dijeloviTokena[1], "base64url")
      .toString("utf8")
      .trim()
      .toLowerCase();
  } catch (error) {
    throw new Error("Poveznica za potvrdu nije ispravna.");
  }

  // Dodatna provjera formata izdvojene adrese
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailRegex.test(noviEmail)) {
    throw new Error("Poveznica za potvrdu nije ispravna.");
  }

  // Provjera koristi li drugi korisnik već tu adresu
  const postojeciKorisnik = await userModel.findUserByEmail(noviEmail);

  if (
    postojeciKorisnik &&
    Number(postojeciKorisnik.user_id) !== Number(korisnik.user_id)
  ) {
    throw new Error("Taj e-mail već koristi drugi korisnik.");
  }

  try {
    // Tek nakon uspješne provjere nova adresa postaje službena
    await userModel.updateUser(korisnik.user_id, {
      email: noviEmail,
      email_verified: true,

      // Token se uklanja jer se može iskoristiti samo jednom
      email_verification_token_hash: null,
      email_verification_expires_at: null,
    });
  } catch (error) {
    // Dodatna zaštita od istovremenog zauzimanja iste adrese
    if (error.code === "23505") {
      throw new Error("Taj e-mail već koristi drugi korisnik.");
    }

    throw error;
  }
}

// Mijenja postojeću lozinku ili postavlja prvu lozinku ORCID korisniku
async function promijeniLozinku(userId, podatci) {
  const trenutnaLozinka = podatci.trenutnaLozinka;
  const novaLozinka = podatci.novaLozinka;
  const potvrdaLozinke = podatci.potvrdaLozinke;

  // Provjera jesu li unesene nove lozinke
  if (!novaLozinka || !potvrdaLozinke) {
    throw new Error("Potrebno je unijeti i potvrditi novu lozinku.");
  }

  // Provjera minimalne duljine nove lozinke
  if (novaLozinka.length < 8) {
    throw new Error("Lozinka mora sadržavati najmanje 8 znakova.");
  }

  // Provjera podudaraju li se nove lozinke
  if (novaLozinka !== potvrdaLozinke) {
    throw new Error("Nove lozinke se ne podudaraju.");
  }

  // Dohvaćanje hashirane postojeće lozinke
  const passwordHash = await userModel.findPasswordHashById(userId);

  // Ako korisnik već ima lozinku, mora potvrditi trenutnu
  if (passwordHash) {
    if (!trenutnaLozinka) {
      throw new Error("Potrebno je unijeti trenutnu lozinku.");
    }

    const ispravnaLozinka = await bcrypt.compare(trenutnaLozinka, passwordHash);

    if (!ispravnaLozinka) {
      throw new Error("Trenutna lozinka nije ispravna.");
    }
  }

  // Hashiranje nove lozinke prije spremanja u bazu
  const noviPasswordHash = await bcrypt.hash(novaLozinka, 12);

  await userModel.updateUser(userId, {
    password_hash: noviPasswordHash,
  });
}

// Izvoz funkcija servisa
module.exports = {
  dohvatiProfil,
  azurirajProfil,
  zatraziPromjenuEmaila,
  potvrdiPromjenuEmaila,
  promijeniLozinku,
};
