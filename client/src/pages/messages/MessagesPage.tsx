import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { ArrowLeft, MessageCircle, Send } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Avatar } from '../../components/ui/Avatar';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Textarea';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { ROUTES, LIMITS } from '../../constants';
import { useConversationRealtime, type RealtimeMessage } from '../../hooks/useConversationRealtime';
import {
  useConversations,
  useMarkConversationRead,
  useMessages,
  useSendMessage,
} from '../../hooks/useMessages';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../lib/errors';
import { relativeTime } from '../../lib/format';
import { useToast } from '../../components/ui/Toast';
import type { ConversationSummaryDTO, MessageDTO } from '../../types/api';

interface PendingMessage {
  id: string;
  body: string;
  status: 'sending' | 'failed';
}

function normalizeMessage(message: RealtimeMessage, viewerId: string): MessageDTO {
  return {
    ...message,
    sender: message.sender ?? null,
    isMine: message.sender ? message.sender.id === viewerId : message.isMine,
  };
}

function mergeMessages(...groups: MessageDTO[][]): MessageDTO[] {
  const byId = new Map<string, MessageDTO>();
  for (const message of groups.flat()) {
    byId.set(message.id, message);
  }
  return [...byId.values()].sort((a, b) => {
    const timeDifference = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return timeDifference || a.id.localeCompare(b.id);
  });
}

