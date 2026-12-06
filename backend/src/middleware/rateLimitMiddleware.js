const activeStores = new Set();

function resolveClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 30,
  message = 'Too many requests. Please slow down and try again shortly.',
  keyByUser = false,
  maxKeys = 10_000,
} = {}) {
  const hits = new Map();
  activeStores.add(hits);

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();

    if (hits.size >= maxKeys) {
      for (const [k, entry] of hits.entries()) {
        if (entry.resetAt <= now) {
          hits.delete(k);
        }
      }
      if (hits.size >= maxKeys) {
        hits.clear();
      }
    }

    const identity =
      keyByUser && req.user?._id
        ? `user:${req.user._id.toString()}`
        : `ip:${resolveClientIp(req)}`;
    const bucketKey = `${identity}:${req.baseUrl}${req.path}`;

    let record = hits.get(bucketKey);
    if (!record || record.resetAt <= now) {
      record = { count: 0, resetAt: now + windowMs };
      hits.set(bucketKey, record);
    }

    record.count += 1;

    const remaining = Math.max(0, maxRequests - record.count);
    const retryAfterSeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(record.resetAt / 1000)));

    if (record.count > maxRequests) {
      res.setHeader('Retry-After', String(retryAfterSeconds));
      const error = new Error(message);
      error.statusCode = 429;
      return next(error);
    }

    return next();
  };
}

export function resetRateLimitersForTests() {
  for (const store of activeStores) {
    store.clear();
  }
}

export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: 'Too many sign-in attempts. Please wait a few minutes before trying again.',
});

export const registerRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  message: 'Too many registration attempts. Please try again later.',
});

export const voteRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 30,
  keyByUser: true,
  message: 'Too many poll vote requests. Please wait a moment.',
});

export const quizAnswerRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 40,
  keyByUser: true,
  message: 'Too many quiz answer submissions. Please wait a moment.',
});

export const qaQuestionRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 20,
  keyByUser: true,
  message: 'Too many Q&A submissions. Please wait a moment before asking another question.',
});
