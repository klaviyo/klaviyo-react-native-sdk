import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type {
  InboxMessage,
  InboxPage,
  InboxPushContent,
} from 'klaviyo-react-native-sdk';

import { InboxScreen } from '../InboxScreen';
import { MockInboxError } from '../MockInboxError';
import { InboxTestIDs } from '../testIDs';

// A controllable fake of the wrapper's public inbox surface. The screen may
// only use these calls, so anything else is not mocked on purpose.
const mockFetchPage = jest.fn<Promise<InboxPage>, [unknown]>();
const mockFetchUnreadCount = jest.fn<Promise<number>, []>();
const mockUpdateMessageState = jest.fn<Promise<boolean>, [string, string]>();
const mockSubscribe = jest.fn((_handler: () => void) => {
  return () => {
    changeHandler = null;
  };
});
let changeHandler: (() => void) | null = null;

jest.mock(
  'klaviyo-react-native-sdk',
  () => ({
    InboxError: require('../MockInboxError').MockInboxError,
    InboxErrorCode: {
      StorageFailure: 'INBOX_STORAGE_FAILURE',
      InvalidCursor: 'INBOX_INVALID_CURSOR',
      Unavailable: 'INBOX_UNAVAILABLE',
    },
    InboxReadFilter: { All: 'all', Unread: 'unread', Read: 'read' },
    InboxArchiveFilter: { Active: 'active', Archived: 'archived', All: 'all' },
    Klaviyo: {
      fetchPage: (options: unknown) => mockFetchPage(options),
      fetchUnreadCount: () => mockFetchUnreadCount(),
      updateMessageState: (id: string, state: string) =>
        mockUpdateMessageState(id, state),
      subscribe: (handler: () => void) => mockSubscribe(handler),
    },
  }),
  { virtual: true }
);

// AppState is absent in this jest preset; the hook treats it as optional and
// skips the foreground refetch, so no mock is needed here.

function message(overrides: Partial<InboxMessage> = {}): InboxMessage {
  return {
    id: 'msg-1',
    type: 'push',
    content: pushContent(),
    title: 'First message',
    body: 'Hello there',
    defaultDestination: { type: 'open_app' },
    sentAt: Date.UTC(2026, 10, 20, 9, 59, 0),
    delivery: 'captured',
    state: { isRead: false, isArchived: false },
    attribution: {},
    ...overrides,
  };
}

function pushContent(
  overrides: Partial<InboxPushContent> = {}
): InboxPushContent {
  return {
    type: 'push',
    actions: [],
    customData: {},
    receivedAt: Date.UTC(2026, 10, 20, 10, 0, 0),
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  changeHandler = null;
  mockSubscribe.mockImplementation((handler) => {
    changeHandler = handler;
    return () => {
      changeHandler = null;
    };
  });
  mockFetchUnreadCount.mockResolvedValue(0);
  mockUpdateMessageState.mockResolvedValue(true);
});

