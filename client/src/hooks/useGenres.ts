import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/axios';
import type { ApiEnvelope, Genre } from '../types/api';

async function fetchGenres(): Promise<Genre[]> {
  const res = await apiClient.get<ApiEnvelope<Genre[]>>('/genres');
  if (!Array.isArray(res.data?.data)) {
    throw new Error('Invalid genres response from API.');
  }
  return res.data.data;
}

/**
 * Fetch the canonical genre list. Cached for 24 hours — genres are
 * static once seeded and change only with a server deploy.
 */
export function useGenres() {
  return useQuery({
    queryKey: ['genres'],
    queryFn: fetchGenres,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime:    24 * 60 * 60 * 1000,
  });
}
