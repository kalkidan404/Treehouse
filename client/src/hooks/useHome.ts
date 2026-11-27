import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/axios';
import type { ApiEnvelope, HomeDTO } from '../types/api';

async function fetchHome(): Promise<HomeDTO> {
  const res = await apiClient.get<ApiEnvelope<HomeDTO>>('/discovery/home');
  if (!res.data?.data) {
    throw new Error('Invalid home response from API.');
  }
  return res.data.data;
}

/**
 * Fetch the homepage shelves and stats.
 * Stale after 2 minutes — the backend caches stats for 5 min; shelf data
 * can change as new listings are added.
 */
export function useHome() {
  return useQuery({
    queryKey: ['home'],
    queryFn: fetchHome,
    staleTime: 2 * 60 * 1000,
  });
}
