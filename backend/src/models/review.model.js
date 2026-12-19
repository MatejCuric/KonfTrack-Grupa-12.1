const db = require("../db");

const OSNOVNI_UPIT = `
    SELECT
        ra.assignment_id    AS "assignmentId",
        ra.rok              AS "rok",
        p.paper_id          AS "paperId",
        p.naslov            AS "naslov",
        p.sazetak           AS "sazetak",
        p.stanje            AS "stanjeRada",
        t.naziv             AS "tema",
        c.vremzona          AS "vremZona",
        v.version_id        AS "versionId",
        r.review_id         AS "reviewId"
    FROM review_assignment ra
    JOIN paper p        ON p.paper_id = ra.paper_id
    JOIN topic t        ON t.topic_id=p.topic_id
    JOIN conference c   ON c.conference_id=t.conference_id
    LEFT JOIN LATERAL (
        SELECT pv.version_id
        FROM paper_version pv
        WHERE pv.paper_id = p.paper_id
            AND pv.tip IN ('prva', 'revidirana')
        ORDER BY pv.rednibrojrunde DESC
        LIMIT 1
    ) v ON TRUE
    LEFT JOIN review r
        ON r.assignment_id = ra.assignment_id
        AND r.version_id = v.version_id
`;

//dohvat svih dodjela recenzenta
// WHERE ra.reviewer_id = $1 - recenzent vidi samo radove koji su mu dodijeljeni

async function dohvatiDodjeleRecenzenta(reviewerId){
    const rez = await db.query(
        `${OSNOVNI_UPIT}
        WHERE ra.reviewer_id = $1   
        ORDER VY ra.rok ASC`
        [reviewerId],
    );
    return rez.rows;
}

//dohvat jedne dodjele recenzenta
// ra.reviewer_id = $2 - baza za tuđu dodjelu vraća null

async function dohvatiDodjeluRecenzenta(assignmentId, reviewerId){
    const rez = await db.query(
        `${OSNOVNI_UPIT}
        WHERE ra.assignment_id = $1
            AND ra.reviewer_id = $2`,
        [assignmentId, reviewerId],
    );
    return rez.rows[0] || null;
}

async function spremiRecenziju(assignmentId, versionId, podaci){
    const rez = await db.query(
        `INSERT INTO review
            (assignment_id, version_id, ocjena, strucnost, komentarAutorima, povjerljivKomentar)
        VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (assignment_id, version_id) DO NOTHING
        RETURNING review_id AS "reviewId`,
        [assignmentId,versionId,podaci.ocjena,podaci.strucnost,podaci.komentarAutorima,podaci.povjerljivKomentar]
    );
    return rezultat.rows[0] || null;
}

module.exports ={
    dohvatiDodjeleRecenzenta,
    dohvatiDodjeluRecenzenta,
    spremiRecenziju
};