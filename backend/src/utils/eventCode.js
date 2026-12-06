import crypto from 'crypto';
import Event from '../models/Event.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createRandomCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

export async function generateUniqueEventCode(length = 6) {
  const maxAttempts = 12;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const candidate = createRandomCode(length);
    const exists = await Event.exists({ eventCode: candidate });
    if (!exists) {
      return candidate;
    }
  }

  // Fallback to 8 characters if 6-character space collides repeatedly
  return createRandomCode(8);
}
