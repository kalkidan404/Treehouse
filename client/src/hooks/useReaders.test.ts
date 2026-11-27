import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({
  useInfiniteQuery: (options: unknown) => options,
}));
vi.mock('../lib/axios', () => ({
  apiClient: { get: mocks.get },
}));

import { flattenReaders, useReaders } from './useFriends';
import type { PaginatedResponse, PublicProfileDTO } from '../types/api';

interface ReadersQueryConfig {
  enabled: boolean;
  queryKey: unknown[];
  queryFn: (context: { pageParam: string | undefined }) => Promise<PaginatedResponse<PublicProfileDTO>>;
  getNextPageParam: (lastPage: PaginatedResponse<PublicProfileDTO>) => string | undefined;
}

describe('reader discovery hook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({
      data: { data: { items: [], nextCursor: null } },
    });
  });

  it('sends search and filter parameters with a bounded page size', async () => {
    const config = useReaders(
      { q: 'Octavia Butler', genre: 'science-fiction', country: 'US' }
    ) as unknown as ReadersQueryConfig;

    await config.queryFn({ pageParam: undefined });

    expect(config.queryKey).toEqual([
      'readers',
      { q: 'Octavia Butler', genre: 'science-fiction', country: 'US' },
    ]);
    expect(mocks.get).toHaveBeenCalledWith('/users', {
      params: {
        limit: '24',
        q: 'Octavia Butler',
        genre: 'science-fiction',
        country: 'US',
      },
    });
  });

  it('forwards pagination cursors and stops when the API has no next cursor', async () => {
    mocks.get.mockResolvedValueOnce({
      data: { data: { items: [], nextCursor: 'cursor-2' } },
    });
    const config = useReaders({ q: '', genre: '', country: undefined }) as unknown as ReadersQueryConfig;

    const page = await config.queryFn({ pageParam: 'cursor-1' });

    expect(mocks.get).toHaveBeenCalledWith('/users', {
      params: { limit: '24', cursor: 'cursor-1' },
    });
    expect(config.getNextPageParam(page)).toBe('cursor-2');
    expect(config.getNextPageParam({ items: [], nextCursor: null })).toBeUndefined();
  });

  it('can disable the directory query outside the Readers tab', () => {
    const config = useReaders({}, false) as unknown as ReadersQueryConfig;

    expect(config.enabled).toBe(false);
  });

  it('flattens loaded reader pages in order', () => {
    const firstPage = { id: 'one' } as PublicProfileDTO;
    const secondPage = { id: 'two' } as PublicProfileDTO;

    expect(
      flattenReaders({
        pages: [
          { items: [firstPage], nextCursor: 'next' },
          { items: [secondPage], nextCursor: null },
        ],
        pageParams: [undefined, 'next'],
      } as never)
    ).toEqual([firstPage, secondPage]);
    expect(flattenReaders(undefined)).toEqual([]);
  });

  it('throws on invalid API responses and safely handles undefined lastPage in getNextPageParam', async () => {
    mocks.get.mockResolvedValueOnce({ data: '<!doctype html>' });
    const config = useReaders({}) as unknown as ReadersQueryConfig;

    await expect(config.queryFn({ pageParam: undefined })).rejects.toThrow(
      'Invalid readers response from API.'
    );
    expect(config.getNextPageParam(undefined as unknown as PaginatedResponse<PublicProfileDTO>)).toBeUndefined();
  });
});
