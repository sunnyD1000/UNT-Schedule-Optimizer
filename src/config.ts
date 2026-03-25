const parseOrigins = (raw: string | undefined): string[] => {
  if (!raw) {
    return ["http://localhost:3000", "http://127.0.0.1:3000"];
  }

  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
};

export const config = {
  casBaseUrl: process.env.CAS_BASE_URL ?? "https://login.unt.edu/cas",
  casServiceUrl: process.env.CAS_SERVICE_URL ?? "http://localhost:3000/auth/callback",
  corsAllowedOrigins: parseOrigins(process.env.CORS_ALLOWED_ORIGINS),
  dbPath: process.env.DB_PATH ?? "data/untangle.db",
  isProduction: process.env.NODE_ENV === "production",
  jwtSecret: process.env.JWT_SECRET ?? "untangle_dev_secret",
  port: Number(process.env.PORT ?? 3001)
};
