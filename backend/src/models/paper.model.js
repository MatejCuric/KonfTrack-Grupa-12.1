const db = require("../db");


// Sprema osnovne podatke rada u bazu pomoću transakcije kako bi se osiguralo da su svi povezani podaci dosljedni
async function spremiRad(podatci, userId) {
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    // 1. Spremanje osnovnih podataka rada
    const rezultat = await client.query(
      `INSERT INTO paper
        (topic_id, naslov, sazetak, kljucneRijeci, stanje, datumPredaje)
       VALUES ($1, $2, $3, $4, $5::varchar, 
       CASE WHEN $5::varchar = 'predan' THEN NOW() ELSE NULL END)
       RETURNING *`,
      [
        podatci.tema,
        podatci.naslov.trim(),
        podatci.sazetak.trim(),
        podatci.kljucneRijeci?.trim() || null,
        podatci.stanje || "predan",
      ]
    );

    const rad = rezultat.rows[0];

    // 2. Povezivanje rada s prijavljenim korisnikom
    await client.query(
      `INSERT INTO paper_author
        (paper_id, user_id, redniBroj, kontaktOsoba, izlagac)
       VALUES ($1, $2, $3, $4, $5)`,
      [rad.paper_id, userId, 1, true, true]
    );

    // 3. Stvaranje zapisa prve verzije
    await client.query(
      `INSERT INTO paper_version
        (paper_id, tip, redniBrojRunde, datoteka, internNaziv)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        rad.paper_id,
        "prva",
        1,
        podatci.putanjaPdf || null, // putanja do PDF datoteke u Supabase Storage
        `rad-${rad.paper_id}-prva.pdf`,
      ]
    );

    await client.query("COMMIT");

    return rad;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}


async function dohvatiRadoveKorisnika(userId) {
  const rezultat = await db.query(
    `SELECT
       p.paper_id,
       p.naslov,
       p.stanje,
       t.naziv AS kategorija,
       EXISTS (
         SELECT 1 FROM paper_version pv
         WHERE pv.paper_id = p.paper_id AND pv.datoteka IS NOT NULL
       ) AS "imaPdf" 
     FROM paper p
     JOIN paper_author pa ON pa.paper_id = p.paper_id
     JOIN topic t ON t.topic_id = p.topic_id
     WHERE pa.user_id = $1
     ORDER BY p.paper_id DESC`,
    [userId]
  );

  return rezultat.rows;
}

async function dohvatiPdfAkoSmije(paperId, userId) {
  const { rows } = await db.query(`
    SELECT pv.datoteka, pv.internNaziv AS "internNaziv"
    FROM paper_version pv
    JOIN paper p      ON p.paper_id = pv.paper_id
    JOIN topic t      ON t.topic_id = p.topic_id
    JOIN conference c ON c.conference_id = t.conference_id
    WHERE pv.paper_id = $1
      AND pv.datoteka IS NOT NULL
      AND (
        EXISTS (SELECT 1 FROM paper_author pa
                WHERE pa.paper_id = p.paper_id AND pa.user_id = $2)
        OR EXISTS (SELECT 1 FROM review_assignment ra
                   WHERE ra.paper_id = p.paper_id AND ra.reviewer_id = $2)
        OR c.predsjednik_id = $2
      )
    ORDER BY pv.datum DESC
    LIMIT 1`, [paperId, userId]);
  return rows[0] || null;
}

async function dohvatiRadZaUredivanje(paperId, userId) {
  const rezultat = await db.query(
    `SELECT p.paper_id, p.topic_id, p.naslov, p.sazetak, p.kljucneRijeci AS "kljucneRijeci",
            p.stanje, t.conference_id, pv.datoteka
     FROM paper p
     JOIN paper_author pa ON pa.paper_id = p.paper_id
     JOIN topic t ON t.topic_id = p.topic_id
     LEFT JOIN paper_version pv ON pv.paper_id = p.paper_id AND pv.tip = 'prva'
     WHERE p.paper_id = $1 AND pa.user_id = $2`,
    [paperId, userId]
  );
  return rezultat.rows[0] || null;
}

// Ažurira postojeći nacrt (i po potrebi ga predaje) u jednoj transakciji
async function azurirajNacrt(paperId, podatci) {
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    // WHERE stanje = 'nacrt' sprječava izmjenu već predanog rada
    const rezultat = await client.query(
      `UPDATE paper
       SET topic_id = $2,
           naslov = $3,
           sazetak = $4,
           kljucneRijeci = $5,
           stanje = $6::varchar,
           datumPredaje = CASE WHEN $6::varchar = 'predan' THEN NOW() ELSE NULL END
       WHERE paper_id = $1 AND stanje = 'nacrt'
       RETURNING *`,
      [
        paperId,
        podatci.tema,
        podatci.naslov.trim(),
        podatci.sazetak.trim(),
        podatci.kljucneRijeci?.trim() || null,
        podatci.stanje,
      ]
    );

    if (rezultat.rowCount === 0) {
      throw new Error("Nacrt ne postoji ili je već predan.");
    }

    // Novi PDF zamjenjuje stari u prvoj verziji
    if (podatci.putanjaPdf) {
      await client.query(
        `UPDATE paper_version SET datoteka = $2
         WHERE paper_id = $1 AND tip = 'prva'`,
        [paperId, podatci.putanjaPdf]
      );
    }

    await client.query("COMMIT");
    return rezultat.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  spremiRad,
  dohvatiRadoveKorisnika,
  dohvatiPdfAkoSmije,
  dohvatiRadZaUredivanje,
  azurirajNacrt
};
