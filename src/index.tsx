import { KlaviyoReactNativeSdk } from './KlaviyoReactNativeSdk';
import type { KlaviyoInterface } from './Klaviyo';
import {
  type ProfilePropertyKey,
  type Profile,
  formatProfile,
} from './Profile';
import type { Event } from './Event';
import type {
  FormConfiguration,
  FormLifecycleHandler,
  FormWillDisplayHandler,
} from './Forms';
import { formatFormConfiguration, parseFormLifecycleEvent } from './Forms';
import { isNonEmptyString } from './validation';
import type { Geofence } from './Geofencing';
import type { AuthTokenProvider } from './AuthToken';
import {
  AUTH_TOKEN_REQUESTED_EVENT,
  classifyProviderError,
  parseAuthTokenRequestedEvent,
} from './AuthToken';
import {
  type Subscription,
  formatSubscription,
  validateSubscription,
} from './Subscription';
import { NativeEventEmitter, NativeModules } from 'react-native';

const FORMS_UNAVAILABLE_MESSAGE =
  'Klaviyo In-App Forms is not available. The KlaviyoForms module was not included in this build. ' +
  'To enable forms, ensure KLAVIYO_INCLUDE_FORMS is not set to "false" in your Podfile (iOS) ' +
  'and klaviyoIncludeForms is not set to false in gradle.properties (Android).';
const LOCATION_UNAVAILABLE_MESSAGE =
  'Klaviyo Location (geofencing) is not available. The KlaviyoLocation module was not included in this build. ' +
  'To enable location, ensure KLAVIYO_INCLUDE_LOCATION is not set to "false" in your Podfile (iOS) ' +
  'and klaviyoIncludeLocation is not set to false in gradle.properties (Android).';

function isFormsAvailable(): boolean {
  const constants = KlaviyoReactNativeSdk.getConstants?.() ?? {};
  if (constants.FORMS_AVAILABLE === false) {
    console.error(`[Klaviyo] ${FORMS_UNAVAILABLE_MESSAGE}`);
    return false;
  }
  return true;
}

function isLocationAvailable(): boolean {
  const constants = KlaviyoReactNativeSdk.getConstants?.() ?? {};
  if (constants.LOCATION_AVAILABLE === false) {
    console.error(`[Klaviyo] ${LOCATION_UNAVAILABLE_MESSAGE}`);
    return false;
  }
  return true;
}

// Track active lifecycle subscription to prevent duplicate listeners
let activeLifecycleSubscription: { remove: () => void } | null = null;
let activeFormGateSubscription: { remove: () => void } | null = null;
let formsEventEmitter: InstanceType<typeof NativeEventEmitter> | null = null;

function getFormsEventEmitter() {
  return (formsEventEmitter ??= new NativeEventEmitter(
    NativeModules.KlaviyoReactNativeSdk
  ));
}

const formsEpochPrefix = `${Date.now()}-${Math.random()}`;
let formsEpochSequence = 0;
let formsRegistrationEpoch: string | null = null;
let formsFailureCallback: (() => void) | undefined;
let formsFailureSubscription: { remove: () => void } | null = null;

// Track active auth token request subscription to prevent duplicate listeners
let activeAuthTokenSubscription: { remove: () => void } | null = null;

// The currently-registered provider. Captured so an in-flight provider() call
// that resolves after unregister/re-register (e.g. logout) can be detected and
// its now-stale result dropped rather than delivered to native.
let activeAuthTokenProvider: AuthTokenProvider | null = null;

/**
 * Implementation of the {@link KlaviyoInterface}
 */
