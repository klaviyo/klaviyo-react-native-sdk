import { isNonEmptyString } from './validation';
import { logger } from './Logger';

/**
 * The Mobile Inbox: the Klaviyo pushes this device has received, read from the native SDK's
 * on-device store.
 *
 * Capture and persistence stay entirely in the native SDKs. JavaScript cannot run while a push is
 * being delivered (iOS captures in the Notification Service Extension, Android in the Klaviyo FCM
 * service), so this bridge only queries and mutates the store the native SDK already wrote. Nothing
 * here receives a raw APNs/FCM payload or a platform persistence type — every value is already
 * normalized by the native SDK.
 */

/**
 * A local state a message can be put into.
 *
 * Read and archived are independent, so archiving a message leaves it read or unread. Putting a
 * message into the state it already has changes nothing, so every call is idempotent.
 */
export type InboxMessageStateChange =
  | 'read'
  | 'unread'
  | 'archived'
  | 'unarchived';

/** Every {@link InboxMessageStateChange}, in the order the native SDKs declare them. */
const INBOX_MESSAGE_STATE_CHANGES: readonly InboxMessageStateChange[] = [
  'read',
  'unread',
  'archived',
  'unarchived',
];

/**
 * Where tapping a message or one of its buttons leads. The host performs the navigation; the SDK
 * never opens a destination on its own.
 */
export interface InboxDestination {
  /**
   * What the tap does. Known values are `'open_app'`, `'deep_link'` and `'open_url'`.
   *
   * Typed as an open string rather than a closed union because both native SDKs model this as a raw
   * value on purpose: a later native release can add a destination type without breaking an
   * exhaustive `switch` in this SDK or in a host app.
   */
  readonly type: string;

  /**
   * The URL to route, for `'deep_link'` and `'open_url'`. Absent for `'open_app'`, which opens the
   * app with no further navigation.
   */
  readonly url?: string;
}

/** A button on a message. */
export interface InboxAction {
  /** Identifies the selected button for metrics. */
  readonly id: string;

  /** The button's visible label. May be an empty string when none is configured. */
  readonly label: string;

  /** What tapping the button does. */
  readonly destination: InboxDestination;
}

/**
 * A message's local state. Read and archived are independent, so an archived message can be read or
 * unread. Change it with {@link InboxMessageStateChange}.
 */
export interface InboxMessageState {
  /** Whether the message is locally marked read. */
  readonly isRead: boolean;

  /** Whether the message is locally archived. */
  readonly isArchived: boolean;
}

/**
 * The kind of content a message carries.
 *
 * `'unknown'` is a type this version of the SDK has no case for. Adding a content type later ships as
 * a major version.
 */
export type InboxMessageType = 'push' | 'unknown';

/** The message types a `types` filter accepts. */
const INBOX_MESSAGE_TYPES: readonly InboxMessageType[] = ['push', 'unknown'];

/** Media a push carried. The host downloads and caches it; the SDK stores only the URL. */
export interface InboxMedia {
  /** URL of the media. */
  readonly url: string;

  /** Media type of {@link InboxMedia#url}, when the push declared one. */
  readonly type?: string;
}

/**
 * The app-icon badge instructions a push carried. Every field is optional because a push sets only
 * some of them. This is *not* the inbox's unread count: use {@link KlaviyoInboxApi.fetchUnreadCount}
 * for that.
 *
 * iOS fills the fields the push set. Android gives the push's notification count, in
 * {@link InboxBadge#notificationCount}, and leaves the others absent.
 */
export interface InboxBadge {
  /** `aps.badge`. iOS only. */
  readonly apsBadge?: number;

  /** The Klaviyo badge configuration, such as `set_count`. iOS only. */
  readonly config?: string;

  /** The Klaviyo badge value. iOS only. */
  readonly value?: number;

  /** The push's `notification_count`. */
  readonly notificationCount?: number;
}

/** The content of a delivered push. */
export interface InboxPushContent {
  readonly type: 'push';

  /** The full push title, for a detail view. {@link InboxMessage#title} is the list row's. */
  readonly title?: string;

  /** The full push body, for a detail view. {@link InboxMessage#body} is the list row's. */
  readonly body?: string;

  /** The push's rich media, when it had any. */
  readonly media?: InboxMedia;

  /** The message's buttons, in the order the push configured them. */
  readonly actions: readonly InboxAction[];

  /** Custom key/value data the push carried. Empty when it had none. */
  readonly customData: Record<string, string>;

  /** The badge instructions the push carried, when it had any. */
  readonly badge?: InboxBadge;

  /**
   * When this device captured the push, in milliseconds since the Unix epoch. Always present: the
   * device stamps it when the push is stored.
   */
  readonly receivedAt: number;
}

/**
 * The content of a message whose type this version of the SDK has no case for. The raw type and its
 * JSON are kept verbatim.
 */
export interface InboxUnknownContent {
  readonly type: 'unknown';

  /** The type string as sent. */
  readonly rawType: string;

  /** The content's JSON text, verbatim. */
  readonly json: string;
}

/** What a message carries beyond its envelope. Switch on `type`. */
export type InboxContent = InboxPushContent | InboxUnknownContent;

