import { createHash, randomBytes } from 'node:crypto';
import { compare, hash } from 'bcryptjs';
import { prisma } from '../../db/prisma.js';
import { sendPasswordResetEmail } from './passwordResetEmail.js';
import type { LoginInput } from './auth.schemas.js';

const absoluteSessionLifetimeMs = 24 * 60 * 60 * 1000;
const idleSessionLifetimeMs = 24 * 60 * 60 * 1000;
const lastSeenWriteIntervalMs = 5 * 60 * 1000;
const passwordResetLifetimeMs = 30 * 60 * 1000;

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  role: 'ADMIN';
}

export interface CreatedSession {
  token: string;
  expiresAt: Date;
  admin: AuthenticatedAdmin;
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function requestAdminPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, role: true } });
  if (!user || user.role !== 'ADMIN') return;

  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  await prisma.$transaction(async (transaction) => {
    await transaction.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    });
    await transaction.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashSessionToken(token),
        expiresAt: new Date(now.getTime() + passwordResetLifetimeMs),
      },
    });
  });

  try {
    await sendPasswordResetEmail(user.email, token);
  } catch (error) {
    // Keep the forgot-password response identical even if delivery fails.
    console.error('Failed to deliver admin password reset email', {
      name: error instanceof Error ? error.name : 'UnknownError',
    });
  }
}

export async function resetAdminPassword(token: string, newPassword: string): Promise<boolean> {
  const tokenHash = hashSessionToken(token);
  const passwordHash = await hash(newPassword, 12);
  const now = new Date();

  return prisma.$transaction(async (transaction) => {
    const consumed = await transaction.passwordResetToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (consumed.count !== 1) return false;

    const reset = await transaction.passwordResetToken.findUnique({ where: { tokenHash }, select: { userId: true } });
    if (!reset) return false;

    await transaction.user.update({ where: { id: reset.userId }, data: { passwordHash } });
    await transaction.passwordResetToken.updateMany({
      where: { userId: reset.userId, usedAt: null },
      data: { usedAt: now },
    });
    await transaction.authSession.updateMany({
      where: { userId: reset.userId, revokedAt: null },
      data: { revokedAt: now },
    });
    await transaction.auditLog.create({
      data: {
        userId: reset.userId,
        action: 'ADMIN_PASSWORD_RESET',
        entityType: 'User',
        entityId: reset.userId,
        details: { method: 'EMAIL_TOKEN' },
      },
    });
    return true;
  });
}

export async function createAdminSession(input: LoginInput): Promise<CreatedSession | null> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user || user.role !== 'ADMIN') return null;

  const passwordMatches = await compare(input.password, user.passwordHash);
  if (!passwordMatches) return null;

  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + absoluteSessionLifetimeMs);

  await prisma.authSession.create({
    data: {
      userId: user.id,
      tokenHash: hashSessionToken(token),
      expiresAt,
      lastSeenAt: now,
    },
  });

  return {
    token,
    expiresAt,
    admin: { id: user.id, email: user.email, role: 'ADMIN' },
  };
}

export async function findActiveAdminSession(token: string): Promise<AuthenticatedAdmin | null> {
  const tokenHash = hashSessionToken(token);
  const session = await prisma.authSession.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true, email: true, role: true } } },
  });

  if (!session || session.revokedAt || session.expiresAt <= new Date() || session.user.role !== 'ADMIN') {
    return null;
  }

  const now = new Date();
  if (session.lastSeenAt.getTime() + idleSessionLifetimeMs <= now.getTime()) {
    await prisma.authSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: now },
    });
    return null;
  }

  if (session.lastSeenAt.getTime() + lastSeenWriteIntervalMs <= now.getTime()) {
    await prisma.authSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { lastSeenAt: now },
    });
  }

  return { id: session.user.id, email: session.user.email, role: 'ADMIN' };
}

export async function revokeAdminSession(token: string): Promise<void> {
  await prisma.authSession.updateMany({
    where: { tokenHash: hashSessionToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