export const Klaviyo: KlaviyoInterface = {
  initialize(apiKey: string): void {
    KlaviyoReactNativeSdk.initialize(apiKey);
  },
  setLoggingEnabled(enabled: boolean): void {
    KlaviyoReactNativeSdk.setLoggingEnabled(enabled);
  },
  isLoggingEnabled(callback: (enabled: boolean) => void): void {
    KlaviyoReactNativeSdk.isLoggingEnabled(callback);
  },
  setProfile(profile: Profile): void {
    KlaviyoReactNativeSdk.setProfile(formatProfile(profile));
  },
  setExternalId(externalId: string): void {
    KlaviyoReactNativeSdk.setExternalId(externalId);
  },
  getExternalId(callback: Function | undefined): string | null {
    return KlaviyoReactNativeSdk.getExternalId(callback);
  },
  setEmail(email: string): void {
    KlaviyoReactNativeSdk.setEmail(email);
  },
  getEmail(callback: Function | undefined): string | null {
    return KlaviyoReactNativeSdk.getEmail(callback);
  },
  setPhoneNumber(phoneNumber: string): void {
    KlaviyoReactNativeSdk.setPhoneNumber(phoneNumber);
  },
  getPhoneNumber(callback: Function | undefined): string | null {
    return KlaviyoReactNativeSdk.getPhoneNumber(callback);
  },
  setProfileAttribute(propertyKey: ProfilePropertyKey, value: string): void {
    KlaviyoReactNativeSdk.setProfileAttribute(propertyKey, value);
  },
  setBadgeCount(count: number): void {
    // checking if method exists since this is iOS only and don't want a
    // runtime error on android
    if (KlaviyoReactNativeSdk.setBadgeCount) {
      KlaviyoReactNativeSdk.setBadgeCount(count);
    } else {
      console.log('setBadgeCount is not available on this platform');
    }
  },
  resetProfile(): void {
    KlaviyoReactNativeSdk.resetProfile();
  },
  setPushToken(token: string) {
    KlaviyoReactNativeSdk.setPushToken(token);
  },
  getPushToken(callback: Function | undefined): string | null {
    return KlaviyoReactNativeSdk.getPushToken(callback);
  },
  createEvent(event: Event): void {
    KlaviyoReactNativeSdk.createEvent(event);
  },
  createSubscription(subscription: Subscription): void {
    // Validate the whole shape up front: TypeScript can't police plain-JS callers, and reporting
    // here beats throwing mid-marshalling or handing native a malformed payload.
    const error = validateSubscription(subscription);
    if (error !== null) {
      console.error(`[Klaviyo] Error: ${error}`);
      return;
    }
    KlaviyoReactNativeSdk.createSubscription(formatSubscription(subscription));
  },
  registerForInAppForms(configuration?: FormConfiguration): void {
    if (!isFormsAvailable()) return;
    formsFailureCallback = configuration?.onFailure;
    if (formsRegistrationEpoch === null) {
      const epoch = `${formsEpochPrefix}-${++formsEpochSequence}`;
      formsRegistrationEpoch = epoch;
      const eventEmitter = new NativeEventEmitter(
        NativeModules.KlaviyoReactNativeSdk
      );
      formsFailureSubscription = eventEmitter.addListener(
        'KlaviyoFormsFailure',
        (data: { registrationEpoch?: unknown }) => {
          if (
            formsRegistrationEpoch === epoch &&
            data?.registrationEpoch === epoch
          ) {
            formsFailureCallback?.();
          }
        }
      );
    }
    KlaviyoReactNativeSdk.registerForInAppForms(
      formatFormConfiguration(configuration),
      formsRegistrationEpoch
    );
  },
  unregisterFromInAppForms(): void {
    formsRegistrationEpoch = null;
    formsFailureCallback = undefined;
    formsFailureSubscription?.remove();
    formsFailureSubscription = null;
    if (!isFormsAvailable()) return;
    KlaviyoReactNativeSdk.unregisterFromInAppForms();
  },
  startFormsPreview(token: string): void {
    if (!isFormsAvailable()) return;
    KlaviyoReactNativeSdk.startFormsPreview(token);
  },
  endFormsPreview(): void {
    if (!isFormsAvailable()) return;
    KlaviyoReactNativeSdk.endFormsPreview();
  },
  async handleFormsPreviewLink(url: string | null): Promise<boolean> {
    if (!url) return false;
    if (!isFormsAvailable()) return false;
    try {
      return await KlaviyoReactNativeSdk.handleFormsPreviewLink(url);
    } catch {
      return false;
    }
  },
  openForm(formId: string): void {
    if (!isFormsAvailable()) return;
    KlaviyoReactNativeSdk.openForm(formId);
  },
  registerGeofencing(): void {
    if (!isLocationAvailable()) return;
    KlaviyoReactNativeSdk.registerGeofencing();
  },
  unregisterGeofencing(): void {
    if (!isLocationAvailable()) return;
    KlaviyoReactNativeSdk.unregisterGeofencing();
  },
  getCurrentGeofences(
    callback: (result: { geofences: Geofence[] }) => void
  ): void {
    if (!isLocationAvailable()) {
      callback({ geofences: [] });
      return;
    }
    KlaviyoReactNativeSdk.getCurrentGeofences(callback);
  },
  /**
   * Resolves a Klaviyo tracking link to a Universal Link URL,
   * then handles navigation to the resolved URL.
   * @param urlStr - The tracking link to be handled
   */
  handleUniversalTrackingLink(urlStr: string | null): boolean {
    if (!urlStr || urlStr.trim() === '') {
      console.error('[Klaviyo] Error: Empty tracking link provided');
      return false;
    }

    // Validate that the URL is a Klaviyo universal tracking link using regex
    // Pattern: https://domain/u/path
    const klaviyoTrackingLinkPattern = /^https:\/\/[^/]+\/u\/.*$/;

    if (!klaviyoTrackingLinkPattern.test(urlStr)) {
      console.warn('[Klaviyo] Warning: Not a Klaviyo tracking link');
      return false;
    }

    KlaviyoReactNativeSdk.handleUniversalTrackingLink(urlStr);
    return true;
  },
  registerFormLifecycleHandler(handler: FormLifecycleHandler): () => void {
    if (!isFormsAvailable()) return () => {};

    // Clean up any existing subscription before re-registering
    if (activeLifecycleSubscription) {
      activeLifecycleSubscription.remove();
      KlaviyoReactNativeSdk.unregisterFormLifecycleHandler();
      activeLifecycleSubscription = null;
    }

    const subscription = getFormsEventEmitter().addListener(
      'FormLifecycleEvent',
      (data: Record<string, unknown>) => {
        const event = parseFormLifecycleEvent(data);
        if (event !== null) handler(event);
      }
    );

    KlaviyoReactNativeSdk.registerFormLifecycleHandler();

    activeLifecycleSubscription = subscription;

    return () => {
      if (activeLifecycleSubscription !== subscription) return;
      subscription.remove();
      activeLifecycleSubscription = null;
      KlaviyoReactNativeSdk.unregisterFormLifecycleHandler();
    };
  },
  registerFormWillDisplayHandler(handler: FormWillDisplayHandler): void {
    if (!isFormsAvailable()) return;

    activeFormGateSubscription?.remove();
    activeFormGateSubscription = getFormsEventEmitter().addListener(
      'FormWillDisplay',
      (data: Record<string, unknown>) => {
        const { requestId, formId, formName, formType } = data;
        if (!isNonEmptyString(requestId)) return;

        let allowed = true;
        if (isNonEmptyString(formId) && isNonEmptyString(formType)) {
          try {
            allowed =
              handler({
                formId,
                formName: typeof formName === 'string' ? formName : '',
                formType,
              }) !== false;
          } catch {
            console.error('[Klaviyo] Form display handler threw.');
          }
        }
        KlaviyoReactNativeSdk.respondToFormWillDisplay(requestId, allowed);
      }
    );
    KlaviyoReactNativeSdk.registerFormWillDisplayHandler();
  },
  unregisterFormWillDisplayHandler(): void {
    if (!activeFormGateSubscription) return;
    activeFormGateSubscription.remove();
    activeFormGateSubscription = null;
    KlaviyoReactNativeSdk.unregisterFormWillDisplayHandler();
  },
  registerAuthTokenProvider(provider: AuthTokenProvider): void {
    // Clean up any existing subscription before re-registering so the new
    // provider replaces the previous one. Mirror the native teardown done on
    // re-registration for form lifecycle handlers: also unregister on the
    // native side so pending token requests are drained and a prior provider's
    // in-flight handler can't resolve a stale request.
    if (activeAuthTokenSubscription) {
      activeAuthTokenSubscription.remove();
      KlaviyoReactNativeSdk.unregisterAuthTokenProvider();
      activeAuthTokenSubscription = null;
    }

    activeAuthTokenProvider = provider;

    const eventEmitter = new NativeEventEmitter(
      NativeModules.KlaviyoReactNativeSdk
    );

    activeAuthTokenSubscription = eventEmitter.addListener(
      AUTH_TOKEN_REQUESTED_EVENT,
      async (data: Record<string, unknown>) => {
        const event = parseAuthTokenRequestedEvent(data);
        if (event === null) {
          return;
        }

        try {
          const jwt = await provider();
          // If the provider was unregistered or replaced while this fetch was
          // in flight (e.g. logout), drop the result — do not deliver a token
          // acquired for a now-inactive provider. Native already drained this
          // request's continuation on unregister, so no response is owed.
          if (activeAuthTokenProvider !== provider) {
            return;
          }
          if (typeof jwt !== 'string' || jwt.length === 0) {
            // Route an empty / non-string resolution through the failure path
            // so native gets a clear signal rather than a bogus "success".
            throw new Error('Auth token provider resolved without a token');
          }
          // NOTE: never log token contents; native side owns token logging.
          KlaviyoReactNativeSdk.respondToAuthTokenRequest(event.id, { jwt });
        } catch (error) {
          // Same in-flight guard for the rejection path: a late failure for an
          // inactive provider is dropped rather than forwarded.
          if (activeAuthTokenProvider !== provider) {
            return;
          }
          const { message, isConnectivityError } = classifyProviderError(error);
          console.error(
            `[Klaviyo] Auth token provider failed for request ${event.id}: ${message}`
          );
          // Forward the connectivity flag so native can reconstitute a typed
          // network error the SDK's connectivity-driven retry recognizes.
          KlaviyoReactNativeSdk.respondToAuthTokenRequest(event.id, {
            error: message,
            isConnectivityError,
          });
        }
      }
    );

    KlaviyoReactNativeSdk.registerAuthTokenProvider();
  },
  unregisterAuthTokenProvider(): void {
    activeAuthTokenSubscription?.remove();
    activeAuthTokenSubscription = null;
    activeAuthTokenProvider = null;
    KlaviyoReactNativeSdk.unregisterAuthTokenProvider();
  },
};

