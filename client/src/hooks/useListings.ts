import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiClient } from '../lib/axios';
import type {
  ApiEnvelope,
  ListingDetailDTO,
  ListingConditionDTO,
  ListingMethodDTO,
  ListingSummaryDTO,
  PaginatedResponse,
} from '../types/api';

export type ListingMethod = ListingMethodDTO;
export type ListingCondition = ListingConditionDTO;

export interface ListingInput {
  title: string;
  author: string;
  isbn?: string | null;
  genreId: number;
  description?: string | null;
  condition: ListingCondition;
  methods: ListingMethod[];
}

export interface ListingSearchParams {
  q?: string;
  genre?: string;
  author?: string;
  country?: string;
  city?: string;
  availability?: 'AVAILABLE' | 'UNAVAILABLE';
  method?: string;
  sort?: 'newest' | 'title';
  limit?: number;
}

async function fetchListings(
  params: ListingSearchParams,
  cursor?: string
): Promise<PaginatedResponse<ListingSummaryDTO>> {
  const searchParams: Record<string, string> = {};
  if (params.q)            searchParams.q = params.q;
  if (params.genre)        searchParams.genre = params.genre;
  if (params.author)       searchParams.author = params.author;
  if (params.country)      searchParams.country = params.country;
  if (params.city)         searchParams.city = params.city;
  if (params.availability) searchParams.availability = params.availability;
  if (params.method)       searchParams.method = params.method;
  if (params.sort)         searchParams.sort = params.sort;
  if (params.limit)        searchParams.limit = String(params.limit);
  if (cursor)              searchParams.cursor = cursor;

  const res = await apiClient.get<ApiEnvelope<PaginatedResponse<ListingSummaryDTO>>>(
    '/discovery/listings',
    { params: searchParams }
  );
  if (!res.data?.data || !Array.isArray(res.data.data.items)) {
    throw new Error('Invalid listings response from API.');
  }
  return res.data.data;
}

/**
 * Infinite query for the Explore page.
 * Query key includes all filters so changing any filter starts fresh.
 */
export function useListingSearch(params: ListingSearchParams) {
  return useInfiniteQuery({
    queryKey: ['listings', params],
    queryFn: ({ pageParam }) =>
      fetchListings(params, pageParam as string | undefined),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    staleTime: 60 * 1000,
  });
}

/** All items flattened across all loaded pages */
export function flattenListings(
  data: ReturnType<typeof useListingSearch>['data']
): ListingSummaryDTO[] {
  if (!data) return [];
  return data.pages.flatMap((p) => p.items);
}

export function useListing(id: string | undefined) {
  return useQuery({
    queryKey: ['listing', id],
    queryFn: async () => {
      const res = await apiClient.get<ApiEnvelope<ListingDetailDTO>>(`/listings/${id}`);
      return res.data.data;
    },
    enabled: Boolean(id),
  });
}

export function useMyListings() {
  return useQuery({
    queryKey: ['my-listings'],
    queryFn: async () => {
      const res = await apiClient.get<ApiEnvelope<ListingSummaryDTO[]>>('/users/me/listings');
      return res.data.data;
    },
  });
}

export function useCreateListing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ListingInput) => {
      const res = await apiClient.post<ApiEnvelope<ListingDetailDTO>>('/listings', input);
      return res.data.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-listings'] }),
  });
}

export function useUpdateListing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: Partial<ListingInput> }) => {
      const res = await apiClient.patch<ApiEnvelope<ListingDetailDTO>>(`/listings/${id}`, input);
      return res.data.data;
    },
    onSuccess: (listing) => {
      queryClient.setQueryData(['listing', listing.id], listing);
      return queryClient.invalidateQueries({ queryKey: ['my-listings'] });
    },
  });
}

export function useDeleteListing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/listings/${id}`);
    },
    onSuccess: (_result, id) => {
      queryClient.removeQueries({ queryKey: ['listing', id] });
      return queryClient.invalidateQueries({ queryKey: ['my-listings'] });
    },
  });
}

export function useSetAvailability() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      availability,
    }: {
      id: string;
      availability: 'AVAILABLE' | 'UNAVAILABLE';
    }) => {
      const res = await apiClient.patch<ApiEnvelope<ListingDetailDTO>>(
        `/listings/${id}/availability`,
        { availability }
      );
      return res.data.data;
    },
    onMutate: async ({ id, availability }) => {
      await queryClient.cancelQueries({ queryKey: ['my-listings'] });
      const previousListings = queryClient.getQueryData<ListingSummaryDTO[]>(['my-listings']);
      queryClient.setQueryData<ListingSummaryDTO[]>(['my-listings'], (listings) =>
        listings?.map((listing) =>
          listing.id === id ? { ...listing, availability } : listing
        )
      );
      return { previousListings };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousListings) {
        queryClient.setQueryData(['my-listings'], context.previousListings);
      }
    },
    onSettled: (listing) => {
      if (listing) queryClient.setQueryData(['listing', listing.id], listing);
      return queryClient.invalidateQueries({ queryKey: ['my-listings'] });
    },
  });
}

export function useUploadListingImage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File }) => {
      const body = new FormData();
      body.append('file', file);
      const res = await apiClient.post<
        ApiEnvelope<{ id: string; url: string; thumbUrl: string }>
      >(
        `/listings/${id}/images`,
        body,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      return res.data.data;
    },
    onSuccess: (_image, { id }) => queryClient.invalidateQueries({ queryKey: ['listing', id] }),
  });
}

export function useReorderListingImages() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, imageIds }: { id: string; imageIds: string[] }) => {
      await apiClient.put(`/listings/${id}/images/order`, { imageIds });
    },
    onSuccess: (_result, { id }) => queryClient.invalidateQueries({ queryKey: ['listing', id] }),
  });
}

export function useRemoveListingImage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, imageId }: { id: string; imageId: string }) => {
      await apiClient.delete(`/listings/${id}/images/${imageId}`);
    },
    onSuccess: (_result, { id }) => queryClient.invalidateQueries({ queryKey: ['listing', id] }),
  });
}

export function useCreateBookRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      listingId,
      requestedMethod,
      note,
    }: {
      listingId: string;
      requestedMethod: 'BORROW' | 'SWAP' | 'BUY' | 'RENT';
      note?: string;
    }) => {
      const res = await apiClient.post<ApiEnvelope<{ id: string }>>(
        `/listings/${listingId}/requests`,
        { requestedMethod, note }
      );
      return res.data.data;
    },
    onSuccess: (_request, { listingId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['listing', listingId] }),
        queryClient.invalidateQueries({ queryKey: ['requests'] }),
      ]),
  });
}

export function useCancelBookRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ listingId, requestId }: { listingId: string; requestId: string }) => {
      await apiClient.post(`/requests/${requestId}/cancel`);
      return listingId;
    },
    onSuccess: (listingId) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['listing', listingId] }),
        queryClient.invalidateQueries({ queryKey: ['requests'] }),
      ]),
  });
}
