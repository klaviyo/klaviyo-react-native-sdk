/**
 * testIDs for the Inbox validation section and screen (MAGE-1781).
 *
 * Names follow the app-wide `{area}_{element}` snake_case convention. Where
 * the native test apps already name the same control, the name matches theirs
 * so one automation pass can target all three apps: the Android test app's
 * `inbox_read_filter_{name}`, `inbox_archive_filter_{name}`,
 * `inbox_page_button_{index}`, `inbox_message_{id}`, `inbox_read_toggle_{id}`,
 * `inbox_archive_toggle_{id}`, `inbox_state_notice` and `inbox_unread_badge`.
 */
export const InboxTestIDs = {
  // Entry points
  HOME_ENTRY_BUTTON: 'inbox_home_entry_button',
  SCREEN: 'inbox_screen',

  // Availability / empty build
  UNAVAILABLE: 'inbox_unavailable_text',

  // Diagnostics
  DIAGNOSTICS_TOGGLE: 'inbox_diagnostics_toggle',
  DIAGNOSTICS_SUMMARY: 'inbox_summary_text',
  CHANGE_SIGNAL_COUNT: 'inbox_change_signal_count_text',
  LAST_CHANGE: 'inbox_last_change_text',
  NEXT_CURSOR: 'inbox_next_cursor_text',

  // Page size
  PAGE_SIZE_STEPPER: 'inbox_page_size_stepper',
  PAGE_SIZE_DECREASE: 'inbox_page_size_decrease_button',
  PAGE_SIZE_INCREASE: 'inbox_page_size_increase_button',
  PAGE_SIZE_VALUE: 'inbox_page_size_value',

  // Summary and filters
  SUMMARY: 'inbox_pages_result',
  UNREAD_BADGE: 'inbox_unread_badge',
  readFilter: (name: string) => `inbox_read_filter_${name}`,
  archiveFilter: (name: string) => `inbox_archive_filter_${name}`,
  typesFilter: (name: string) => `inbox_types_filter_${name}`,

  // Bulk actions
  BULK_MARK_ALL_READ: 'inbox_bulk_mark_all_read_button',
  BULK_ARCHIVE_ALL: 'inbox_bulk_archive_all_button',
  BULK_UNARCHIVE_ALL: 'inbox_bulk_unarchive_all_button',
  CLEAR_ALL: 'inbox_clear_all_button',
  RESET_PROFILE: 'inbox_reset_profile_button',
  SELECTED_MARK_READ: 'inbox_selected_mark_read_button',
  SELECTED_ARCHIVE: 'inbox_selected_archive_button',

  // Diagnostics: last call
  LAST_CALL_NAME: 'inbox_last_call_name_text',
  LAST_CALL_ARGS: 'inbox_last_call_args_text',
  LAST_CALL_OUTCOME: 'inbox_last_call_outcome_text',
  LAST_CALL_SHARE: 'inbox_last_call_share_button',

  // Cursor tools
  CURSOR_TOOLS_TOGGLE: 'inbox_cursor_tools_toggle',
  CURSOR_VALUE: 'inbox_cursor_value_text',
  CURSOR_SHARE: 'inbox_cursor_share_button',
  CURSOR_INPUT: 'inbox_cursor_input',
  CURSOR_FETCH: 'inbox_cursor_fetch_button',
  CURSOR_SAVE: 'inbox_cursor_save_button',
  CURSOR_RESUME: 'inbox_cursor_resume_button',

  // States
  STATE_NOTICE: 'inbox_state_notice',
  ERROR: 'inbox_error_label',
  EMPTY: 'inbox_empty_label',

  // Messages
  message: (id: string) => `inbox_message_${id}`,
  readToggle: (id: string) => `inbox_read_toggle_${id}`,
  archiveToggle: (id: string) => `inbox_archive_toggle_${id}`,
  detailsToggle: (id: string) => `inbox_details_button_${id}`,
  messageTap: (id: string) => `inbox_message_tap_${id}`,
  selectToggle: (id: string) => `inbox_select_toggle_${id}`,
  actionClick: (id: string, actionId: string) =>
    `inbox_action_click_${id}_${actionId}`,
  details: (id: string) => `inbox_details_${id}`,
  pageHeader: (index: number) => `inbox_page_header_${index}`,

  // Paging
  FETCH_NEXT_PAGE_BUTTON: 'inbox_fetch_next_page_button',
  PAGE_COUNT_TEXT: 'inbox_page_count_text',
  END_OF_INBOX_TEXT: 'inbox_end_of_inbox_text',
} as const;