/**
 * A message in the inbox, as normalized by the native SDK: an envelope every message has, and typed
 * {@link InboxMessage#content}.
 */
export interface InboxMessage {
  /** Opaque message ID, stable for the life of the message. */
  readonly id: string;

  /** The kind of content, the same as `content.type`. */
  readonly type: InboxMessageType;

  /** What the message carries. */
  readonly content: InboxContent;

  /** Title for the list row. May be a preview of the content's full title. */
  readonly title?: string;

  /** Body for the list row. May be a preview of the content's full body. */
  readonly body?: string;

  /**
   * URL of an image to show in the list row. Only an image: a push with other media, such as video,
   * has none. The host downloads and caches it.
   */
  readonly thumbnailUrl?: string;

  /** What tapping the message does. */
  readonly defaultDestination: InboxDestination;

  /**
   * Server send time, in milliseconds since the Unix epoch. Always present: the native SDK drops a
   * push that arrives without a valid send time rather than store it.
   */
  readonly sentAt: number;

  /**
   * How the message reached the inbox. Known values are `'captured'`, `'server'` and `'external'`.
   *
   * Typed as an open string for the same reason as {@link InboxDestination#type}.
   */
  readonly delivery: string;

  /** The message's local read and archived state. */
  readonly state: InboxMessageState;

  /**
   * Every entry of the push's `_k` tracking data except the device token, as strings: a boolean is
   * `"1"` or `"0"`, a number its text, a nested value compact JSON, and null is dropped.
   */
  readonly attribution: Record<string, string>;
}

/**
 * One page of inbox messages, newest first.
 */
export interface InboxPage {
  /** The messages on this page. Empty when nothing has been captured yet. */
  readonly messages: readonly InboxMessage[];

  /**
   * Opaque token for the next page. Pass it back to {@link KlaviyoInboxApi.fetchPage} unchanged —
   * it is not meant to be read, parsed, persisted across app versions, or constructed by hand.
   * Absent on the last page.
   */
  readonly nextCursor?: string;
}

/**
 * Which messages a page returns by read state.
 *
 * The values are the wire format shared with the native SDKs.
 */
export const InboxReadFilter = {
  /** Read and unread messages. */
  All: 'all',
  /** Unread messages only. */
  Unread: 'unread',
  /** Read messages only. */
  Read: 'read',
} as const;

/** Union of valid {@link InboxPageOptions#readFilter} values. */
export type InboxReadFilter =
  (typeof InboxReadFilter)[keyof typeof InboxReadFilter];

/**
 * Which messages a page returns by archived state.
 *
 * The values are the wire format shared with the native SDKs.
 */
export const InboxArchiveFilter = {
  /** Messages that are not archived. */
  Active: 'active',
  /** Archived messages only. */
  Archived: 'archived',
  /** Archived and not archived messages. */
  All: 'all',
} as const;

/** Union of valid {@link InboxPageOptions#archiveFilter} values. */
export type InboxArchiveFilter =
  (typeof InboxArchiveFilter)[keyof typeof InboxArchiveFilter];

/**
 * Which messages a bulk call such as {@link KlaviyoInboxApi.updateMessageStates} applies to, by read
 * state and archived state.
 *
 * Unlike {@link InboxPageOptions}, which leaves archived messages out unless it asks for them, a
 * filter has no default: a call that changes many messages always says which ones. Build one with
 * {@link InboxFilter.where}, or use {@link InboxFilter.allMessages} for every message.
 */
export interface InboxFilter {
  /** Whether read messages, unread messages, or both match. */
  readonly readFilter: InboxReadFilter;
  /** Whether archived messages, messages that are not archived, or both match. */
  readonly archiveFilter: InboxArchiveFilter;

  /**
   * The message types that match. Leave it out to match every type, including `'unknown'`. An empty
   * array matches nothing.
   */
  readonly types?: readonly InboxMessageType[];
}

export const InboxFilter = {
  /** Matches every message, read or unread, archived or not. */
  allMessages: {
    readFilter: InboxReadFilter.All,
    archiveFilter: InboxArchiveFilter.All,
  },

  /**
   * Matches the messages in the given read and archive states.
   *
   * @param read Whether read messages, unread messages, or both match
   * @param archive Whether archived messages, messages that are not archived, or both match
   * @param types Only these message types match. Leave it out to match every type, including
   *   `'unknown'`. An empty array matches nothing
   */
  where(
    read: InboxReadFilter,
    archive: InboxArchiveFilter,
    types?: readonly InboxMessageType[]
  ): InboxFilter {
    return types === undefined
      ? { readFilter: read, archiveFilter: archive }
      : { readFilter: read, archiveFilter: archive, types };
  },
} as const;

/**
 * Which page of the inbox to fetch.
 *
 * The filters narrow which messages the pages are made of, and they are independent: a read filter
 * of `'all'` with the default archive filter still leaves archived messages out.
 */
export interface InboxPageOptions {
  /**
   * Messages per page. Defaults to 20. A fractional value is truncated and one outside 1–100 is
   * clamped to that range, rather than rejected, so both platforms get the same page size.
   */
  readonly pageSize?: number;

