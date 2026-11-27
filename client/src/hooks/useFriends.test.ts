import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  invalidateQueries: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (options: unknown) => options,
  useMutation: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}));
vi.mock('../lib/axios', () => ({
  apiClient: { get: mocks.get, post: mocks.post },
}));

import {
  useAcceptFriendRequest,
  useCancelFriendRequest,
  useFriendRequests,
  useRejectFriendRequest,
  useSendFriendRequest,
} from './useFriends';
import type {
  AcceptedFriendRequestDTO,
  FriendshipRequestDTO,
  SendFriendRequestDTO,
} from '../types/api';

interface QueryConfig<T> {
  queryFn: () => Promise<T>;
}

interface MutationConfig<TInput, TResult> {
  mutationFn: (input: TInput) => Promise<TResult>;
  onSuccess?: (...args: unknown[]) => Promise<unknown>;
}

describe('friendship hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({ data: { data: [] } });
    mocks.post.mockResolvedValue({ data: { data: {} } });
    mocks.invalidateQueries.mockResolvedValue(undefined);
  });

  it('loads incoming and outgoing pending requests from the friendship API', async () => {
    const incoming = useFriendRequests('incoming', true) as unknown as QueryConfig<FriendshipRequestDTO[]>;
    const outgoing = useFriendRequests('outgoing', true) as unknown as QueryConfig<FriendshipRequestDTO[]>;

    await incoming.queryFn();
    await outgoing.queryFn();

    expect(mocks.get).toHaveBeenNthCalledWith(1, '/friends', {
      params: { direction: 'incoming', status: 'PENDING' },
    });
    expect(mocks.get).toHaveBeenNthCalledWith(2, '/friends', {
      params: { direction: 'outgoing', status: 'PENDING' },
    });
  });

  it('sends a friend request and refreshes profile and request state', async () => {
    const config = useSendFriendRequest() as unknown as MutationConfig<string, SendFriendRequestDTO>;

    await config.mutationFn('recipient-id');
    await config.onSuccess?.();

    expect(mocks.post).toHaveBeenCalledWith('/friends', { recipientId: 'recipient-id' });
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['profile'] });
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['friend-requests'] });
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['readers'] });
  });

  it('uses the existing accept, reject, and cancel endpoints', async () => {
    const accept = useAcceptFriendRequest() as unknown as MutationConfig<string, AcceptedFriendRequestDTO>;
    const reject = useRejectFriendRequest() as unknown as MutationConfig<string, FriendshipRequestDTO>;
    const cancel = useCancelFriendRequest() as unknown as MutationConfig<string, FriendshipRequestDTO>;

    await accept.mutationFn('accept-id');
    await reject.mutationFn('reject-id');
    await cancel.mutationFn('cancel-id');

    expect(mocks.post).toHaveBeenNthCalledWith(1, '/friends/accept-id/accept');
    expect(mocks.post).toHaveBeenNthCalledWith(2, '/friends/reject-id/reject');
    expect(mocks.post).toHaveBeenNthCalledWith(3, '/friends/cancel-id/cancel');
  });

  it('refreshes profile relationship and request lists after every action', async () => {
    const actions = [
      useSendFriendRequest(),
      useAcceptFriendRequest(),
      useRejectFriendRequest(),
      useCancelFriendRequest(),
    ] as unknown as Array<MutationConfig<string, unknown>>;

    for (const action of actions) {
      mocks.invalidateQueries.mockClear();
      await action.onSuccess?.();
      expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['profile'] });
      expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['friend-requests'] });
      expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['readers'] });
    }
  });
});
