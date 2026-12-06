const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(value) {
  return Object.prototype.toString.call(value) === '[object Object]';
}

export function sanitizeValue(value, depth = 0) {
  if (depth > 15 || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      value[i] = sanitizeValue(value[i], depth + 1);
    }
    return value;
  }

  if (isPlainObject(value)) {
    for (const key of Object.keys(value)) {
      if (BLOCKED_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        delete value[key];
      } else {
        value[key] = sanitizeValue(value[key], depth + 1);
      }
    }
    return value;
  }

  return value;
}

export function sanitizeRequestInputs(req, _res, next) {
  if (req.body && (isPlainObject(req.body) || Array.isArray(req.body))) {
    sanitizeValue(req.body);
  }
  if (req.query && isPlainObject(req.query)) {
    sanitizeValue(req.query);
  }
  if (req.params && isPlainObject(req.params)) {
    sanitizeValue(req.params);
  }
  next();
}