if (typeof module !== 'undefined') {
  const hotModule = module as typeof module & {
    hot?: { dispose(callback: () => void): void };
  };
  hotModule.hot?.dispose(() => {
    Klaviyo.unregisterFormWillDisplayHandler();
    if (formsRegistrationEpoch !== null) {
      Klaviyo.unregisterFromInAppForms();
    }
  });
}

export { type Event, type EventProperties, EventName } from './Event';
export {
  type Profile,
  type ProfileProperties,
  type ProfilePropertyKey,
  type Location,
  ProfileProperty,
} from './Profile';
export type { KlaviyoInterface } from './Klaviyo';
export { FormLifecycleEventType, FORMS_PREVIEW_TOKEN_KEY } from './Forms';
export type {
  FormConfiguration,
  FormLifecycleEvent,
  FormLifecycleHandler,
  FormWillDisplay,
  FormWillDisplayHandler,
} from './Forms';
export type { KlaviyoDeepLinkAPI } from './KlaviyoDeepLinkAPI';
export type { Geofence } from './Geofencing';
export type { AuthTokenProvider, KlaviyoAuthTokenApi } from './AuthToken';
export {
  ALL_AVAILABLE_MARKETING,
  EmailConsent,
  MessagingConsent,
  allAvailableMarketing,
} from './Subscription';
export type {
  KlaviyoSubscriptionApi,
  Subscription,
  SubscriptionChannels,
} from './Subscription';
