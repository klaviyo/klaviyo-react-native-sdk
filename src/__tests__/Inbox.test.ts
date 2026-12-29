import {
  InboxArchiveFilter,
  InboxError,
  InboxErrorCode,
  InboxFilter,
  InboxReadFilter,
  parseInboxMessage,
  parseInboxPage,
  toInboxError,
  validateInboxClick,
  validateInboxFilterUpdate,
  validateInboxIdsUpdate,
  validateInboxPageOptions,
  validateInboxStateUpdate,
  validateInboxTypesOptions,
} from '../Inbox';
import { setJsLoggingEnabled } from '../Logger';

/** A list with a hole at index 0, which `some` and `every` skip over. */
const sparseTypes: unknown[] = [];
sparseTypes[1] = 'push';

/** A complete, valid bridged push content, as the native bridges emit one. */
function validBridgedPushContent(
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    type: 'push',
    title: 'Your order shipped (full)',
    body: 'Tracking is available (full)',
    media: { url: 'https://cdn.example.com/img.png', type: 'image/png' },
    actions: [
      {
        id: 'action-1',
        label: 'Track',
        destination: { type: 'open_url', url: 'https://example.com/track' },
      },
    ],
    customData: { orderId: '1', campaign: 'shipping' },
    badge: { apsBadge: 3, config: 'set_count', value: 5, notificationCount: 7 },
    receivedAt: 1_700_000_001_000,
    ...overrides,
  };
}

/** A complete, valid bridged message, as the native bridges emit one. */
function validBridgedMessage(
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    id: 'msg-1',
    type: 'push',
    content: validBridgedPushContent(),
    title: 'Your order shipped',
    body: 'Tracking is available',
    thumbnailUrl: 'https://cdn.example.com/img.png',
    defaultDestination: { type: 'deep_link', url: 'myapp://orders/1' },
    sentAt: 1_700_000_000_000,
    delivery: 'captured',
    state: { isRead: false, isArchived: false },
    attribution: { tm: 'tm-1', c: 'AbC123' },
    ...overrides,
  };
}

/** The bridged form of a message whose type this SDK has no case for. */
function unknownBridgedMessage(
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return validBridgedMessage({
    type: 'unknown',
    content: { type: 'unknown', rawType: 'coupon', json: '{"code":"SAVE10"}' },
    ...overrides,
  });
}

