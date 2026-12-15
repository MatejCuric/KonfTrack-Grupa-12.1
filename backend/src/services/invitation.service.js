const crypto = require("crypto");

const invitationModel = require("../models/invitation.model");
const conferenceModel = require("../models/conference.model");
const userModel = require("../models/user.model");
const emailService = require("./email.service");

// Poziv vrijedi 7 dana
const TRAJANJE_POZIVA = 7 * 24 * 60 * 60 * 1000;

// Generiranje sigurnosnog tokena
function generirajToken() {
  return crypto.randomBytes(32).toString("hex");
}

// Generiranje SHA-256 hasha tokena
function hashirajToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Slanje poziva recenzentu
async function posaljiPoziv(podatci) {
  const email = podatci.email.trim().toLowerCase();
  const ime = podatci.ime?.trim() || null;

  // Priprema poveznica za prihvaćanje i odbijanje
  const baseUrl = process.env.APP_BASE_URL;

  if (!baseUrl) {
    throw new Error("Nedostaje APP_BASE_URL u .env datoteci.");
  }

  // Provjera postoji li konferencija
  const konferencija = await conferenceModel.dohvatiKonferencijuPoId(
    podatci.conferenceId,
  );

  if (!konferencija) {
    throw new Error("Konferencija ne postoji.");
  }

  // Provjera postoji li korisnik s unesenom e-mail adresom
  const postojeciKorisnik = await userModel.findUserByEmail(email);

  // Provjera: predsjednik ne može pozvati vlastitu e-mail adresu
  const posiljatelj = await userModel.findUserById(podatci.poslaoId);

  if (posiljatelj?.email && posiljatelj.email.trim().toLowerCase() === email) {
    throw new Error("Ne možete sami sebe pozvati kao recenzenta.");
  }

  // Provjera: ako e-mail pripada postojećem korisniku, provjerava se je li to isti korisnik koji šalje poziv
  if (
    postojeciKorisnik &&
    Number(postojeciKorisnik.user_id) === Number(podatci.poslaoId)
  ) {
    throw new Error("Ne možete sami sebe pozvati kao recenzenta.");
  }

  if (postojeciKorisnik) {
    const postojecaUloga = await userModel.getConferenceRole(
      postojeciKorisnik.user_id,
      podatci.conferenceId,
    );

    if (postojecaUloga?.role === "recenzent") {
      throw new Error("Ovaj korisnik već je recenzent konferencije.");
    }
  }

  // Sprječavanje slanja više aktivnih poziva na istu adresu
  const postojeciPozivi = await invitationModel.dohvatiPoziveKonferencije(
    podatci.conferenceId,
  );

  const aktivanPoziv = postojeciPozivi.find(
    (poziv) =>
      poziv.email.toLowerCase() === email &&
      poziv.status === "poslana" &&
      new Date(poziv.expires_at) > new Date(),
  );

  if (aktivanPoziv) {
    throw new Error("Poziv ovoj e-mail adresi već je poslan.");
  }

  // Generiranje originalnog tokena i njegovog hasha
  const token = generirajToken();
  const tokenHash = hashirajToken(token);

  // Određivanje vremena isteka
  const expiresAt = new Date(Date.now() + TRAJANJE_POZIVA);

  // Spremanje poziva u bazu
  await invitationModel.kreirajPoziv({
    conferenceId: podatci.conferenceId,
    poslaoId: podatci.poslaoId,
    email,
    ime,
    tokenHash,
    expiresAt,
  });

  const prihvatiUrl = `${baseUrl}/pozivi/odgovor/${token}`;

  const odbijUrl = `${baseUrl}/pozivi/odgovor/${token}`;

  // Slanje e-maila
  await emailService.sendReviewerInvitationEmail({
    email,
    ime,
    nazivKonferencije: konferencija.naziv,
    prihvatiUrl,
    odbijUrl,
    expiresAt,
  });
}

// Dohvaćanje podataka poziva prema tokenu
async function dohvatiPoziv(token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
    return null;
  }

  const tokenHash = hashirajToken(token);

  const poziv = await invitationModel.dohvatiPozivPoTokenHashu(tokenHash);

  if (
    !poziv ||
    poziv.status !== "poslana" ||
    new Date(poziv.expires_at) <= new Date()
  ) {
    return null;
  }

  return poziv;
}

// Obrada odgovora na poziv
async function odgovoriNaPoziv(token, userId, prihvacen) {
  const poziv = await dohvatiPoziv(token);

  if (!poziv) {
    throw new Error("Poziv je istekao ili je već obrađen.");
  }

  const status = prihvacen ? "prihvaćena" : "odbijena";

  await invitationModel.odgovoriNaPoziv(poziv.invitation_id, userId, status);

  return status;
}

// Dohvaćanje poziva konferencije
async function dohvatiPoziveKonferencije(conferenceId) {
  return await invitationModel.dohvatiPoziveKonferencije(conferenceId);
}

module.exports = {
  posaljiPoziv,
  dohvatiPoziv,
  odgovoriNaPoziv,
  dohvatiPoziveKonferencije,
};
