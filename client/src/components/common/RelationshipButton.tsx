import { useState } from 'react';
import { Check, UserPlus } from 'lucide-react';
import { AuthModal } from './AuthModal';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { useAuth } from '../../context/AuthContext';
import {
  useAcceptFriendRequest,
  useCancelFriendRequest,
  useRejectFriendRequest,
  useSendFriendRequest,
} from '../../hooks/useFriends';
import { getErrorMessage } from '../../lib/errors';
import type { PublicProfileDTO } from '../../types/api';

export function RelationshipButton({ profile }: { profile: PublicProfileDTO }) {
  const { user } = useAuth();
  const toast = useToast();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const sendRequest = useSendFriendRequest();
  const acceptRequest = useAcceptFriendRequest();
  const rejectRequest = useRejectFriendRequest();
  const cancelRequest = useCancelFriendRequest();
  const relationship = user ? profile.viewer?.relationshipState ?? 'NONE' : 'NONE';
  const requestId = profile.viewer?.friendRequestId;
  const actionPending =
    sendRequest.isPending ||
    acceptRequest.isPending ||
    rejectRequest.isPending ||
    cancelRequest.isPending;

  async function send() {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    try {
      const result = await sendRequest.mutateAsync(profile.id);
      toast.success(
        result.outcome === 'FRIENDS'
          ? "You're now friends."
          : 'Friend request sent.'
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function accept() {
    if (!user || !requestId) return;
    try {
      await acceptRequest.mutateAsync(requestId);
      toast.success("You're now friends.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function reject() {
    if (!user || !requestId) return;
    try {
      await rejectRequest.mutateAsync(requestId);
      toast.success('Friend request declined.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function cancel() {
    if (!user || !requestId) return;
    try {
      await cancelRequest.mutateAsync(requestId);
      toast.success('Friend request cancelled.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {relationship === 'NONE' && (
          <Button
            variant="primary"
            loading={sendRequest.isPending}
            disabled={actionPending && !sendRequest.isPending}
            onClick={send}
          >
            <UserPlus size={16} aria-hidden="true" />
            Send friend request
          </Button>
        )}
        {relationship === 'OUTGOING_PENDING' && (
          requestId ? (
            <Button
              variant="outline"
              loading={cancelRequest.isPending}
              disabled={actionPending && !cancelRequest.isPending}
              onClick={cancel}
            >
              Cancel request
            </Button>
          ) : (
            <span role="status" className="text-sm text-[var(--text-muted)]">
              Request sent
            </span>
          )
        )}
        {relationship === 'INCOMING_PENDING' && (
          requestId ? (
            <>
              <Button
                variant="primary"
                loading={acceptRequest.isPending}
                disabled={actionPending && !acceptRequest.isPending}
                onClick={accept}
              >
                Accept request
              </Button>
              <Button
                variant="outline"
                loading={rejectRequest.isPending}
                disabled={actionPending && !rejectRequest.isPending}
                onClick={reject}
              >
                Reject
              </Button>
            </>
          ) : (
            <span role="status" className="text-sm text-[var(--text-muted)]">
              Request received
            </span>
          )
        )}
        {relationship === 'FRIENDS' && (
          <span
            role="status"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--success-text)] px-3 py-1.5 text-sm text-[var(--success-text)]"
          >
            <Check size={15} aria-hidden="true" />
            Friends
          </span>
        )}
      </div>
      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </>
  );
}
