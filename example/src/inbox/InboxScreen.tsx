import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  InboxArchiveFilter,
  InboxReadFilter,
  type InboxMessage,
} from 'klaviyo-react-native-sdk';

import { useInbox } from '../hooks/useInbox';
import { styles } from '../Styles';
import { Collapsible } from '../components/Collapsible';
import { InboxMessageRow } from './InboxMessageRow';
import { InboxTestIDs } from './testIDs';
import {
  MAX_PAGE_SIZE,
  MIN_PAGE_SIZE,
  INBOX_TYPES_CHOICES,
  pagesSummary,
  type InboxFilters,
} from './pages';

/** The filter buttons, "All" first in each row. */
const READ_FILTERS: InboxReadFilter[] = [
  InboxReadFilter.All,
  InboxReadFilter.Unread,
  InboxReadFilter.Read,
];
const ARCHIVE_FILTERS: InboxArchiveFilter[] = [
  InboxArchiveFilter.All,
  InboxArchiveFilter.Active,
  InboxArchiveFilter.Archived,
];

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * The Inbox validation screen. It calls the wrapper's public Mobile Inbox API
 * and shows what each call returned; it is not a customer Inbox UI and never
 * opens a deep link or runs a message action.
 */
export function InboxScreen() {
  const inbox = useInbox();

  // A state notice belongs to the change that caused it; drop it once the
  // notice has been read rather than leaving it on screen indefinitely.
  useEffect(() => {
    if (inbox.stateNotice === null) return;
    const timer = setTimeout(inbox.clearStateNotice, 8000);
    return () => clearTimeout(timer);
  }, [inbox.stateNotice, inbox.clearStateNotice]);

  if (!inbox.available) {
    return (
      <View style={styles.section} testID={InboxTestIDs.SCREEN}>
        <View style={styles.warningContainer}>
          <Text style={styles.warningText}>
            Inbox not included in this build
          </Text>
          <Text style={styles.warningSubtext} testID={InboxTestIDs.UNAVAILABLE}>
            The native inbox module is not linked into this app. Set
            KLAVIYO_INCLUDE_INBOX to "true" in the iOS Podfile and
            klaviyoIncludeInbox to true in Android's gradle.properties, then
            rebuild.
          </Text>
        </View>
      </View>
    );
  }

  const canLoadMore =
    inbox.pages.hasLoaded &&
    inbox.pages.nextCursor !== null &&
    !inbox.isLoading;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      testID={InboxTestIDs.SCREEN}
      refreshControl={
        <RefreshControl
          refreshing={inbox.isRefreshing}
          onRefresh={inbox.refresh}
        />
      }
    >
      <View style={styles.section}>
        <InboxSummary inbox={inbox} />
        <InboxFilters filters={inbox.filters} onChange={inbox.setFilters} />
        <InboxBulkActions inbox={inbox} />
        {inbox.stateNotice !== null && (
          <View
            style={styles.inboxStateNotice}
            testID={InboxTestIDs.STATE_NOTICE}
          >
            <Text style={styles.inboxStateNoticeText}>{inbox.stateNotice}</Text>
          </View>
        )}
        {inbox.errorMessage !== null && (
          <Text style={styles.inboxError} testID={InboxTestIDs.ERROR}>
            {inbox.errorMessage}
          </Text>
        )}
      </View>

      <View style={styles.section}>
        {inbox.messages.length === 0 ? (
          <InboxEmpty inbox={inbox} />
        ) : (
          inbox.pages.pages.map((page, index) => (
            <View key={index}>
              <View
                style={styles.inboxPageHeader}
                testID={InboxTestIDs.pageHeader(index + 1)}
              >
                <Text style={styles.inboxPageHeaderText}>Page {index + 1}</Text>
                <Text style={styles.inboxPageHeaderText}>
                  {page.length} {page.length === 1 ? 'message' : 'messages'}
                </Text>
              </View>
              {page.map((message: InboxMessage) => (
                <InboxMessageRow
                  key={message.id}
                  message={message}
                  onSetState={inbox.updateMessageState}
                  onTrackClick={inbox.trackClick}
                  selected={inbox.selectedIds.includes(message.id)}
                  onToggleSelect={inbox.toggleSelected}
                />
              ))}
            </View>
          ))
        )}

        <View style={styles.inboxFooter}>
          {inbox.isLoading && (
            <>
              <ActivityIndicator />
              <Text style={styles.inboxFooterText}>
                {inbox.pages.hasLoaded ? 'Loading next page…' : 'Loading…'}
              </Text>
            </>
          )}
          {canLoadMore && (
            <TouchableOpacity
              style={styles.actionButton}
              onPress={inbox.loadNextPage}
              testID={InboxTestIDs.FETCH_NEXT_PAGE_BUTTON}
              accessibilityRole="button"
              accessibilityLabel="Load next page"
            >
              <Text style={styles.actionButtonText}>
                Load page {inbox.pages.pages.length + 1}
              </Text>
            </TouchableOpacity>
          )}
          {inbox.pages.hasLoaded &&
            inbox.pages.nextCursor === null &&
            inbox.messages.length > 0 && (
              <Text
                style={styles.inboxFooterText}
                testID={InboxTestIDs.END_OF_INBOX_TEXT}
              >
                End of inbox
              </Text>
            )}
          {inbox.pages.hasLoaded && inbox.messages.length > 0 && (
            <Text
              style={styles.inboxFooterText}
              testID={InboxTestIDs.PAGE_COUNT_TEXT}
            >
              {inbox.messages.length} messages · {inbox.pages.pages.length}{' '}
              {inbox.pages.pages.length === 1 ? 'page' : 'pages'} · page size{' '}
              {inbox.pageSize}
            </Text>
          )}
          <TouchableOpacity
            style={styles.inboxRefreshButton}
            onPress={inbox.refresh}
            testID="inbox_refresh_button"
            accessibilityRole="button"
            accessibilityLabel="Refresh inbox"
          >
            <Text style={styles.actionButtonText}>Refresh</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.section}>
        <Collapsible
          title="Diagnostics"
          testID={InboxTestIDs.DIAGNOSTICS_TOGGLE}
        >
          <DiagnosticRow
            label="Change signals"
            value={String(inbox.changeSignalCount)}
            testID={InboxTestIDs.CHANGE_SIGNAL_COUNT}
          />
          <DiagnosticRow
            label="Last change"
            value={
              inbox.lastChangeAt === null
                ? 'None'
                : new Date(inbox.lastChangeAt).toLocaleTimeString()
            }
            testID={InboxTestIDs.LAST_CHANGE}
          />
          <DiagnosticRow
            label="Next cursor"
            value={
              inbox.pages.nextCursor === null ? 'None (last page)' : 'Present'
            }
            testID={InboxTestIDs.NEXT_CURSOR}
          />
          <DiagnosticRow
            label="Last call"
            value={inbox.lastCall?.name ?? 'None yet'}
            testID={InboxTestIDs.LAST_CALL_NAME}
          />
          <DiagnosticRow
            label="Args"
            value={inbox.lastCall?.args ?? ''}
            testID={InboxTestIDs.LAST_CALL_ARGS}
          />
          <DiagnosticRow
            label="Result"
            value={inbox.lastCall?.outcome ?? ''}
            testID={InboxTestIDs.LAST_CALL_OUTCOME}
          />
          {inbox.lastCall !== null && (
            <ShareButton
              label="Share last call"
              testID={InboxTestIDs.LAST_CALL_SHARE}
              text={`${inbox.lastCall.name}\nargs: ${inbox.lastCall.args}\n${inbox.lastCall.outcome}`}
            />
          )}
          <DiagnosticRow
            label="Page size"
            value={String(inbox.pageSize)}
            testID={InboxTestIDs.PAGE_SIZE_VALUE}
          />
          <View style={styles.inboxFilterRow}>
            <Text style={styles.inboxFilterLabel}>Size</Text>
            <View style={styles.inboxFilterOptions}>
              <TouchableOpacity
                style={styles.inboxFilterButton}
                onPress={() => inbox.setPageSize(inbox.pageSize - 1)}
                disabled={inbox.pageSize <= MIN_PAGE_SIZE}
                testID={InboxTestIDs.PAGE_SIZE_DECREASE}
                accessibilityRole="button"
                accessibilityLabel="Decrease page size"
              >
                <Text style={styles.inboxFilterButtonText}>−</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.inboxFilterButton}
                onPress={() => inbox.setPageSize(inbox.pageSize + 1)}
                disabled={inbox.pageSize >= MAX_PAGE_SIZE}
                testID={InboxTestIDs.PAGE_SIZE_INCREASE}
                accessibilityRole="button"
                accessibilityLabel="Increase page size"
              >
                <Text style={styles.inboxFilterButtonText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Collapsible>
        <Collapsible
          title="Cursor tools"
          testID={InboxTestIDs.CURSOR_TOOLS_TOGGLE}
        >
          <CursorTools inbox={inbox} />
        </Collapsible>
      </View>
    </ScrollView>
  );
}

