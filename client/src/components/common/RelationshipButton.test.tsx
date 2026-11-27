import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../ui/Toast';
import {
  useAcceptFriendRequest,
  useCancelFriendRequest,
  useRejectFriendRequest,
  useSendFriendRequest,
} from '../../hooks/useFriends';
import type { PublicProfileDTO } from '../../types/api';
import { RelationshipButton } from './RelationshipButton';

const buttonCapture = vi.hoisted(() => ({
  items: [] as Array<{ label: string; onClick?: () => void | Promise<void> }>,
}));

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../ui/Toast', () => ({ useToast: vi.fn() }));
vi.mock('../ui/Button', () => ({
  Button: ({
    children,
    onClick,
  }: {
    children: unknown;
    onClick?: () => void | Promise<void>;
  }) => {
    const label = Array.isArray(children)
      ? children.filter((child): child is string => typeof child === 'string').join('')
      : typeof children === 'string'
        ? children
        : '';
    buttonCapture.items.push({ label, onClick });
    return null;
  },
}));
vi.mock('../../hooks/useFriends', () => ({
  useSendFriendRequest: vi.fn(),
  useAcceptFriendRequest: vi.fn(),
  useRejectFriendRequest: vi.fn(),
  useCancelFriendRequest: vi.fn(),
}));

const user = { id: 'viewer-id', username: 'viewer' };

function makeProfile(
  relationshipState: NonNullable<PublicProfileDTO['viewer']>['relationshipState'],
  friendRequestId?: string
): PublicProfileDTO {
  return {
    id: 'profile-id',
    username: 'reader',
    displayName: 'Reader',
    bio: null,
    avatarUrl: null,
    city: null,
    country: null,
    currentReadingTitle: null,
    currentReadingAuthor: null,
    interests: [],
    isMe: false,
    viewer: {
      relationshipState,
      friendRequestId,
      canMessage: false,
      isBlocked: false,
    },
  };
}

function renderButton(profile: PublicProfileDTO) {
  buttonCapture.items = [];
  return renderToStaticMarkup(
    createElement(
      StaticRouter,
      { location: '/u/reader' },
      createElement(RelationshipButton, { profile })
    )
  );
}

describe('RelationshipButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    buttonCapture.items = [];
    vi.mocked(useAuth).mockReturnValue({ user } as never);
    vi.mocked(useToast).mockReturnValue({
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
    });
    vi.mocked(useSendFriendRequest).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn().mockResolvedValue({ outcome: 'PENDING' }),
    } as never);
    vi.mocked(useAcceptFriendRequest).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn().mockResolvedValue({}),
    } as never);
    vi.mocked(useRejectFriendRequest).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn().mockResolvedValue({}),
    } as never);
    vi.mocked(useCancelFriendRequest).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn().mockResolvedValue({}),
    } as never);
  });

  it('offers sending when there is no relationship', () => {
    renderButton(makeProfile('NONE'));

    expect(buttonCapture.items.map((item) => item.label)).toEqual(['Send friend request']);
  });

  it('offers cancellation for a sent pending request', () => {
    renderButton(makeProfile('OUTGOING_PENDING', 'request-id'));

    expect(buttonCapture.items.map((item) => item.label)).toEqual(['Cancel request']);
  });

  it('offers accept and reject for an incoming pending request', () => {
    renderButton(makeProfile('INCOMING_PENDING', 'request-id'));

    expect(buttonCapture.items.map((item) => item.label)).toEqual(['Accept request', 'Reject']);
  });

  it('shows friendship status without request actions', () => {
    const markup = renderButton(makeProfile('FRIENDS'));

    expect(markup).toContain('Friends');
    expect(markup).not.toContain('Send friend request');
    expect(markup).not.toContain('Accept request');
    expect(markup).not.toContain('Cancel request');
  });

  it('limits guests to the login-gated send action', () => {
    vi.mocked(useAuth).mockReturnValue({ user: null } as never);
    const profile = makeProfile('NONE');
    delete profile.viewer;

    renderButton(profile);

    expect(buttonCapture.items.map((item) => item.label)).toEqual(['Send friend request']);
  });

  it('calls the operation matching each displayed request action', async () => {
    const send = vi.fn().mockResolvedValue({ outcome: 'PENDING' });
    const accept = vi.fn().mockResolvedValue({});
    const reject = vi.fn().mockResolvedValue({});
    const cancel = vi.fn().mockResolvedValue({});
    vi.mocked(useSendFriendRequest).mockReturnValue({ isPending: false, mutateAsync: send } as never);
    vi.mocked(useAcceptFriendRequest).mockReturnValue({ isPending: false, mutateAsync: accept } as never);
    vi.mocked(useRejectFriendRequest).mockReturnValue({ isPending: false, mutateAsync: reject } as never);
    vi.mocked(useCancelFriendRequest).mockReturnValue({ isPending: false, mutateAsync: cancel } as never);

    renderButton(makeProfile('NONE'));
    await buttonCapture.items[0]?.onClick?.();
    renderButton(makeProfile('INCOMING_PENDING', 'request-id'));
    await buttonCapture.items[0]?.onClick?.();
    await buttonCapture.items[1]?.onClick?.();
    renderButton(makeProfile('OUTGOING_PENDING', 'request-id'));
    await buttonCapture.items[0]?.onClick?.();

    expect(send).toHaveBeenCalledWith('profile-id');
    expect(accept).toHaveBeenCalledWith('request-id');
    expect(reject).toHaveBeenCalledWith('request-id');
    expect(cancel).toHaveBeenCalledWith('request-id');
  });
});