export default function MessagesPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const conversationsQuery = useConversations();
  const conversations = conversationsQuery.data ?? [];
  const conversation = conversations.find((item) => item.id === conversationId);
  const messagesQuery = useMessages(conversationId ?? null);
  const markRead = useMarkConversationRead();
  const sendMessage = useSendMessage();
  const [liveMessages, setLiveMessages] = useState<MessageDTO[]>([]);
  const [pendingMessage, setPendingMessage] = useState<PendingMessage | null>(null);
  const [draft, setDraft] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [realtimeError, setRealtimeError] = useState<string | null>(null);
  const accessRevokedNotice = Boolean(
    (location.state as { accessRevoked?: boolean } | null)?.accessRevoked
  );
  const messagesRef = useRef<HTMLDivElement>(null);
  const markedConversationRef = useRef<string | null>(null);
  const loadingOlderRef = useRef(false);
  const nearBottomRef = useRef(true);
  const pendingIdRef = useRef(0);
  const messages = useMemo(
    () => mergeMessages(
      messagesQuery.data?.pages.flatMap((page) => page.items) ?? [],
      liveMessages
    ),
    [liveMessages, messagesQuery.data]
  );

  useEffect(() => {
    setLiveMessages([]);
    setPendingMessage(null);
    setDraft('');
    setAnnouncement('');
    setRealtimeError(null);
    markedConversationRef.current = null;
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId || !messagesQuery.data || markedConversationRef.current === conversationId) {
      return;
    }
    markedConversationRef.current = conversationId;
    markRead.mutate(conversationId, {
      onError: (error) => toast.error(getErrorMessage(error)),
    });
  }, [conversationId, markRead, messagesQuery.data, toast]);

  useEffect(() => {
    const container = messagesRef.current;
    if (!container || !conversationId || loadingOlderRef.current) return;
    if (nearBottomRef.current) container.scrollTop = container.scrollHeight;
  }, [conversationId, messages.length]);

  const addLiveMessages = useCallback((incoming: RealtimeMessage[]) => {
    if (!user) return;
    const normalized = incoming.map((message) => normalizeMessage(message, user.id));
    setLiveMessages((current) => mergeMessages(current, normalized));
  }, [user]);

  const handleRealtimeMessage = useCallback((message: RealtimeMessage) => {
    if (!user) return;
    const normalized = normalizeMessage(message, user.id);
    setLiveMessages((current) => mergeMessages(current, [normalized]));
    if (normalized.isMine) {
      setPendingMessage((current) => current?.body === normalized.body ? null : current);
    } else {
      setAnnouncement(
        `${normalized.sender?.displayName ?? 'A reader'} sent a message: ${normalized.body}`
      );
      if (conversationId) {
        markRead.mutate(conversationId, {
          onError: (error) => toast.error(getErrorMessage(error)),
        });
      }
    }
  }, [conversationId, markRead, toast, user]);

  const connected = useConversationRealtime(conversationId ?? null, {
    onMessagesRecovered: (page) => addLiveMessages(page.items),
    onMessage: handleRealtimeMessage,
    onAccessRevoked: () => {
      void conversationsQuery.refetch();
      navigate(ROUTES.MESSAGES, { replace: true, state: { accessRevoked: true } });
    },
    onError: (error) => setRealtimeError(getErrorMessage(error)),
  });

  useEffect(() => {
    if (connected) setRealtimeError(null);
  }, [connected]);

  async function submitMessage(body: string, existingId?: string) {
    const trimmed = body.trim();
    if (
      !conversationId ||
      !trimmed ||
      sendMessage.isPending ||
      (!existingId && pendingMessage?.status === 'failed') ||
      conversation?.isReadOnly
    ) return;
    const pendingId = existingId ?? `pending-${Date.now()}-${++pendingIdRef.current}`;
    setPendingMessage({ id: pendingId, body: trimmed, status: 'sending' });
    try {
      const sent = await sendMessage.mutateAsync({ conversationId, body: trimmed });
      setLiveMessages((current) => mergeMessages(current, [sent]));
      setPendingMessage((current) => current?.id === pendingId ? null : current);
    } catch (error) {
      setPendingMessage((current) =>
        current?.id === pendingId ? { ...current, status: 'failed' } : current
      );
      toast.error(getErrorMessage(error));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim()) {
      void submitMessage(draft);
      setDraft('');
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (draft.trim()) {
        void submitMessage(draft);
        setDraft('');
      }
    }
  }

  async function loadOlderMessages() {
    if (!messagesQuery.hasNextPage || messagesQuery.isFetchingNextPage || loadingOlderRef.current) {
      return;
    }
    const container = messagesRef.current;
    const previousHeight = container?.scrollHeight ?? 0;
    const previousTop = container?.scrollTop ?? 0;
    loadingOlderRef.current = true;
    try {
      await messagesQuery.fetchNextPage();
      const restoreScrollPosition = () => {
        if (container) {
          container.scrollTop = previousTop + container.scrollHeight - previousHeight;
        }
        loadingOlderRef.current = false;
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(restoreScrollPosition);
      else restoreScrollPosition();
    } catch {
      loadingOlderRef.current = false;
    }
  }

  function handleMessagesScroll() {
    const container = messagesRef.current;
    if (!container) return;
    nearBottomRef.current =
      container.scrollHeight - container.scrollTop - container.clientHeight < 80;
    if (container.scrollTop < 24 && messagesQuery.hasNextPage) {
      void loadOlderMessages();
    }
  }

  const renderConversationList = () => {
    if (conversationsQuery.isPending) {
      return <LoadingState label="Loading conversations…" className="py-12" />;
    }
    if (conversationsQuery.isError) {
      return (
        <ErrorState
          message="Couldn't load your conversations."
          onRetry={() => conversationsQuery.refetch()}
          className="py-12"
        />
      );
    }
    if (conversations.length === 0) {
      return (
        <EmptyState
          title="No conversations yet."
          description="Messaging opens after a book request or friendship is accepted."
          action={
            <Link
              to={ROUTES.EXPLORE}
              className="btn-primary inline-flex h-10 items-center rounded-md px-5 text-sm"
            >
              Explore books
            </Link>
          }
          className="py-12"
        />
      );
    }
    return (
      <ul className="divide-y divide-[var(--border)]">
        {conversations.map((item) => (
          <li key={item.id}>
            <ConversationListItem
              conversation={item}
              selected={item.id === conversationId}
            />
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-3 py-5 sm:px-6 sm:py-8">
      <header className="mb-5">
        <h1 className="font-serif text-3xl text-[var(--text-main)]">Messages</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Private conversations with readers in your Treehouse.
        </p>
        {accessRevokedNotice && (
          <p role="alert" className="mt-3 rounded-md bg-[var(--error)] px-3 py-2 text-sm text-[var(--error-text)]">
            You no longer have access to this conversation.
          </p>
        )}
      </header>

      <div className="card grid h-[min(74vh,760px)] min-h-[30rem] min-w-0 grid-cols-1 overflow-hidden md:grid-cols-[18rem_minmax(0,1fr)]">
        <aside
          aria-label="Conversations"
          className={`min-h-0 min-w-0 flex-col overflow-y-auto border-[var(--border)] bg-[var(--surface)] ${
            conversationId ? 'hidden md:flex md:border-r' : 'flex'
          }`}
        >
          <div className="sticky top-0 z-10 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-4">
            <h2 className="font-serif text-xl text-[var(--text-main)]">Conversations</h2>
          </div>
          {renderConversationList()}
        </aside>

        <section
          aria-label={conversation ? `Conversation with ${conversation.name}` : 'Message thread'}
          className={`min-h-0 min-w-0 flex-col bg-[var(--background)] ${
            conversationId ? 'flex' : 'hidden md:flex'
          }`}
        >
          {conversationId && conversation ? (
            <ConversationThread
              conversation={conversation}
              messages={messages}
              pendingMessage={pendingMessage}
              draft={draft}
              setDraft={setDraft}
              onSubmit={handleSubmit}
              onKeyDown={handleComposerKeyDown}
              onRetry={() => pendingMessage && void submitMessage(pendingMessage.body, pendingMessage.id)}
              isSending={sendMessage.isPending || pendingMessage?.status === 'failed'}
              isLoading={messagesQuery.isPending}
              isError={messagesQuery.isError}
              onRetryHistory={() => messagesQuery.refetch()}
              hasOlder={Boolean(messagesQuery.hasNextPage)}
              isLoadingOlder={messagesQuery.isFetchingNextPage}
              isOlderError={messagesQuery.isFetchNextPageError}
              onLoadOlder={() => void loadOlderMessages()}
              onScroll={handleMessagesScroll}
              messagesRef={messagesRef}
              connected={connected}
              realtimeError={realtimeError}
              announcement={announcement}
            />
          ) : conversationId && conversationsQuery.isPending ? (
            <LoadingState label="Loading conversation…" className="flex-1" />
          ) : conversationId ? (
            <ErrorState
              message="This conversation is unavailable."
              onRetry={() => conversationsQuery.refetch()}
              className="flex-1"
            />
          ) : (
            <EmptyState
              title="Choose a conversation"
              description="Your messages with other readers will appear here."
              icon={<MessageCircle size={34} />}
              className="flex-1"
            />
          )}
        </section>
      </div>
    </div>
  );
}

function ConversationListItem({
  conversation,
  selected,
}: {
  conversation: ConversationSummaryDTO;
  selected: boolean;
}) {
  const preview = conversation.lastMessage
    ? `${conversation.lastMessage.senderName ? `${conversation.lastMessage.senderName}: ` : ''}${conversation.lastMessage.body}`
    : 'No messages yet';

  return (
    <Link
      to={ROUTES.CONVERSATION(conversation.id)}
      aria-current={selected ? 'page' : undefined}
      className={`flex min-w-0 items-center gap-3 px-3 py-3 transition-colors hover:bg-[var(--surface-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)] ${
        selected ? 'bg-[var(--surface-elevated)]' : ''
      }`}
    >
      <Avatar src={conversation.avatarUrl} alt={conversation.name} size="md" />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center justify-between gap-2">
          <span className="truncate text-sm font-medium text-[var(--text-main)]">
            {conversation.name}
          </span>
          {conversation.unreadCount > 0 && (
            <span
              role="status"
              aria-label={`${conversation.unreadCount} unread messages`}
              className="shrink-0"
            >
              <Badge variant="primary">
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </Badge>
            </span>
          )}
        </span>
        {conversation.otherUser && (
          <span className="block truncate text-xs text-[var(--secondary-text)]">
            @{conversation.otherUser.username}
          </span>
        )}
        <span className="mt-1 block truncate text-xs text-[var(--text-muted)]">{preview}</span>
        {conversation.lastMessage && (
          <time
            dateTime={conversation.lastMessage.createdAt}
            className="mt-1 block text-[10px] text-[var(--secondary-text)]"
          >
            {relativeTime(conversation.lastMessage.createdAt)}
          </time>
        )}
      </span>
    </Link>
  );
}

function ConversationThread({
  conversation,
  messages,
  pendingMessage,
  draft,
  setDraft,
  onSubmit,
  onKeyDown,
  onRetry,
  isSending,
  isLoading,
  isError,
  onRetryHistory,
  hasOlder,
  isLoadingOlder,
  isOlderError,
  onLoadOlder,
  onScroll,
  messagesRef,
  connected,
  realtimeError,
  announcement,
}: {
  conversation: ConversationSummaryDTO;
  messages: MessageDTO[];
  pendingMessage: PendingMessage | null;
  draft: string;
  setDraft: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onRetry: () => void;
  isSending: boolean;
  isLoading: boolean;
  isError: boolean;
  onRetryHistory: () => void;
  hasOlder: boolean;
  isLoadingOlder: boolean;
  isOlderError: boolean;
  onLoadOlder: () => void;
  onScroll: () => void;
  messagesRef: RefObject<HTMLDivElement>;
  connected: boolean;
  realtimeError: string | null;
  announcement: string;
}) {
  const navigate = useNavigate();
  const profileLink = conversation.type === 'PRIVATE' && conversation.otherUser
    ? ROUTES.PROFILE(conversation.otherUser.username)
    : conversation.type === 'CLUB' && conversation.club
      ? ROUTES.CLUB_SPACE(conversation.club.id)
      : null;

  return (
    <>
      <header className="flex min-w-0 items-center gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-3 sm:px-5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="md:hidden !h-10 !w-10 !p-0"
          aria-label="Back to conversations"
          onClick={() => navigate(ROUTES.MESSAGES)}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Button>
        <Avatar src={conversation.avatarUrl} alt={conversation.name} size="md" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-serif text-lg text-[var(--text-main)]">
            {profileLink ? (
              <Link to={profileLink} className="hover:text-[var(--primary)]">
                {conversation.name}
              </Link>
            ) : conversation.name}
          </h2>
          {conversation.otherUser && (
            <p className="truncate text-xs text-[var(--text-muted)]">
              @{conversation.otherUser.username}
            </p>
          )}
        </div>
        <span className="hidden shrink-0 items-center gap-1.5 text-xs text-[var(--text-muted)] sm:flex">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${connected ? 'bg-[var(--success-text)]' : 'bg-[var(--secondary-text)]'}`}
          />
          {connected ? 'Connected' : 'Reconnecting'}
        </span>
      </header>

      {realtimeError && (
        <p role="status" className="border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs text-[var(--text-muted)]">
          Live updates are unavailable. Messages will appear when the connection recovers.
        </p>
      )}
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>

      <div
        ref={messagesRef}
        role="log"
        aria-label="Messages"
        aria-live="off"
        onScroll={onScroll}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5"
      >
        {isLoading ? (
          <LoadingState label="Loading messages…" className="py-10" />
        ) : isError ? (
          <ErrorState message="Couldn't load this conversation." onRetry={onRetryHistory} className="py-10" />
        ) : (
          <>
            {hasOlder && (
              <div className="mb-4 text-center">
                {isOlderError && (
                  <p role="alert" className="mb-2 text-xs text-[var(--error-text)]">
                    Couldn't load older messages.
                  </p>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  loading={isLoadingOlder}
                  onClick={onLoadOlder}
                >
                  Load older messages
                </Button>
              </div>
            )}
            {messages.length === 0 && !pendingMessage ? (
              <p className="py-10 text-center text-sm text-[var(--text-muted)]">
                Start the conversation with {conversation.name}.
              </p>
            ) : (
              <ol className="flex flex-col gap-3">
                {messages.map((message) => (
                  <li key={message.id}>
                    <MessageBubble message={message} />
                  </li>
                ))}
                {pendingMessage && (
                  <li key={pendingMessage.id}>
                    <div className="flex justify-end">
                      <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-[var(--primary)] px-3 py-2 text-[var(--background)] sm:max-w-[75%]">
                        <p className="whitespace-pre-wrap break-words text-sm">{pendingMessage.body}</p>
                        <div className="mt-1 flex items-center justify-end gap-2 text-[10px]">
                          {pendingMessage.status === 'sending' ? (
                            <span role="status">Sending…</span>
                          ) : (
                            <>
                              <span className="text-[var(--error-text)]">Not sent</span>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="!h-7 !px-2 text-[var(--background)] underline"
                                onClick={onRetry}
                              >
                                Retry
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                )}
              </ol>
            )}
          </>
        )}
      </div>

      {conversation.isReadOnly ? (
        <div className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-4 text-center text-sm text-[var(--text-muted)]">
          This conversation is read-only.
        </div>
      ) : (
        <form
          onSubmit={onSubmit}
          className="border-t border-[var(--border)] bg-[var(--surface)] p-3 sm:p-4"
        >
          <label htmlFor="message-composer" className="sr-only">Write a message</label>
          <div className="flex items-end gap-2">
            <Textarea
              id="message-composer"
              aria-label="Write a message"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
              maxLength={LIMITS.MESSAGE_MAX}
              rows={2}
              placeholder={`Message ${conversation.name}…`}
              disabled={isSending}
              className="min-h-[3rem] max-h-32 flex-1 resize-y"
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              aria-label="Send message"
              disabled={!draft.trim() || isSending}
              loading={isSending}
              className="!h-12 !w-12 !shrink-0 !px-0"
            >
              {!isSending && <Send size={17} aria-hidden="true" />}
            </Button>
          </div>
          <div className="mt-1 flex min-h-4 items-center justify-between gap-2">
            <p className="text-[10px] text-[var(--secondary-text)]">
              Enter to send · Shift+Enter for a new line
            </p>
            {draft.length > 1800 && (
              <p
                role="status"
                aria-live="polite"
                className="text-[10px] text-[var(--text-muted)]"
              >
                {draft.length}/{LIMITS.MESSAGE_MAX}
              </p>
            )}
          </div>
        </form>
      )}
    </>
  );
}

function MessageBubble({ message }: { message: MessageDTO }) {
  return (
    <div className={`flex ${message.isMine ? 'justify-end' : 'justify-start'}`}>
      <article
        className={`max-w-[88%] min-w-0 rounded-2xl px-3 py-2 sm:max-w-[75%] ${
          message.isMine
            ? 'rounded-br-sm bg-[var(--primary)] text-[var(--background)]'
            : 'rounded-bl-sm bg-[var(--surface-elevated)] text-[var(--text-main)]'
        }`}
      >
        {!message.isMine && message.sender && (
          <p className="mb-1 text-[10px] font-medium opacity-75">{message.sender.displayName}</p>
        )}
        <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>
        <time
          dateTime={message.createdAt}
          className="mt-1 block text-right text-[10px] opacity-70"
        >
          {new Date(message.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
        </time>
      </article>
    </div>
  );
}
