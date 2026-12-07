import type { NextFunction, Request, Response } from 'express';
import { isSqlConfigured } from '../db/index.ts';
import { upsertUser } from '../db/gameRepo.ts';
import { verifyAnyFirebaseIdToken } from '../lib/firebase-admin.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string | null;
  displayName: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authorization token' });
    return;
  }

  try {
    const decoded = await verifyAnyFirebaseIdToken(token);
    const email = typeof decoded.email === 'string' ? decoded.email : null;
    const rawName =
      typeof decoded.name === 'string' && decoded.name.trim()
        ? decoded.name
        : email
        ? email.split('@')[0].replace(/^u_/, '')
        : 'นักผจญภัย';

    if (isSqlConfigured()) {
      const userRow = await upsertUser(decoded.uid, email, rawName);
      req.user = {
        uid: userRow.uid,
        email: userRow.email,
        displayName: userRow.displayName,
      };
    } else {
      req.user = {
        uid: decoded.uid,
        email,
        displayName: rawName.replace(/[<>&"'`]/g, '').trim().slice(0, 24) || 'นักผจญภัย',
      };
    }
    next();
  } catch (err) {
    console.error('[auth] Token verification or user provisioning failed:', err);
    res.status(401).json({ error: 'Unauthorized session' });
  }
}
