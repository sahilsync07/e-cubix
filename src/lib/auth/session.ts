import { cookies, headers } from 'next/headers';
import type { PublicUser, UserProfile } from '../types';
import { extractBearerToken, signSessionToken, verifySessionToken } from './crypto';
import { getStore } from '../store';

export const SESSION_COOKIE_NAME = 'cubix_session';

// Simple in-memory sliding-window rate limiter for login attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 6;
const WINDOW_MS = 15 * 60 * 1000;

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedLogin(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearFailedLogins(key: string): void {
  loginAttempts.delete(key);
}

export function toPublicUser(user: UserProfile): PublicUser {
  const { pinHash: _ignored, ...rest } = user;
  return rest;
}

export async function createSessionCookie(user: UserProfile): Promise<string> {
  const token = signSessionToken(user.id, user.tokenVersion);
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  return token;
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<PublicUser | null> {
  const hdrs = await headers();
  const bearer = extractBearerToken(hdrs.get('authorization'));
  const cookieStore = await cookies();
  const raw = bearer || cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const payload = verifySessionToken(raw);
  if (!payload) return null;

  const db = await getStore();
  const user = await db.getUserById(payload.uid);
  if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
    return null;
  }
  return toPublicUser(user);
}

export function canUploadToPlant(user: PublicUser, plantId: string): boolean {
  if (user.role === 'super_admin') return true;
  if (user.role !== 'admin') return false;
  return user.plants.some((p) => p.plantId === plantId && p.canUpload);
}

export function getUploadablePlantIds(user: PublicUser, allPlantIds: string[]): string[] {
  if (user.role === 'super_admin') return allPlantIds;
  if (user.role !== 'admin') return [];
  return user.plants.filter((p) => p.canUpload).map((p) => p.plantId);
}