  /**
   * {@link InboxPage#nextCursor} from the previous page, or omitted for the first page. Opaque:
   * never parse it.
   *
   * A cursor is only valid with the same {@link readFilter} and {@link archiveFilter} it was issued
   * under. Passing it with different filters rejects with {@link InboxErrorCode.InvalidCursor}.
   */
  readonly cursor?: string;

  /**
   * Whether read messages, unread messages, or both are returned. Defaults to `'all'`.
   */
  readonly readFilter?: InboxReadFilter;

  /**
   * Whether archived messages, messages that are not archived, or both are returned. Defaults to
   * `'active'`, so archived messages are hidden unless a page explicitly asks for them.
   */
  readonly archiveFilter?: InboxArchiveFilter;

  /**
   * Only return these message types. Leave it out for every type, including `'unknown'`, which an
   * app that shows only the types it knows should leave out of the list. An empty array matches
   * nothing.
   *
   * A cursor belongs to the filters and types it was issued for: reusing it with different types
   * rejects with {@link InboxErrorCode.InvalidCursor}.
   */
  readonly types?: readonly InboxMessageType[];
}

/** Options for the calls that act on messages by type: {@link KlaviyoInboxApi.fetchUnreadCount} and {@link KlaviyoInboxApi.clearAll}. */
export interface InboxTypesOptions {
  /** Only these message types. Leave it out for every type. An empty array matches nothing. */
  readonly types?: readonly InboxMessageType[];
}

/**
 * Handler invoked when the inbox may have changed.
 *
 * This is a best-effort invalidation, not a durable delivery event: it carries no data and a
 * change that happens while the app or bridge is absent is never replayed. Query the inbox when
 * you subscribe, when the app launches, and when it returns to the foreground — an event only
 * tells you that a fetch you already make is worth repeating.
 */
export type InboxChangeHandler = () => void;

/**
 * Extra data recorded with a click on an inbox message.
 */
export interface InboxClickOptions {
  /**
   * The ID of the button that was tapped, from {@link InboxAction.id}. Omit it for a tap on the
   * message itself.
   */
  readonly actionId?: string;

  /**
   * Extra properties to record on the click event, such as which UI element the user tapped.
   * They are added last, so a key that matches one of the SDK's own properties, such as
   * `Action Type`, is ignored in favor of the SDK's value.
   */
  readonly properties?: Record<string, Object>;
}

/**
 * Interface for the Klaviyo Mobile Inbox API.
 *
 * A native failure rejects with an {@link InboxError} carrying a stable {@link InboxErrorCode}, and
 * each rejection leaves the inbox unchanged. Malformed arguments — a `pageSize` that is not a
 * number, a `messageId` that is not a non-empty string, an unrecognized state — reject with a
 * `TypeError` instead, before anything crosses the bridge. The one exception is a blank cursor,
 * which is an {@link InboxErrorCode.InvalidCursor} because no page ever returned one.
 */
export interface KlaviyoInboxApi {
  /**
   * Fetch one page of the current company's messages, newest first.
   *
   * The page is empty when nothing has been captured yet, and before the SDK is initialized.
   * Pages run newest first by send time, or by the time this device received the push when the
   * send time is unknown.
   *
   * The filters choose which messages the page is made of. They default to every unarchived
   * message, read or unread — so archived messages are hidden unless
   * {@link InboxPageOptions#archiveFilter} asks for them.
   *
   * A cursor only continues the query it came from: pass it back with the same filters that
   * returned it, or the call rejects with {@link InboxErrorCode.InvalidCursor}.
   *
   * @param options Page size, cursor, and filters
   * @returns The page, with the cursor for the next one when there is more to read
   */
  fetchPage(options?: InboxPageOptions): Promise<InboxPage>;

  /**
   * Count the current company's messages that are unread and not archived.
   *
   * This is the inbox's own unread count. It is unrelated to the app-icon badge the OS shows; use
   * {@link InboxMessage#badge} for what a push asked the badge to become.
   *
   * @param options Count only these message types. Leave `types` out to count every type
   * @returns The unread, unarchived message count; zero when nothing has been captured yet
   */
  fetchUnreadCount(options?: InboxTypesOptions): Promise<number>;

  /**
   * Put a message into a local state. Read and archived are independent, applying a state the
   * message already has does nothing, and the call is idempotent.
   *
   * The state is local to this device: it is not synced to Klaviyo and is not reported as an
   * analytics event.
   *
   * @param messageId ID of the message to update
   * @param state The state to apply
   * @returns `true` when this device has a message with `messageId`, whether or not the change
   *   altered it; `false` when it does not, for example because retention removed it
   */
  updateMessageState(
    messageId: string,
    state: InboxMessageStateChange
  ): Promise<boolean>;

  /**
   * Report that the user tapped a message, or one of its buttons, as a `Clicked Inbox Message`
   * event for the current profile.
   *
   * Call this when the user taps, separately from {@link updateMessageState}: a click never marks a
   * message read or archived, and a state change never records a click. The SDK does not open the
   * destination, so navigation stays with your app.
   *
   * The click is queued and sent with the rest of the SDK's analytics, so it is kept while offline
   * and retried. It is recorded from the message stored on this device, so nothing is recorded
   * once the message is gone.
   *
   * @param messageId ID of the tapped message
   * @param options The tapped button, and any extra properties to record
   * @returns `true` when the click was queued; `false` when this device has no message with
   *   `messageId`, the message has no button `options.actionId`, or the SDK is not initialized yet
   */
  trackMessageClick(
    messageId: string,
    options?: InboxClickOptions
  ): Promise<boolean>;

