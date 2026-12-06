import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const DEFAULT_ORIGINS = ['http://localhost:3000', 'http://localhost:5173'];

function parseAllowedOrigins(rawOrigin) {
  if (!rawOrigin || !rawOrigin.trim()) {
    return DEFAULT_ORIGINS;
  }

  return rawOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const parsedPort = Number.parseInt(process.env.PORT || '5000', 10);
const parsedCookieMaxAge = Number.parseInt(
  process.env.COOKIE_MAX_AGE_MS || String(7 * 24 * 60 * 60 * 1000),
  10,
);

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

// Ephemeral dev fallback prevents hardcoded literal secrets if JWT_SECRET is not yet set in local preview.
const runtimeDevSecret = crypto.randomBytes(32).toString('hex');
const configuredJwtSecret = process.env.JWT_SECRET ? process.env.JWT_SECRET.trim() : '';
const allowedOrigins = parseAllowedOrigins(process.env.CLIENT_URL);

export const env = {
  nodeEnv,
  isProduction,
  port: Number.isNaN(parsedPort) ? 5000 : parsedPort,
  mongoUri: process.env.MONGO_URI ? process.env.MONGO_URI.trim() : '',
  allowedOrigins,
  clientUrl: allowedOrigins[0] || 'http://localhost:3000',
  jwtSecret: configuredJwtSecret || (isProduction ? '' : runtimeDevSecret),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
  cookieName: process.env.COOKIE_NAME?.trim() || 'pulse_token',
  cookieMaxAgeMs: Number.isNaN(parsedCookieMaxAge)
    ? 7 * 24 * 60 * 60 * 1000
    : parsedCookieMaxAge,
  cookieSecure: process.env.COOKIE_SECURE?.trim() || 'auto',
  cookieSameSite: process.env.COOKIE_SAME_SITE?.trim() || 'auto',
};

const WEAK_SECRET_VALUES = new Set([
  'secret',
  'changeme',
  'change_me',
  'my_jwt_secret',
  'jwt_secret',
  'password',
  'default_secret',
  'test_secret',
  'supersecret',
]);

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateEnv(config = {
  isProduction: env.isProduction,
  mongoUri: env.mongoUri,
  jwtSecret: configuredJwtSecret,
  rawClientUrl: process.env.CLIENT_URL || '',
  allowedOrigins: env.allowedOrigins,
}) {
  const targetMongoUri = String(config.mongoUri || '').trim();
  if (!targetMongoUri) {
    throw new Error(
      'Missing required environment variable MONGO_URI. Configure it in backend/.env before starting the server.',
    );
  }
  if (!/^mongodb(\+srv)?:\/\//i.test(targetMongoUri)) {
    throw new Error('MONGO_URI must start with mongodb:// or mongodb+srv://.');
  }

  if (config.isProduction) {
    const secret = String(config.jwtSecret || '').trim();
    if (!secret) {
      throw new Error(
        'Missing required environment variable JWT_SECRET in production mode.',
      );
    }
    if (secret.length < 32 || WEAK_SECRET_VALUES.has(secret.toLowerCase())) {
      throw new Error(
        'JWT_SECRET must be at least 32 characters and must not use a weak placeholder value in production.',
      );
    }

    const rawOrigins = String(config.rawClientUrl || '').trim();
    if (!rawOrigins) {
      throw new Error(
        'Missing required environment variable CLIENT_URL in production mode.',
      );
    }

    const originsList = Array.isArray(config.allowedOrigins)
      ? config.allowedOrigins
      : parseAllowedOrigins(rawOrigins);

    if (
      originsList.length === 0 ||
      originsList.some((origin) => origin.includes('*') || !isValidHttpUrl(origin))
    ) {
      throw new Error(
        'CLIENT_URL must contain valid http:// or https:// origins without wildcards (*) in production.',
      );
    }
  }
}
