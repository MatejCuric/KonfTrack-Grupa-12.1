const { BrevoClient } = require("@getbrevo/brevo");

// Šalje e-mail preko Brevo API-ja
async function sendEmail({ to, subject, text, html }) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  const senderName = process.env.BREVO_SENDER_NAME || "KonfTrack";
  const replyTo = process.env.BREVO_REPLY_TO;

  // Provjera postoje li potrebni podaci
  if (!apiKey) {
    throw new Error("Nedostaje BREVO_API_KEY u .env datoteci.");
  }

  if (!senderEmail) {
    throw new Error("Nedostaje BREVO_SENDER_EMAIL u .env datoteci.");
  }

  // Kreira Brevo klijent
  const brevo = new BrevoClient({
    apiKey: apiKey,
  });

  // Priprema podataka e-maila
  const emailData = {
    sender: {
      name: senderName,
      email: senderEmail,
    },

    to: [
      {
        email: to,
      },
    ],

    subject: subject,
    textContent: text,
    htmlContent: html,
  };

  // Ako je postavljena Reply-To adresa, dodaje se
  if (replyTo) {
    emailData.replyTo = {
      email: replyTo,
    };
  }

  // Šalje e-mail preko Brevo API-ja
  const response = await brevo.transactionalEmails.sendTransacEmail(emailData);

  console.log("E-mail uspješno poslan:", response.messageId);

  return response;
}

// Šalje verifikacijski e-mail korisniku
async function sendVerificationEmail(email, verificationUrl) {
  const mailOptions = {
    to: email,

    subject: "Potvrda e-mail adrese - KonfTrack",

    text: `Pozdrav,

za potvrdu svoje e-mail adrese otvorite sljedeću poveznicu:

${verificationUrl}

Poveznica vrijedi 24 sata.

Ako se niste registrirali na KonfTrack, zanemarite ovu poruku.`,

    html: `
      <h2>Dobrodošli na KonfTrack!</h2>

      <p>
        Za potvrdu svoje e-mail adrese kliknite na poveznicu:
      </p>

      <p>
        <a href="${verificationUrl}">
          Potvrdi e-mail adresu
        </a>
      </p>

      <p>Poveznica vrijedi 24 sata.</p>

      <p>
        Ako se niste registrirali na KonfTrack,
        zanemarite ovu poruku.
      </p>
    `,
  };

  return await sendEmail(mailOptions);
}

// Šalje verifikacijski e-mail prilikom promjene e-mail adrese
async function sendEmailChangeVerificationEmail(email, verificationUrl) {
  const mailOptions = {
    to: email,

    subject: "Potvrda nove e-mail adrese - KonfTrack",

    text: `Pozdrav,

zatražili ste promjenu e-mail adrese na svom KonfTrack računu.

Za potvrdu nove e-mail adrese otvorite sljedeću poveznicu:

${verificationUrl}

Poveznica vrijedi 24 sata.

Vaša postojeća e-mail adresa ostaje nepromijenjena dok ne potvrdite novu adresu.

Ako niste zatražili ovu promjenu, zanemarite ovu poruku.`,

    html: `
      <h2>Potvrda nove e-mail adrese</h2>

      <p>
        Zatražili ste promjenu e-mail adrese na svom KonfTrack računu.
      </p>

      <p>
        Za potvrdu nove e-mail adrese kliknite na poveznicu:
      </p>

      <p>
        <a href="${verificationUrl}">
          Potvrdi novu e-mail adresu
        </a>
      </p>

      <p>Poveznica vrijedi 24 sata.</p>

      <p>
        Vaša postojeća e-mail adresa ostaje nepromijenjena
        dok ne potvrdite novu adresu.
      </p>

      <p>
        Ako niste zatražili ovu promjenu, zanemarite ovu poruku.
      </p>
    `,
  };

  return await sendEmail(mailOptions);
}

// Šalje pozivnicu za sudjelovanje u recenziji konferencije
async function sendReviewerInvitationEmail({
  email,
  ime,
  nazivKonferencije,
  prihvatiUrl,
  odbijUrl,
  expiresAt,
}) {
  const mailOptions = {
    to: email,

    subject: `Poziv za recenzenta - ${nazivKonferencije}`,

    text: `Pozdrav${ime ? ` ${ime}` : ""},

pozvani ste sudjelovati kao recenzent na konferenciji:

${nazivKonferencije}

Ako želite prihvatiti poziv, otvorite sljedeću poveznicu:
${prihvatiUrl}

Ako želite odbiti poziv, otvorite sljedeću poveznicu:
${odbijUrl}

Poziv vrijedi do ${expiresAt.toLocaleString("hr-HR")}.

KonfTrack`,

    html: `
      <h2>Poziv za recenzenta</h2>

      <p>
        Pozdrav${ime ? ` ${ime}` : ""},
      </p>

      <p>
        Pozvani ste sudjelovati kao recenzent na konferenciji:
      </p>

      <h3>${nazivKonferencije}</h3>

      <p>
        Ako želite prihvatiti poziv, kliknite na poveznicu:
      </p>

      <p>
        <a href="${prihvatiUrl}">
          Odgovori na poziv
        </a>
      </p>

      <p>
        Ako želite odbiti poziv, otvorite istu poveznicu
        i odaberite opciju odbijanja.
      </p>

      <p>
        Poziv vrijedi do
        <strong>${expiresAt.toLocaleString("hr-HR")}</strong>.
      </p>

      <p>KonfTrack</p>
    `,
  };

  return await sendEmail(mailOptions);
}

module.exports = {
  sendVerificationEmail,
  sendEmailChangeVerificationEmail,
  sendReviewerInvitationEmail,
  sendEmail,
};
