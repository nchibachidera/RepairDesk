/**
 * Seed entry point.
 * Add the owner-account and sample-data inserts after confirming the schema
 * in db/migrations/001_init.sql. Keep passwords hashed with bcrypt.
 */
import "dotenv/config";

async function main() {
  throw new Error(
    "Seed data is not configured yet. Add inserts that match your database migration."
  );
}

main().catch((error) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