  /**
   * Put every message that matches `filter` into a local state, for example to mark everything
   * read. The bulk form of {@link updateMessageState}, applied to the current company's messages
   * in one change, so {@link subscribe} handlers fire once.
   *
   * A message already in `state` is never matched, so it is not counted and not changed, and
   * repeating the call returns 0. That means a filter that allows only such messages changes
   * nothing: `'read'` with `{ readFilter: 'read' }`, `'unread'` with `{ readFilter: 'unread' }`,
   * `'archived'` with `{ archiveFilter: 'archived' }`, or `'unarchived'` with
   * `{ archiveFilter: 'active' }`. To unarchive, ask for archived messages.
   *
   * ```ts
   * // Archive everything.
   * await Klaviyo.updateMessageStates('archived', InboxFilter.allMessages);
   *
   * // Mark everything in the visible inbox as read.
   * await Klaviyo.updateMessageStates(
   *   'read',
   *   InboxFilter.where(InboxReadFilter.Unread, InboxArchiveFilter.Active)
   * );
   *
   * // Restore archived messages.
   * await Klaviyo.updateMessageStates(
   *   'unarchived',
   *   InboxFilter.where(InboxReadFilter.All, InboxArchiveFilter.Archived)
   * );
   * ```
   *
   * The state is local to this device, like {@link updateMessageState}.
   *
   * @param state The state to apply
   * @param filter Which messages to apply it to. Required: there is no default.
   * @returns How many messages changed. 0 when none did, when the filter cannot match (see above),
   *   and before the SDK is initialized
   */
  updateMessageStates(
    state: InboxMessageStateChange,
    filter: InboxFilter
  ): Promise<number>;

  /**
   * Put the messages with the given IDs into a local state, for example to archive the messages a
   * user selected. The by-ID form of {@link updateMessageStates}, applied to the current company's
   * messages in one change, so {@link subscribe} handlers fire once.
   *
   * IDs that match no message of the current company are ignored, a repeated ID counts once, and a
   * message already in `state` is not changed, so it is not counted and repeating the call returns
   * 0. An empty list returns 0.
   *
   * ```ts
   * const archived = await Klaviyo.updateMessageStatesByIds('archived', selectedIds);
   * ```
   *
   * The state is local to this device, like {@link updateMessageState}.
   *
   * @param state The state to apply
   * @param messageIds The IDs of the messages to apply it to
   * @returns How many messages changed. 0 when none did, when `messageIds` is empty, and before
   *   the SDK is initialized
   */
  updateMessageStatesByIds(
    state: InboxMessageStateChange,
    messageIds: readonly string[]
  ): Promise<number>;

  /**
   * Remove every message this device has for the current company.
   *
   * This is a local delete, not a server-side unsubscribe or a suppression: the messages are gone
   * from this device's store only. Messages for other companies on the device are left alone.
   * It does not replace the clear on a profile reset: calling `resetProfile()` already clears the
   * inbox in full, for every company, natively, so one profile's messages are never shown to the
   * next.
   *
   * {@link subscribe} handlers fire once, and not at all when there was nothing to remove.
   *
   * @param options Remove only these message types. Leave `types` out to remove every type
   * @returns How many messages were removed. 0 when there were none, and before the SDK is
   *   initialized
   */
  clearAll(options?: InboxTypesOptions): Promise<number>;

  /**
   * Subscribe to inbox change invalidations.
   *
   * The handler fires when the inbox may have changed: a push was captured, a message's state was
   * updated, or messages were cleared. It carries no data — fetch the page you are showing again.
   *
   * Delivery is best effort. A change that happens while the app is suspended is not replayed, so
   * also fetch on app launch and on every return to the foreground. Handlers are not called
   * after the returned function runs.
   *
   * Registering the same function more than once has no additional effect — it is called once per
   * change — and any one unsubscribe removes it.
   *
   * @param handler Called when the inbox may have changed
   * @returns A function that removes the handler
   */
  subscribe(handler: InboxChangeHandler): () => void;
}

/**
 * Name of the native-to-JS event emitted over `NativeEventEmitter` when the inbox may have changed.
 * The event carries no payload.
 */
export const INBOX_CHANGED_EVENT = 'klaviyo:inboxChanged';

/**
 * Stable error codes carried by an {@link InboxError}.
 *
 * These values are part of the public contract: compare against them rather than matching on
 * message text, which is free to change.
 */
export const InboxErrorCode = {
  /** The on-device store could not complete the call. */
  StorageFailure: 'INBOX_STORAGE_FAILURE',
  /**
   * The cursor is malformed, did not come from a page of this inbox, or was issued under different
   * filters than the ones it is being reused with.
   */
  InvalidCursor: 'INBOX_INVALID_CURSOR',
  /** The native Inbox module is not linked into this build, or is not compatible with this SDK. */
  Unavailable: 'INBOX_UNAVAILABLE',
} as const;

/** Union of valid {@link InboxError} codes. */
export type InboxErrorCode =
  (typeof InboxErrorCode)[keyof typeof InboxErrorCode];

