import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  middleware: null as null | ((socket: any, next: (error?: Error) => void) => Promise<void>),
  connectionHandler: null as null | ((socket: any) => Promise<void>),
  socketRooms: new Map<string, Set<any>>(),
  membership: null as null | { leftAt: Date | null },
  user: { id: '00000000-0000-4000-8000-000000000001', status: 'ACTIVE' } as null | {
    id: string;
    status: string;
  },
  verifyAccessToken: vi.fn(),
  userFindUnique: vi.fn(),
  memberFindUnique: vi.fn(),
}));

vi.mock('socket.io', () => ({
  Server: class {
    constructor() {}
    use(handler: typeof state.middleware) {
      state.middleware = handler as typeof state.middleware;
    }
    on(event: string, handler: typeof state.connectionHandler) {
      if (event === 'connection') state.connectionHandler = handler as typeof state.connectionHandler;
    }
    in(room: string) {
      return {
        fetchSockets: async () => [...(state.socketRooms.get(room) ?? [])],
      };
    }
    to(room: string) {
      return {
        emit: (event: string, payload: unknown) => {
          for (const socket of state.socketRooms.get(room) ?? []) {
            socket.deliver(event, payload);
          }
        },
      };
    }
  },
}));
vi.mock('../src/lib/tokens.js', () => ({
  verifyAccessToken: state.verifyAccessToken,
}));
vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    user: { findUnique: state.userFindUnique },
    conversationMember: { findUnique: state.memberFindUnique },
  },
}));
vi.mock('../src/lib/logger.js', () => ({
  logger: { debug: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));
vi.mock('../src/config/env.js', () => ({
  env: { CORS_ORIGINS: 'http://localhost:5173' },
}));

import { getIO, initSocketIO } from '../src/lib/socket.js';
import { emitNewMessage } from '../src/realtime/emit.js';
import { revokeUserFromConversation } from '../src/realtime/rooms.js';

const USER_A = '00000000-0000-4000-8000-000000000001';
const USER_B = '00000000-0000-4000-8000-000000000002';
const CONVERSATION_ID = '00000000-0000-4000-8000-000000000010';

function makeSocket(userId?: string, token?: string) {
  const handlers = new Map<string, (...args: any[]) => void | Promise<void>>();
  const socket = {
    id: `socket-${Math.random()}`,
    data: userId ? { userId } : {},
    handshake: { auth: token ? { token } : {}, headers: {} },
    rooms: new Set<string>(),
    received: [] as Array<{ event: string; payload: unknown }>,
    join: async (room: string) => {
      socket.rooms.add(room);
      const sockets = state.socketRooms.get(room) ?? new Set();
      sockets.add(socket);
      state.socketRooms.set(room, sockets);
    },
    leave: async (room: string) => {
      socket.rooms.delete(room);
      state.socketRooms.get(room)?.delete(socket);
    },
    emit: (event: string, payload: unknown) => {
      socket.received.push({ event, payload });
    },
    deliver: (event: string, payload: unknown) => {
      socket.received.push({ event, payload });
    },
    on: (event: string, handler: (...args: any[]) => void | Promise<void>) => {
      handlers.set(event, handler);
    },
    trigger: async (event: string, ...args: any[]) => {
      await handlers.get(event)?.(...args);
    },
  };
  return socket;
}

async function connectSocket(socket: ReturnType<typeof makeSocket>) {
  await state.connectionHandler?.(socket);
}

async function subscribe(socket: ReturnType<typeof makeSocket>, conversationId = CONVERSATION_ID) {
  let result: unknown;
  await socket.trigger('conversation:subscribe', { conversationId }, (response: unknown) => {
    result = response;
  });
  return result;
}

describe('Socket.IO conversation authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.middleware = null;
    state.connectionHandler = null;
    state.socketRooms.clear();
    state.membership = { leftAt: null };
    state.user = { id: USER_A, status: 'ACTIVE' };
    state.verifyAccessToken.mockReturnValue({ sub: USER_A });
    state.userFindUnique.mockResolvedValue({ id: USER_A, status: 'ACTIVE' });
    state.memberFindUnique.mockImplementation(async () => state.membership);
    initSocketIO({} as never);
  });

  it('rejects unauthenticated or inactive socket connections', async () => {
    const middleware = state.middleware!;
    const noToken = makeSocket();
    let noTokenError: Error | undefined;
    await middleware(noToken, (error) => {
      noTokenError = error;
    });
    expect(noTokenError?.message).toContain('Authentication token required');

    state.userFindUnique.mockResolvedValueOnce({ id: USER_A, status: 'SUSPENDED' });
    const inactive = makeSocket(USER_A, 'valid-token');
    let inactiveError: Error | undefined;
    await middleware(inactive, (error) => {
      inactiveError = error;
    });
    expect(inactiveError?.message).toContain('inactive or suspended');
  });

  it('denies a non-member subscription without joining the private room', async () => {
    const socket = makeSocket(USER_A, 'valid-token');
    await connectSocket(socket);
    state.membership = null;

    await expect(subscribe(socket)).resolves.toEqual({
      success: false,
      code: 'NOT_FOUND',
    });
    expect(socket.rooms.has(`conv:${CONVERSATION_ID}`)).toBe(false);
  });

  it('uses the authenticated socket identity rather than a client-supplied user ID', async () => {
    const socket = makeSocket(USER_A, 'valid-token');
    await connectSocket(socket);

    await expect(
      socket.trigger('conversation:subscribe', {
        conversationId: CONVERSATION_ID,
        userId: USER_B,
      }, vi.fn())
    ).resolves.toBeUndefined();
    expect(state.memberFindUnique).toHaveBeenCalledWith({
      where: { conversationId_userId: { conversationId: CONVERSATION_ID, userId: USER_A } },
      select: { leftAt: true },
    });
  });

  it('allows active members to subscribe and receive conversation events', async () => {
    const memberA = makeSocket(USER_A, 'token-a');
    const memberB = makeSocket(USER_B, 'token-b');
    await connectSocket(memberA);
    await connectSocket(memberB);

    await expect(subscribe(memberA)).resolves.toEqual({ success: true });
    state.memberFindUnique.mockImplementation(async ({ where }) => ({
      leftAt: null,
      userId: where.conversationId_userId.userId,
    }));
    await expect(subscribe(memberB)).resolves.toEqual({ success: true });

    emitNewMessage(CONVERSATION_ID, { id: 'message-1' });
    expect(memberA.received).toContainEqual({
      event: 'message:new',
      payload: { id: 'message-1' },
    });
    expect(memberB.received).toContainEqual({
      event: 'message:new',
      payload: { id: 'message-1' },
    });
  });

  it('revokes every active socket for a removed member and stops further delivery', async () => {
    const memberA = makeSocket(USER_A, 'token-a');
    const removedSocket1 = makeSocket(USER_B, 'token-b1');
    const removedSocket2 = makeSocket(USER_B, 'token-b2');
    await connectSocket(memberA);
    await connectSocket(removedSocket1);
    await connectSocket(removedSocket2);

    state.membership = { leftAt: null };
    state.memberFindUnique.mockImplementation(async ({ where }) =>
      where.conversationId_userId.userId === USER_B ? state.membership : { leftAt: null }
    );
    await subscribe(memberA);
    await subscribe(removedSocket1);
    await subscribe(removedSocket2);

    state.membership = { leftAt: new Date() };
    await revokeUserFromConversation(USER_B, CONVERSATION_ID);
    expect(removedSocket1.rooms.has(`conv:${CONVERSATION_ID}`)).toBe(false);
    expect(removedSocket2.rooms.has(`conv:${CONVERSATION_ID}`)).toBe(false);
    expect(removedSocket1.received).toContainEqual({
      event: 'access:revoked',
      payload: { conversationId: CONVERSATION_ID },
    });
    expect(removedSocket2.received).toContainEqual({
      event: 'access:revoked',
      payload: { conversationId: CONVERSATION_ID },
    });

    emitNewMessage(CONVERSATION_ID, { id: 'message-after-removal' });
    expect(memberA.received.some((item) => item.payload?.id === 'message-after-removal')).toBe(true);
    expect(removedSocket1.received.some((item) => item.payload?.id === 'message-after-removal')).toBe(false);
    expect(removedSocket2.received.some((item) => item.payload?.id === 'message-after-removal')).toBe(false);

    await expect(subscribe(removedSocket1)).resolves.toEqual({
      success: false,
      code: 'NOT_FOUND',
    });
  });

  it('removes a stale room join if membership ends while subscription is being authorized', async () => {
    const socket = makeSocket(USER_A, 'valid-token');
    await connectSocket(socket);
    let lookups = 0;
    state.memberFindUnique.mockImplementation(async () => {
      lookups += 1;
      return lookups === 1 ? { leftAt: null } : { leftAt: new Date() };
    });

    await expect(subscribe(socket)).resolves.toEqual({
      success: false,
      code: 'NOT_FOUND',
    });
    expect(socket.rooms.has(`conv:${CONVERSATION_ID}`)).toBe(false);
  });
});
