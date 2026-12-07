import "dotenv/config";
import bcrypt from "bcrypt";
import { pool } from "../src/db/pool";

async function resetPassword() {
  const email = process.env.SEED_OWNER_EMAIL;
  const password = process.env.SEED_OWNER_PASSWORD;
  if (!email || !password) {
    throw new Error("Set SEED_OWNER_EMAIL and SEED_OWNER_PASSWORD in .env");
  }
  if (password.length < 8) {
    throw new Error("Password must be at least 8 characters");
  }

  const hash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    "UPDATE users SET password_hash = $1 WHERE lower(email) = lower($2) RETURNING email",
    [hash, email]
  );
  if (result.rowCount === 0) throw new Error(`No user found with email ${email}`);
  console.log("Password updated for:", result.rows[0].email);
}

resetPassword()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());