describe('InboxScreen', () => {
  it('fetches the first page on mount and renders a message row', async () => {
    mockFetchPage.mockResolvedValue({
      messages: [message()],
      nextCursor: 'cursor-2',
    });

    await render(<InboxScreen />);

    expect(await screen.findByText('First message')).toBeTruthy();
    expect(mockFetchPage).toHaveBeenCalledWith(
      expect.objectContaining({ readFilter: 'all', archiveFilter: 'active' })
    );
    // The first page sends no cursor; only a next-page fetch does.
    expect(mockFetchPage.mock.calls[0]?.[0]).not.toHaveProperty('cursor');
    expect(screen.getByTestId(InboxTestIDs.pageHeader(1))).toBeTruthy();
    expect(screen.getByTestId(InboxTestIDs.readToggle('msg-1'))).toBeTruthy();
    expect(
      screen.getByTestId(InboxTestIDs.archiveToggle('msg-1'))
    ).toBeTruthy();
  });

  it('shows a helpful empty state when nothing has been captured', async () => {
    mockFetchPage.mockResolvedValue({ messages: [] });

    await render(<InboxScreen />);

    const empty = await screen.findByTestId(InboxTestIDs.EMPTY);
    expect(empty).toHaveTextContent(/fetchPage returns an empty page/);
  });

  it('shows a fetch failure', async () => {
    mockFetchPage.mockRejectedValue(new Error('store unavailable'));

    await render(<InboxScreen />);

    const error = await screen.findByTestId(InboxTestIDs.ERROR);
    expect(error).toHaveTextContent('store unavailable');
  });

  it('labels the state buttons with the change a tap makes, not current state', async () => {
    mockFetchPage.mockResolvedValue({
      messages: [message({ state: { isRead: true, isArchived: true } })],
    });

    await render(<InboxScreen />);

    expect(await screen.findByText('Mark unread')).toBeTruthy();
    expect(await screen.findByText('Unarchive')).toBeTruthy();
  });

  it('applies read and archive changes through updateMessageState', async () => {
    mockFetchPage.mockResolvedValue({ messages: [message()] });

    await render(<InboxScreen />);

    fireEvent.press(
      await screen.findByTestId(InboxTestIDs.readToggle('msg-1'))
    );
    await waitFor(() =>
      expect(mockUpdateMessageState).toHaveBeenCalledWith('msg-1', 'read')
    );

    fireEvent.press(
      await screen.findByTestId(InboxTestIDs.archiveToggle('msg-1'))
    );
    await waitFor(() =>
      expect(mockUpdateMessageState).toHaveBeenCalledWith('msg-1', 'archived')
    );
  });

  it('shows a state notice when the message is no longer stored', async () => {
    mockFetchPage.mockResolvedValue({ messages: [message()] });
    mockUpdateMessageState.mockResolvedValue(false);

    await render(<InboxScreen />);

    fireEvent.press(
      await screen.findByTestId(InboxTestIDs.readToggle('msg-1'))
    );

    const notice = await screen.findByTestId(InboxTestIDs.STATE_NOTICE);
    expect(notice).toHaveTextContent(/is not on this device/);
  });

  it('refetches the first page when a filter changes, dropping the cursor', async () => {
    mockFetchPage.mockResolvedValue({
      messages: [message()],
      nextCursor: 'cursor-2',
    });

    await render(<InboxScreen />);
    await screen.findByTestId(InboxTestIDs.message('msg-1'));

    fireEvent.press(
      await screen.findByTestId(InboxTestIDs.readFilter('unread'))
    );

    await waitFor(() =>
      expect(mockFetchPage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          readFilter: 'unread',
          archiveFilter: 'active',
        })
      )
    );
    expect(mockFetchPage.mock.calls.at(-1)?.[0]).not.toHaveProperty('cursor');
  });

  it('drops the old cursor when a filter change fetch fails', async () => {
    mockFetchPage.mockResolvedValueOnce({
      messages: [message()],
      nextCursor: 'cursor-2',
    });
    mockFetchPage.mockRejectedValueOnce(new Error('store failed'));

    await render(<InboxScreen />);
    await screen.findByTestId(InboxTestIDs.message('msg-1'));
    expect(
      screen.getByTestId(InboxTestIDs.FETCH_NEXT_PAGE_BUTTON)
    ).toBeTruthy();

    fireEvent.press(
      await screen.findByTestId(InboxTestIDs.readFilter('unread'))
    );

    await screen.findByTestId(InboxTestIDs.ERROR);
    // The cursor was issued under the old filters, so it must not be offered again.
    expect(
      screen.queryByTestId(InboxTestIDs.FETCH_NEXT_PAGE_BUTTON)
    ).toBeNull();
    expect(screen.queryByTestId(InboxTestIDs.message('msg-1'))).toBeNull();
  });

  it('refetches from the first page on pull-to-refresh', async () => {
    mockFetchPage.mockResolvedValue({ messages: [message()] });

    await render(<InboxScreen />);
    const list = await screen.findByTestId(InboxTestIDs.SCREEN);
    mockFetchPage.mockClear();

    await act(async () => {
      await list.props.refreshControl.props.onRefresh();
    });

    expect(mockFetchPage).toHaveBeenCalledTimes(1);
    expect(mockFetchPage.mock.calls[0]?.[0]).not.toHaveProperty('cursor');
  });

  it('loads the next page with the cursor from the previous page', async () => {
    mockFetchPage.mockResolvedValueOnce({
      messages: [message()],
      nextCursor: 'cursor-2',
    });
    mockFetchPage.mockResolvedValueOnce({
      messages: [message({ id: 'msg-2', title: 'Second message' })],
    });

    await render(<InboxScreen />);

    fireEvent.press(
      await screen.findByTestId(InboxTestIDs.FETCH_NEXT_PAGE_BUTTON)
    );

    expect(await screen.findByText('Second message')).toBeTruthy();
    await waitFor(() =>
      expect(mockFetchPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ cursor: 'cursor-2' })
      )
    );
    expect(
      await screen.findByTestId(InboxTestIDs.END_OF_INBOX_TEXT)
    ).toBeTruthy();
  });

  /**
   * Two single-message pages, so a state change on page 2 has to keep page 2.
   * The mock follows cursors the way the SDK does: no cursor is page 1.
   */
  function mockTwoPages(page2: Partial<InboxMessage> = {}) {
    mockFetchPage.mockImplementation(async (options: unknown) => {
      const { cursor } = options as { cursor?: string };
      return cursor === undefined
        ? { messages: [message()], nextCursor: 'cursor-2' }
        : {
            messages: [
              message({ id: 'msg-2', title: 'Second message', ...page2 }),
            ],
          };
    });
  }

  async function loadSecondPage() {
    await render(<InboxScreen />);
    fireEvent.press(
      await screen.findByTestId(InboxTestIDs.FETCH_NEXT_PAGE_BUTTON)
    );
    await screen.findByText('Second message');
  }

  it('keeps the loaded pages after a state change on a later page', async () => {
    mockTwoPages();
    await loadSecondPage();

    fireEvent.press(screen.getByTestId(InboxTestIDs.archiveToggle('msg-2')));
    await waitFor(() =>
      expect(mockUpdateMessageState).toHaveBeenCalledWith('msg-2', 'archived')
    );

    // Both pages are fetched again, so page 2 is still on screen.
    await waitFor(() => {
      const cursors = mockFetchPage.mock.calls.map(
        ([options]) => (options as { cursor?: string }).cursor
      );
      expect(cursors.slice(-2)).toEqual([undefined, 'cursor-2']);
    });
    expect(await screen.findByText('Second message')).toBeTruthy();
    expect(screen.getByTestId(InboxTestIDs.pageHeader(2))).toBeTruthy();
  });

  it('keeps the loaded pages when the wrapper signals a change', async () => {
    mockTwoPages();
    await loadSecondPage();
    const callsBefore = mockFetchPage.mock.calls.length;

    await act(async () => {
      changeHandler!();
    });

    await waitFor(() =>
      expect(mockFetchPage.mock.calls.length).toBe(callsBefore + 2)
    );
    expect(screen.getByText('Second message')).toBeTruthy();
    expect(screen.getByTestId(InboxTestIDs.pageHeader(2))).toBeTruthy();
  });

  it('drops a page that a state change emptied, without losing the others', async () => {
    mockTwoPages();
    await loadSecondPage();
    // Archiving msg-2 removes it from the active list, so page 2 comes back empty.
    mockFetchPage.mockImplementation(async (options: unknown) => {
      const { cursor } = options as { cursor?: string };
      return cursor === undefined
        ? { messages: [message()], nextCursor: 'cursor-2' }
        : { messages: [] };
    });

    fireEvent.press(screen.getByTestId(InboxTestIDs.archiveToggle('msg-2')));

    await waitFor(() =>
      expect(screen.queryByText('Second message')).toBeNull()
    );
    expect(screen.getByText('First message')).toBeTruthy();
    expect(screen.queryByTestId(InboxTestIDs.pageHeader(2))).toBeNull();
  });

  it('starts over at the first page when a filter changes', async () => {
    mockTwoPages();
    await loadSecondPage();
    mockFetchPage.mockClear();

    fireEvent.press(screen.getByTestId(InboxTestIDs.readFilter('unread')));

    await waitFor(() => expect(mockFetchPage).toHaveBeenCalledTimes(1));
    expect(mockFetchPage.mock.calls[0]?.[0]).not.toHaveProperty('cursor');
  });

  it('refetches when the wrapper signals a change', async () => {
    mockFetchPage.mockResolvedValue({ messages: [message()] });

    await render(<InboxScreen />);
    await screen.findByTestId(InboxTestIDs.message('msg-1'));
    const callsBefore = mockFetchPage.mock.calls.length;

    await act(async () => {
      changeHandler!();
    });

    await waitFor(() =>
      expect(mockFetchPage.mock.calls.length).toBeGreaterThan(callsBefore)
    );
  });

  it('renders the unread count badge only when it is above zero', async () => {
    mockFetchPage.mockResolvedValue({ messages: [message()] });
    mockFetchUnreadCount.mockResolvedValue(3);

    await render(<InboxScreen />);
    const badge = await screen.findByTestId(InboxTestIDs.UNREAD_BADGE);
    expect(badge).toHaveTextContent('3');
  });

  it('shows the unavailable state when the native module is not linked', async () => {
    mockFetchPage.mockRejectedValue(
      new MockInboxError('INBOX_UNAVAILABLE', 'Inbox is not in this build')
    );

    await render(<InboxScreen />);

    const unavailable = await screen.findByTestId(InboxTestIDs.UNAVAILABLE);
    expect(unavailable).toHaveTextContent(/not linked into this app/);
  });

  it('shows message details only when asked', async () => {
    mockFetchPage.mockResolvedValue({
      messages: [
        message({
          content: pushContent({
            actions: [
              {
                id: 'a1',
                label: 'Shop now',
                destination: { type: 'open_url', url: 'https://example.com' },
              },
            ],
            customData: { foo: 'bar' },
          }),
          attribution: { campaign: 'summer' },
        }),
      ],
    });

    await render(<InboxScreen />);

    expect(screen.queryByTestId(InboxTestIDs.details('msg-1'))).toBeNull();

    fireEvent.press(
      await screen.findByTestId(InboxTestIDs.detailsToggle('msg-1'))
    );

    const details = await screen.findByTestId(InboxTestIDs.details('msg-1'));
    expect(details).toHaveTextContent(/https:\/\/example\.com/);
    expect(details).toHaveTextContent(/customData\.foo/);
    expect(details).toHaveTextContent(/attribution\.campaign/);
    expect(details).toHaveTextContent(/delivery/);
  });

  it('shows the raw type and JSON of a message with an unknown type', async () => {
    mockFetchPage.mockResolvedValue({
      messages: [
        message({
          type: 'unknown',
          content: {
            type: 'unknown',
            rawType: 'coupon',
            json: '{"code":"SAVE10"}',
          },
        }),
      ],
    });

    await render(<InboxScreen />);
    fireEvent.press(
      await screen.findByTestId(InboxTestIDs.detailsToggle('msg-1'))
    );

    const details = await screen.findByTestId(InboxTestIDs.details('msg-1'));
    expect(details).toHaveTextContent(/rawType/);
    expect(details).toHaveTextContent(/coupon/);
    expect(details).toHaveTextContent(/SAVE10/);
  });
});
