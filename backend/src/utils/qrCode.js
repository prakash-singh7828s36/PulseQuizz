import QRCode from 'qrcode';
import { env } from '../config/env.js';

export function resolvePublicClientOrigin(req) {
  const requestOrigin = req?.headers?.origin;
  if (typeof requestOrigin === 'string' && env.allowedOrigins.includes(requestOrigin)) {
    return requestOrigin.replace(/\/+$/, '');
  }
  return env.clientUrl.replace(/\/+$/, '');
}

export function buildEventJoinUrl(eventCode, req) {
  const baseOrigin = resolvePublicClientOrigin(req);
  const safeCode = encodeURIComponent(String(eventCode || '').trim().toUpperCase());
  return `${baseOrigin}/join?code=${safeCode}`;
}

export async function generateEventQrCode(eventCode, req) {
  const joinUrl = buildEventJoinUrl(eventCode, req);
  const qrCodeDataUrl = await QRCode.toDataURL(joinUrl, {
    width: 320,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });

  return {
    joinUrl,
    qrCodeDataUrl,
  };
}
