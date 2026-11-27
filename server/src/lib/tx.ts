import { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from './prisma.js';
import { ApiError } from './errors.js';

export interface TxContext {
  afterCommit: (hook: () => void | Promise<void>) => void;
}

export interface TransactionOptions {
  maxWait?: number;
  timeout?: number;
}

const DEFAULT_TRANSACTION_OPTIONS: Required<TransactionOptions> = {
  maxWait: 5000,
  timeout: 10000,
};

export async function withTransaction<T>(
  fn: (tx: Prisma.TransactionClient, ctx: TxContext) => Promise<T>,
  client: PrismaClient = prisma,
  options?: TransactionOptions
): Promise<T> {
  const afterCommitHooks: Array<() => void | Promise<void>> = [];

  const ctx: TxContext = {
    afterCommit: (hook) => {
      afterCommitHooks.push(hook);
    },
  };

  try {
    const result = await client.$transaction(
      async (tx) => {
        return await fn(tx, ctx);
      },
      {
        maxWait: options?.maxWait ?? DEFAULT_TRANSACTION_OPTIONS.maxWait,
        timeout: options?.timeout ?? DEFAULT_TRANSACTION_OPTIONS.timeout,
      }
    );

    // Execute afterCommit hooks safely after the transaction committed
    for (const hook of afterCommitHooks) {
      try {
        await hook();
      } catch (hookErr) {
        console.error('[tx:afterCommit] Hook execution failed:', hookErr);
      }
    }

    return result;
  } catch (error: any) {
    // Translate Prisma unique constraint violations (P2002) to ApiError 409
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const rawTarget = error.meta?.target;
      const target = Array.isArray(rawTarget)
        ? rawTarget.map(String).join('_')
        : typeof rawTarget === 'string'
          ? rawTarget
          : '';
      const field = `${target}_${error.message}`.toLowerCase();
      if (field.includes('email')) {
        throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
      }
      if (field.includes('username')) {
        throw new ApiError(409, 'USERNAME_TAKEN', 'This username is already taken.');
      }
      if (field.includes('book_request') || field.includes('listingId_requesterId')) {
        throw new ApiError(409, 'DUPLICATE_PENDING', 'You already have a pending request for this listing.');
      }
      if (
        field.includes('friend') ||
        (target.toLowerCase().includes('senderid') && target.toLowerCase().includes('recipientid'))
      ) {
        throw new ApiError(409, 'DUPLICATE_PENDING', 'A pending friendship request already exists.');
      }
      if (field.includes('club_invitation')) {
        throw new ApiError(409, 'DUPLICATE_PENDING', 'A pending invitation already exists for this user.');
      }
      if (field.includes('club_join_request')) {
        throw new ApiError(409, 'DUPLICATE_PENDING', 'You already have a pending join request for this club.');
      }
      if (field.includes('club_one_active_owner')) {
        throw new ApiError(409, 'OWNER_EXISTS', 'The club already has an active owner.');
      }
      if (field.includes('pairKey')) {
        throw new ApiError(409, 'CONVERSATION_EXISTS', 'A private conversation already exists between these users.');
      }
      throw new ApiError(409, 'CONFLICT', 'Resource already exists with unique constraint.');
    }

    throw error;
  }
}

/**
 * Row locking helper using PostgreSQL SELECT ... FOR UPDATE
 */
export async function lockRow(
  tx: Prisma.TransactionClient,
  table: string,
  id: string
): Promise<void> {
  // Validate table name against SQL injection
  const allowedTables = [
    'User',
    'Listing',
    'BookRequest',
    'FriendshipRequest',
    'BookClub',
    'ClubMember',
    'ClubInvitation',
    'ClubJoinRequest',
    'Conversation',
  ];

  if (!allowedTables.includes(table)) {
    throw new Error(`Invalid table name for lockRow: ${table}`);
  }

  await tx.$executeRawUnsafe(`SELECT 1 FROM "${table}" WHERE id = $1::uuid FOR UPDATE`, id);
}