/** Smallest and largest page a single `fetchPage` call returns. */
export const INBOX_MIN_PAGE_SIZE = 1;
export const INBOX_MAX_PAGE_SIZE = 100;

/**
 * Truncates a page size to an integer and clamps it to the supported range.
 *
 * The bridge marshals an int, and a finite value such as `1e20` does not fit one on iOS, where it
 * would fall back to the default size while Android clamps it to the maximum.
 *
 * @param pageSize A finite number
 */
export function clampInboxPageSize(pageSize: number): number {
  return Math.min(
    INBOX_MAX_PAGE_SIZE,
    Math.max(INBOX_MIN_PAGE_SIZE, Math.trunc(pageSize))
  );
}

const KNOWN_INBOX_ERROR_CODES: readonly string[] =
  Object.values(InboxErrorCode);

/**
 * A failed inbox call.
 *
 * `code` is one of {@link InboxErrorCode}. The message is diagnostic only and is not part of the
 * contract.
 */
export class InboxError extends Error {
  /**
   * Stable failure code. Compare against {@link InboxErrorCode}, never against `message`.
   *
   * It is one of {@link InboxErrorCode}, or another string when the native module is newer than
   * this SDK and reports a code this version does not know. Handle the known codes and treat any
   * other as a failed call.
   */
  readonly code: InboxErrorCode | (string & Record<never, never>);

  constructor(
    code: InboxErrorCode | (string & Record<never, never>),
    message: string
  ) {
    super(message);
    this.name = 'InboxError';
    this.code = code;
    // Subclassing Error loses the prototype chain under the ES5 output some Babel configurations
    // emit, which breaks `instanceof`. Restoring it keeps `error instanceof InboxError` reliable.
    Object.setPrototypeOf(this, InboxError.prototype);
  }
}

/**
 * Normalizes a rejection from the native bridge into an {@link InboxError}.
 *
 * Native rejections arrive as a plain `Error` carrying the stable `code` alongside a message. An
 * unrecognized code is preserved rather than rewritten — it means the native module is newer than
 * this SDK — but it is warned about, since consumers can only switch on the known ones.
 *
 * @param error Whatever the bridge or native module rejected with
 */
export function toInboxError(error: unknown): InboxError {
  if (error instanceof InboxError) {
    return error;
  }

  const message = error instanceof Error ? error.message : String(error);
  const rawCode = (error as { code?: unknown } | null | undefined)?.code;

  if (typeof rawCode === 'string' && rawCode.length > 0) {
    if (!KNOWN_INBOX_ERROR_CODES.includes(rawCode)) {
      logger.warn(
        `[Klaviyo] Unrecognized inbox error code: ${rawCode}. This SDK may be older than the native module.`
      );
    }
    return new InboxError(rawCode, message);
  }

  // A rejection with no code at all came from the bridge rather than the native SDK's own error
  // mapping, so it is reported as a failed call.
  return new InboxError(InboxErrorCode.StorageFailure, message);
}

const INBOX_READ_FILTERS: readonly string[] = Object.values(InboxReadFilter);
const INBOX_ARCHIVE_FILTERS: readonly string[] =
  Object.values(InboxArchiveFilter);

/**
 * Validates the shape of {@link InboxPageOptions} at runtime, returning an error message or `null`
 * when valid.
 *
 * TypeScript cannot police plain-JavaScript callers, and this data crosses the native bridge, so
 * argument types are checked here. An out-of-range `pageSize` is deliberately *not* an error:
 * `fetchPage` clamps it to 1–100, so this layer only rejects values the bridge cannot marshal.
 *
 * The cursor is checked in `fetchPage` instead, because a bad cursor is a
 * different failure — it surfaces as {@link InboxErrorCode.InvalidCursor} rather than a caller
 * type error.
 *
 * @param options The options to validate
 */
export function validateInboxPageOptions(options: unknown): string | null {
  if (options === undefined || options === null) {
    return null;
  }

  if (typeof options !== 'object' || Array.isArray(options)) {
    return 'Inbox page options must be an object when provided';
  }

  const { pageSize, readFilter, archiveFilter, types } =
    options as InboxPageOptions;

  if (
    pageSize !== undefined &&
    (typeof pageSize !== 'number' || !Number.isFinite(pageSize))
  ) {
    return 'Inbox pageSize must be a finite number when provided';
  }

  // Filters are rejected rather than coerced: silently substituting the default would return the
  // wrong messages while looking like it worked.
  if (
    readFilter !== undefined &&
    (typeof readFilter !== 'string' || !INBOX_READ_FILTERS.includes(readFilter))
  ) {
    return `Inbox readFilter must be one of: ${INBOX_READ_FILTERS.join(', ')}`;
  }

  if (
    archiveFilter !== undefined &&
    (typeof archiveFilter !== 'string' ||
      !INBOX_ARCHIVE_FILTERS.includes(archiveFilter))
  ) {
    return `Inbox archiveFilter must be one of: ${INBOX_ARCHIVE_FILTERS.join(
      ', '
    )}`;
  }

  return validateInboxTypes(types, 'Inbox types');
}