describe('parseInboxMessage', () => {
  let consoleWarnSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
  });

  afterEach(() => {
    consoleWarnSpy.mockRestore();
  });

  it('maps a complete bridged record to the public shape', () => {
    expect(parseInboxMessage(validBridgedMessage())).toEqual({
      id: 'msg-1',
      type: 'push',
      content: {
        type: 'push',
        title: 'Your order shipped (full)',
        body: 'Tracking is available (full)',
        media: { url: 'https://cdn.example.com/img.png', type: 'image/png' },
        actions: [
          {
            id: 'action-1',
            label: 'Track',
            destination: { type: 'open_url', url: 'https://example.com/track' },
          },
        ],
        customData: { orderId: '1', campaign: 'shipping' },
        badge: {
          apsBadge: 3,
          config: 'set_count',
          value: 5,
          notificationCount: 7,
        },
        receivedAt: 1_700_000_001_000,
      },
      title: 'Your order shipped',
      body: 'Tracking is available',
      thumbnailUrl: 'https://cdn.example.com/img.png',
      defaultDestination: { type: 'deep_link', url: 'myapp://orders/1' },
      sentAt: 1_700_000_000_000,
      delivery: 'captured',
      state: { isRead: false, isArchived: false },
      attribution: { tm: 'tm-1', c: 'AbC123' },
    });
    expect(consoleWarnSpy).not.toHaveBeenCalled();
  });

  it('preserves action order', () => {
    const message = parseInboxMessage(
      validBridgedMessage({
        content: validBridgedPushContent({
          actions: [
            { id: 'a', label: 'First', destination: { type: 'open_app' } },
            { id: 'b', label: 'Second', destination: { type: 'open_app' } },
            { id: 'c', label: 'Third', destination: { type: 'open_app' } },
          ],
        }),
      })
    );

    expect(
      message?.content.type === 'push' &&
        message.content.actions.map((action) => action.id)
    ).toEqual(['a', 'b', 'c']);
  });

  it('omits absent optional fields rather than emitting undefined', () => {
    const message = parseInboxMessage({
      id: 'msg-2',
      type: 'push',
      content: { type: 'push', receivedAt: 1_700_000_001_000 },
      defaultDestination: { type: 'open_app' },
      sentAt: 1_700_000_000_000,
      delivery: 'server',
      state: { isRead: true, isArchived: false },
    });

    expect(message).toEqual({
      id: 'msg-2',
      type: 'push',
      content: {
        type: 'push',
        actions: [],
        customData: {},
        receivedAt: 1_700_000_001_000,
      },
      defaultDestination: { type: 'open_app' },
      sentAt: 1_700_000_000_000,
      delivery: 'server',
      state: { isRead: true, isArchived: false },
      attribution: {},
    });
    // The distinction matters: a consumer's Object.keys or deep-equality check sees the same
    // shape the native SDK emitted.
    expect(Object.keys(message!)).not.toContain('title');
    expect(Object.keys(message!)).not.toContain('thumbnailUrl');
    expect(Object.keys(message!.content)).not.toContain('badge');
    expect(Object.keys(message!.content)).not.toContain('media');
  });

  it('has no collapse id, whether it is bridged on the message or on the content', () => {
    const message = parseInboxMessage(
      validBridgedMessage({
        collapseId: 'collapse-1',
        content: validBridgedPushContent({ collapseId: 'collapse-1' }),
      })
    );

    expect(message).not.toBeNull();
    expect(message).not.toHaveProperty('collapseId');
    expect(message?.content).not.toHaveProperty('collapseId');
  });

  it('drops an absent url from a destination instead of emitting an empty one', () => {
    const message = parseInboxMessage(
      validBridgedMessage({ defaultDestination: { type: 'open_app', url: '' } })
    );

    expect(message?.defaultDestination).toEqual({ type: 'open_app' });
  });

  describe('badge', () => {
    const badgeOf = (badge: unknown) => {
      const message = parseInboxMessage(
        validBridgedMessage({ content: validBridgedPushContent({ badge }) })
      );
      return message?.content.type === 'push' ? message.content : undefined;
    };

    it('keeps the four fields iOS sends', () => {
      expect(
        badgeOf({
          apsBadge: 3,
          config: 'set_count',
          value: 5,
          notificationCount: 7,
        })?.badge
      ).toEqual({
        apsBadge: 3,
        config: 'set_count',
        value: 5,
        notificationCount: 7,
      });
    });

    it('keeps a badge that has only the notification count, the shape Android sends', () => {
      expect(badgeOf({ notificationCount: 4 })?.badge).toEqual({
        notificationCount: 4,
      });
    });

    it('drops a badge with no usable field', () => {
      expect(badgeOf({})).not.toHaveProperty('badge');
      expect(badgeOf({ apsBadge: 'many', config: 7 })).not.toHaveProperty(
        'badge'
      );
    });

    it.each([null, 3, 'many', []])('drops a badge that is %p', (badge) => {
      expect(badgeOf(badge)).not.toHaveProperty('badge');
    });

    it('drops a field that is not the right type but keeps the others', () => {
      expect(badgeOf({ apsBadge: 'many', value: 5 })?.badge).toEqual({
        value: 5,
      });
    });
  });

  describe('unknown content', () => {
    it('keeps the raw type and JSON verbatim', () => {
      const message = parseInboxMessage(unknownBridgedMessage());

      expect(message).toEqual({
        id: 'msg-1',
        type: 'unknown',
        content: {
          type: 'unknown',
          rawType: 'coupon',
          json: '{"code":"SAVE10"}',
        },
        title: 'Your order shipped',
        body: 'Tracking is available',
        thumbnailUrl: 'https://cdn.example.com/img.png',
        defaultDestination: { type: 'deep_link', url: 'myapp://orders/1' },
        sentAt: 1_700_000_000_000,
        delivery: 'captured',
        state: { isRead: false, isArchived: false },
        attribution: { tm: 'tm-1', c: 'AbC123' },
      });
      expect(consoleWarnSpy).not.toHaveBeenCalled();
    });

    it('keeps the envelope of an unknown message intact', () => {
      const message = parseInboxMessage(
        unknownBridgedMessage({ state: { isRead: true, isArchived: true } })
      );

      expect(message?.title).toBe('Your order shipped');
      expect(message?.state).toEqual({ isRead: true, isArchived: true });
    });

    it('accepts empty JSON text', () => {
      const message = parseInboxMessage(
        unknownBridgedMessage({
          content: { type: 'unknown', rawType: 'coupon', json: '' },
        })
      );

      expect(message?.content).toEqual({
        type: 'unknown',
        rawType: 'coupon',
        json: '',
      });
    });

    it.each([
      ['rawType', { type: 'unknown', json: '{}' }],
      ['rawType', { type: 'unknown', rawType: '', json: '{}' }],
      ['json', { type: 'unknown', rawType: 'coupon' }],
      ['json', { type: 'unknown', rawType: 'coupon', json: { code: 'x' } }],
    ])(
      'drops a message whose unknown content has a bad %s',
      (_field, content) => {
        expect(
          parseInboxMessage(unknownBridgedMessage({ content }))
        ).toBeNull();
        expect(consoleWarnSpy).toHaveBeenCalledWith(
          expect.stringContaining('content')
        );
      }
    );
  });

  it('drops a message whose type disagrees with its content', () => {
    expect(
      parseInboxMessage(validBridgedMessage({ type: 'unknown' }))
    ).toBeNull();
    expect(
      parseInboxMessage(unknownBridgedMessage({ type: 'push' }))
    ).toBeNull();
    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('content')
    );
  });

  it('drops a message with a content type this SDK does not know', () => {
    expect(
      parseInboxMessage(
        validBridgedMessage({
          type: 'coupon',
          content: { type: 'coupon', code: 'x' },
        })
      )
    ).toBeNull();
  });

  it('drops a message whose timestamps are non-finite rather than propagating NaN', () => {
    expect(
      parseInboxMessage(validBridgedMessage({ sentAt: Number.NaN }))
    ).toBeNull();
    expect(
      parseInboxMessage(
        validBridgedMessage({
          content: validBridgedPushContent({ receivedAt: Infinity }),
        })
      )
    ).toBeNull();
  });

  it('names every missing envelope field at once', () => {
    parseInboxMessage(
      validBridgedMessage({ sentAt: undefined, delivery: undefined })
    );

    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringMatching(/delivery, sentAt/)
    );
  });

  it('keeps an empty action label, which is a legitimate value', () => {
    const message = parseInboxMessage(
      validBridgedMessage({
        content: validBridgedPushContent({
          actions: [{ id: 'a', label: '', destination: { type: 'open_app' } }],
        }),
      })
    );

    expect(
      message?.content.type === 'push' && message.content.actions[0]?.label
    ).toBe('');
  });

  it('keeps destination types this SDK does not know, so a newer native SDK still works', () => {
    const message = parseInboxMessage(
      validBridgedMessage({ defaultDestination: { type: 'open_screen' } })
    );

    expect(message?.defaultDestination).toEqual({ type: 'open_screen' });
  });

  it('keeps deliveries this SDK does not know', () => {
    const message = parseInboxMessage(
      validBridgedMessage({ delivery: 'synced' })
    );

    expect(message?.delivery).toBe('synced');
  });

  describe('dropping malformed data', () => {
    it.each([
      ['id', { id: undefined }],
      ['id', { id: '' }],
      ['id', { id: 42 }],
      ['delivery', { delivery: '' }],
      ['state', { state: undefined }],
      ['state', { state: { isRead: 'false', isArchived: false } }],
      ['state', { state: { isRead: false } }],
      ['state', { state: [] }],
      ['sentAt', { sentAt: undefined }],
      ['sentAt', { sentAt: null }],
      ['sentAt', { sentAt: '1700000000000' }],
      ['sentAt', { sentAt: Number.NaN }],
      ['content', { content: undefined }],
      ['content', { content: validBridgedPushContent({ receivedAt: null }) }],
      [
        'content',
        { content: validBridgedPushContent({ receivedAt: undefined }) },
      ],
      ['content', { type: undefined }],
      ['defaultDestination', { defaultDestination: undefined }],
      ['defaultDestination', { defaultDestination: { type: '' } }],
    ])('returns null when %s is invalid', (field, overrides) => {
      const result = parseInboxMessage(validBridgedMessage(overrides));

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining(field)
      );
    });

    it('returns null for a non-object record', () => {
      expect(parseInboxMessage('nope')).toBeNull();
      expect(parseInboxMessage(null)).toBeNull();
      expect(parseInboxMessage([])).toBeNull();
    });
  });

  describe('degrading gracefully where the data is still usable', () => {
    const contentOf = (overrides: Record<string, unknown>) => {
      const message = parseInboxMessage(
        validBridgedMessage({ content: validBridgedPushContent(overrides) })
      );
      return message?.content.type === 'push' ? message.content : undefined;
    };

    it('falls back to empty custom data and warns', () => {
      expect(contentOf({ customData: 'nope' })?.customData).toEqual({});
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('custom data')
      );
    });

    it('drops non-string custom data values individually', () => {
      expect(
        contentOf({ customData: { keep: 'yes', drop: 7 } })?.customData
      ).toEqual({ keep: 'yes' });
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('"drop"')
      );
    });

    it('keeps a "__proto__" key as an own entry in custom data and attribution', () => {
      // JSON.parse creates "__proto__" as an own property, as a bridged payload would.
      const protoMap = JSON.parse('{"__proto__":"value","keep":"yes"}');
      const message = parseInboxMessage(
        validBridgedMessage({
          attribution: protoMap,
          content: {
            ...(validBridgedMessage().content as object),
            customData: protoMap,
          },
        })
      );
      const customData =
        message?.content.type === 'push' ? message.content.customData : {};

      expect(Object.keys(customData)).toEqual(['__proto__', 'keep']);
      expect(Object.keys(message?.attribution ?? {})).toEqual([
        '__proto__',
        'keep',
      ]);
    });

    it('falls back to empty attribution and warns', () => {
      const message = parseInboxMessage(
        validBridgedMessage({ attribution: 'nope' })
      );

      expect(message?.attribution).toEqual({});
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('attribution')
      );
    });

    it('drops non-string attribution values individually', () => {
      const message = parseInboxMessage(
        validBridgedMessage({ attribution: { keep: '1', drop: 1 } })
      );

      expect(message?.attribution).toEqual({ keep: '1' });
    });

    it('drops malformed actions individually but keeps the rest', () => {
      const content = contentOf({
        actions: [
          { id: 'a', label: 'Keep', destination: { type: 'open_app' } },
          { id: '', label: 'No id', destination: { type: 'open_app' } },
          { id: 'c', label: 'No destination' },
          'not-an-action',
          { id: 'e', label: 'Also keep', destination: { type: 'open_app' } },
        ],
      });

      expect(content?.actions.map((action) => action.id)).toEqual(['a', 'e']);
      expect(consoleWarnSpy).toHaveBeenCalledTimes(3);
    });

    it('falls back to no actions when the array itself is malformed', () => {
      expect(contentOf({ actions: 'nope' })?.actions).toEqual([]);
    });

    it('drops media with no usable url', () => {
      expect(contentOf({ media: { type: 'image/png' } })).not.toHaveProperty(
        'media'
      );
    });

    it('keeps media with no type', () => {
      expect(
        contentOf({ media: { url: 'https://cdn.example.com/a.mp4' } })?.media
      ).toEqual({ url: 'https://cdn.example.com/a.mp4' });
    });
  });
});

