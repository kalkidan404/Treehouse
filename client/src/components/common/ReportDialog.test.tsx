// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { apiClient } from '../../lib/axios';
import { ReportDialog } from './ReportDialog';

vi.mock('../../lib/axios', () => ({
  apiClient: { post: vi.fn() },
}));

describe('ReportDialog – T-120 report submission', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it('submits report to /safety/reports and shows confirmation', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { data: { id: 'rep-1' } } } as never);
    render(
      <ReportDialog
        open
        onClose={vi.fn()}
        targetType="LISTING"
        targetId="listing-1"
        targetLabel="this listing"
      />
    );

    fireEvent.change(screen.getByLabelText(/reason/i), { target: { value: 'SPAM' } });
    fireEvent.change(screen.getByLabelText(/additional details/i), {
      target: { value: 'Duplicate ad' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /submit report/i }));
    });

    expect(apiClient.post).toHaveBeenCalledWith('/safety/reports', {
      targetType: 'LISTING',
      targetId: 'listing-1',
      reason: 'SPAM',
      details: 'Duplicate ad',
    });
    await waitFor(() =>
      expect(screen.getByText(/submitted for moderation review/i)).toBeTruthy()
    );
  });

  it('shows duplicate-report message on 409 conflict', async () => {
    vi.mocked(apiClient.post).mockRejectedValue({ response: { status: 409 } });
    render(
      <ReportDialog
        open
        onClose={vi.fn()}
        targetType="USER"
        targetId="user-1"
        targetLabel="@reader"
      />
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /submit report/i }));
    });

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('already have an open report')
    );
  });
});
