import { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import type {
  InboxBadge,
  InboxMessage,
  InboxMessageStateChange,
} from 'klaviyo-react-native-sdk';

import { styles } from '../Styles';
import { InboxTestIDs } from './testIDs';

interface InboxMessageRowProps {
  message: InboxMessage;
  onSetState: (messageId: string, state: InboxMessageStateChange) => void;
  /** Record a click on the message, or on one of its buttons when `actionId` is given. */
  onTrackClick: (messageId: string, actionId?: string) => void;
  selected: boolean;
  onToggleSelect: (messageId: string) => void;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'short',
  timeStyle: 'medium',
});

function formatTime(ms: number | undefined): string | null {
  if (ms === undefined) return null;
  return dateFormatter.format(new Date(ms));
}

/**
 * One message, styled the way a mail client shows it: unread is bold on white,
 * read is regular on grey, and archived is tinted red whether or not it was
 * read. The two buttons are labelled with the change a tap makes, not the
 * current state.
 *
 * This is a validation row, not a customer inbox: it never opens the message's
 * destination or runs any of its actions. Tapping the title or summary, or a
 * button in the details, only records the click with `trackMessageClick`.
 */
export function InboxMessageRow({
  message,
  onSetState,
  onTrackClick,
  selected,
  onToggleSelect,
}: InboxMessageRowProps) {
  const [showDetails, setShowDetails] = useState(false);

  const { isRead, isArchived } = message.state;
  const rowStyle = isArchived
    ? styles.inboxMessageRowArchived
    : isRead
      ? styles.inboxMessageRowRead
      : styles.inboxMessageRowUnread;

  // When this device captured it, which only a push records; every message has a send time.
  const received = formatTime(
    message.content.type === 'push'
      ? message.content.receivedAt
      : message.sentAt
  );

  return (
    <View
      style={[styles.inboxMessageRow, rowStyle]}
      testID={InboxTestIDs.message(message.id)}
    >
      <TouchableOpacity
        onPress={() => onTrackClick(message.id)}
        testID={InboxTestIDs.messageTap(message.id)}
        accessibilityRole="button"
        accessibilityLabel="Track a click on this message"
      >
        <View style={styles.inboxMessageTitleRow}>
          <View
            style={[
              styles.inboxUnreadDot,
              isRead && styles.inboxUnreadDotHidden,
            ]}
          />
          <Text
            style={[
              styles.inboxMessageTitle,
              !isRead && styles.inboxMessageTitleUnread,
            ]}
            numberOfLines={1}
          >
            {message.title ?? '(no title)'}
          </Text>
        </View>
        {message.body !== undefined && message.body.length > 0 && (
          <Text style={styles.inboxMessageBody} numberOfLines={2}>
            {message.body}
          </Text>
        )}
      </TouchableOpacity>
      {received !== null && (
        <Text style={styles.inboxMessageTime}>{received}</Text>
      )}

      <View style={styles.inboxMessageActions}>
        <TouchableOpacity
          style={[
            styles.inboxStateButton,
            selected && styles.inboxFilterButtonActive,
          ]}
          onPress={() => onToggleSelect(message.id)}
          testID={InboxTestIDs.selectToggle(message.id)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: selected }}
          accessibilityLabel={selected ? 'Deselect' : 'Select'}
        >
          <Text style={styles.inboxStateButtonText}>
            {selected ? 'Selected' : 'Select'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.inboxStateButton}
          onPress={() => onSetState(message.id, isRead ? 'unread' : 'read')}
          testID={InboxTestIDs.readToggle(message.id)}
          accessibilityRole="button"
          accessibilityLabel={isRead ? 'Mark unread' : 'Mark read'}
        >
          <Text style={styles.inboxStateButtonText}>
            {isRead ? 'Mark unread' : 'Mark read'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.inboxStateButton}
          onPress={() =>
            onSetState(message.id, isArchived ? 'unarchived' : 'archived')
          }
          testID={InboxTestIDs.archiveToggle(message.id)}
          accessibilityRole="button"
          accessibilityLabel={isArchived ? 'Unarchive' : 'Archive'}
        >
          <Text style={styles.inboxStateButtonText}>
            {isArchived ? 'Unarchive' : 'Archive'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.inboxDetailsToggle}
          onPress={() => setShowDetails((prev) => !prev)}
          testID={InboxTestIDs.detailsToggle(message.id)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showDetails }}
        >
          <Text style={styles.inboxDetailsToggleText}>
            {showDetails ? 'Hide details' : 'Details'}
          </Text>
        </TouchableOpacity>
      </View>

      {showDetails && (
        <InboxMessageDetails message={message} onTrackClick={onTrackClick} />
      )}
    </View>
  );
}

