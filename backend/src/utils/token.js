import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signAuthToken(user) {
  if (!env.jwtSecret) {
    throw new Error('JWT signing key is not configured.');
  }

  return jwt.sign(
    {
      userId: user._id.toString(),
      role: user.role,
    },
    env.jwtSecret,
    {
      expiresIn: env.jwtExpiresIn,
    },
  );
}

export function verifyAuthToken(token) {
  if (!env.jwtSecret) {
    throw new Error('JWT verification key is not configured.');
  }

  return jwt.verify(token, env.jwtSecret);
}

export function resolveIsSecureRequest(req) {
  if (env.cookieSecure === 'true') return true;
  if (env.cookieSecure === 'false') return false;

  const forwardedProto = req.headers['x-forwarded-proto'];
  const isForwardedHttps =
    typeof forwardedProto === 'string' &&
    forwardedProto.split(',')[0].trim() === 'https';

  return Boolean(req.secure || isForwardedHttps || env.isProduction);
}

export function buildCookieOptions(req, includeMaxAge = true) {
  const isSecure = resolveIsSecureRequest(req);
  const sameSite =
    env.cookieSameSite === 'auto'
      ? isSecure
        ? 'none'
        : 'lax'
      : env.cookieSameSite;

  const options = {
    httpOnly: true,
    secure: isSecure,
    sameSite,
    path: '/',
  };

  if (isSecure) {
    options.partitioned = true;
  }

  if (includeMaxAge) {
    options.maxAge = env.cookieMaxAgeMs;
  }

  return options;
}

export function setAuthCookie(res, req, token) {
  res.cookie(env.cookieName, token, buildCookieOptions(req, true));
}

export function clearAuthCookie(res, req) {
  res.clearCookie(env.cookieName, buildCookieOptions(req, false));
}