describe('parseInboxPage', () => {
  let consoleWarnSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
  });

  afterEach(() => {
    consoleWarnSpy.mockRestore();
  });

  it('parses messages and passes the cursor through verbatim', () => {
    // An opaque token: the JS layer must never parse it, so a nonsense value has to survive.
    const nextCursor = 'not-a-real-cursor::%%::still-opaque';

    const page = parseInboxPage({
      messages: [
        validBridgedMessage({ id: 'a' }),
        validBridgedMessage({ id: 'b' }),
      ],
      nextCursor,
    });

    expect(page.messages.map((message) => message.id)).toEqual(['a', 'b']);
    expect(page.nextCursor).toBe(nextCursor);
  });

  it('omits nextCursor on the last page', () => {
    const page = parseInboxPage({
      messages: [validBridgedMessage()],
      nextCursor: null,
    });

    expect(page).not.toHaveProperty('nextCursor');
  });

  it('omits an empty nextCursor', () => {
    const page = parseInboxPage({ messages: [], nextCursor: '' });

    expect(page).not.toHaveProperty('nextCursor');
  });

  it('keeps valid messages when a sibling is malformed', () => {
    const page = parseInboxPage({
      messages: [validBridgedMessage({ id: 'good' }), { id: '' }],
      nextCursor: 'cursor-2',
    });

    expect(page.messages.map((message) => message.id)).toEqual(['good']);
    // The cursor stays usable, so a consumer can keep paging past the bad record.
    expect(page.nextCursor).toBe('cursor-2');
  });

  it('skips a message that arrives without its send time and keeps paging', () => {
    const page = parseInboxPage({
      messages: [
        validBridgedMessage({ id: 'good' }),
        validBridgedMessage({ id: 'no-times', sentAt: null }),
      ],
      nextCursor: 'cursor-2',
    });

    expect(page.messages.map((message) => message.id)).toEqual(['good']);
    expect(page.nextCursor).toBe('cursor-2');
  });

  it('returns an empty page for a malformed payload', () => {
    expect(parseInboxPage(null)).toEqual({ messages: [] });
    expect(parseInboxPage('nope')).toEqual({ messages: [] });
  });

  it('returns an empty page when messages is not an array', () => {
    expect(parseInboxPage({ messages: 'nope' })).toEqual({ messages: [] });
    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('no messages array')
    );
  });
});