/** The badge fields the push set, as `field=value` pairs. */
function describeBadge(badge: InboxBadge | undefined): string | undefined {
  if (badge === undefined) return undefined;
  const parts = Object.entries(badge).map(([key, value]) => `${key}=${value}`);
  return parts.length > 0 ? parts.join(', ') : undefined;
}

/** The raw SDK values, kept for validation and out of the way until asked for. */
function InboxMessageDetails({
  message,
  onTrackClick,
}: {
  message: InboxMessage;
  onTrackClick: InboxMessageRowProps['onTrackClick'];
}) {
  const rows = useMemo(() => {
    const entries: { label: string; value: string }[] = [];
    const add = (label: string, value: string | undefined | null) => {
      if (value !== undefined && value !== null && value !== '') {
        entries.push({ label, value });
      }
    };

    add('id', message.id);
    add('type', message.type);
    add('delivery', message.delivery);
    add('sentAt', formatTime(message.sentAt) ?? undefined);
    add('thumbnailUrl', message.thumbnailUrl);
    add(
      'defaultDestination',
      message.defaultDestination.url
        ? `${message.defaultDestination.type}: ${message.defaultDestination.url}`
        : message.defaultDestination.type
    );

    const { content } = message;
    if (content.type === 'unknown') {
      add('rawType', content.rawType);
      add('json', content.json);
    } else {
      add('receivedAt', formatTime(content.receivedAt) ?? undefined);
      add('content.title', content.title);
      add('content.body', content.body);
      add(
        'media',
        content.media
          ? `${content.media.url}${content.media.type ? ` (${content.media.type})` : ''}`
          : undefined
      );
      add('badge', describeBadge(content.badge));
      content.actions.forEach((action, index) => {
        const destination = action.destination.url
          ? `${action.destination.type}: ${action.destination.url}`
          : action.destination.type;
        add(
          `action ${index + 1} (${action.id})`,
          `${action.label}: ${destination}`
        );
      });
      Object.entries(content.customData)
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([key, value]) => add(`customData.${key}`, value));
    }

    Object.entries(message.attribution)
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([key, value]) => add(`attribution.${key}`, value));

    return entries;
  }, [message]);

  return (
    <View style={styles.inboxDetails} testID={InboxTestIDs.details(message.id)}>
      {rows.map(({ label, value }) => (
        <View style={styles.inboxDetailRow} key={label}>
          <Text style={styles.inboxDetailLabel}>{label}</Text>
          <Text style={styles.inboxDetailValue} selectable>
            {value}
          </Text>
        </View>
      ))}
      {message.content.type === 'push' &&
        message.content.actions.map((action) => (
          <TouchableOpacity
            key={action.id}
            style={styles.inboxStateButton}
            onPress={() => onTrackClick(message.id, action.id)}
            testID={InboxTestIDs.actionClick(message.id, action.id)}
            accessibilityRole="button"
            accessibilityLabel={`Track a click on ${action.label}`}
          >
            <Text style={styles.inboxStateButtonText}>
              Click: {action.label}
            </Text>
          </TouchableOpacity>
        ))}
    </View>
  );
}