function InboxSummary({ inbox }: { inbox: ReturnType<typeof useInbox> }) {
  return (
    <View style={styles.inboxSummaryRow}>
      <View style={styles.inboxSummaryColumn}>
        <Text style={styles.inboxSummaryHeadline} testID={InboxTestIDs.SUMMARY}>
          {pagesSummary(inbox.pages)}
        </Text>
        <Text style={styles.inboxSummarySubtext}>
          {inbox.filters.read} read · {inbox.filters.archive} archive ·{' '}
          {inbox.filters.types} types · {inbox.changeSignalCount} signals
        </Text>
      </View>
      {inbox.unreadCount > 0 && (
        <View
          style={styles.inboxUnreadBadge}
          testID={InboxTestIDs.UNREAD_BADGE}
          accessibilityLabel={`${inbox.unreadCount} unread, not archived`}
        >
          <Text style={styles.inboxUnreadBadgeText}>{inbox.unreadCount}</Text>
        </View>
      )}
    </View>
  );
}

function FilterButtons<T extends string>({
  label,
  options,
  selected,
  testID,
  onSelect,
}: {
  label: string;
  options: readonly T[];
  selected: T;
  testID: (option: T) => string;
  onSelect: (option: T) => void;
}) {
  return (
    <View style={styles.inboxFilterRow}>
      <Text style={styles.inboxFilterLabel}>{label}</Text>
      <View style={styles.inboxFilterOptions}>
        {options.map((option) => {
          const active = option === selected;
          return (
            <TouchableOpacity
              key={option}
              style={[
                styles.inboxFilterButton,
                active && styles.inboxFilterButtonActive,
              ]}
              onPress={() => onSelect(option)}
              testID={testID(option)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={styles.inboxFilterButtonText}>
                {capitalize(option)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function InboxFilters({
  filters,
  onChange,
}: {
  filters: InboxFilters;
  onChange: (filters: InboxFilters) => void;
}) {
  return (
    <>
      <FilterButtons
        label="Read"
        options={READ_FILTERS}
        selected={filters.read}
        testID={InboxTestIDs.readFilter}
        onSelect={(read) => onChange({ ...filters, read })}
      />
      <FilterButtons
        label="Archive"
        options={ARCHIVE_FILTERS}
        selected={filters.archive}
        testID={InboxTestIDs.archiveFilter}
        onSelect={(archive) => onChange({ ...filters, archive })}
      />
      <FilterButtons
        label="Types"
        options={INBOX_TYPES_CHOICES}
        selected={filters.types}
        testID={InboxTestIDs.typesFilter}
        onSelect={(types) => onChange({ ...filters, types })}
      />
    </>
  );
}

/** The bulk calls. They apply to the chosen Types, so "None" shows the SDK matching nothing. */
function InboxBulkActions({ inbox }: { inbox: ReturnType<typeof useInbox> }) {
  const actions = [
    {
      label: 'Mark all read',
      testID: InboxTestIDs.BULK_MARK_ALL_READ,
      onPress: inbox.markAllRead,
    },
    {
      label: 'Archive all',
      testID: InboxTestIDs.BULK_ARCHIVE_ALL,
      onPress: inbox.archiveAll,
    },
    {
      label: 'Unarchive all',
      testID: InboxTestIDs.BULK_UNARCHIVE_ALL,
      onPress: inbox.unarchiveAll,
    },
    {
      label: 'Clear all',
      testID: InboxTestIDs.CLEAR_ALL,
      onPress: inbox.clearAll,
    },
    {
      label: 'Reset profile',
      testID: InboxTestIDs.RESET_PROFILE,
      onPress: inbox.resetProfile,
    },
  ];
  const selected = inbox.selectedIds.length;
  const selectionActions = [
    {
      label: `Mark ${selected} selected read`,
      testID: InboxTestIDs.SELECTED_MARK_READ,
      state: 'read' as const,
    },
    {
      label: `Archive ${selected} selected`,
      testID: InboxTestIDs.SELECTED_ARCHIVE,
      state: 'archived' as const,
    },
  ];
  return (
    <View>
      {selected > 0 && (
        <View style={styles.inboxFilterOptions}>
          {selectionActions.map(({ label, testID, state }) => (
            <TouchableOpacity
              key={testID}
              style={styles.inboxFilterButton}
              onPress={() => fireAndForget(inbox.updateSelected(state))}
              testID={testID}
              accessibilityRole="button"
              accessibilityLabel={label}
            >
              <Text style={styles.inboxFilterButtonText}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      <View style={styles.inboxBulkRow}>
        {actions.map(({ label, testID, onPress }) => (
          <TouchableOpacity
            key={testID}
            style={styles.inboxFilterButton}
            onPress={onPress}
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={label}
          >
            <Text style={styles.inboxFilterButtonText}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

/** Share the text, so it can be copied from the share sheet. The example adds no clipboard module. */
function ShareButton({
  label,
  text,
  testID,
}: {
  label: string;
  text: string;
  testID: string;
}) {
  return (
    <TouchableOpacity
      style={styles.inboxStateButton}
      onPress={() => {
        Share.share({ message: text }).catch(() => {});
      }}
      testID={testID}
      accessibilityRole="button"
    >
      <Text style={styles.inboxStateButtonText}>{label}</Text>
    </TouchableOpacity>
  );
}

/**
 * Cursor checks. Save the next cursor, change the filters or types, then resume: the SDK should
 * reject it with INBOX_INVALID_CURSOR, because a cursor belongs to the query that issued it. A
 * pasted cursor is sent under the current filters and types, and the list is left as it is.
 */
function CursorTools({ inbox }: { inbox: ReturnType<typeof useInbox> }) {
  const [pasted, setPasted] = useState('');
  const next = inbox.pages.nextCursor;
  return (
    <View>
      <DiagnosticRow
        label="Next cursor"
        value={next ?? 'None (last page)'}
        testID={InboxTestIDs.CURSOR_VALUE}
      />
      {next !== null && (
        <ShareButton
          label="Share cursor"
          testID={InboxTestIDs.CURSOR_SHARE}
          text={next}
        />
      )}
      <TouchableOpacity
        style={styles.inboxStateButton}
        onPress={inbox.saveCursor}
        disabled={next === null}
        testID={InboxTestIDs.CURSOR_SAVE}
        accessibilityRole="button"
      >
        <Text style={styles.inboxStateButtonText}>Save next cursor</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.inboxStateButton}
        onPress={() => fireAndForget(inbox.resumeSavedCursor())}
        disabled={inbox.savedCursor === null}
        testID={InboxTestIDs.CURSOR_RESUME}
        accessibilityRole="button"
      >
        <Text style={styles.inboxStateButtonText}>
          Resume saved cursor
          {inbox.savedCursor === null
            ? ''
            : ` (${inbox.savedCursor.filters.read}/${inbox.savedCursor.filters.archive}/${inbox.savedCursor.filters.types})`}
        </Text>
      </TouchableOpacity>
      <TextInput
        value={pasted}
        onChangeText={setPasted}
        placeholder="Paste a cursor"
        autoCapitalize="none"
        autoCorrect={false}
        testID={InboxTestIDs.CURSOR_INPUT}
      />
      <TouchableOpacity
        style={styles.inboxStateButton}
        onPress={() => fireAndForget(inbox.probeCursor(pasted))}
        testID={InboxTestIDs.CURSOR_FETCH}
        accessibilityRole="button"
      >
        <Text style={styles.inboxStateButtonText}>
          Fetch with pasted cursor
        </Text>
      </TouchableOpacity>
    </View>
  );
}

function fireAndForget(promise: Promise<void>): void {
  promise.catch(() => {});
}

function InboxEmpty({ inbox }: { inbox: ReturnType<typeof useInbox> }) {
  let text: string;
  if (!inbox.pages.hasLoaded) {
    text = 'Not fetched yet.';
  } else {
    text =
      'The page is empty. fetchPage returns an empty page until the SDK is ' +
      'initialized and a Klaviyo push is delivered. Send a push with ' +
      'mutable-content: 1 (iOS) or wait for FCM delivery (Android).';
  }
  return (
    <Text style={styles.inboxEmpty} testID={InboxTestIDs.EMPTY}>
      {text}
    </Text>
  );
}

function DiagnosticRow({
  label,
  value,
  testID,
}: {
  label: string;
  value: string;
  testID: string;
}) {
  return (
    <View style={styles.inboxDetailRow}>
      <Text style={styles.inboxDetailLabel}>{label}</Text>
      <Text style={styles.inboxDiagnosticsValue} testID={testID}>
        {value}
      </Text>
    </View>
  );
}