describe('validateInboxPageOptions', () => {
  it('accepts absent options', () => {
    expect(validateInboxPageOptions(undefined)).toBeNull();
    expect(validateInboxPageOptions(null)).toBeNull();
  });

  it('accepts a page size and cursor', () => {
    expect(
      validateInboxPageOptions({ pageSize: 20, cursor: 'abc' })
    ).toBeNull();
  });

  it('does not reject an out-of-range page size, which native clamps', () => {
    expect(validateInboxPageOptions({ pageSize: 0 })).toBeNull();
    expect(validateInboxPageOptions({ pageSize: 5_000 })).toBeNull();
    expect(validateInboxPageOptions({ pageSize: 2.7 })).toBeNull();
  });

  it.each([
    ['a string', 'nope'],
    ['an array', []],
    ['a number', 5],
  ])('rejects options that is %s', (_label, options) => {
    expect(validateInboxPageOptions(options)).toContain('must be an object');
  });

  it.each([
    ['a string', '20'],
    ['NaN', Number.NaN],
    ['Infinity', Infinity],
  ])('rejects a page size that is %s', (_label, pageSize) => {
    expect(validateInboxPageOptions({ pageSize })).toContain('pageSize');
  });

  describe('filters', () => {
    it.each(['all', 'unread', 'read'])('accepts the %s read filter', (f) => {
      expect(validateInboxPageOptions({ readFilter: f })).toBeNull();
    });

    it.each(['active', 'archived', 'all'])(
      'accepts the %s archive filter',
      (f) => {
        expect(validateInboxPageOptions({ archiveFilter: f })).toBeNull();
      }
    );

    it('accepts both filters together with a cursor', () => {
      expect(
        validateInboxPageOptions({
          cursor: 'abc',
          readFilter: 'unread',
          archiveFilter: 'archived',
        })
      ).toBeNull();
    });

    it.each([
      ['an unknown read filter', { readFilter: 'deleted' }, 'readFilter'],
      ['a differently-cased read filter', { readFilter: 'ALL' }, 'readFilter'],
      ['a non-string read filter', { readFilter: 1 }, 'readFilter'],
      ['a null read filter', { readFilter: null }, 'readFilter'],
      [
        'an unknown archive filter',
        { archiveFilter: 'archivedOnly' },
        'archiveFilter',
      ],
      [
        'a differently-cased archive filter',
        { archiveFilter: 'Active' },
        'archiveFilter',
      ],
      ['a non-string archive filter', { archiveFilter: [] }, 'archiveFilter'],
    ])('rejects %s', (_label, options, field) => {
      // Rejected rather than defaulted: substituting a default would quietly return the wrong
      // messages.
      expect(validateInboxPageOptions(options)).toContain(field);
    });

    it('names the supported values so a caller can correct the call', () => {
      expect(validateInboxPageOptions({ readFilter: 'nope' })).toContain(
        'all, unread, read'
      );
      expect(validateInboxPageOptions({ archiveFilter: 'nope' })).toContain(
        'active, archived, all'
      );
    });
  });

  describe('types', () => {
    it.each([
      ['no types', undefined],
      ['an empty list, which matches nothing', []],
      ['both known types', ['push', 'unknown']],
    ])('accepts %s', (_label, types) => {
      expect(validateInboxPageOptions({ types })).toBeNull();
    });

    it.each([
      ['an unknown name', ['sms']],
      ['a string instead of a list', 'push'],
      ['null', null],
      ['a non-string entry', [1]],
      ['a sparse list', sparseTypes],
    ])('rejects %s', (_label, types) => {
      expect(validateInboxPageOptions({ types })).toContain('types');
    });
  });
});

