import User from '../models/User.js';
import { env } from '../config/env.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAuthToken } from '../utils/token.js';

function extractTokenFromRequest(req) {
  const cookieToken = req.cookies?.[env.cookieName];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  return null;
}

export const protect = asyncHandler(async (req, _res, next) => {
  const token = extractTokenFromRequest(req);
  if (!token) {
    const error = new Error('Authentication required. Please sign in.');
    error.statusCode = 401;
    return next(error);
  }

  let decoded;
  try {
    decoded = verifyAuthToken(token);
  } catch {
    const error = new Error('Invalid or expired authentication session.');
    error.statusCode = 401;
    return next(error);
  }

  const user = await User.findById(decoded.userId);
  if (!user) {
    const error = new Error('Account associated with this session no longer exists.');
    error.statusCode = 401;
    return next(error);
  }

  if (!user.isActive) {
    const error = new Error('This account is inactive.');
    error.statusCode = 403;
    return next(error);
  }

  req.user = user;
  next();
});

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      const error = new Error('Authentication required.');
      error.statusCode = 401;
      return next(error);
    }

    if (!allowedRoles.includes(req.user.role)) {
      const error = new Error('You do not have permission to access this resource.');
      error.statusCode = 403;
      return next(error);
    }

    next();
  };
}

export function verifyOriginForCookieMutations(req, _res, next) {
  const hasCookieAuth = Boolean(req.cookies?.[env.cookieName]);
  const isStateChanging = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);

  if (!hasCookieAuth || !isStateChanging) {
    return next();
  }

  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'XMLHttpRequest') {
    return next();
  }

  const origin = req.headers.origin;
  if (typeof origin === 'string' && env.allowedOrigins.includes(origin)) {
    return next();
  }

  const error = new Error('Cross-site request verification failed.');
  error.statusCode = 403;
  return next(error);
}