/**
 * Validates a `types` filter at runtime, returning an error message or `null`. `undefined` means every
 * type. Like the other optional fields, `null` is not accepted. An empty array is valid, and matches
 * nothing.
 */
function validateInboxTypes(types: unknown, label: string): string | null {
  if (types === undefined) {
    return null;
  }

  const error = `${label} must be an array containing only: ${INBOX_MESSAGE_TYPES.join(', ')}`;
  if (!Array.isArray(types)) {
    return error;
  }

  // Index by position: `some` skips the holes in a sparse array, which would then reach native as
  // `undefined`.
  for (let index = 0; index < types.length; index++) {
    const type: unknown = types[index];
    if (
      typeof type !== 'string' ||
      !(INBOX_MESSAGE_TYPES as readonly string[]).includes(type)
    ) {
      return error;
    }
  }

  return null;
}

/** Validates the options of {@link KlaviyoInboxApi.fetchUnreadCount} and {@link KlaviyoInboxApi.clearAll}. */
export function validateInboxTypesOptions(options: unknown): string | null {
  if (options === undefined || options === null) {
    return null;
  }

  if (typeof options !== 'object' || Array.isArray(options)) {
    return 'Inbox options must be an object when provided';
  }

  return validateInboxTypes(
    (options as InboxTypesOptions).types,
    'Inbox types'
  );
}

/**
 * What crosses the bridge for a `types` filter: `null` for every type, otherwise the list, with
 * repeats removed. An empty list stays empty, which matches nothing.
 */
export function normalizeInboxTypes(
  types: readonly InboxMessageType[] | undefined
): InboxMessageType[] | null {
  return types === undefined ? null : [...new Set(types)];
}

/**
 * Validates an {@link KlaviyoInboxApi.updateMessageState} call at runtime, returning an error
 * message or `null` when valid.
 *
 * @param messageId ID of the message to update
 * @param state The state to apply
 */
export function validateInboxStateUpdate(
  messageId: unknown,
  state: unknown
): string | null {
  if (!isNonEmptyString(messageId)) {
    return 'Inbox messageId is required and must be a non-empty string';
  }

  if (
    typeof state !== 'string' ||
    !(INBOX_MESSAGE_STATE_CHANGES as readonly string[]).includes(state)
  ) {
    return `Inbox state must be one of: ${INBOX_MESSAGE_STATE_CHANGES.join(', ')}`;
  }

  return null;
}

/**
 * Validates an {@link KlaviyoInboxApi.trackMessageClick} call at runtime, returning an error
 * message or `null` when valid.
 *
 * @param messageId ID of the tapped message
 * @param options The tapped button, and any extra properties to record
 */
export function validateInboxClick(
  messageId: unknown,
  options: unknown
): string | null {
  if (!isNonEmptyString(messageId)) {
    return 'Inbox messageId is required and must be a non-empty string';
  }

  if (options === undefined || options === null) {
    return null;
  }

  if (typeof options !== 'object' || Array.isArray(options)) {
    return 'Inbox click options must be an object';
  }

  const { actionId, properties } = options as Record<string, unknown>;

  if (actionId !== undefined && !isNonEmptyString(actionId)) {
    return 'Inbox click actionId must be a non-empty string when provided';
  }

  if (
    properties !== undefined &&
    (properties === null ||
      typeof properties !== 'object' ||
      Array.isArray(properties))
  ) {
    return 'Inbox click properties must be an object when provided';
  }

  return null;
}

/**
 * Validates an {@link KlaviyoInboxApi.updateMessageStatesByIds} call at runtime, returning an error
 * message or `null` when valid.
 *
 * @param state The state to apply
 * @param messageIds The IDs of the messages to apply it to
 */
export function validateInboxIdsUpdate(
  state: unknown,
  messageIds: unknown
): string | null {
  if (
    typeof state !== 'string' ||
    !(INBOX_MESSAGE_STATE_CHANGES as readonly string[]).includes(state)
  ) {
    return `Inbox state must be one of: ${INBOX_MESSAGE_STATE_CHANGES.join(', ')}`;
  }

  if (!Array.isArray(messageIds)) {
    return 'Inbox messageIds must be an array of non-empty strings';
  }

  // Index by position: `every` skips the holes in a sparse array, which would then reach native
  // as `undefined`.
  for (let index = 0; index < messageIds.length; index++) {
    if (!isNonEmptyString(messageIds[index])) {
      return 'Inbox messageIds must contain only non-empty strings';
    }
  }

  return null;
}

/**
 * Validates an {@link KlaviyoInboxApi.updateMessageStates} call at runtime, returning an error
 * message or `null` when valid.
 *
 * Both filter fields are required. A bulk change with a missing filter would have to guess which
 * messages the caller meant, and the wrong guess changes or hides data, so it is rejected instead.
 *
 * @param state The state to apply
 * @param filter Which messages to apply it to
 */
