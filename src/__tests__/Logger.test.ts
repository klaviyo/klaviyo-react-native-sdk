import * as fs from 'fs';
import * as path from 'path';

type LoggerModule = typeof import('../Logger');

function loadLogger(nativeModule: unknown): LoggerModule {
  let loaded: LoggerModule | undefined;
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({
      NativeModules: { KlaviyoReactNativeSdk: nativeModule },
    }));
    loaded = require('../Logger');
  });
  return loaded as LoggerModule;
}

describe('logger', () => {
  let errorSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation();
    warnSpy = jest.spyOn(console, 'warn').mockImplementation();
    logSpy = jest.spyOn(console, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.dontMock('react-native');
  });

  it('logs at each level with the arguments unchanged by default', () => {
    const { logger } = loadLogger(undefined);
    const cause = new Error('boom');

    logger.error('[Klaviyo] error', cause);
    logger.warn('[Klaviyo] warn');
    logger.log('[Klaviyo] log', 1);

    expect(errorSpy.mock.calls).toEqual([['[Klaviyo] error', cause]]);
    expect(warnSpy.mock.calls).toEqual([['[Klaviyo] warn']]);
    expect(logSpy.mock.calls).toEqual([['[Klaviyo] log', 1]]);
  });

  it('is silent at every level when disabled and logs again when re-enabled', () => {
    const { logger, setJsLoggingEnabled } = loadLogger(undefined);

    setJsLoggingEnabled(false);
    logger.error('e');
    logger.warn('w');
    logger.log('l');
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(logSpy).not.toHaveBeenCalled();

    setJsLoggingEnabled(true);
    logger.error('e');
    logger.warn('w');
    logger.log('l');
    expect(errorSpy).toHaveBeenCalledWith('e');
    expect(warnSpy).toHaveBeenCalledWith('w');
    expect(logSpy).toHaveBeenCalledWith('l');
  });

  describe('syncLoggingEnabledFromNative', () => {
    it('turns logging off when native reports it is off', () => {
      const isLoggingEnabled = jest.fn((cb: (enabled: boolean) => void) =>
        cb(false)
      );
      const { logger, syncLoggingEnabledFromNative } = loadLogger({
        isLoggingEnabled,
      });

      syncLoggingEnabledFromNative();
      logger.error('e');

      expect(isLoggingEnabled).toHaveBeenCalledTimes(1);
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('leaves logging on when native reports it is on', () => {
      const { logger, syncLoggingEnabledFromNative } = loadLogger({
        isLoggingEnabled: (cb: (enabled: boolean) => void) => cb(true),
      });

      syncLoggingEnabledFromNative();
      logger.error('e');

      expect(errorSpy).toHaveBeenCalledWith('e');
    });

    it('does not throw and keeps logging on when the native module is missing', () => {
      const { logger, syncLoggingEnabledFromNative } = loadLogger(undefined);

      expect(() => syncLoggingEnabledFromNative()).not.toThrow();
      logger.error('e');
      expect(errorSpy).toHaveBeenCalledWith('e');
    });

    it('does not throw when a mock lacks isLoggingEnabled', () => {
      const { logger, syncLoggingEnabledFromNative } = loadLogger({
        initialize: jest.fn(),
      });

      expect(() => syncLoggingEnabledFromNative()).not.toThrow();
      logger.error('e');
      expect(errorSpy).toHaveBeenCalledWith('e');
    });

    it('does not throw when native throws', () => {
      const { logger, syncLoggingEnabledFromNative } = loadLogger({
        isLoggingEnabled: () => {
          throw new Error('native failure');
        },
      });

      expect(() => syncLoggingEnabledFromNative()).not.toThrow();
      logger.error('e');
      expect(errorSpy).toHaveBeenCalledWith('e');
    });

    it('does not throw when the native module throws on every property read', () => {
      const unlinked = new Proxy(
        {},
        {
          get() {
            throw new Error('not linked');
          },
        }
      );
      const { syncLoggingEnabledFromNative } = loadLogger(unlinked);

      expect(() => syncLoggingEnabledFromNative()).not.toThrow();
    });

    it('ignores an answer that is not a boolean', () => {
      const { logger, syncLoggingEnabledFromNative } = loadLogger({
        isLoggingEnabled: (cb: (enabled: unknown) => void) => cb(undefined),
      });

      syncLoggingEnabledFromNative();
      logger.error('e');

      expect(errorSpy).toHaveBeenCalledWith('e');
    });

    it('does not overwrite a setting made before the answer arrives', () => {
      let answer: (enabled: boolean) => void = () => {};
      const { logger, setJsLoggingEnabled, syncLoggingEnabledFromNative } =
        loadLogger({
          isLoggingEnabled: (cb: (enabled: boolean) => void) => {
            answer = cb;
          },
        });

      syncLoggingEnabledFromNative();
      setJsLoggingEnabled(true);
      answer(false);
      logger.error('e');
      expect(errorSpy).toHaveBeenCalledWith('e');

      setJsLoggingEnabled(false);
      answer(true);
      logger.error('again');
      expect(errorSpy).toHaveBeenCalledTimes(1);
    });

    it('does not ask native once a setting was made', () => {
      const isLoggingEnabled = jest.fn();
      const { setJsLoggingEnabled, syncLoggingEnabledFromNative } = loadLogger({
        isLoggingEnabled,
      });

      setJsLoggingEnabled(false);
      syncLoggingEnabledFromNative();

      expect(isLoggingEnabled).not.toHaveBeenCalled();
    });
  });

  it('is the only place in the SDK source that calls console', () => {
    const srcDir = path.resolve(__dirname, '..');
    const offenders = fs
      .readdirSync(srcDir)
      .filter((file) => /\.tsx?$/.test(file) && file !== 'Logger.ts')
      .flatMap((file) =>
        fs
          .readFileSync(path.join(srcDir, file), 'utf8')
          .split('\n')
          .map((line, index) => ({ file, line, index: index + 1 }))
          .filter(
            ({ line }) =>
              /\bconsole\./.test(line) && !/^\s*(\*|\/\/)/.test(line)
          )
          .map(({ file: f, index }) => `${f}:${index}`)
      );

    expect(offenders).toEqual([]);
  });
});
