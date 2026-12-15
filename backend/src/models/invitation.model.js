const db = require("../db");

// Kreiranje novog poziva
async function kreirajPoziv(podatci) {
  const rezultat = await db.query(
    `
      INSERT INTO invitation (
        conference_id,
        poslao_id,
        email,
        ime,
        uloga,
        status,
        token_hash,
        expires_at
      )
      VALUES ($1, $2, $3, $4, $5, 'poslana', $6, $7)
      RETURNING invitation_id
    `,
    [
      podatci.conferenceId,
      podatci.poslaoId,
      podatci.email,
      podatci.ime,
      "recenzent",
      podatci.tokenHash,
      podatci.expiresAt,
    ],
  );

  return rezultat.rows[0];
}

// Dohvacanje poziva prema hashiranom tokenu
async function dohvatiPozivPoTokenHashu(tokenHash) {
  const rezultat = await db.query(
    `
      SELECT
        i.invitation_id,
        i.conference_id,
        i.email,
        i.ime,
        i.uloga,
        i.status,
        i.expires_at,
        c.naziv AS naziv_konferencije
      FROM invitation i
      JOIN conference c
        ON c.conference_id = i.conference_id
      WHERE i.token_hash = $1
    `,
    [tokenHash],
  );

  return rezultat.rows[0] || null;
}

// Dohvacanje svih poziva za odredjenu konferenciju
async function dohvatiPoziveKonferencije(conferenceId) {
  const rezultat = await db.query(
    `
      SELECT
        invitation_id,
        email,
        ime,
        uloga,
        status,
        created_at,
        expires_at,
        responded_at
      FROM invitation
      WHERE conference_id = $1
        AND uloga = 'recenzent'
      ORDER BY created_at DESC
    `,
    [conferenceId],
  );

  return rezultat.rows;
}

// Prihvacanje ili odbijanje poziva
async function odgovoriNaPoziv(invitationId, userId, status) {
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    // Zakljucavanje poziva sprjecava istodobnu obradu istog poziva iz vise zahtjeva
    const poziv = await client.query(
      `
        SELECT *
        FROM invitation
        WHERE invitation_id = $1
        FOR UPDATE
      `,
      [invitationId],
    );

    const invitation = poziv.rows[0];

    // Provjera postoji li poziv i je li jos aktivan
    if (
      !invitation ||
      invitation.status !== "poslana" ||
      new Date(invitation.expires_at) <= new Date()
    ) {
      throw new Error("Poziv više nije valjan.");
    }

    // Provjera pripada li poziv e-mail adresi prijavljenog korisnika
    const korisnik = await client.query(
      `
        SELECT email
        FROM users
        WHERE user_id = $1
      `,
      [userId],
    );

    if (
      !korisnik.rows[0] ||
      korisnik.rows[0].email?.toLowerCase() !== invitation.email.toLowerCase()
    ) {
      throw new Error(
        "Poziv možete obraditi samo putem korisničkog računa na koji je poslan.",
      );
    }

    // Ako je poziv prihvacen, korisniku se dodjeljuje uloga recenzenta
    if (status === "prihvaćena") {
      await client.query(
        `
          INSERT INTO user_conf (
            conference_id,
            user_id,
            uloga
          )
          VALUES ($1, $2, 'recenzent')
          ON CONFLICT (conference_id, user_id)
          DO UPDATE SET uloga = 'recenzent'
        `,
        [invitation.conference_id, userId],
      );
    }

    // Azuriranje statusa poziva
    await client.query(
      `
        UPDATE invitation
        SET
          status = $1,
          responded_at = CURRENT_TIMESTAMP
        WHERE invitation_id = $2
      `,
      [status, invitationId],
    );

    await client.query("COMMIT");

    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  kreirajPoziv,
  dohvatiPozivPoTokenHashu,
  dohvatiPoziveKonferencije,
  odgovoriNaPoziv,
};
