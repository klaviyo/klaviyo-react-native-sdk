import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import {
  Klaviyo,
  InboxArchiveFilter,
  InboxError,
  InboxErrorCode,
  InboxFilter,
  InboxReadFilter,
  type InboxMessageStateChange,
  type InboxPage,
  type InboxPageOptions,
} from 'klaviyo-react-native-sdk';

import {
  clampPageSize,
  DEFAULT_INBOX_FILTERS,
  DEFAULT_PAGE_SIZE,
  EMPTY_PAGES,
  filtersEqual,
  flattenPages,
  withNextPage,
  withPages,
  typesFor,
  type InboxFilters,
  type InboxPagesState,
} from '../inbox/pages';

/**
 * Start a promise whose result is handled inside it. The hook's fetchers record
 * their own errors, so a caller that does not await one still needs to say so
 * explicitly rather than leave a floating promise.
 */
function fireAndForget(promise: Promise<void>): void {
  promise.catch(() => {
    // Each fetcher records its own failure in state; nothing to add here.
  });
}

/** A human message for an inbox failure. An `InboxError` shows its stable code, such as `INBOX_INVALID_CURSOR`. */
export function describeInboxError(error: unknown): string {
  if (error instanceof InboxError) {
    if (error.code === InboxErrorCode.Unavailable) {
      return 'The native Inbox module is not included in this build.';
    }
    return `${error.name} ${error.code}: ${error.message}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

/** The latest user-started SDK call, kept for the Diagnostics section. */
export interface InboxCallRecord {
  name: string;
  args: string;
  /** `ok: <result>` or `error <code>: <message>`. */
  outcome: string;
  at: number;
}

/** A cursor kept to resume from, with the filters it was issued under. */
export interface SavedCursor {
  cursor: string;
  filters: InboxFilters;
}

function stringify(value: unknown): string {
  const text = JSON.stringify(value);
  return text === undefined ? '' : text.slice(0, 300);
}

export interface InboxState {
  available: boolean;
  pages: InboxPagesState;
  unreadCount: number;
  filters: InboxFilters;
  pageSize: number;
  isLoading: boolean;
  /** Why the latest fetch failed, or `null`. */
  errorMessage: string | null;
  /** Why the latest state change did not apply, or `null`. Kept separate from a fetch error. */
  stateNotice: string | null;
  changeSignalCount: number;
  lastChangeAt: number | null;
  lastCall: InboxCallRecord | null;
  /** IDs ticked for the by-ID bulk call. */
  selectedIds: readonly string[];
  savedCursor: SavedCursor | null;
}

const INITIAL_STATE: InboxState = {
  available: true,
  pages: EMPTY_PAGES,
  unreadCount: 0,
  filters: DEFAULT_INBOX_FILTERS,
  pageSize: DEFAULT_PAGE_SIZE,
  isLoading: false,
  errorMessage: null,
  stateNotice: null,
  changeSignalCount: 0,
  lastChangeAt: null,
  lastCall: null,
  selectedIds: [],
  savedCursor: null,
};

/**
 * Drives the Inbox screen from the wrapper's public inbox API only: `fetchPage`,
 * `fetchUnreadCount`, `updateMessageState`, `updateMessageStates`, `updateMessageStatesByIds`, `clearAll`, `trackMessageClick`,
 * `resetProfile` and `subscribe`. A build without the native Inbox
 * module is detected from the `INBOX_UNAVAILABLE` rejection of the first fetch.
 *
 * A fetch with no cursor replaces the pages (a refresh); a fetch with a cursor
 * appends. A change signal, a state change or a return to the foreground reloads
 * as many pages as are on screen, following fresh cursors from the first page,
 * because a cursor belongs to the query that issued it and a change can move
 * messages between pages. A pull-to-refresh or a filter change starts over at
 * the first page.
 */
export function useInbox() {
  const [state, setState] = useState<InboxState>(INITIAL_STATE);
  // Only a pull-to-refresh or the Refresh button, not every load, shows the refresh spinner.
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Guards against a stale fetch overwriting a newer one, the way the Android
  // test app's view model tracks request counts.
  const latestFirstPageRequest = useRef(0);
  const latestNextPageRequest = useRef(0);
  const latestUnreadCountRequest = useRef(0);
  const filtersRef = useRef<InboxFilters>(DEFAULT_INBOX_FILTERS);
  const pageSizeRef = useRef<number>(DEFAULT_PAGE_SIZE);
  const nextCursorRef = useRef<string | null>(null);
  const isLoadingRef = useRef(false);
  const loadedPageCountRef = useRef(0);
  const selectedIdsRef = useRef<readonly string[]>([]);
  const savedCursorRef = useRef<SavedCursor | null>(null);

  filtersRef.current = state.filters;
  pageSizeRef.current = state.pageSize;
  nextCursorRef.current = state.pages.nextCursor;
  isLoadingRef.current = state.isLoading;
  loadedPageCountRef.current = state.pages.pages.length;
  selectedIdsRef.current = state.selectedIds;
  savedCursorRef.current = state.savedCursor;

  /**
   * Run a user-started SDK call and keep what it was given and what came back, success or failure,
   * for the Diagnostics section. The call's own result or error still reaches the caller.
   */
  const record = useCallback(
    async <T>(
      name: string,
      args: unknown,
      run: () => Promise<T>,
      summarize: (result: T) => unknown = (result) => result
    ): Promise<T> => {
      let outcome = '';
      try {
        const result = await run();
        outcome = `ok: ${stringify(summarize(result))}`;
        return result;
      } catch (error) {
        const code = error instanceof InboxError ? error.code : 'unknown';
        outcome = `error ${code}: ${error instanceof Error ? error.message : String(error)}`;
        throw error;
      } finally {
        setState((prev) => ({
          ...prev,
          lastCall: { name, args: stringify(args), outcome, at: Date.now() },
        }));
      }
    },
    []
  );

  const refreshUnreadCount = useCallback(async () => {
    // Overlapping refreshes can resolve out of order, so only the latest one may apply.
    const request = ++latestUnreadCountRequest.current;
    try {
      const types = typesFor(filtersRef.current.types);
      const count = await Klaviyo.fetchUnreadCount(
        types === undefined ? undefined : { types }
      );
      if (request !== latestUnreadCountRequest.current) return;
      setState((prev) =>
        prev.unreadCount === count ? prev : { ...prev, unreadCount: count }
      );
    } catch (error) {
      if (request !== latestUnreadCountRequest.current) return;
      setState((prev) => ({
        ...prev,
        errorMessage: describeInboxError(error),
      }));
    }
  }, []);

  /**
   * Fetch `pageCount` consecutive pages from the first, each with the cursor the
   * one before returned, and replace the loaded pages with them. It stops early
   * when the inbox has fewer pages than that.
   */
  const fetchPages = useCallback(
    async (pageCount: number) => {
      const request = ++latestFirstPageRequest.current;
      // A next-page fetch still in flight was issued against pages this replaces.
      latestNextPageRequest.current++;
      const base: InboxPageOptions = {
        pageSize: pageSizeRef.current,
        readFilter: filtersRef.current.read,
        archiveFilter: filtersRef.current.archive,
        types: typesFor(filtersRef.current.types),
      };
      setState((prev) => ({
        ...prev,
        isLoading: true,
        errorMessage: null,
      }));
      try {
        const fetched: InboxPage[] = [];
        let cursor: string | null = null;
        for (let index = 0; index < pageCount; index++) {
          const page: InboxPage = await Klaviyo.fetchPage(
            cursor === null ? base : { ...base, cursor }
          );
          if (request !== latestFirstPageRequest.current) return;
          fetched.push(page);
          cursor = page.nextCursor ?? null;
          if (cursor === null) break;
        }
        setState((prev) => ({
          ...prev,
          pages: withPages(fetched),
          // A reload can drop messages from view, so keep only the ticked IDs still on screen.
          selectedIds: prev.selectedIds.filter((id) =>
            fetched.some((page) => page.messages.some((m) => m.id === id))
          ),
          isLoading: false,
        }));
        // The unread count is independent of the page filters, so refresh it too.
        await refreshUnreadCount();
      } catch (error) {
        if (request !== latestFirstPageRequest.current) return;
        if (
          error instanceof InboxError &&
          error.code === InboxErrorCode.Unavailable
        ) {
          setState((prev) => ({ ...prev, available: false, isLoading: false }));
          return;
        }
        setState((prev) => ({
          ...prev,
          isLoading: false,
          errorMessage: describeInboxError(error),
        }));
      }
    },
    [refreshUnreadCount]
  );

  /** Start over at the first page: initial load, pull-to-refresh, filter change. */
  const fetchFirstPage = useCallback(() => fetchPages(1), [fetchPages]);

  /** Fetch the pages on screen again, so a change does not collapse them to the first. */
  const reloadLoadedPages = useCallback(
    () => fetchPages(Math.max(1, loadedPageCountRef.current)),
    [fetchPages]
  );

  const loadNextPage = useCallback(async () => {
    const cursor = nextCursorRef.current;
    if (cursor === null || isLoadingRef.current) return;
    const request = ++latestNextPageRequest.current;
    const options: InboxPageOptions = {
      pageSize: pageSizeRef.current,
      cursor,
      readFilter: filtersRef.current.read,
      archiveFilter: filtersRef.current.archive,
      types: typesFor(filtersRef.current.types),
    };
    setState((prev) => ({ ...prev, isLoading: true, errorMessage: null }));
    try {
      const page = await Klaviyo.fetchPage(options);
      if (request !== latestNextPageRequest.current) return;
      setState((prev) => ({
        ...prev,
        pages: withNextPage(prev.pages, page),
        isLoading: false,
      }));
    } catch (error) {
      if (request !== latestNextPageRequest.current) return;
      setState((prev) => ({
        ...prev,
        isLoading: false,
        errorMessage: describeInboxError(error),
      }));
    }
  }, []);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await fetchFirstPage();
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchFirstPage]);

  const setFilters = useCallback(
    (next: InboxFilters) => {
      if (filtersEqual(next, filtersRef.current)) return;
      filtersRef.current = next;
      // The pages and cursor were issued under the old filters. Drop them now, so a failed
      // replacement fetch cannot leave a cursor that Load next page would send with the new filters.
      nextCursorRef.current = null;
      setState((prev) => ({
        ...prev,
        filters: next,
        pages: EMPTY_PAGES,
        selectedIds: [],
      }));
      fireAndForget(fetchFirstPage());
    },
    [fetchFirstPage]
  );

  const setPageSize = useCallback((size: number) => {
    const clamped = clampPageSize(size);
    pageSizeRef.current = clamped;
    setState((prev) => ({ ...prev, pageSize: clamped }));
  }, []);

  const updateMessageState = useCallback(
    async (messageId: string, next: InboxMessageStateChange) => {
      try {
        const exists = await record(
          'updateMessageState',
          [messageId, next],
          () => Klaviyo.updateMessageState(messageId, next)
        );
        setState((prev) => ({
          ...prev,
          stateNotice: exists
            ? null
            : `Message ${messageId} is not on this device, so its state was not changed. Retention may have removed it.`,
        }));
        // The change signal also fires for an applied change, but reloading
        // here keeps the row honest even if the signal is not delivered.
        await reloadLoadedPages();
      } catch (error) {
        setState((prev) => ({
          ...prev,
          stateNotice: describeInboxError(error),
        }));
      }
    },
    [reloadLoadedPages, record]
  );

  /** Apply `next` to every message in the read and archive states given, within the chosen types. */
  const bulkUpdate = useCallback(
    async (
      next: InboxMessageStateChange,
      read: InboxReadFilter,
      archive: InboxArchiveFilter
    ) => {
      try {
        const filter = InboxFilter.where(
          read,
          archive,
          typesFor(filtersRef.current.types)
        );
        const changed = await record(
          'updateMessageStates',
          [next, filter],
          () => Klaviyo.updateMessageStates(next, filter)
        );
        setState((prev) => ({
          ...prev,
          stateNotice: `Marked ${changed} ${
            changed === 1 ? 'message' : 'messages'
          } ${next}.`,
        }));
        await reloadLoadedPages();
      } catch (error) {
        setState((prev) => ({
          ...prev,
          stateNotice: describeInboxError(error),
        }));
      }
    },
    [reloadLoadedPages, record]
  );

  const markAllRead = useCallback(
    () => bulkUpdate('read', InboxReadFilter.All, InboxArchiveFilter.Active),
    [bulkUpdate]
  );
  const archiveAll = useCallback(
    () =>
      bulkUpdate('archived', InboxReadFilter.All, InboxArchiveFilter.Active),
    [bulkUpdate]
  );
  const unarchiveAll = useCallback(
    () =>
      bulkUpdate(
        'unarchived',
        InboxReadFilter.All,
        InboxArchiveFilter.Archived
      ),
    [bulkUpdate]
  );

  const doClearAll = useCallback(async () => {
    try {
      const types = typesFor(filtersRef.current.types);
      const options = types === undefined ? undefined : { types };
      const removed = await record('clearAll', [options], () =>
        Klaviyo.clearAll(options)
      );
      setState((prev) => ({
        ...prev,
        selectedIds: [],
        stateNotice: `Removed ${removed} ${
          removed === 1 ? 'message' : 'messages'
        }.`,
      }));
      await reloadLoadedPages();
    } catch (error) {
      setState((prev) => ({
        ...prev,
        stateNotice: describeInboxError(error),
      }));
    }
  }, [reloadLoadedPages, record]);

  /** Ask first: clearing removes messages from this device for good. */
  const clearAll = useCallback(() => {
    Alert.alert(
      'Clear all messages?',
      'This removes the messages of the chosen types from this device. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear all',
          style: 'destructive',
          onPress: () => fireAndForget(doClearAll()),
        },
      ]
    );
  }, [doClearAll]);

  /** Record a click on a message, or on one of its buttons when `actionId` is given. */
  const trackClick = useCallback(
    async (messageId: string, actionId?: string) => {
      const options = actionId === undefined ? undefined : { actionId };
      try {
        const tracked = await record(
          'trackMessageClick',
          [messageId, options],
          () => Klaviyo.trackMessageClick(messageId, options)
        );
        setState((prev) => ({
          ...prev,
          stateNotice: tracked
            ? `Click tracked on ${messageId}${actionId === undefined ? '' : `, action ${actionId}`}.`
            : `Click not tracked: ${messageId} ${actionId === undefined ? 'is not on this device' : `or its action ${actionId} was not found`}, or the SDK is not initialized.`,
        }));
      } catch (error) {
        setState((prev) => ({
          ...prev,
          stateNotice: describeInboxError(error),
        }));
      }
    },
    [record]
  );

  const toggleSelected = useCallback((messageId: string) => {
    setState((prev) => ({
      ...prev,
      selectedIds: prev.selectedIds.includes(messageId)
        ? prev.selectedIds.filter((id) => id !== messageId)
        : [...prev.selectedIds, messageId],
    }));
  }, []);

  /** Apply `next` to the ticked messages in one call, then untick them. */
  const updateSelected = useCallback(
    async (next: InboxMessageStateChange) => {
      const ids = [...selectedIdsRef.current];
      try {
        const changed = await record(
          'updateMessageStatesByIds',
          [next, ids],
          () => Klaviyo.updateMessageStatesByIds(next, ids)
        );
        setState((prev) => ({
          ...prev,
          selectedIds: [],
          stateNotice: `Marked ${changed} of ${ids.length} selected ${
            ids.length === 1 ? 'message' : 'messages'
          } ${next}.`,
        }));
        await reloadLoadedPages();
      } catch (error) {
        setState((prev) => ({
          ...prev,
          stateNotice: describeInboxError(error),
        }));
      }
    },
    [reloadLoadedPages, record]
  );

  /**
   * Fetch one page with `cursor` under the current filters and types, and report it without
   * changing the list. A cursor issued under other filters or types fails with
   * `INBOX_INVALID_CURSOR`, which is the stale-cursor check.
   */
  const probeCursor = useCallback(
    async (cursor: string) => {
      const options: InboxPageOptions = {
        pageSize: pageSizeRef.current,
        cursor,
        readFilter: filtersRef.current.read,
        archiveFilter: filtersRef.current.archive,
        types: typesFor(filtersRef.current.types),
      };
      try {
        const page = await record(
          'fetchPage (cursor probe)',
          [options],
          () => Klaviyo.fetchPage(options),
          (result) => ({
            messages: result.messages.length,
            nextCursor: result.nextCursor ?? null,
          })
        );
        setState((prev) => ({
          ...prev,
          stateNotice: `Cursor accepted: ${page.messages.length} ${
            page.messages.length === 1 ? 'message' : 'messages'
          }${page.nextCursor === undefined ? ', last page' : ''}.`,
        }));
      } catch (error) {
        setState((prev) => ({
          ...prev,
          stateNotice: describeInboxError(error),
        }));
      }
    },
    [record]
  );

  const saveCursor = useCallback(() => {
    const cursor = nextCursorRef.current;
    if (cursor === null) return;
    setState((prev) => ({
      ...prev,
      savedCursor: { cursor, filters: prev.filters },
      stateNotice: 'Cursor saved with the current filters and types.',
    }));
  }, []);

  const resumeSavedCursor = useCallback(async () => {
    const saved = savedCursorRef.current;
    if (saved !== null) await probeCursor(saved.cursor);
  }, [probeCursor]);

  /** Clear the profile, which also clears the inbox, then reload so the empty state shows. */
  const resetProfile = useCallback(() => {
    Alert.alert(
      'Reset profile?',
      'This clears the profile identifiers and removes the inbox messages of every company from this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset profile',
          style: 'destructive',
          onPress: () => {
            Klaviyo.resetProfile();
            setState((prev) => ({
              ...prev,
              selectedIds: [],
              stateNotice:
                'Profile reset. Try the bulk actions and Clear all against the empty inbox.',
            }));
            fireAndForget(reloadLoadedPages());
          },
        },
      ]
    );
  }, [reloadLoadedPages]);

  const clearStateNotice = useCallback(() => {
    setState((prev) =>
      prev.stateNotice === null ? prev : { ...prev, stateNotice: null }
    );
  }, []);

  // Initial fetch, on mount.
  useEffect(() => {
    fireAndForget(fetchFirstPage());
    // fetchFirstPage reads refs for the current filters and page size, so it is
    // stable across renders and safe to call once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refetch when the app returns to the foreground, since pushes are captured
  // while it is in the background. Mirrors the native test apps. `AppState` is
  // missing in some headless jest environments, so treat it as optional.
  useEffect(() => {
    if (!state.available) return;
    if (AppState?.addEventListener === undefined) return;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        fireAndForget(reloadLoadedPages());
      }
    });
    return () => subscription.remove();
  }, [state.available, reloadLoadedPages]);

  // Subscribe to the wrapper's change signal. Delivery is best effort and not
  // replayed, so this is an extra trigger on top of the foreground refetch.
  useEffect(() => {
    if (!state.available) return;
    const unsubscribe = Klaviyo.subscribe(() => {
      setState((prev) => ({
        ...prev,
        changeSignalCount: prev.changeSignalCount + 1,
        lastChangeAt: Date.now(),
      }));
      fireAndForget(reloadLoadedPages());
    });
    return unsubscribe;
  }, [state.available, reloadLoadedPages]);

  const messages = useMemo(() => flattenPages(state.pages), [state.pages]);

  return {
    ...state,
    isRefreshing,
    messages,
    refresh,
    loadNextPage,
    setFilters,
    setPageSize,
    updateMessageState,
    markAllRead,
    archiveAll,
    unarchiveAll,
    clearAll,
    trackClick,
    toggleSelected,
    updateSelected,
    probeCursor,
    saveCursor,
    resumeSavedCursor,
    resetProfile,
    clearStateNotice,
  };
}
