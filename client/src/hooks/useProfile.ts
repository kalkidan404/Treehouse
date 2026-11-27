import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/axios';
import type {
  ApiEnvelope,
  ClubSummaryDTO,
  CollectionItemDTO,
  FriendshipDTO,
  ListingSummaryDTO,
  PublicProfileDTO,
} from '../types/api';

function requireUsername(username: string | undefined): string {
  if (!username) throw new Error('A username is required to load a profile.');
  return encodeURIComponent(username);
}

export function useProfile(username: string | undefined) {
  return useQuery({
    queryKey: ['profile', username],
    queryFn: async () => {
      const response = await apiClient.get<ApiEnvelope<PublicProfileDTO>>(
        `/users/${requireUsername(username)}`
      );
      return response.data.data;
    },
    enabled: Boolean(username),
    staleTime: 60 * 1000,
  });
}

export function useProfileListings(username: string | undefined) {
  return useQuery({
    queryKey: ['profile', username, 'listings'],
    queryFn: async () => {
      const response = await apiClient.get<ApiEnvelope<ListingSummaryDTO[]>>(
        `/users/${requireUsername(username)}/listings`
      );
      return response.data.data;
    },
    enabled: Boolean(username),
    staleTime: 60 * 1000,
  });
}

export function useProfileCollection(username: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['profile', username, 'collection'],
    queryFn: async () => {
      const response = await apiClient.get<ApiEnvelope<CollectionItemDTO[]>>(
        `/users/${requireUsername(username)}/collection`
      );
      return response.data.data;
    },
    enabled: Boolean(username && enabled),
    staleTime: 60 * 1000,
  });
}

export function useProfileFriends(username: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['profile', username, 'friends'],
    queryFn: async () => {
      const response = await apiClient.get<ApiEnvelope<FriendshipDTO[]>>(
        `/users/${requireUsername(username)}/friends`
      );
      return response.data.data;
    },
    enabled: Boolean(username && enabled),
    staleTime: 60 * 1000,
  });
}

export function useProfileClubs(username: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['profile', username, 'clubs'],
    queryFn: async () => {
      const response = await apiClient.get<ApiEnvelope<ClubSummaryDTO[]>>(
        `/users/${requireUsername(username)}/clubs`
      );
      return response.data.data;
    },
    enabled: Boolean(username && enabled),
    staleTime: 60 * 1000,
  });
}
