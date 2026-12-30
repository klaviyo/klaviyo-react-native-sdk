import { parseFormLifecycleEvent } from '../Forms';
import { setJsLoggingEnabled } from '../Logger';

describe('parseFormLifecycleEvent', () => {
  let consoleWarnSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
  });

  afterEach(() => {
    consoleWarnSpy.mockRestore();
  });

  describe('valid events', () => {
    it('parses a valid formShown event', () => {
      const result = parseFormLifecycleEvent({
        type: 'formShown',
        formId: 'abc123',
        formName: 'Welcome Form',
      });

      expect(result).toEqual({
        type: 'formShown',
        formId: 'abc123',
        formName: 'Welcome Form',
      });
      expect(consoleWarnSpy).not.toHaveBeenCalled();
    });

    it('parses a valid formDismissed event', () => {
      const result = parseFormLifecycleEvent({
        type: 'formDismissed',
        formId: 'abc123',
        formName: 'Welcome Form',
      });

      expect(result).toEqual({
        type: 'formDismissed',
        formId: 'abc123',
        formName: 'Welcome Form',
      });
      expect(consoleWarnSpy).not.toHaveBeenCalled();
    });

    it('parses a valid formCtaClicked event with all fields', () => {
      const result = parseFormLifecycleEvent({
        type: 'formCtaClicked',
        formId: 'abc123',
        formName: 'Welcome Form',
        buttonLabel: 'Shop Now',
        deepLinkUrl: 'myapp://products',
      });

      expect(result).toEqual({
        type: 'formCtaClicked',
        formId: 'abc123',
        formName: 'Welcome Form',
        buttonLabel: 'Shop Now',
        deepLinkUrl: 'myapp://products',
      });
      expect(consoleWarnSpy).not.toHaveBeenCalled();
    });

    it('strips extra fields not part of the event type', () => {
      const result = parseFormLifecycleEvent({
        type: 'formShown',
        formId: 'abc123',
        formName: 'Welcome Form',
        unexpectedField: 'should be ignored',
      });

      expect(result).toEqual({
        type: 'formShown',
        formId: 'abc123',
        formName: 'Welcome Form',
      });
    });
  });

  describe('invalid type', () => {
    it('returns null for unknown type', () => {
      const result = parseFormLifecycleEvent({
        type: 'formExploded',
        formId: 'abc123',
        formName: 'Welcome Form',
      });

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('invalid type: "formExploded"')
      );
    });

    it('returns null for missing type', () => {
      const result = parseFormLifecycleEvent({
        formId: 'abc123',
        formName: 'Welcome Form',
      });

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('invalid type')
      );
    });

    it('returns null for empty string type', () => {
      const result = parseFormLifecycleEvent({
        type: '',
        formId: 'abc123',
        formName: 'Welcome Form',
      });

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('invalid type')
      );
    });

    it('returns null for non-string type', () => {
      const result = parseFormLifecycleEvent({
        type: 42,
        formId: 'abc123',
        formName: 'Welcome Form',
      });

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('invalid type')
      );
    });
  });

  describe('missing required fields', () => {
    it('returns null when formId is missing', () => {
      const result = parseFormLifecycleEvent({
        type: 'formShown',
        formName: 'Welcome Form',
      });

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('missing required field(s): formId')
      );
    });

    it('returns null when formName is missing', () => {
      const result = parseFormLifecycleEvent({
        type: 'formShown',
        formId: 'abc123',
      });

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('missing required field(s): formName')
      );
    });

    it('returns null when formId is empty string', () => {
      const result = parseFormLifecycleEvent({
        type: 'formDismissed',
        formId: '',
        formName: 'Welcome Form',
      });

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('formId')
      );
    });

    it('returns null when formName is empty string', () => {
      const result = parseFormLifecycleEvent({
        type: 'formDismissed',
        formId: 'abc123',
        formName: '',
      });

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('formName')
      );
    });

    it('defaults missing buttonLabel to empty string for formCtaClicked', () => {
      const result = parseFormLifecycleEvent({
        type: 'formCtaClicked',
        formId: 'abc123',
        formName: 'Welcome Form',
        deepLinkUrl: 'myapp://products',
      });

      expect(result).toEqual({
        type: 'formCtaClicked',
        formId: 'abc123',
        formName: 'Welcome Form',
        buttonLabel: '',
        deepLinkUrl: 'myapp://products',
      });
    });

    it('allows empty string buttonLabel for formCtaClicked', () => {
      const result = parseFormLifecycleEvent({
        type: 'formCtaClicked',
        formId: 'abc123',
        formName: 'Welcome Form',
        buttonLabel: '',
        deepLinkUrl: 'myapp://products',
      });

      expect(result).toEqual({
        type: 'formCtaClicked',
        formId: 'abc123',
        formName: 'Welcome Form',
        buttonLabel: '',
        deepLinkUrl: 'myapp://products',
      });
      expect(consoleWarnSpy).not.toHaveBeenCalled();
    });

    it('returns null when deepLinkUrl is missing for formCtaClicked', () => {
      const result = parseFormLifecycleEvent({
        type: 'formCtaClicked',
        formId: 'abc123',
        formName: 'Welcome Form',
        buttonLabel: 'Shop Now',
      });

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('missing required field(s): deepLinkUrl')
      );
    });

    it('returns null when deepLinkUrl is empty string for formCtaClicked', () => {
      const result = parseFormLifecycleEvent({
        type: 'formCtaClicked',
        formId: 'abc123',
        formName: 'Welcome Form',
        buttonLabel: 'Shop Now',
        deepLinkUrl: '',
      });

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('deepLinkUrl')
      );
    });

    it('reports multiple missing fields together', () => {
      const result = parseFormLifecycleEvent({
        type: 'formCtaClicked',
      });

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('formId, formName, deepLinkUrl')
      );
    });

    it('does not require buttonLabel for formShown', () => {
      const result = parseFormLifecycleEvent({
        type: 'formShown',
        formId: 'abc123',
        formName: 'Welcome Form',
      });

      expect(result).not.toBeNull();
    });

    it('does not require buttonLabel for formDismissed', () => {
      const result = parseFormLifecycleEvent({
        type: 'formDismissed',
        formId: 'abc123',
        formName: 'Welcome Form',
      });

      expect(result).not.toBeNull();
    });
  });
});

describe('Forms logging toggle', () => {
  let consoleWarnSpy: jest.SpyInstance;
  const invalidTypeEvent = { type: 'nope', formId: 'a', formName: 'b' };
  const missingFieldEvent = { type: 'formShown' };

  beforeEach(() => {
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
  });

  afterEach(() => {
    setJsLoggingEnabled(true);
    consoleWarnSpy.mockRestore();
  });

  it.each([
    ['an invalid type', invalidTypeEvent],
    ['missing fields', missingFieldEvent],
  ])('warns for %s by default', (_label, event) => {
    expect(parseFormLifecycleEvent(event)).toBeNull();
    expect(consoleWarnSpy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['an invalid type', invalidTypeEvent],
    ['missing fields', missingFieldEvent],
  ])(
    'is silent for %s when logging is off and warns again when on',
    (_label, event) => {
      setJsLoggingEnabled(false);
      expect(parseFormLifecycleEvent(event)).toBeNull();
      expect(consoleWarnSpy).not.toHaveBeenCalled();

      setJsLoggingEnabled(true);
      expect(parseFormLifecycleEvent(event)).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalledTimes(1);
    }
  );
});
