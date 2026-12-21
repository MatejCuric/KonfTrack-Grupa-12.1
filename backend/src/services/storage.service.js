const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_BUCKET } = process.env;

// Odmah javi grešku ako nešto fali u .env ili na Renderu
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !SUPABASE_BUCKET) {
  throw new Error('Nedostaju Supabase varijable okruženja');
}

// Tajni ključ smije biti samo na backendu
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const bucket = () => supabase.storage.from(SUPABASE_BUCKET);

// Sprema PDF i vraća putanju koja ide u paper_version.datoteka
async function uploadPdf(buffer) {
  // Interni naziv bez imena autora, zbog anonimnosti
  const path = `papers/${crypto.randomUUID()}.pdf`;

  const { error } = await bucket().upload(path, buffer, {
    contentType: 'application/pdf',
    upsert: false,
  });
  if (error) throw new Error(`Upload nije uspio: ${error.message}`);

  return path;
}

// Briše datoteku, npr. kad upis u bazu ne uspije
async function deletePdf(path) {
  const { error } = await bucket().remove([path]);
  if (error) throw new Error(`Brisanje nije uspjelo: ${error.message}`);
}

// Kratkotrajni link za preuzimanje. Prije poziva provjeri ovlasti!
async function getSignedUrl(path, nazivpreuzimanja= "rad.pdf", expiresIn = 60) {
  const { data, error } = await bucket().createSignedUrl(path, expiresIn, {
    download: nazivpreuzimanja, // neutralan naziv pri preuzimanju
  });
  if (error) throw new Error(`Link nije kreiran: ${error.message}`);

  return data.signedUrl;
}

module.exports = { uploadPdf, deletePdf, getSignedUrl };