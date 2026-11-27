import { useState } from 'react';
import { Flag } from 'lucide-react';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { FormField } from '../ui/FormField';
import { Textarea } from '../ui/Textarea';
import { apiClient } from '../../lib/axios';

export type ReportTargetType = 'LISTING' | 'USER' | 'CLUB';
export type ReportReason =
  | 'SPAM'
  | 'INAPPROPRIATE'
  | 'HARASSMENT'
  | 'FAKE_OR_MISLEADING'
  | 'OTHER';

const REASON_OPTIONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'SPAM', label: 'Spam or commercial promotion' },
  { value: 'INAPPROPRIATE', label: 'Inappropriate content' },
  { value: 'HARASSMENT', label: 'Harassment or abusive behavior' },
  { value: 'FAKE_OR_MISLEADING', label: 'Fake or misleading information' },
  { value: 'OTHER', label: 'Other' },
];

export function ReportDialog({
  open,
  onClose,
  targetType,
  targetId,
  targetLabel,
}: {
  open: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
}) {
  const [reason, setReason] = useState<ReportReason>('INAPPROPRIATE');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiClient.post('/safety/reports', {
        targetType,
        targetId,
        reason,
        details: details.trim() || null,
      });
      setSubmitted(true);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      setError(
        status === 409
          ? 'You already have an open report for this item.'
          : 'Could not submit report. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleClose() {
    setError(null);
    setSubmitted(false);
    setDetails('');
    onClose();
  }

  return (
    <Dialog open={open} onClose={handleClose} title={`Report ${targetLabel}`}>
      {submitted ? (
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-main)]">
            Thank you. Your report has been submitted for moderation review.
          </p>
          <div className="flex justify-end">
            <Button variant="primary" onClick={handleClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <FormField label="Reason" htmlFor="report-reason" required>
            <select
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value as ReportReason)}
              className="input-base h-10 w-full rounded-md px-3 text-sm"
            >
              {REASON_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Additional details (optional)" htmlFor="report-details">
            <Textarea
              id="report-details"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Provide any context that helps our moderation team…"
            />
          </FormField>

          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={handleClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              <Flag size={14} aria-hidden="true" />
              <span className="ml-1.5">{submitting ? 'Submitting…' : 'Submit report'}</span>
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
