import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma.js';
import { withTransaction } from '../lib/tx.js';
import { generateRandomToken, hashToken, signAccessToken } from '../lib/tokens.js';
import { ApiError } from '../lib/errors.js';
import { emailSender } from '../lib/email.js';
import { serializePrivateUser, UserPrivateDTO } from '../serializers/user.serializer.js';
import { UserStatus } from '@prisma/client';

export interface AuthResult {
  user: UserPrivateDTO;
  accessToken: string;
  refreshToken: string;
}

export async function registerUser(input: {
  username: string;
  displayName: string;
  email: string;
  password: string;
  confirmAge: true;
}): Promise<AuthResult> {
  const username = input.username.toLowerCase().trim();
  const email = input.email.toLowerCase().trim();

  // Check unique constraints early for clean messages
  const existingEmail = await prisma.user.findUnique({ where: { email } });
  if (existingEmail) {
    throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email address already exists.');
  }

  const existingUsername = await prisma.user.findUnique({ where: { username } });
  if (existingUsername) {
    throw new ApiError(409, 'USERNAME_TAKEN', 'This username is already taken.');
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const rawRefreshToken = generateRandomToken();
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

  const user = await withTransaction(async (tx) => {
    const newUser = await tx.user.create({
      data: {
        username,
        displayName: input.displayName.trim(),
        email,
        passwordHash,
        ageConfirmedAt: new Date(),
      },
      include: {
        interests: { include: { genre: true } },
      },
    });

    await tx.refreshToken.create({
      data: {
        userId: newUser.id,
        tokenHash,
        expiresAt,
      },
    });

    return newUser;
  });

  const accessToken = signAccessToken({ userId: user.id, role: user.role });

  return {
    user: serializePrivateUser(user),
    accessToken,
    refreshToken: rawRefreshToken,
  };
}

export async function loginUser(identifier: string, password: string): Promise<AuthResult> {
  const cleanId = identifier.trim();
  const isEmail = cleanId.includes('@');

  const user = await prisma.user.findUnique({
    where: isEmail ? { email: cleanId.toLowerCase() } : { username: cleanId.toLowerCase() },
    include: {
      interests: { include: { genre: true } },
    },
  });

  // Constant-time compare against dummy hash if user doesn't exist
  if (!user || user.status === UserStatus.DELETED) {
    await bcrypt.compare(password, '$2b$12$e8r0Bv1rO0wE6K8w6p7U5.PjZ27QoW05O0bF8sY7r5B1a0qE7W8uG');
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email, username, or password.');
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email, username, or password.');
  }

  if (user.status === UserStatus.SUSPENDED) {
    throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended.');
  }

  const rawRefreshToken = generateRandomToken();
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  const accessToken = signAccessToken({ userId: user.id, role: user.role });

  return {
    user: serializePrivateUser(user),
    accessToken,
    refreshToken: rawRefreshToken,
  };
}

export async function refreshSession(rawRefreshToken?: string): Promise<AuthResult> {
  if (!rawRefreshToken) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'No refresh token provided.');
  }

  const tokenHash = hashToken(rawRefreshToken);

  const existingToken = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: { interests: { include: { genre: true } } },
      },
    },
  });

  if (!existingToken) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid refresh token.');
  }

  const user = existingToken.user;

  if (user.status !== UserStatus.ACTIVE) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Account is not active.');
  }

  // Token reuse detection
  if (existingToken.revokedAt) {
    const elapsedSeconds = (Date.now() - existingToken.revokedAt.getTime()) / 1000;
    if (elapsedSeconds > 10) {
      // Reuse attack: revoke all tokens for this user
      await prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    throw new ApiError(401, 'UNAUTHENTICATED', 'Token already revoked.');
  }

  if (existingToken.expiresAt < new Date()) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Refresh token expired.');
  }

  // Rotate token
  const newRawRefreshToken = generateRandomToken();
  const newTokenHash = hashToken(newRawRefreshToken);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await withTransaction(async (tx) => {
    await tx.refreshToken.update({
      where: { id: existingToken.id },
      data: { revokedAt: new Date() },
    });

    await tx.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: newTokenHash,
        expiresAt,
      },
    });
  });

  const accessToken = signAccessToken({ userId: user.id, role: user.role });

  return {
    user: serializePrivateUser(user),
    accessToken,
    refreshToken: newRawRefreshToken,
  };
}

export async function logoutUser(rawRefreshToken?: string): Promise<void> {
  if (!rawRefreshToken) return;

  const tokenHash = hashToken(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function requestPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email: cleanEmail },
  });

  if (!user || user.status !== UserStatus.ACTIVE) {
    // Return successfully without revealing email existence
    return;
  }

  const rawToken = generateRandomToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await withTransaction(async (tx) => {
    // Void previous unused reset tokens for this user
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });
  });

  await emailSender.sendPasswordResetEmail(cleanEmail, rawToken);
}

export async function resetPassword(rawToken: string, newPassword: string): Promise<void> {
  const tokenHash = hashToken(rawToken);

  const tokenRecord = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!tokenRecord || tokenRecord.usedAt || tokenRecord.expiresAt < new Date()) {
    throw new ApiError(400, 'INVALID_TOKEN', 'Password reset link is invalid or has expired.');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await withTransaction(async (tx) => {
    await tx.passwordResetToken.update({
      where: { id: tokenRecord.id },
      data: { usedAt: new Date() },
    });

    await tx.user.update({
      where: { id: tokenRecord.userId },
      data: { passwordHash },
    });

    // Revoke all existing sessions
    await tx.refreshToken.updateMany({
      where: { userId: tokenRecord.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}
