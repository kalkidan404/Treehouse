import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationType } from '@prisma/client';

const mocks = vi.hoisted(() => ({
  notification: {
    findMany: vi.fn(),
    count: vi.fn(),
    updateMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
  },
  userFindUnique: vi.fn(),
  lockRow: vi.fn(),
  emitNewNotification: vi.fn(),
  serializeNotification: vi.fn((value: unknown) => value),
}));

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    notification: mocks.notification,
    user: { findUnique: mocks.userFindUnique },
  },
}));
vi.mock('../src/lib/tx.js', () => ({ lockRow: mocks.lockRow }));
vi.mock('../src/realtime/emit.js', () => ({
  emitNewNotification: mocks.emitNewNotification,
}));
vi.mock('../src/serializers/notification.serializer.js', () => ({
  serializeNotification: mocks.serializeNotification,
}));

import { prisma } from '../src/lib/prisma.js';
import { encodeCursor } from '../src/lib/cursor.js';
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notify,
} from '../src/services/notification.service.js';
import { listNotificationsQuerySchema } from '../src/schemas/notification.schema.js';

const RECIPIENT_ID = '00000000-0000-4000-8000-000000000001';
const ACTOR_ID = '00000000-0000-4000-8000-000000000002';
const BOOK_REQUEST_ID = '00000000-0000-4000-8000-000000000003';
const NOTIFICATION_ID = '00000000-0000-4000-8000-000000000004';
const CONVERSATION_ID = '00000000-0000-4000-8000-000000000005';
const SECOND_CONVERSATION_ID = '00000000-0000-4000-8000-000000000006';

interface StoredMessageNotification {
  id: string;
  recipientId: string;
  actorId: string;
  type: NotificationType.MESSAGE;
  conversationId: string;
  readAt: Date | null;
}

interface MessageNotificationTransaction {
  user: {
    findUnique: () => Promise<{ status: 'ACTIVE' }>;
  };
  notification: {
    findFirst: (args: {
      where: {
        recipientId: string;
        type: NotificationType.MESSAGE;
        conversationId: string;
        readAt?: null;
      };
    }) => Promise<{ id: string } | null>;
    create: (args: {
      data: {
        recipientId: string;
        actorId: string;
        type: NotificationType.MESSAGE;
        conversationId: string;
      };
    }) => Promise<StoredMessageNotification>;
  };
}

interface ClubNotificationRecord {
  id: string;
  recipientId: string;
  actorId: string;
  type: NotificationType;
  clubId: string;
  clubInvitationId?: string;
  clubJoinRequestId?: string;
}

function createTransactionContext() {
  const hooks: Array<() => void | Promise<void>> = [];
  return {
    hooks,
    context: {
      afterCommit: vi.fn((hook: () => void | Promise<void>) => hooks.push(hook)),
    },
  };
}

function createMessageNotificationStore() {
  const notifications: StoredMessageNotification[] = [];
  const lockTails = new Map<string, Promise<void>>();
  const releases = new WeakMap<object, () => void>();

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

  function createTransaction(): MessageNotificationTransaction {
    let tx: MessageNotificationTransaction;
    tx = {
      user: {
        findUnique: async () => ({ status: 'ACTIVE' }),
      },
      notification: {
        findFirst: async ({ where }) => {
          const existing = notifications.find(
            (item) =>
              item.recipientId === where.recipientId &&
              item.type === where.type &&
              item.conversationId === where.conversationId &&
              (where.readAt !== null || item.readAt === null)
          );
          releases.get(tx)?.();
          return existing ? { id: existing.id } : null;
        },
        create: async ({ data }) => {
          const notification: StoredMessageNotification = {
            ...data,
            id: `00000000-0000-4000-8000-${String(notifications.length + 1).padStart(12, '0')}`,
            readAt: null,
          };
          notifications.push(notification);
          releases.get(tx)?.();
          return notification;
        },
      },
    };
    return tx;
  }

  return { notifications, createTransaction };
}