describe('validateInboxClick', () => {
  it.each([
    ['no options', undefined],
    ['null options', null],
    ['an empty options object', {}],
    ['a button', { actionId: 'a1' }],
    ['properties', { properties: { screen: 'inbox' } }],
    ['a button and properties', { actionId: 'a1', properties: { n: 1 } }],
  ])('accepts %s', (_label, options) => {
    expect(validateInboxClick('msg-1', options)).toBeNull();
  });

  it.each([
    ['an empty message ID', ''],
    ['a blank message ID', '   '],
    ['a non-string message ID', 42],
  ])('rejects %s', (_label, messageId) => {
    expect(validateInboxClick(messageId, undefined)).toContain('messageId');
  });

  it.each([
    ['an empty actionId', { actionId: '' }],
    ['a non-string actionId', { actionId: 3 }],
  ])('rejects %s', (_label, options) => {
    expect(validateInboxClick('msg-1', options)).toContain('actionId');
  });

  it.each([
    ['null properties', { properties: null }],
    ['array properties', { properties: [] }],
    ['string properties', { properties: 'x' }],
  ])('rejects %s', (_label, options) => {
    expect(validateInboxClick('msg-1', options)).toContain('properties');
  });

  it.each([
    ['a string', 'inbox'],
    ['an array', []],
  ])('rejects %s as the options', (_label, options) => {
    expect(validateInboxClick('msg-1', options)).toContain('options');
  });
});