export function validateInboxFilterUpdate(
  state: unknown,
  filter: unknown
): string | null {
  if (
    typeof state !== 'string' ||
    !(INBOX_MESSAGE_STATE_CHANGES as readonly string[]).includes(state)
  ) {
    return `Inbox state must be one of: ${INBOX_MESSAGE_STATE_CHANGES.join(', ')}`;
  }

  if (typeof filter !== 'object' || filter === null) {
    return 'Inbox filter is required: use InboxFilter.allMessages or InboxFilter.where(read, archive, types?)';
  }

  const { readFilter, archiveFilter, types } = filter as Record<
    string,
    unknown
  >;
  if (
    typeof readFilter !== 'string' ||
    !INBOX_READ_FILTERS.includes(readFilter)
  ) {
    return `Inbox filter readFilter must be one of: ${INBOX_READ_FILTERS.join(', ')}`;
  }
  if (
    typeof archiveFilter !== 'string' ||
    !INBOX_ARCHIVE_FILTERS.includes(archiveFilter)
  ) {
    return `Inbox filter archiveFilter must be one of: ${INBOX_ARCHIVE_FILTERS.join(', ')}`;
  }

  return validateInboxTypes(types, 'Inbox filter types');
}

/** Returns a string only when the value is one, so absent and non-string values stay absent. */
function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/**
 * Returns a finite number only when the value is one. Rejects numeric strings, `NaN` and
 * infinities, none of which a bridge can produce for a legitimate timestamp or badge.
 */
function optionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
}

/**
 * Parses one bridged destination, returning `null` when it has no usable type.
 */
function parseInboxDestination(raw: unknown): InboxDestination | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }

  const { type, url } = raw as Record<string, unknown>;
  if (!isNonEmptyString(type)) {
    return null;
  }

  return isNonEmptyString(url) ? { type, url } : { type };
}

/**
 * Parses one bridged button, returning `null` when it is not a complete action.
 *
 * A button can legitimately have an empty label, so any string is accepted there.
 */
function parseInboxAction(raw: unknown): InboxAction | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }

  const { id, label, destination } = raw as Record<string, unknown>;
  const parsedDestination = parseInboxDestination(destination);

  if (!isNonEmptyString(id) || typeof label !== 'string') {
    return null;
  }
  if (parsedDestination === null) {
    return null;
  }

  return { id, label, destination: parsedDestination };
}

/**
 * Parses the bridged buttons for one message, preserving the order the push configured them in.
 *
 * A malformed button is dropped and reported rather than failing the whole message: the remaining
 * buttons are still usable, and losing a message is worse than losing one of its buttons.
 */
function parseInboxActions(raw: unknown, messageId: string): InboxAction[] {
  if (raw === undefined || raw === null) {
    return [];
  }

  if (!Array.isArray(raw)) {
    logger.warn(
      `[Klaviyo] Ignoring actions on inbox message ${messageId}: not an array`
    );
    return [];
  }

  const actions: InboxAction[] = [];
  raw.forEach((entry, index) => {
    const action = parseInboxAction(entry);
    if (action === null) {
      logger.warn(
        `[Klaviyo] Ignoring invalid action at index ${index} on inbox message ${messageId}`
      );
      return;
    }
    actions.push(action);
  });

  return actions;
}

/**
 * Parses a bridged string map, such as a message's custom data or attribution.
 *
 * These are metadata rather than payload, so a missing or malformed value falls back to an empty
 * object instead of dropping the message. Individual non-string values are dropped and reported,
 * since the contract is `Record<string, string>`.
 */
function parseInboxStringMap(
  raw: unknown,
  label: string,
  messageId: string
): Record<string, string> {
  if (raw === undefined || raw === null) {
    return {};
  }

  if (typeof raw !== 'object' || Array.isArray(raw)) {
    logger.warn(
      `[Klaviyo] Ignoring ${label} on inbox message ${messageId}: not an object`
    );
    return {};
  }

  // Collected as entries and built with Object.fromEntries, which defines own data properties, so a
  // key such as "__proto__" is kept instead of hitting the Object.prototype setter.
  const entries: [string, string][] = [];
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string') {
      entries.push([key, value]);
    } else {
      logger.warn(
        `[Klaviyo] Ignoring non-string ${label} value for key "${key}" on inbox message ${messageId}`
      );
    }
  }

  return Object.fromEntries(entries);
}

/** Parses bridged media, returning `undefined` when it has no usable URL. */
function parseInboxMedia(raw: unknown): InboxMedia | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return undefined;
  }

  const { url, type } = raw as Record<string, unknown>;
  if (!isNonEmptyString(url)) {
    return undefined;
  }

  const mediaType = optionalString(type);
  return mediaType !== undefined ? { url, type: mediaType } : { url };
}

/**
 * Parses a bridged badge, returning `undefined` when it carries no usable field, so a push that
 * never mentioned the badge stays without one.
 */
function parseInboxBadge(raw: unknown): InboxBadge | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return undefined;
  }

  const data = raw as Record<string, unknown>;
  const apsBadge = optionalNumber(data.apsBadge);
  const config = optionalString(data.config);
  const value = optionalNumber(data.value);
  const notificationCount = optionalNumber(data.notificationCount);

  const badge: InboxBadge = {
    ...(apsBadge !== undefined && { apsBadge }),
    ...(config !== undefined && { config }),
    ...(value !== undefined && { value }),
    ...(notificationCount !== undefined && { notificationCount }),
  };

  return Object.keys(badge).length > 0 ? badge : undefined;
}

/**
 * Parses a bridged content record, returning `null` when it is not a usable push or unknown
 * content.
 */