function createClubNotificationStore() {
  const notifications: ClubNotificationRecord[] = [];
  const lockTails = new Map<string, Promise<void>>();
  const releases = new WeakMap<object, () => void>();

  mocks.lockRow.mockImplementation(async (tx: object, table: string, id: string) => {
    const key = `${table}:${id}`;
    const previous = lockTails.get(key) ?? Promise.resolve();
    let unlock!: () => void;
    const current = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    const tail = previous.then(() => current);
    lockTails.set(key, tail);
    await previous;
    releases.set(tx, () => {
      unlock();
      if (lockTails.get(key) === tail) lockTails.delete(key);
    });
  });

  function createTransaction() {
    const tx = {
      user: {
        findUnique: async () => ({ status: 'ACTIVE' }),
      },
      notification: {
        findFirst: async ({ where }: { where: Record<string, unknown> }) => {
          const existing = notifications.find((item) =>
            Object.entries(where).every(([key, value]) => item[key as keyof ClubNotificationRecord] === value)
          );
          return existing ? { id: existing.id } : null;
        },
        create: async ({ data }: { data: Omit<ClubNotificationRecord, 'id'> }) => {
          const notification = {
            ...data,
            id: `00000000-0000-4000-8000-${String(notifications.length + 1).padStart(12, '0')}`,
          };
          notifications.push(notification);
          return notification;
        },
      },
    };
    return tx;
  }

  async function notifyInTransaction(input: {
    recipientId: string;
    actorId: string;
    type: NotificationType;
    clubId: string;
    clubInvitationId?: string;
    clubJoinRequestId?: string;
  }) {
    const tx = createTransaction();
    const { context, hooks } = createTransactionContext();
    try {
      await notify(tx as never, context, input);
    } finally {
      releases.get(tx)?.();
    }
    for (const hook of hooks) await hook();
  }

  return { notifications, notifyInTransaction };
}

const CLUB_NOTIFICATION_EVENTS = [
  {
    type: NotificationType.CLUB_INVITATION_RECEIVED,
    reference: { clubInvitationId: BOOK_REQUEST_ID },
    table: 'ClubInvitation',
    field: 'clubInvitationId',
  },
  {
    type: NotificationType.CLUB_INVITATION_ACCEPTED,
    reference: { clubInvitationId: BOOK_REQUEST_ID },
    table: 'ClubInvitation',
    field: 'clubInvitationId',
  },
  {
    type: NotificationType.CLUB_INVITATION_DECLINED,
    reference: { clubInvitationId: BOOK_REQUEST_ID },
    table: 'ClubInvitation',
    field: 'clubInvitationId',
  },
  {
    type: NotificationType.CLUB_JOIN_REQUEST_RECEIVED,
    reference: { clubJoinRequestId: BOOK_REQUEST_ID },
    table: 'ClubJoinRequest',
    field: 'clubJoinRequestId',
  },
  {
    type: NotificationType.CLUB_JOIN_REQUEST_APPROVED,
    reference: { clubJoinRequestId: BOOK_REQUEST_ID },
    table: 'ClubJoinRequest',
    field: 'clubJoinRequestId',
  },
  {
    type: NotificationType.CLUB_JOIN_REQUEST_REJECTED,
    reference: { clubJoinRequestId: BOOK_REQUEST_ID },
    table: 'ClubJoinRequest',
    field: 'clubJoinRequestId',
  },
  {
    type: NotificationType.CLUB_JOIN_REQUEST_CANCELLED,
    reference: { clubJoinRequestId: BOOK_REQUEST_ID },
    table: 'ClubJoinRequest',
    field: 'clubJoinRequestId',
  },
] as const;

