// React / React Native
import { useEffect, useState } from 'react';
import { SectionList, SafeAreaView, Linking, Platform } from 'react-native';

// Klaviyo SDK
import { Klaviyo, FORMS_PREVIEW_TOKEN_KEY } from 'klaviyo-react-native-sdk';

// Local components / styles
import { styles } from '../Styles';
import { SectionHeader } from '../components/SectionHeader';
import { AppHeader } from '../components/AppHeader';
import { CompanyIdModal } from '../components/CompanyIdModal';
import { useCompanyId } from '../hooks/useCompanyId';
import { SdkInfoModal } from '../components/SdkInfoModal';
import { buildSdkInfoEntries, buildCopyText } from '../sdkInfo';
import type { SdkInfoEntry, SdkInfoEnv } from '../sdkInfo';
import {
  KLAVIYO_SDK_REF_RN,
  KLAVIYO_SDK_REF_ANDROID,
  KLAVIYO_SDK_REF_IOS,
  KLAVIYO_SDK_VERSION_RN,
  KLAVIYO_SDK_VERSION_ANDROID,
  KLAVIYO_SDK_VERSION_IOS,
  KLAVIYO_BUILD_APP_VERSION,
  KLAVIYO_BUILD_NUMBER,
  KLAVIYO_BUILD_COMMIT,
  KLAVIYO_BUILD_BRANCH,
  KLAVIYO_BUILD_BUILT,
} from '@env';

// Section components — each section owns the hook(s) it consumes, so state
// changes in one section don't re-render sibling sections. No React.memo or
// memoization gymnastics needed: HomeScreen holds no hook-derived state
// besides company-id/settings-modal visibility, so its children aren't
// re-rendered by unrelated hook updates.
import { AnalyticsSection } from '../sections/AnalyticsSection';
import { FormsSection } from '../sections/FormsSection';
import { GeofencingSection } from '../sections/GeofencingSection';
import { PushSection } from '../sections/PushSection';
import { InboxSection } from '../sections/InboxSection';
import { AuthSection } from '../sections/AuthSection';
import { SubscriptionSection } from '../sections/SubscriptionSection';
import { LoggingSection } from '../sections/LoggingSection';

const SDK_INFO_PLATFORM = Platform.OS === 'android' ? 'android' : 'ios';
const SDK_INFO_ENV: SdkInfoEnv = {
  KLAVIYO_SDK_REF_RN,
  KLAVIYO_SDK_REF_ANDROID,
  KLAVIYO_SDK_REF_IOS,
  KLAVIYO_SDK_VERSION_RN,
  KLAVIYO_SDK_VERSION_ANDROID,
  KLAVIYO_SDK_VERSION_IOS,
  KLAVIYO_BUILD_APP_VERSION,
  KLAVIYO_BUILD_NUMBER,
  KLAVIYO_BUILD_COMMIT,
  KLAVIYO_BUILD_BRANCH,
  KLAVIYO_BUILD_BUILT,
};
const SDK_INFO_ENTRIES: SdkInfoEntry[] = buildSdkInfoEntries(
  SDK_INFO_ENV,
  SDK_INFO_PLATFORM
);
const SDK_INFO_COPY_TEXT = buildCopyText(
  SDK_INFO_ENV,
  SDK_INFO_PLATFORM,
  'RN Example'
);

type SectionKey =
  | 'analytics'
  | 'subscriptions'
  | 'forms'
  | 'geofencing'
  | 'push'
  | 'inbox'
  | 'logging'
  | 'auth';

// SectionList data — each section corresponds to a feature domain. Each
// section has a single item (the section key) whose content is rendered by
// renderItem; the section title is surfaced via renderSectionHeader.
// Defined at module scope so the reference is stable across renders.
const SECTIONS: { title: string; data: SectionKey[] }[] = [
  { title: 'Profile & Events', data: ['analytics'] },
  { title: 'Subscriptions', data: ['subscriptions'] },
  { title: 'In-App Forms', data: ['forms'] },
  { title: 'Geofencing & Location', data: ['geofencing'] },
  { title: 'Push Notifications', data: ['push'] },
  { title: 'Mobile Inbox', data: ['inbox'] },
  { title: 'SDK Logging', data: ['logging'] },
  { title: 'Auth', data: ['auth'] },
];

