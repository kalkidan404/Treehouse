import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCancelBookRequest } from '../../hooks/useListings';
import {
  useAcceptBookRequest,
  useBookRequests,
  useRejectBookRequest,
} from '../../hooks/useRequests';
import { useToast } from '../../components/ui/Toast';
import type { BookRequestDTO } from '../../types/api';
import RequestsPage from './RequestsPage';

vi.mock('../../hooks/useListings', () => ({
  useCancelBookRequest: vi.fn(),
}));
vi.mock('../../hooks/useRequests', () => ({
  useAcceptBookRequest: vi.fn(),
  useBookRequests: vi.fn(),
  useRejectBookRequest: vi.fn(),
}));
vi.mock('../../components/ui/Toast', () => ({
  useToast: vi.fn(),
}));

const request: BookRequestDTO = {
  id: 'request-id',
  listing: {
    id: 'listing-id',
    title: 'The Borrowed Garden',
    author: 'A. Reader',
    coverThumbUrl: null,
  },
  requester: {
    id: 'requester-id',
    username: 'requester',
    displayName: 'Requesting Reader',
    avatarUrl: null,
  },
  owner: {
    id: 'owner-id',
    username: 'owner',
    displayName: 'Book Owner',
    avatarUrl: null,
  },
  requestedMethod: 'BORROW',
  status: 'PENDING',
  note: 'I would love to read this.',
  createdAt: '2025-01-01T00:00:00.000Z',
  respondedAt: null,
};

function renderPage(direction: 'incoming' | 'outgoing', item: BookRequestDTO) {
  vi.mocked(useBookRequests).mockReturnValue({
    data: { pages: [{ items: [item], nextCursor: null }], pageParams: [undefined] },
    status: 'success',
    refetch: vi.fn(),
    fetchNextPage: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
  } as never);

  return renderToStaticMarkup(
    createElement(
      StaticRouter,
      { location: `/requests?direction=${direction}` },
      createElement(RequestsPage)
    )
  );
}

describe('RequestsPage', () => {
  beforeEach(() => {
    vi.mocked(useAcceptBookRequest).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as never);
    vi.mocked(useRejectBookRequest).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as never);
    vi.mocked(useCancelBookRequest).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as never);
    vi.mocked(useToast).mockReturnValue({
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
    });
  });

  it('shows incoming request details and links with owner actions', () => {
    const markup = renderPage('incoming', request);

    expect(markup).toContain('The Borrowed Garden');
    expect(markup).toContain('A. Reader');
    expect(markup).toContain('I would love to read this.');
    expect(markup).toContain('Requesting Reader');
    expect(markup).toContain('Book Owner');
    expect(markup).toContain('href="/books/listing-id"');
    expect(markup).toContain('href="/u/requester"');
    expect(markup).toContain('href="/u/owner"');
    expect(markup).toContain('Accept request');
    expect(markup).toContain('Decline');
    expect(markup).not.toContain('Cancel request');
  });

  it('allows cancellation only for a pending outgoing request', () => {
    const pendingMarkup = renderPage('outgoing', request);
    const acceptedMarkup = renderPage('outgoing', { ...request, status: 'ACCEPTED' });

    expect(pendingMarkup).toContain('Cancel request');
    expect(pendingMarkup).not.toContain('Accept request');
    expect(acceptedMarkup).not.toContain('Cancel request');
    expect(acceptedMarkup).toContain('Accepted');
  });

  it('keeps declined request history without pending actions', () => {
    const markup = renderPage('incoming', {
      ...request,
      status: 'REJECTED',
      respondedAt: '2025-01-02T00:00:00.000Z',
    });

    expect(markup).toContain('Declined');
    expect(markup).not.toContain('Accept request');
    expect(markup).not.toContain('Cancel request');
  });
});