describe('validateInboxStateUpdate', () => {
  it.each(['read', 'unread', 'archived', 'unarchived'])(
    'accepts the %s state',
    (state) => {
      expect(validateInboxStateUpdate('msg-1', state)).toBeNull();
    }
  );

  it.each([
    ['an empty message ID', '', 'read'],
    ['a blank message ID', '   ', 'read'],
    ['a non-string message ID', 42, 'read'],
  ])('rejects %s', (_label, messageId, state) => {
    expect(validateInboxStateUpdate(messageId, state)).toContain('messageId');
  });

  it.each([
    ['an unknown state', 'deleted'],
    ['a differently-cased state', 'READ'],
    ['a non-string state', 1],
  ])('rejects %s', (_label, state) => {
    expect(validateInboxStateUpdate('msg-1', state)).toContain('state');
  });
});

describe('InboxFilter', () => {
  it('allMessages matches every message', () => {
    expect(InboxFilter.allMessages).toEqual({
      readFilter: InboxReadFilter.All,
      archiveFilter: InboxArchiveFilter.All,
    });
  });

  it('where builds a filter from a read and an archive state', () => {
    expect(
      InboxFilter.where(InboxReadFilter.Unread, InboxArchiveFilter.Active)
    ).toEqual({ readFilter: 'unread', archiveFilter: 'active' });
  });
});

describe('validateInboxIdsUpdate', () => {
  it.each(['read', 'unread', 'archived', 'unarchived'])(
    'accepts the %s state with IDs',
    (state) => {
      expect(validateInboxIdsUpdate(state, ['a', 'b'])).toBeNull();
    }
  );

  it('accepts an empty list, which native treats as nothing to change', () => {
    expect(validateInboxIdsUpdate('read', [])).toBeNull();
  });

  it('accepts duplicate IDs, which native counts once', () => {
    expect(validateInboxIdsUpdate('read', ['a', 'a'])).toBeNull();
  });

  it.each([
    ['an unknown state', 'deleted'],
    ['a differently-cased state', 'READ'],
    ['a non-string state', 1],
  ])('rejects %s', (_label, state) => {
    expect(validateInboxIdsUpdate(state, ['a'])).toContain('state');
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a string', 'a'],
    ['an object', { 0: 'a' }],
    ['a number', 1],
  ])('rejects %s as the IDs', (_label, ids) => {
    expect(validateInboxIdsUpdate('read', ids)).toContain('messageIds');
  });

  it.each([
    ['an empty ID', ['a', '']],
    ['a blank ID', ['a', '   ']],
    ['a non-string ID', ['a', 42]],
    ['a null ID', ['a', null]],
  ])('rejects a list containing %s', (_label, ids) => {
    expect(validateInboxIdsUpdate('read', ids)).toContain('messageIds');
  });

  it('rejects a sparse list, whose holes would reach native as undefined', () => {
    const ids = new Array<string>(2);
    ids[0] = 'a';

    expect(validateInboxIdsUpdate('read', ids)).toContain('messageIds');
  });

  it('rejects a list that has a hole in the middle', () => {
    // eslint-disable-next-line no-sparse-arrays
    expect(validateInboxIdsUpdate('read', ['a', , 'b'])).toContain(
      'messageIds'
    );
  });
});

