import { NextRequest } from 'next/server';
import { initializeApp, getApps, cert, applicationDefault, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const ADMIN_EMAIL = 'murnermitchell@gmail.com';

let cachedAdminApp: App | null = null;
let cachedAdminDb: Firestore | null = null;

function getAdminApp(): App {
  if (cachedAdminApp) return cachedAdminApp;
  const existing = getApps().find((a) => a.name === 'apexdrop-admin');
  if (existing) {
    cachedAdminApp = existing;
    return existing;
  }

  const saJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (saJson && saJson.trim().startsWith('{')) {
    const parsed = JSON.parse(saJson);
    cachedAdminApp = initializeApp(
      {
        credential: cert(parsed),
        projectId: firebaseConfig.projectId,
      },
      'apexdrop-admin'
    );
  } else {
    cachedAdminApp = initializeApp(
      {
        credential: applicationDefault(),
        projectId: firebaseConfig.projectId,
      },
      'apexdrop-admin'
    );
  }

  return cachedAdminApp;
}

export function getAdminDb(): Firestore {
  if (cachedAdminDb) return cachedAdminDb;
  const app = getAdminApp();
  cachedAdminDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  return cachedAdminDb;
}

export interface VerifiedAdmin {
  uid: string;
  email: string;
  emailVerified: boolean;
}

/**
 * Verifies a Firebase ID token from Authorization: Bearer <token>
 * using Firebase Identity Toolkit lookup (works in all runtimes without needing private SA keys).
 */
export async function verifyAdminRequest(req: NextRequest): Promise<{
  ok: boolean;
  admin?: VerifiedAdmin;
  error?: string;
  status?: number;
}> {
  const authHeader = req.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    return { ok: false, error: 'Missing Authorization Bearer token.', status: 401 };
  }

  const idToken = match[1].trim();
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!res.ok) {
      return { ok: false, error: 'Invalid or expired Firebase ID token.', status: 401 };
    }

    const data = await res.json();
    const user = data?.users?.[0];
    if (!user || !user.email) {
      return { ok: false, error: 'Authenticated user record not found.', status: 401 };
    }

    if (user.email.toLowerCase() !== ADMIN_EMAIL || user.emailVerified !== true) {
      return {
        ok: false,
        error: 'Forbidden: verified merchant admin account required.',
        status: 403,
      };
    }

    return {
      ok: true,
      admin: {
        uid: user.localId,
        email: user.email,
        emailVerified: Boolean(user.emailVerified),
      },
    };
  } catch (err) {
    console.error('Admin token verification error:', err);
    return { ok: false, error: 'Failed to verify authentication token.', status: 500 };
  }
}
