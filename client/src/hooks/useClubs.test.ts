import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@tanstack/react-query', () => ({
  useInfiniteQuery: (options: unknown) => options,
  useQuery: (options: unknown) => options,
}));
vi.mock('../lib/axios', () => ({ apiClient: { get: mocks.get } }));

import {
  getClubDetail,
  getClubInvitationPreview,
  getDiscoverClubs,
  getMyClubs,
} from '../api/clubs';
import {
  useClubDetail,
  useClubInvitationPreview,
  useDiscoverClubs,
  useMyClubs,
} from './useClubs';

interface InfiniteQueryConfig {
  enabled: boolean;
  queryFn: (context: { pageParam: string | undefined }) => Promise<unknown>;
  getNextPageParam: (page: { nextCursor: string | null }) => string | undefined;
}

interface QueryConfig {
  enabled: boolean;
  queryFn: () => Promise<unknown>;
}

describe('club API and query hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({ data: { data: { items: [], nextCursor: null } } });
  });

  it('filters discovery parameters and requests bounded pages', async () => {
    await getDiscoverClubs({ q: 'reading', genre: 'fantasy' });

    expect(mocks.get).toHaveBeenCalledWith('/clubs/discover', {
      params: { limit: '24', q: 'reading', genre: 'fantasy' },
    });
  });

  it('forwards the cursor and exposes the next page cursor', async () => {
    mocks.get.mockResolvedValueOnce({
      data: { data: { items: [], nextCursor: 'next-page' } },
    });
    const config = useDiscoverClubs({ q: 'reading', genre: '' }) as unknown as InfiniteQueryConfig;
    const page = await config.queryFn({ pageParam: 'cursor-1' }) as { nextCursor: string | null };

    expect(mocks.get).toHaveBeenCalledWith('/clubs/discover', {
      params: { limit: '24', q: 'reading', cursor: 'cursor-1' },
    });
    expect(config.getNextPageParam(page)).toBe('next-page');
    expect(config.getNextPageParam({ nextCursor: null })).toBeUndefined();
  });

  it('queries My Clubs only when enabled for an authenticated viewer', async () => {
    const disabled = useMyClubs(false) as unknown as QueryConfig;
    expect(disabled.enabled).toBe(false);
    expect(mocks.get).not.toHaveBeenCalled();

    const enabled = useMyClubs(true) as unknown as QueryConfig;
    await enabled.queryFn();
    expect(enabled.enabled).toBe(true);
    expect(mocks.get).toHaveBeenCalledWith('/clubs/mine');
  });

  it('loads ordinary and invitation previews from their dedicated APIs', async () => {
    await getClubDetail('club-id');
    await getClubInvitationPreview('invitation-id');

    expect(mocks.get).toHaveBeenNthCalledWith(1, '/clubs/club-id');
    expect(mocks.get).toHaveBeenNthCalledWith(2, '/club-invitations/invitation-id/preview');
    expect((useClubDetail(undefined) as unknown as QueryConfig).enabled).toBe(false);
    expect((useClubInvitationPreview(undefined) as unknown as QueryConfig).enabled).toBe(false);
    expect((useClubInvitationPreview('invitation-id') as unknown as QueryConfig).enabled).toBe(true);
  });

  it('requests My Clubs without pagination or search parameters', async () => {
    await getMyClubs();
    expect(mocks.get).toHaveBeenCalledWith('/clubs/mine');
  });
});
