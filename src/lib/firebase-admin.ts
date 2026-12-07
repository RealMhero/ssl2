import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

const LEGACY_PROJECT_ID = 'slowlifecbred';

const mainApp =
  getApps().find((a) => a.name === '[DEFAULT]') ||
  initializeApp({ projectId: firebaseConfig.projectId });

const legacyApp =
  getApps().find((a) => a.name === LEGACY_PROJECT_ID) ||
  initializeApp({ projectId: LEGACY_PROJECT_ID }, LEGACY_PROJECT_ID);

export const adminAuthMain = getAuth(mainApp);
export const adminAuthLegacy = getAuth(legacyApp);

function readUnverifiedAudience(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(json) as { aud?: unknown };
    return typeof payload.aud === 'string' ? payload.aud : null;
  } catch {
    return null;
  }
}

export async function verifyAnyFirebaseIdToken(token: string): Promise<DecodedIdToken> {
  const aud = readUnverifiedAudience(token);
  if (aud === LEGACY_PROJECT_ID) {
    return adminAuthLegacy.verifyIdToken(token);
  }
  if (aud === firebaseConfig.projectId) {
    return adminAuthMain.verifyIdToken(token);
  }
  // Fallback: verify against primary app first, then legacy if project differs
  try {
    return await adminAuthMain.verifyIdToken(token);
  } catch {
    return adminAuthLegacy.verifyIdToken(token);
  }
}
