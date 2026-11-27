import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { LoadMoreButton } from '../../components/common/LoadMoreButton';
import { apiClient } from '../../lib/axios';
import { relativeTime } from '../../lib/format';
import type { ApiEnvelope, PaginatedResponse } from '../../types/api';

type ReportStatus = 'OPEN' | 'RESOLVED' | 'DISMISSED';
type ResolveAction = 'DISMISS' | 'HIDE_LISTING' | 'SUSPEND_USER' | 'NONE';

export interface AdminReportDTO {
  id: string;
  targetType: 'LISTING' | 'USER' | 'CLUB';
  target: {
    id: string;
    label: string;
  };
  reason: string;
  details?: string | null;
  status: ReportStatus;
  resolution?: string;
  resolvedAt?: string | null;
  createdAt: string;
  reporter?: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
  } | null;
}

export default function AdminReportsPage() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'ALL'>('OPEN');

  const reportsQuery = useInfiniteQuery({
    queryKey: ['admin', 'reports', statusFilter],
    queryFn: async ({ pageParam }) => {
      const params: Record<string, string> = { limit: '24' };
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (pageParam) params.cursor = pageParam;
      const res = await apiClient.get<ApiEnvelope<PaginatedResponse<AdminReportDTO>>>(
        '/admin/reports',
        { params }
      );
      return res.data.data;
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const resolveMutation = useMutation({
    mutationFn: async ({ reportId, action }: { reportId: string; action: ResolveAction }) => {
      await apiClient.post(`/admin/reports/${reportId}/resolve`, { action });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'reports'] });
    },
  });

  const reports = reportsQuery.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <main id="main-content" className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 font-serif text-3xl text-[var(--text-main)]">
            <ShieldAlert size={26} className="text-[var(--primary)]" aria-hidden="true" />
            Moderation Reports
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Review reports for listings, readers, and clubs.
          </p>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-xs text-[var(--text-muted)]">Status</span>
          <select
            aria-label="Filter reports by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ReportStatus | 'ALL')}
            className="input-base h-10 rounded-md px-3 text-sm"
          >
            <option value="OPEN">Open</option>
            <option value="RESOLVED">Resolved</option>
            <option value="DISMISSED">Dismissed</option>
            <option value="ALL">All</option>
          </select>
        </label>
      </header>

      {resolveMutation.isError && (
        <p role="alert" className="mb-4 rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">
          Could not resolve report. Please try again.
        </p>
      )}

      {reportsQuery.isPending ? (
        <LoadingState label="Loading moderation reports…" />
      ) : reportsQuery.isError ? (
        <ErrorState
          message="Couldn't load moderation reports."
          onRetry={() => void reportsQuery.refetch()}
        />
      ) : reports.length === 0 ? (
        <EmptyState
          title="No reports in this queue."
          description="When members flag listings, profiles, or clubs, they will appear here."
        />
      ) : (
        <>
          <ul className="space-y-4" aria-label="Moderation reports list">
            {reports.map((report) => (
              <li key={report.id}>
                <article className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="muted">{report.targetType}</Badge>
                        <Badge variant={report.status === 'OPEN' ? 'primary' : 'default'}>
                          {report.status}
                        </Badge>
                        <span className="text-xs text-[var(--text-muted)]">
                          {relativeTime(report.createdAt)}
                        </span>
                      </div>
                      <h2 className="mt-2 font-serif text-lg text-[var(--text-main)]">
                        {report.reason}
                      </h2>
                      {report.target.label && (
                        <p className="mt-1 text-sm font-medium text-[var(--text-main)]">
                          {report.target.label}
                        </p>
                      )}
                      {report.details && (
                        <p className="mt-1 text-sm text-[var(--text-muted)]">{report.details}</p>
                      )}
                      <p className="mt-2 text-xs text-[var(--text-muted)]">
                        Target ID: <code>{report.target.id}</code>
                        {report.reporter && ` · Reported by @${report.reporter.username}`}
                      </p>
                    </div>

                    {report.status === 'OPEN' && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={resolveMutation.isPending}
                          onClick={() =>
                            resolveMutation.mutate({ reportId: report.id, action: 'DISMISS' })
                          }
                        >
                          Dismiss
                        </Button>
                        {report.targetType === 'LISTING' && (
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={resolveMutation.isPending}
                            onClick={() =>
                              resolveMutation.mutate({
                                reportId: report.id,
                                action: 'HIDE_LISTING',
                              })
                            }
                          >
                            Hide listing
                          </Button>
                        )}
                        {report.targetType === 'USER' && (
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={resolveMutation.isPending}
                            onClick={() =>
                              resolveMutation.mutate({
                                reportId: report.id,
                                action: 'SUSPEND_USER',
                              })
                            }
                          >
                            Suspend user
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={resolveMutation.isPending}
                          onClick={() =>
                            resolveMutation.mutate({ reportId: report.id, action: 'NONE' })
                          }
                        >
                          Mark resolved
                        </Button>
                      </div>
                    )}
                  </div>
                </article>
              </li>
            ))}
          </ul>
          <LoadMoreButton
            onLoadMore={() => { void reportsQuery.fetchNextPage(); }}
            isLoading={reportsQuery.isFetchingNextPage}
            hasMore={Boolean(reportsQuery.hasNextPage)}
            label="Load more reports"
          />
        </>
      )}
    </main>
  );
}