const renderSection = (sectionKey: SectionKey, companyId: string) => {
  switch (sectionKey) {
    case 'analytics':
      return <AnalyticsSection key={companyId} />;
    case 'subscriptions':
      return <SubscriptionSection />;
    case 'logging':
      return <LoggingSection />;
    case 'forms':
      return <FormsSection />;
    case 'geofencing':
      return <GeofencingSection />;
    case 'push':
      return <PushSection />;
    case 'inbox':
      return <InboxSection />;
    case 'auth':
      return <AuthSection />;
    default:
      return null;
  }
};

/**
 * The example app's main screen — a `SectionList` of feature domains. This
 * contains the SDK feature sections and company settings.
 */
const FORMS_PREVIEW_TOKEN_VALUE = new RegExp(
  `([?&#]${FORMS_PREVIEW_TOKEN_KEY}=)[^&#]*`,
  'g'
);

/** Returns `url` with any forms preview token value replaced by `REDACTED`. */
function redactFormsPreviewToken(url: string): string {
  return url.replace(FORMS_PREVIEW_TOKEN_VALUE, '$1REDACTED');
}

export function HomeScreen() {
  const { companyId, isOverridden, changeCompanyId, resetToDefault } =
    useCompanyId();
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [sdkInfoVisible, setSdkInfoVisible] = useState(false);

  useEffect(() => {
    // Deep linking handler
    const handleUrl = async (url: string) => {
      if (Klaviyo.handleUniversalTrackingLink(url)) {
        // Klaviyo is handling a universal click tracking link
        console.log('[App] Klaviyo tracking link:', url);
        return;
      }

      if (await Klaviyo.handleFormsPreviewLink(url)) {
        // The link came from the form editor's Preview on device QR code or copied link
        console.log('[App] Started a forms preview');
        return;
      }

      // If false, Klaviyo didn't handle this URL — route normally
      // e.g., navigate using React Navigation: navigation.navigate(parseUrl(url))
      console.log('Navigate to url', redactFormsPreviewToken(url));
    };

    // Handle cold-start deep links (app opened via URL)
    Linking.getInitialURL().then((url) => {
      if (url) {
        handleUrl(url);
      }
    });

    // Listen for deep link events while the app is running; return cleanup to prevent listener leak
    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <AppHeader
        onSettingsPress={() => setSettingsVisible(true)}
        onInfoPress={() => setSdkInfoVisible(true)}
      />
      <SectionList
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        testID="home_section_list"
        sections={SECTIONS}
        keyExtractor={(item) => item}
        renderItem={({ item }) => renderSection(item, companyId)}
        renderSectionHeader={({ section }) => (
          <SectionHeader title={section.title} />
        )}
        stickySectionHeadersEnabled={false}
        // With the default ("never"), the first tap while the software keyboard
        // is up only dismisses it, so tapping a "Set" button right after typing
        // is swallowed and nothing reaches the SDK. "handled" lets the button
        // receive the tap while still dismissing the keyboard on other taps.
        keyboardShouldPersistTaps="handled"
      />
      <CompanyIdModal
        visible={settingsVisible}
        currentCompanyId={companyId}
        isOverridden={isOverridden}
        onSave={(key) => {
          changeCompanyId(key);
          setSettingsVisible(false);
        }}
        onReset={() => {
          resetToDefault();
          setSettingsVisible(false);
        }}
        onClose={() => setSettingsVisible(false)}
      />
      <SdkInfoModal
        visible={sdkInfoVisible}
        entries={SDK_INFO_ENTRIES}
        copyText={SDK_INFO_COPY_TEXT}
        onClose={() => setSdkInfoVisible(false)}
      />
    </SafeAreaView>
  );
}