describe('validateInboxFilterUpdate', () => {
  it.each(['read', 'unread', 'archived', 'unarchived'])(
    'accepts the %s state with allMessages',
    (state) => {
      expect(
        validateInboxFilterUpdate(state, InboxFilter.allMessages)
      ).toBeNull();
    }
  );

  it.each(Object.values(InboxReadFilter))(
    'accepts the %s read filter',
    (read) => {
      expect(
        validateInboxFilterUpdate(
          'read',
          InboxFilter.where(read, InboxArchiveFilter.All)
        )
      ).toBeNull();
    }
  );

  it.each(Object.values(InboxArchiveFilter))(
    'accepts the %s archive filter',
    (archive) => {
      expect(
        validateInboxFilterUpdate(
          'archived',
          InboxFilter.where(InboxReadFilter.All, archive)
        )
      ).toBeNull();
    }
  );

  it.each([
    ['an unknown state', 'deleted'],
    ['a differently-cased state', 'READ'],
    ['a non-string state', 1],
  ])('rejects %s', (_label, state) => {
    expect(validateInboxFilterUpdate(state, InboxFilter.allMessages)).toContain(
      'state'
    );
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a string', 'all'],
    ['a number', 1],
  ])(
    'rejects %s as the filter, since there is no default',
    (_label, filter) => {
      expect(validateInboxFilterUpdate('read', filter)).toContain('filter');
    }
  );

  it.each([
    ['a missing readFilter', { archiveFilter: 'all' }],
    ['an unknown readFilter', { readFilter: 'seen', archiveFilter: 'all' }],
    ['a non-string readFilter', { readFilter: 1, archiveFilter: 'all' }],
  ])('rejects %s', (_label, filter) => {
    expect(validateInboxFilterUpdate('read', filter)).toContain('readFilter');
  });

  it.each([
    ['a missing archiveFilter', { readFilter: 'all' }],
    ['an unknown archiveFilter', { readFilter: 'all', archiveFilter: 'old' }],
    ['a non-string archiveFilter', { readFilter: 'all', archiveFilter: true }],
  ])('rejects %s', (_label, filter) => {
    expect(validateInboxFilterUpdate('read', filter)).toContain(
      'archiveFilter'
    );
  });

  it.each([
    ['an unknown name', ['sms']],
    ['a string instead of a list', 'push'],
    ['null', null],
    ['a non-string entry', [1]],
    ['a sparse list', sparseTypes],
  ])('rejects types that are %s', (_label, types) => {
    expect(
      validateInboxFilterUpdate('read', {
        readFilter: 'all',
        archiveFilter: 'all',
        types,
      })
    ).toContain('types');
  });

  it('accepts a filter with or without types, including an empty list', () => {
    for (const types of [undefined, [], ['push'], ['push', 'unknown']]) {
      expect(
        validateInboxFilterUpdate('read', {
          readFilter: 'all',
          archiveFilter: 'all',
          types,
        })
      ).toBeNull();
    }
  });

  it('points at InboxFilter.where with its optional types when no filter is given', () => {
    expect(validateInboxFilterUpdate('read', undefined)).toContain(
      'InboxFilter.where(read, archive, types?)'
    );
  });
});

describe('validateInboxTypesOptions', () => {
  it.each([
    ['undefined', undefined],
    ['null', null],
    ['an empty object', {}],
    ['an empty list', { types: [] }],
    ['both known types', { types: ['push', 'unknown'] }],
  ])('accepts %s', (_label, options) => {
    expect(validateInboxTypesOptions(options)).toBeNull();
  });

  it.each([
    ['an unknown name', { types: ['sms'] }],
    ['null types', { types: null }],
    ['a non-string entry', { types: [1] }],
    ['a sparse list', { types: sparseTypes }],
  ])('rejects %s', (_label, options) => {
    expect(validateInboxTypesOptions(options)).toContain('types');
  });

  it.each([
    ['an array', []],
    ['a string', 'push'],
  ])('rejects options that are %s', (_label, options) => {
    expect(validateInboxTypesOptions(options)).toContain('must be an object');
  });
});

describe('filter constants', () => {
  it('exposes the wire values the native SDKs accept', () => {
    expect(Object.values(InboxReadFilter)).toEqual(['all', 'unread', 'read']);
    expect(Object.values(InboxArchiveFilter)).toEqual([
      'active',
      'archived',
      'all',
    ]);
  });

  it('matches a plain string literal, so consumers can compare directly', () => {
    const readFilter: string = InboxReadFilter.Unread;
    const archiveFilter: string = InboxArchiveFilter.Archived;

    expect(readFilter).toBe('unread');
    expect(archiveFilter).toBe('archived');
  });
});

