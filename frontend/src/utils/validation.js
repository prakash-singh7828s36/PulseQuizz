export function validateEmail(email) {
  const trimmed = email.trim();
  if (!trimmed) {
    return 'Email address is required.';
  }
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(trimmed)) {
    return 'Enter a valid email address (e.g. alex@company.com).';
  }
  return null;
}

export function validatePassword(password, minLength = 8) {
  if (!password) {
    return 'Password is required.';
  }
  if (password.length < minLength) {
    return `Password must be at least ${minLength} characters.`;
  }
  return null;
}

export function validateFullName(name) {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'Full name is required.';
  }
  if (trimmed.length < 2) {
    return 'Full name must be at least 2 characters.';
  }
  return null;
}

export function normalizeEventCode(rawCode) {
  return String(rawCode || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
}

export function validateEventCode(code) {
  const cleaned = normalizeEventCode(code);
  if (!cleaned) {
    return 'Enter an event code to continue.';
  }
  if (cleaned.length < 4) {
    return 'Event codes must be at least 4 characters.';
  }
  return null;
}

export function isSafeInternalRedirect(target) {
  if (typeof target !== 'string') return false;
  return target.startsWith('/') && !target.startsWith('//') && !target.includes('\\');
}

export function isSafeQrDataUrl(value) {
  return typeof value === 'string' && value.startsWith('data:image/png;base64,');
}

export function isSafeHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
