import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConversationType } from '@prisma/client';
import { listMessagesQuerySchema, sendMessageSchema } from '../src/schemas/conversation.schema.js';

const mocks = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  lockRow: vi.fn(),
  notify: vi.fn(),
  isBlockedBetween: vi.fn(),
  emitNewMessage: vi.fn(),
  emitNewNotification: vi.fn(),
  serializeMessage: vi.fn(),
  serializeConversationSummary: vi.fn(),
  prisma: {
    conversationMember: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    message: {
      count: vi.fn(),
    },
  },
  tx: {
    user: {
      findUnique: vi.fn(),
    },
    conversationMember: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    message: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    notification: {
      updateMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock('../src/lib/prisma.js', () => ({ prisma: mocks.prisma }));
vi.mock('../src/lib/tx.js', () => ({
  withTransaction: mocks.withTransaction,
  lockRow: mocks.lockRow,
}));
vi.mock('../src/policies/conversation.policy.js', () => ({
  isEligibleForPrivateConversation: vi.fn(),
}));
vi.mock('../src/policies/block.policy.js', () => ({
  isBlockedBetween: mocks.isBlockedBetween,
}));
vi.mock('../src/services/notification.service.js', () => ({ notify: mocks.notify }));
vi.mock('../src/realtime/emit.js', () => ({
  emitNewMessage: mocks.emitNewMessage,
  emitNewNotification: mocks.emitNewNotification,
}));
vi.mock('../src/realtime/rooms.js', () => ({ joinUserToConversation: vi.fn() }));
vi.mock('../src/serializers/conversation.serializer.js', () => ({
  serializeConversationSummary: mocks.serializeConversationSummary,
}));
vi.mock('../src/serializers/message.serializer.js', () => ({
  serializeMessage: mocks.serializeMessage,
}));
vi.mock('../src/lib/storage.js', () => ({ storage: {} }));
vi.mock('../src/config/env.js', () => ({ env: { SUPABASE_PRIVATE_BUCKET: 'private' } }));

import {
  getConversationSummary,
  listConversationMessages,
  markConversationRead,
  sendMessage,
} from '../src/services/conversation.service.js';

const CONVERSATION_ID = '00000000-0000-4000-8000-000000000010';
const USER_A = '00000000-0000-4000-8000-000000000001';
const USER_B = '00000000-0000-4000-8000-000000000002';
const MESSAGE_1 = '00000000-0000-4000-8000-000000000001';
const MESSAGE_2 = '00000000-0000-4000-8000-000000000002';
const MESSAGE_3 = '00000000-0000-4000-8000-000000000003';
const CREATED_AT = new Date('2025-01-01T00:00:00.000Z');

const activeConversation = {
  id: CONVERSATION_ID,
  type: ConversationType.PRIVATE,
  club: null,
  members: [
    { userId: USER_A, user: { id: USER_A, status: 'ACTIVE' } },
    { userId: USER_B, user: { id: USER_B, status: 'ACTIVE' } },
  ],
  messages: [],
};

function message(id: string, senderId = USER_B) {
  return {
    id,
    conversationId: CONVERSATION_ID,
    senderId,
    body: `message ${id.slice(-1)}`,
    createdAt: CREATED_AT,
    sender: {
      id: senderId,
      username: 'reader',
      displayName: 'Reader',
      avatarPath: null,
    },
  };
}

describe('conversation messages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isBlockedBetween.mockResolvedValue(false);
    mocks.tx.conversationMember.findUnique.mockResolvedValue({
      leftAt: null,
      lastReadAt: null,
      conversation: activeConversation,
    });
    mocks.tx.conversationMember.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.message.findMany.mockResolvedValue([]);
    mocks.tx.message.create.mockResolvedValue(message(MESSAGE_1, USER_A));
    mocks.tx.user.findUnique.mockResolvedValue({ status: 'ACTIVE' });
    mocks.tx.notification.updateMany.mockResolvedValue({ count: 0 });
    mocks.tx.notification.findFirst.mockResolvedValue(null);
    mocks.tx.notification.create.mockResolvedValue({
      id: '00000000-0000-4000-8000-000000000020',
      recipientId: USER_B,
      actorId: USER_A,
      type: 'MESSAGE',
      conversationId: CONVERSATION_ID,
      readAt: null,
      createdAt: CREATED_AT,
      actor: { id: USER_A, username: 'reader', displayName: 'Reader', avatarPath: null },
    });
    mocks.prisma.conversationMember.findUnique.mockResolvedValue({
      leftAt: null,
      lastReadAt: null,
      conversation: activeConversation,
    });
    mocks.prisma.conversationMember.findMany.mockResolvedValue([]);
    mocks.prisma.message.count.mockResolvedValue(0);
    mocks.notify.mockResolvedValue(undefined);
    mocks.emitNewMessage.mockReturnValue(undefined);
    mocks.emitNewNotification.mockReturnValue(undefined);
    mocks.serializeMessage.mockImplementation((item, viewerId) => ({
      id: item.id,
      body: item.body,
      createdAt: item.createdAt.toISOString(),
      isMine: item.senderId === viewerId,
    }));
    mocks.serializeConversationSummary.mockImplementation(
      (_conversation, _viewerId, options) => ({
        id: CONVERSATION_ID,
        unreadCount: options?.unreadCount ?? 0,
      })
    );
    mocks.withTransaction.mockImplementation(async (callback) => {
      const hooks: Array<() => void | Promise<void>> = [];
      const result = await callback(mocks.tx, {
        afterCommit: (hook: () => void | Promise<void>) => hooks.push(hook),
      });
      for (const hook of hooks) await hook();
      return result;
    });
  });

  it('trims and sends messages for an active member, updating only their read marker', async () => {
    const sentAt = new Date('2025-01-01T00:00:01.000Z');
    mocks.tx.message.create.mockImplementationOnce(async ({ data }) => ({
      ...message(MESSAGE_1, USER_A),
      body: data.body,
      createdAt: sentAt,
    }));

    const result = await sendMessage(CONVERSATION_ID, USER_A, '  hello  ');

    expect(result.body).toBe('hello');
    expect(mocks.tx.message.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { conversationId: CONVERSATION_ID, senderId: USER_A, body: 'hello' } })
    );
    expect(mocks.tx.conversationMember.updateMany).toHaveBeenCalledWith({
      where: { conversationId: CONVERSATION_ID, userId: USER_A, leftAt: null },
      data: { lastReadAt: sentAt },
    });
    expect(mocks.notify).toHaveBeenCalledWith(
      mocks.tx,
      expect.any(Object),
      expect.objectContaining({ recipientId: USER_B, conversationId: CONVERSATION_ID })
    );
    expect(mocks.emitNewMessage).toHaveBeenCalledWith(CONVERSATION_ID, expect.objectContaining({ body: 'hello' }));
  });

  it('notifies only the other active member for each message sent', async () => {
    for (let index = 0; index < 10; index += 1) {
      await sendMessage(CONVERSATION_ID, USER_A, `message ${index}`);
    }

    expect(mocks.notify).toHaveBeenCalledTimes(10);
    for (const [tx, context, notification] of mocks.notify.mock.calls) {
      expect(tx).toBe(mocks.tx);
      expect(context).toEqual(expect.any(Object));
      expect(notification).toEqual({
        recipientId: USER_B,
        type: 'MESSAGE',
        actorId: USER_A,
        conversationId: CONVERSATION_ID,
      });
      expect(notification.recipientId).not.toBe(USER_A);
    }
  });

  it('creates one unread notification when concurrent messages are sent', async () => {
    const { notify: notifyNotification } = await vi.importActual<
      typeof import('../src/services/notification.service.js')
    >('../src/services/notification.service.js');
    const notifications: Array<{
      id: string;
      recipientId: string;
      actorId: string;
      type: string;
      conversationId: string;
      readAt: Date | null;
    }> = [];
    const lockTails = new Map<string, Promise<void>>();
    const releases = new WeakMap<object, () => void>();
    let notificationId = 0;

    mocks.tx.notification.findFirst.mockImplementation(async ({ where }) => {
      const existing = notifications.find(
        (item) =>
          item.recipientId === where.recipientId &&
          item.type === where.type &&
          item.conversationId === where.conversationId &&
          (where.readAt !== null || item.readAt === null)
      );
      return existing ? { id: existing.id } : null;
    });
    mocks.tx.notification.create.mockImplementation(async ({ data }) => {
      const notification = {
        id: `00000000-0000-4000-8000-${String(++notificationId).padStart(12, '0')}`,
        recipientId: data.recipientId,
        actorId: data.actorId!,
        type: data.type,
        conversationId: data.conversationId!,
        readAt: null,
        createdAt: CREATED_AT,
        actor: { id: USER_A, username: 'reader-a', displayName: 'Reader A', avatarPath: null },
      };
      notifications.push(notification);
      return notification;
    });
    mocks.notify.mockImplementation((tx, context, input) =>
      notifyNotification(tx, context, input)
    );
    mocks.lockRow.mockImplementation(async (tx: object, table: string, id: string) => {
      const key = `${table}:${id}`;
      const previous = lockTails.get(key) ?? Promise.resolve();
      let release!: () => void;
      const lock = new Promise<void>((resolve) => {
        release = resolve;
      });
      lockTails.set(key, previous.then(() => lock));
      await previous;
      releases.set(tx, release);
    });
    mocks.withTransaction.mockImplementation(async (callback) => {
      const tx = { ...mocks.tx };
      const hooks: Array<() => void | Promise<void>> = [];
      try {
        const result = await callback(tx, {
          afterCommit: (hook) => hooks.push(hook),
        });
        for (const hook of hooks) await hook();
        return result;
      } finally {
        releases.get(tx)?.();
      }
    });

    await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        sendMessage(CONVERSATION_ID, USER_A, `concurrent ${index}`)
      )
    );

    expect(mocks.tx.message.create).toHaveBeenCalledTimes(10);
    expect(mocks.notify).toHaveBeenCalledTimes(10);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      recipientId: USER_B,
      actorId: USER_A,
      type: 'MESSAGE',
      conversationId: CONVERSATION_ID,
      readAt: null,
    });
    expect(mocks.emitNewNotification).toHaveBeenCalledTimes(1);
  });

  it.each(['   ', 'x'.repeat(2001), null])('rejects invalid message content (%s)', async (body) => {
    await expect(sendMessage(CONVERSATION_ID, USER_A, body as string)).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_BODY',
    });
    expect(mocks.withTransaction).not.toHaveBeenCalled();
  });

  it('rejects sending for missing or former members', async () => {
    for (const membership of [null, { leftAt: new Date(), conversation: activeConversation }]) {
      mocks.tx.conversationMember.findUnique.mockResolvedValueOnce(membership);
      await expect(sendMessage(CONVERSATION_ID, USER_A, 'hello')).rejects.toMatchObject({
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }

    expect(mocks.tx.message.create).not.toHaveBeenCalled();
  });

  it('aborts sending if membership is no longer active at the read-marker update', async () => {
    mocks.tx.conversationMember.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(sendMessage(CONVERSATION_ID, USER_A, 'hello')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });

    expect(mocks.notify).not.toHaveBeenCalled();
    expect(mocks.emitNewMessage).not.toHaveBeenCalled();
  });

  it('rejects history access for missing or former members', async () => {
    for (const membership of [null, { leftAt: new Date() }]) {
      mocks.tx.conversationMember.findUnique.mockResolvedValueOnce(membership);
      await expect(listConversationMessages(CONVERSATION_ID, USER_A)).rejects.toMatchObject({
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }

    expect(mocks.tx.message.findMany).not.toHaveBeenCalled();
  });

  it('uses a stable timestamp-and-id cursor and returns bounded pages', async () => {
    mocks.tx.message.findMany
      .mockResolvedValueOnce([message(MESSAGE_3), message(MESSAGE_2), message(MESSAGE_1)])
      .mockResolvedValueOnce([message(MESSAGE_1)]);

    const firstPage = await listConversationMessages(CONVERSATION_ID, USER_A, undefined, 2);
    expect(firstPage.items.map((item) => item.id)).toEqual([MESSAGE_3, MESSAGE_2]);
    expect(firstPage.nextCursor).toBeTruthy();
    expect(mocks.tx.message.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        take: 3,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      })
    );

    const secondPage = await listConversationMessages(
      CONVERSATION_ID,
      USER_A,
      firstPage.nextCursor!,
      2
    );
    expect(secondPage.items.map((item) => item.id)).toEqual([MESSAGE_1]);
    expect(mocks.tx.message.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: {
          conversationId: CONVERSATION_ID,
          OR: [
            { createdAt: { lt: CREATED_AT } },
            { createdAt: CREATED_AT, id: { lt: MESSAGE_2 } },
          ],
        },
      })
    );
  });

  it('rejects invalid cursors and out-of-range or fractional page sizes', async () => {
    await expect(listConversationMessages(CONVERSATION_ID, USER_A, undefined, 51)).rejects.toMatchObject({
      code: 'INVALID_PAGINATION',
    });
    await expect(listConversationMessages(CONVERSATION_ID, USER_A, undefined, 1.5)).rejects.toMatchObject({
      code: 'INVALID_PAGINATION',
    });
    await expect(listConversationMessages(CONVERSATION_ID, USER_A, 'not-a-cursor')).rejects.toMatchObject({
      code: 'INVALID_CURSOR',
    });
    await expect(listConversationMessages(CONVERSATION_ID, USER_A, '')).rejects.toMatchObject({
      code: 'INVALID_CURSOR',
    });
    expect(mocks.withTransaction).not.toHaveBeenCalled();
  });

  it('marks read state and message notifications only for the active member', async () => {
    await markConversationRead(CONVERSATION_ID, USER_A);

    expect(mocks.tx.conversationMember.updateMany).toHaveBeenCalledWith({
      where: { conversationId: CONVERSATION_ID, userId: USER_A, leftAt: null },
      data: { lastReadAt: expect.any(Date) },
    });
    expect(mocks.tx.notification.updateMany).toHaveBeenCalledWith({
      where: {
        recipientId: USER_A,
        conversationId: CONVERSATION_ID,
        type: 'MESSAGE',
        readAt: null,
      },
      data: { readAt: expect.any(Date) },
    });

    mocks.tx.conversationMember.findUnique.mockResolvedValueOnce({ leftAt: new Date() });
    await expect(markConversationRead(CONVERSATION_ID, USER_A)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(mocks.tx.notification.updateMany).toHaveBeenCalledTimes(1);
  });

  it('calculates unread messages separately for each member and excludes their own messages', async () => {
    const readAtA = new Date('2025-01-01T00:00:00.000Z');
    const readAtB = new Date('2025-01-02T00:00:00.000Z');
    mocks.prisma.conversationMember.findUnique
      .mockResolvedValueOnce({ leftAt: null, lastReadAt: readAtA, conversation: activeConversation })
      .mockResolvedValueOnce({ leftAt: null, lastReadAt: readAtB, conversation: activeConversation });
    mocks.prisma.message.count.mockResolvedValueOnce(4).mockResolvedValueOnce(1);

    const summaryA = await getConversationSummary(CONVERSATION_ID, USER_A);
    const summaryB = await getConversationSummary(CONVERSATION_ID, USER_B);

    expect(summaryA.unreadCount).toBe(4);
    expect(summaryB.unreadCount).toBe(1);
    expect(mocks.prisma.message.count).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({
          conversationId: CONVERSATION_ID,
          createdAt: { gt: readAtA },
          OR: [{ senderId: null }, { senderId: { not: USER_A } }],
        }),
      })
    );
    expect(mocks.prisma.message.count).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({
          conversationId: CONVERSATION_ID,
          createdAt: { gt: readAtB },
          OR: [{ senderId: null }, { senderId: { not: USER_B } }],
        }),
      })
    );
  });

  it('validates trimmed content and integer bounded page sizes at the API boundary', () => {
    expect(sendMessageSchema.safeParse({ body: '   ' }).success).toBe(false);
    expect(listMessagesQuerySchema.safeParse({ limit: '1.5' }).success).toBe(false);
    expect(listMessagesQuerySchema.safeParse({ limit: '50' }).success).toBe(true);
  });
});
