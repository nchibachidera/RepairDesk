import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

const isProduction = process.env.NODE_ENV === "production";

const jwtSecret = required("JWT_SECRET");
if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters long");
}

// The database settings are read by db/pool.ts; check here that none are missing
required("DB_USER");
required("DB_HOST");
required("DB_NAME");
required("DB_PASSWORD");

if (isProduction && !process.env.CORS_ORIGIN) {
  throw new Error("CORS_ORIGIN must be set in production");
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  jwtSecret,
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:3000",
  isProduction,
};