describe('toInboxError', () => {
  let consoleWarnSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
  });

  afterEach(() => {
    consoleWarnSpy.mockRestore();
  });

  it('passes an InboxError through unchanged', () => {
    const original = new InboxError(InboxErrorCode.InvalidCursor, 'bad cursor');

    expect(toInboxError(original)).toBe(original);
  });

  it('carries the native code across', () => {
    const nativeError = Object.assign(new Error('store unavailable'), {
      code: 'INBOX_STORAGE_FAILURE',
    });

    const error = toInboxError(nativeError);

    expect(error).toBeInstanceOf(InboxError);
    expect(error.code).toBe(InboxErrorCode.StorageFailure);
    expect(error.message).toBe('store unavailable');
    expect(consoleWarnSpy).not.toHaveBeenCalled();
  });

  it('preserves an unrecognized code and warns, since native may be newer', () => {
    const error = toInboxError(
      Object.assign(new Error('newer native'), { code: 'INBOX_QUOTA_EXCEEDED' })
    );

    expect(error.code).toBe('INBOX_QUOTA_EXCEEDED');
    // The type admits a code this SDK does not know, so a caller can compare against any string.
    const code: string = error.code;
    expect(code).toBe('INBOX_QUOTA_EXCEEDED');
    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('INBOX_QUOTA_EXCEEDED')
    );
  });

  it('falls back to a storage failure when there is no code', () => {
    const error = toInboxError(new Error('bridge exploded'));

    expect(error.code).toBe(InboxErrorCode.StorageFailure);
    expect(error.message).toBe('bridge exploded');
  });

  it('handles a non-Error rejection', () => {
    const error = toInboxError('literal string');

    expect(error).toBeInstanceOf(InboxError);
    expect(error.code).toBe(InboxErrorCode.StorageFailure);
    expect(error.message).toBe('literal string');
  });

  it('produces an error instanceof InboxError despite Error subclassing', () => {
    const error = toInboxError(new Error('x'));

    expect(error).toBeInstanceOf(InboxError);
    expect(error).toBeInstanceOf(Error);
  });
});

describe('Inbox logging toggle', () => {
  let consoleWarnSpy: jest.SpyInstance;

  const loggingSites: [string, () => unknown][] = [
    [
      'an unrecognized error code',
      () => toInboxError(Object.assign(new Error('x'), { code: 'NEW_CODE' })),
    ],
    [
      'actions that are not an array',
      () =>
        parseInboxMessage(
          validBridgedMessage({
            content: validBridgedPushContent({ actions: 'nope' }),
          })
        ),
    ],
    [
      'an invalid action',
      () =>
        parseInboxMessage(
          validBridgedMessage({
            content: validBridgedPushContent({ actions: [{ id: '' }] }),
          })
        ),
    ],
    [
      'custom data that is not an object',
      () =>
        parseInboxMessage(
          validBridgedMessage({
            content: validBridgedPushContent({ customData: 'nope' }),
          })
        ),
    ],
    [
      'a non-string custom data value',
      () =>
        parseInboxMessage(
          validBridgedMessage({
            content: validBridgedPushContent({ customData: { drop: 7 } }),
          })
        ),
    ],
    ['a message that is not an object', () => parseInboxMessage('nope')],
    [
      'a message with missing fields',
      () => parseInboxMessage(validBridgedMessage({ id: undefined })),
    ],
    ['a page that is not an object', () => parseInboxPage('nope')],
    ['a page without a messages array', () => parseInboxPage({ messages: 1 })],
  ];

  beforeEach(() => {
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
  });

  afterEach(() => {
    setJsLoggingEnabled(true);
    consoleWarnSpy.mockRestore();
  });

  it.each(loggingSites)('warns for %s by default', (_label, trigger) => {
    trigger();
    expect(consoleWarnSpy).toHaveBeenCalledTimes(1);
  });

  it.each(loggingSites)(
    'is silent for %s when logging is off and warns again when on',
    (_label, trigger) => {
      setJsLoggingEnabled(false);
      trigger();
      expect(consoleWarnSpy).not.toHaveBeenCalled();

      setJsLoggingEnabled(true);
      trigger();
      expect(consoleWarnSpy).toHaveBeenCalledTimes(1);
    }
  );
});
