import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestStatus } from '@prisma/client';

const mocks = vi.hoisted(() => ({
  friendshipFindUnique: vi.fn(),
  bookRequestFindFirst: vi.fn(),
  isBlockedBetween: vi.fn(),
}));

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    friendship: { findUnique: mocks.friendshipFindUnique },
    bookRequest: { findFirst: mocks.bookRequestFindFirst },
  },
}));
vi.mock('../src/policies/block.policy.js', () => ({
  isBlockedBetween: mocks.isBlockedBetween,
}));

import { isEligibleForPrivateConversation } from '../src/policies/conversation.policy.js';

const USER_A = '00000000-0000-4000-8000-000000000001';
const USER_B = '00000000-0000-4000-8000-000000000002';

describe('private conversation eligibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isBlockedBetween.mockResolvedValue(false);
    mocks.friendshipFindUnique.mockResolvedValue(null);
    mocks.bookRequestFindFirst.mockResolvedValue(null);
  });

  it('allows an accepted friendship', async () => {
    mocks.friendshipFindUnique.mockResolvedValueOnce({ id: 'friendship-id' });

    await expect(isEligibleForPrivateConversation(USER_A, USER_B)).resolves.toBe(true);
    expect(mocks.bookRequestFindFirst).not.toHaveBeenCalled();
  });

  it('allows an accepted book request in either direction', async () => {
    mocks.bookRequestFindFirst.mockResolvedValueOnce({ id: 'accepted-request-id' });

    await expect(isEligibleForPrivateConversation(USER_B, USER_A)).resolves.toBe(true);
    expect(mocks.bookRequestFindFirst).toHaveBeenCalledWith({
      where: {
        status: RequestStatus.ACCEPTED,
        OR: [
          { requesterId: USER_B, ownerId: USER_A },
          { requesterId: USER_A, ownerId: USER_B },
        ],
      },
      select: { id: true },
    });
  });

  it('does not allow a pending book request', async () => {
    await expect(isEligibleForPrivateConversation(USER_A, USER_B)).resolves.toBe(false);
    expect(mocks.bookRequestFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: 'ACCEPTED' }) })
    );
  });

  it('denies blocked users without checking other relationships', async () => {
    mocks.isBlockedBetween.mockResolvedValueOnce(true);

    await expect(isEligibleForPrivateConversation(USER_A, USER_B)).resolves.toBe(false);
    expect(mocks.friendshipFindUnique).not.toHaveBeenCalled();
    expect(mocks.bookRequestFindFirst).not.toHaveBeenCalled();
  });

  it('does not allow a user to open a conversation with themselves', async () => {
    await expect(isEligibleForPrivateConversation(USER_A, USER_A)).resolves.toBe(false);
    expect(mocks.isBlockedBetween).not.toHaveBeenCalled();
    expect(mocks.friendshipFindUnique).not.toHaveBeenCalled();
    expect(mocks.bookRequestFindFirst).not.toHaveBeenCalled();
  });
});