function parseInboxContent(
  raw: unknown,
  messageId: string
): InboxContent | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }

  const data = raw as Record<string, unknown>;

  if (data.type === 'unknown') {
    if (!isNonEmptyString(data.rawType) || typeof data.json !== 'string') {
      return null;
    }
    return { type: 'unknown', rawType: data.rawType, json: data.json };
  }

  if (data.type !== 'push') {
    return null;
  }

  const receivedAt = optionalNumber(data.receivedAt);
  if (receivedAt === undefined) {
    return null;
  }

  const title = optionalString(data.title);
  const body = optionalString(data.body);
  const media = parseInboxMedia(data.media);
  const badge = parseInboxBadge(data.badge);

  return {
    type: 'push',
    actions: parseInboxActions(data.actions, messageId),
    customData: parseInboxStringMap(data.customData, 'custom data', messageId),
    receivedAt,
    // Conditional spreads keep absent fields absent rather than present-but-undefined.
    ...(title !== undefined && { title }),
    ...(body !== undefined && { body }),
    ...(media !== undefined && { media }),
    ...(badge !== undefined && { badge }),
  };
}

/**
 * Parses a raw bridged record into a validated {@link InboxMessage}.
 *
 * Returns `null` and logs a warning when a required field is missing or of the wrong type:
 * `id`, `type`, `content` (a usable push or unknown content whose type matches `type`),
 * `defaultDestination` (with a usable `type`), `sentAt`, `delivery` and `state`. Those are the fields
 * a host cannot sensibly substitute a default for; everything optional is omitted from the result
 * when absent, so an absent field and an empty one stay distinguishable.
 *
 * @param raw Raw message data from the native bridge
 * @returns A validated InboxMessage, or null when the record is unusable
 */
export function parseInboxMessage(raw: unknown): InboxMessage | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    logger.warn('[Klaviyo] Ignoring inbox message that is not an object');
    return null;
  }

  const data = raw as Record<string, unknown>;
  const missingFields: string[] = [];

  if (!isNonEmptyString(data.id)) missingFields.push('id');
  if (!isNonEmptyString(data.delivery)) missingFields.push('delivery');
  if (optionalNumber(data.sentAt) === undefined) missingFields.push('sentAt');

  const state = parseInboxMessageState(data.state);
  if (state === null) missingFields.push('state');

  const defaultDestination = parseInboxDestination(data.defaultDestination);
  if (defaultDestination === null) missingFields.push('defaultDestination');

  const id = typeof data.id === 'string' ? data.id : '';
  const content = parseInboxContent(data.content, id);
  if (content === null || data.type !== content.type) {
    missingFields.push('content');
  }

  if (missingFields.length > 0) {
    logger.warn(
      `[Klaviyo] Ignoring inbox message with missing or invalid field(s): ${missingFields.join(
        ', '
      )}`
    );
    return null;
  }

  const title = optionalString(data.title);
  const body = optionalString(data.body);
  const thumbnailUrl = optionalString(data.thumbnailUrl);
  const validContent = content as InboxContent;

  return {
    id,
    type: validContent.type,
    content: validContent,
    defaultDestination: defaultDestination as InboxDestination,
    sentAt: data.sentAt as number,
    delivery: data.delivery as string,
    state: state as InboxMessageState,
    attribution: parseInboxStringMap(data.attribution, 'attribution', id),
    // Conditional spreads keep absent fields absent rather than present-but-undefined, so a
    // consumer's `Object.keys` or deep-equality check sees the same shape the native SDK emitted.
    ...(title !== undefined && { title }),
    ...(body !== undefined && { body }),
    ...(thumbnailUrl !== undefined && { thumbnailUrl }),
  };
}

/** Parses a bridged read and archived state, returning `null` unless both are booleans. */
function parseInboxMessageState(raw: unknown): InboxMessageState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }

  const { isRead, isArchived } = raw as Record<string, unknown>;
  if (typeof isRead !== 'boolean' || typeof isArchived !== 'boolean') {
    return null;
  }

  return { isRead, isArchived };
}

/**
 * Parses a raw bridged page into a validated {@link InboxPage}.
 *
 * Individual malformed messages are dropped and reported rather than failing the page: the cursor
 * is still valid for the rest of the inbox, so a consumer can keep paging. The cursor is passed
 * through verbatim — it is opaque and this layer never inspects it.
 *
 * @param raw Raw page data from the native bridge
 * @returns A validated InboxPage; empty when the payload is unusable
 */
export function parseInboxPage(raw: unknown): InboxPage {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    logger.warn('[Klaviyo] Ignoring inbox page that is not an object');
    return { messages: [] };
  }

  const data = raw as Record<string, unknown>;
  const rawMessages = Array.isArray(data.messages) ? data.messages : [];

  if (!Array.isArray(data.messages)) {
    logger.warn('[Klaviyo] Inbox page has no messages array');
  }

  const messages: InboxMessage[] = [];
  for (const entry of rawMessages) {
    const message = parseInboxMessage(entry);
    if (message !== null) {
      messages.push(message);
    }
  }

  return {
    messages,
    ...(isNonEmptyString(data.nextCursor) && { nextCursor: data.nextCursor }),
  };
}
