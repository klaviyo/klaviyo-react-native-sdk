import { NativeModules } from 'react-native';

let loggingEnabled = true;
let setByCaller = false;

/**
 * Console logger for the SDK's own JavaScript messages. Every SDK log call goes through it so that
 * `Klaviyo.setLoggingEnabled(false)` silences them along with the native logs. Logging is on by
 * default.
 */
export const logger = {
  error(...args: unknown[]): void {
    if (loggingEnabled) console.error(...args);
  },
  warn(...args: unknown[]): void {
    if (loggingEnabled) console.warn(...args);
  },
  log(...args: unknown[]): void {
    if (loggingEnabled) console.log(...args);
  },
};

/**
 * Turns the SDK's JavaScript logging on or off. A value set here is final: a later answer from
 * {@link syncLoggingEnabledFromNative} never overrides it.
 */
export function setJsLoggingEnabled(enabled: boolean): void {
  setByCaller = true;
  loggingEnabled = enabled;
}

/**
 * Adopts the logging setting that native already holds, which JavaScript can't otherwise see after
 * a reload or when it was set in the Android manifest.
 *
 * Does nothing when the native module is missing or has no `isLoggingEnabled`, ignores an answer
 * that isn't a boolean, and ignores the answer if {@link setJsLoggingEnabled} was called first.
 */
export function syncLoggingEnabledFromNative(): void {
  if (setByCaller) return;
  try {
    const nativeModule = NativeModules.KlaviyoReactNativeSdk;
    if (typeof nativeModule?.isLoggingEnabled !== 'function') return;
    nativeModule.isLoggingEnabled((enabled: unknown) => {
      if (!setByCaller && typeof enabled === 'boolean') {
        loggingEnabled = enabled;
      }
    });
  } catch {
    // Native logging state is unavailable, so JavaScript logging stays on.
  }
}
