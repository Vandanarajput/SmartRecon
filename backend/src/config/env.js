/**
 * Central environment configuration.
 *
 * Every environment variable the backend reads is declared here and nowhere else.
 * Reading process.env directly from anywhere else is deliberately avoided: a missing
 * or malformed variable should fail loudly at startup, not silently at runtime.
 */

const DEFAULTS = {
  NODE_ENV: 'development',
  PORT: '4000',
};

/** Variables that must be present in every environment. */
const REQUIRED = ['DATABASE_URL'];

function loadConfig() {
  const missing = REQUIRED.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}. ` +
        'Copy .env.example to .env and fill them in.'
    );
  }

  const nodeEnv = process.env.NODE_ENV ?? DEFAULTS.NODE_ENV;
  const rawPort = process.env.PORT ?? DEFAULTS.PORT;
  const port = Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be an integer between 1 and 65535, received "${rawPort}".`);
  }

  const databaseUrl = process.env.DATABASE_URL;

  return Object.freeze({
    nodeEnv,
    port,
    databaseUrl,
    isProduction: nodeEnv === 'production',
  });
}

export const config = loadConfig();