describe('notification operations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.notification.findMany.mockResolvedValue([]);
    mocks.notification.count.mockResolvedValue(0);
    mocks.notification.updateMany.mockResolvedValue({ count: 0 });
    mocks.notification.findFirst.mockResolvedValue(null);
    mocks.notification.create.mockResolvedValue({
      id: NOTIFICATION_ID,
      recipientId: RECIPIENT_ID,
      type: NotificationType.BOOK_REQUEST_RECEIVED,
      actorId: ACTOR_ID,
      readAt: null,
      createdAt: new Date('2025-01-03T00:00:00.000Z'),
      actor: null,
    });
    mocks.userFindUnique.mockResolvedValue({ status: 'ACTIVE' });
    mocks.lockRow.mockResolvedValue(undefined);
  });

  it('creates one event notification and emits only after commit', async () => {
    const tx = {
      notification: mocks.notification,
      user: { findUnique: mocks.userFindUnique },
    };
    const { context, hooks } = createTransactionContext();
    mocks.notification.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: NOTIFICATION_ID });

    await notify(tx as never, context, {
      recipientId: RECIPIENT_ID,
      actorId: ACTOR_ID,
      type: NotificationType.BOOK_REQUEST_RECEIVED,
      bookRequestId: BOOK_REQUEST_ID,
    });
    await notify(tx as never, context, {
      recipientId: RECIPIENT_ID,
      actorId: ACTOR_ID,
      type: NotificationType.BOOK_REQUEST_RECEIVED,
      bookRequestId: BOOK_REQUEST_ID,
    });

    expect(mocks.lockRow).toHaveBeenCalledWith(tx, 'BookRequest', BOOK_REQUEST_ID);
    expect(mocks.notification.create).toHaveBeenCalledTimes(1);
    expect(context.afterCommit).toHaveBeenCalledTimes(1);
    expect(mocks.emitNewNotification).not.toHaveBeenCalled();

    await hooks[0]?.();
    expect(mocks.emitNewNotification).toHaveBeenCalledWith(
      RECIPIENT_ID,
      expect.objectContaining({ id: NOTIFICATION_ID })
    );
  });

  it.each([
    {
      type: NotificationType.BOOK_REQUEST_RECEIVED,
      reference: { bookRequestId: BOOK_REQUEST_ID },
      table: 'BookRequest',
      field: 'bookRequestId',
    },
    {
      type: NotificationType.BOOK_REQUEST_ACCEPTED,
      reference: { bookRequestId: BOOK_REQUEST_ID },
      table: 'BookRequest',
      field: 'bookRequestId',
    },
    {
      type: NotificationType.BOOK_REQUEST_REJECTED,
      reference: { bookRequestId: BOOK_REQUEST_ID },
      table: 'BookRequest',
      field: 'bookRequestId',
    },
    {
      type: NotificationType.BOOK_REQUEST_CANCELLED,
      reference: { bookRequestId: BOOK_REQUEST_ID },
      table: 'BookRequest',
      field: 'bookRequestId',
    },
    {
      type: NotificationType.FRIEND_REQUEST_RECEIVED,
      reference: { friendRequestId: BOOK_REQUEST_ID },
      table: 'FriendshipRequest',
      field: 'friendRequestId',
    },
    {
      type: NotificationType.FRIEND_REQUEST_ACCEPTED,
      reference: { friendRequestId: BOOK_REQUEST_ID },
      table: 'FriendshipRequest',
      field: 'friendRequestId',
    },
    {
      type: NotificationType.FRIEND_REQUEST_REJECTED,
      reference: { friendRequestId: BOOK_REQUEST_ID },
      table: 'FriendshipRequest',
      field: 'friendRequestId',
    },
    {
      type: NotificationType.CLUB_INVITATION_RECEIVED,
      reference: { clubInvitationId: BOOK_REQUEST_ID },
      table: 'ClubInvitation',
      field: 'clubInvitationId',
    },
    {
      type: NotificationType.CLUB_INVITATION_ACCEPTED,
      reference: { clubInvitationId: BOOK_REQUEST_ID },
      table: 'ClubInvitation',
      field: 'clubInvitationId',
    },
    {
      type: NotificationType.CLUB_INVITATION_DECLINED,
      reference: { clubInvitationId: BOOK_REQUEST_ID },
      table: 'ClubInvitation',
      field: 'clubInvitationId',
    },
    {
      type: NotificationType.CLUB_JOIN_REQUEST_RECEIVED,
      reference: { clubJoinRequestId: BOOK_REQUEST_ID },
      table: 'ClubJoinRequest',
      field: 'clubJoinRequestId',
    },
    {
      type: NotificationType.CLUB_JOIN_REQUEST_APPROVED,
      reference: { clubJoinRequestId: BOOK_REQUEST_ID },
      table: 'ClubJoinRequest',
      field: 'clubJoinRequestId',
    },
    {
      type: NotificationType.CLUB_JOIN_REQUEST_REJECTED,
      reference: { clubJoinRequestId: BOOK_REQUEST_ID },
      table: 'ClubJoinRequest',
      field: 'clubJoinRequestId',
    },
    {
      type: NotificationType.CLUB_JOIN_REQUEST_CANCELLED,
      reference: { clubJoinRequestId: BOOK_REQUEST_ID },
      table: 'ClubJoinRequest',
      field: 'clubJoinRequestId',
    },
  ])('deduplicates $type notifications using their source record', async ({
    type,
    reference,
    table,
    field,
  }) => {
    const tx = {
      notification: mocks.notification,
      user: { findUnique: mocks.userFindUnique },
    };
    const { context } = createTransactionContext();
    mocks.notification.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: NOTIFICATION_ID });

    await notify(tx as never, context, {
      recipientId: RECIPIENT_ID,
      actorId: ACTOR_ID,
      type,
      ...reference,
    });
    await notify(tx as never, context, {
      recipientId: RECIPIENT_ID,
      actorId: ACTOR_ID,
      type,
      ...reference,
    });

    expect(mocks.lockRow).toHaveBeenCalledWith(tx, table, BOOK_REQUEST_ID);
    expect(mocks.notification.findFirst).toHaveBeenNthCalledWith(1, {
      where: {
        recipientId: RECIPIENT_ID,
        type,
        [field]: BOOK_REQUEST_ID,
      },
      select: { id: true },
    });
    expect(mocks.notification.create).toHaveBeenCalledTimes(1);
    expect(mocks.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        recipientId: RECIPIENT_ID,
        actorId: ACTOR_ID,
        type,
        ...reference,
      }),
      include: expect.any(Object),
    });
    expect(RECIPIENT_ID).not.toBe(ACTOR_ID);
    expect(context.afterCommit).toHaveBeenCalledTimes(1);
  });

  it.each(CLUB_NOTIFICATION_EVENTS)(
    'deduplicates concurrent $type notifications and notifies the supplied recipient',
    async ({ type, reference }) => {
      const store = createClubNotificationStore();
      await Promise.all(
        Array.from({ length: 8 }, () =>
          store.notifyInTransaction({
            recipientId: RECIPIENT_ID,
            actorId: ACTOR_ID,
            type,
            clubId: CONVERSATION_ID,
            ...reference,
          })
        )
      );

      expect(store.notifications).toHaveLength(1);
      expect(store.notifications[0]).toMatchObject({
        recipientId: RECIPIENT_ID,
        actorId: ACTOR_ID,
        type,
        clubId: CONVERSATION_ID,
        ...reference,
      });
      expect(store.notifications[0]?.recipientId).not.toBe(ACTOR_ID);
      expect(mocks.lockRow).toHaveBeenCalledTimes(8);
      expect(mocks.emitNewNotification).toHaveBeenCalledTimes(1);
      expect(mocks.emitNewNotification).toHaveBeenCalledWith(
        RECIPIENT_ID,
        expect.objectContaining({ type })
      );
    }
  );

  it('does not create self or inactive-recipient notifications', async () => {
    const tx = {
      notification: mocks.notification,
      user: { findUnique: mocks.userFindUnique },
    };
    const { context } = createTransactionContext();

    await notify(tx as never, context, {
      recipientId: RECIPIENT_ID,
      actorId: RECIPIENT_ID,
      type: NotificationType.BOOK_REQUEST_RECEIVED,
      bookRequestId: BOOK_REQUEST_ID,
    });
    mocks.userFindUnique.mockResolvedValueOnce({ status: 'SUSPENDED' });
    await notify(tx as never, context, {
      recipientId: RECIPIENT_ID,
      actorId: ACTOR_ID,
      type: NotificationType.BOOK_REQUEST_RECEIVED,
      bookRequestId: BOOK_REQUEST_ID,
    });

    expect(mocks.notification.create).not.toHaveBeenCalled();
    expect(context.afterCommit).not.toHaveBeenCalled();
    expect(mocks.lockRow).not.toHaveBeenCalled();
  });

  it('collapses message notifications until the existing unread item is read', async () => {
    const tx = {
      notification: mocks.notification,
      user: { findUnique: mocks.userFindUnique },
    };
    const { context } = createTransactionContext();
    mocks.notification.findFirst.mockResolvedValueOnce({ id: NOTIFICATION_ID });

    await notify(tx as never, context, {
      recipientId: RECIPIENT_ID,
      actorId: ACTOR_ID,
      type: NotificationType.MESSAGE,
      conversationId: CONVERSATION_ID,
    });

    expect(mocks.lockRow).toHaveBeenCalledWith(tx, 'Conversation', CONVERSATION_ID);
    expect(mocks.notification.findFirst).toHaveBeenCalledWith({
      where: {
        recipientId: RECIPIENT_ID,
        type: NotificationType.MESSAGE,
        conversationId: CONVERSATION_ID,
        readAt: null,
      },
      select: { id: true },
    });
    expect(mocks.notification.create).not.toHaveBeenCalled();
    expect(context.afterCommit).not.toHaveBeenCalled();
  });

  it('creates one unread notification for ten messages, then allows a new one after read', async () => {
    const store = createMessageNotificationStore();
    const { context } = createTransactionContext();
    mocks.notification.updateMany.mockImplementation(async ({
      where,
      data,
    }: {
      where: { id: string; recipientId: string; readAt: null };
      data: { readAt: Date };
    }) => {
      const notification = store.notifications.find(
        (item) => item.id === where.id && item.recipientId === where.recipientId && item.readAt === null
      );
      if (!notification) return { count: 0 };
      notification.readAt = data.readAt;
      return { count: 1 };
    });

    for (let index = 0; index < 10; index += 1) {
      await notify(store.createTransaction() as never, context, {
        recipientId: RECIPIENT_ID,
        actorId: ACTOR_ID,
        type: NotificationType.MESSAGE,
        conversationId: CONVERSATION_ID,
      });
    }

    expect(store.notifications).toHaveLength(1);
    expect(store.notifications[0]).toMatchObject({
      recipientId: RECIPIENT_ID,
      actorId: ACTOR_ID,
      type: NotificationType.MESSAGE,
      conversationId: CONVERSATION_ID,
      readAt: null,
    });

    await markNotificationRead(RECIPIENT_ID, store.notifications[0]!.id);
    expect(store.notifications[0]!.readAt).toBeInstanceOf(Date);

    await notify(store.createTransaction() as never, context, {
      recipientId: RECIPIENT_ID,
      actorId: ACTOR_ID,
      type: NotificationType.MESSAGE,
      conversationId: CONVERSATION_ID,
    });

    expect(store.notifications).toHaveLength(2);
    expect(store.notifications.filter((item) => item.readAt === null)).toHaveLength(1);
  });

  it('keeps unread message notifications independent across conversations', async () => {
    const store = createMessageNotificationStore();
    const { context } = createTransactionContext();

    for (const conversationId of [CONVERSATION_ID, SECOND_CONVERSATION_ID]) {
      await notify(store.createTransaction() as never, context, {
        recipientId: RECIPIENT_ID,
        actorId: ACTOR_ID,
        type: NotificationType.MESSAGE,
        conversationId,
      });
      await notify(store.createTransaction() as never, context, {
        recipientId: RECIPIENT_ID,
        actorId: ACTOR_ID,
        type: NotificationType.MESSAGE,
        conversationId,
      });
    }

    expect(store.notifications).toHaveLength(2);
    expect(store.notifications.map((item) => item.conversationId).sort()).toEqual(
      [CONVERSATION_ID, SECOND_CONVERSATION_ID].sort()
    );
    expect(store.notifications.every((item) => item.recipientId === RECIPIENT_ID)).toBe(true);
    expect(store.notifications.every((item) => item.actorId !== item.recipientId)).toBe(true);
  });

  it('serializes concurrent message notification attempts for one conversation', async () => {
    const store = createMessageNotificationStore();
    const { context } = createTransactionContext();

    await Promise.all(
      Array.from({ length: 10 }, () =>
        notify(store.createTransaction() as never, context, {
          recipientId: RECIPIENT_ID,
          actorId: ACTOR_ID,
          type: NotificationType.MESSAGE,
          conversationId: CONVERSATION_ID,
        })
      )
    );

    expect(store.notifications).toHaveLength(1);
    expect(mocks.lockRow).toHaveBeenCalledTimes(10);
    expect(mocks.lockRow).toHaveBeenCalledWith(expect.any(Object), 'Conversation', CONVERSATION_ID);
  });

  it('lists only the recipient’s notifications with bounded cursor pagination', async () => {
    const createdAt = new Date('2025-01-03T00:00:00.000Z');
    const cursor = encodeCursor(new Date('2025-01-04T00:00:00.000Z'), NOTIFICATION_ID);
    const rows = [
      { id: NOTIFICATION_ID, createdAt, actor: null },
      { id: ACTOR_ID, createdAt: new Date('2025-01-02T00:00:00.000Z'), actor: null },
      { id: BOOK_REQUEST_ID, createdAt: new Date('2025-01-01T00:00:00.000Z'), actor: null },
    ];
    mocks.notification.findMany.mockResolvedValueOnce(rows);

    const result = await listNotifications(RECIPIENT_ID, true, 2, cursor);

    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          recipientId: RECIPIENT_ID,
          readAt: null,
          OR: [
            { createdAt: { lt: new Date('2025-01-04T00:00:00.000Z') } },
            { createdAt: new Date('2025-01-04T00:00:00.000Z'), id: { lt: NOTIFICATION_ID } },
          ],
        },
        take: 3,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      })
    );
    expect(result.items).toHaveLength(2);
    expect(result.nextCursor).toBe(encodeCursor(rows[1]!.createdAt, rows[1]!.id));
  });

  it('rejects invalid limits and malformed cursors in both the schema and service', async () => {
    expect(listNotificationsQuerySchema.safeParse({ unreadOnly: false }).success).toBe(true);
    expect(listNotificationsQuerySchema.safeParse({ limit: '1.5' }).success).toBe(false);
    expect(listNotificationsQuerySchema.safeParse({ limit: '51' }).success).toBe(false);
    expect(listNotificationsQuerySchema.safeParse({ cursor: '' }).success).toBe(false);
    expect(listNotificationsQuerySchema.safeParse({ cursor: 'x'.repeat(257) }).success).toBe(false);

    await expect(listNotifications(RECIPIENT_ID, false, 1.5)).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_PAGINATION',
    });
    await expect(listNotifications(RECIPIENT_ID, false, 51)).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_PAGINATION',
    });
    await expect(listNotifications(RECIPIENT_ID, false, 24, 'bad-cursor')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_CURSOR',
    });
  });

  it('counts unread items only for the requested recipient', async () => {
    mocks.notification.count.mockResolvedValueOnce(7);

    await expect(getUnreadNotificationCount(RECIPIENT_ID)).resolves.toBe(7);
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { recipientId: RECIPIENT_ID, readAt: null },
    });
  });

  it('marks a notification read idempotently and rejects another recipient', async () => {
    mocks.notification.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 0 });
    mocks.notification.findFirst
      .mockResolvedValueOnce({ id: NOTIFICATION_ID })
      .mockResolvedValueOnce(null);

    await markNotificationRead(RECIPIENT_ID, NOTIFICATION_ID);
    await markNotificationRead(RECIPIENT_ID, NOTIFICATION_ID);
    await expect(markNotificationRead(ACTOR_ID, NOTIFICATION_ID)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });

    expect(mocks.notification.updateMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id: NOTIFICATION_ID, recipientId: RECIPIENT_ID, readAt: null },
      })
    );
    expect(mocks.notification.findFirst).toHaveBeenLastCalledWith({
      where: { id: NOTIFICATION_ID, recipientId: ACTOR_ID },
      select: { id: true },
    });
  });

  it('marks all unread notifications read only for the recipient', async () => {
    await markAllNotificationsRead(RECIPIENT_ID);

    expect(mocks.notification.updateMany).toHaveBeenCalledWith({
      where: { recipientId: RECIPIENT_ID, readAt: null },
      data: { readAt: expect.any(Date) },
    });
  });
});
