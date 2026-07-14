// Creates (or updates the password of) an admin user.
// Usage: ADMIN_EMAIL=you@resort.com ADMIN_PASSWORD=yourpassword npm run seed:admin
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../db');

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD environment variables first.');
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 10);

  await pool.query(
    `INSERT INTO admin_users (email, password_hash)
     VALUES ($1, $2)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [email.toLowerCase().trim(), hash]
  );

  console.log(`Admin user ready: ${email}`);
  await pool.end();
}

main().catch((err) => {
  console.error('Seeding admin failed:', err);
  process.exit(1);
});
