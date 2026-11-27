import { ListingSummaryDTO, serializeListingSummary } from './listing.serializer.js';

export interface HomeDTO {
  featuredShelf: ListingSummaryDTO[];
  newArrivals: {
    items: ListingSummaryDTO[];
    localized: boolean;
  };
  availableToBorrow: ListingSummaryDTO[];
  stats?: {
    booksListed: number;
    readers: number;
    clubs: number;
  };
}

export function serializeHome(
  featured: any[],
  arrivals: any[],
  localized: boolean,
  toBorrow: any[],
  stats?: { booksListed: number; readers: number; clubs: number }
): HomeDTO {
  return {
    featuredShelf: featured.map(serializeListingSummary),
    newArrivals: {
      items: arrivals.map(serializeListingSummary),
      localized,
    },
    availableToBorrow: toBorrow.map(serializeListingSummary),
    ...(stats && { stats }),
  };
}
