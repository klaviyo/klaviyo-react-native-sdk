import { Klaviyo } from 'klaviyo-react-native-sdk';
import { useForms } from '../useForms';

let mockCleanup: (() => void) | undefined;

jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: (initial: unknown) => [initial, jest.fn()],
  useRef: (initial: unknown) => ({ current: initial }),
  useCallback: (callback: unknown) => callback,
  useEffect: (effect: () => () => void) => {
    mockCleanup = effect();
  },
}));

jest.mock(
  'klaviyo-react-native-sdk',
  () => ({
    Klaviyo: {
      registerFormLifecycleHandler: jest.fn(() => jest.fn()),
      registerFormWillDisplayHandler: jest.fn(),
      registerForInAppForms: jest.fn(),
      unregisterFormWillDisplayHandler: jest.fn(),
      unregisterFromInAppForms: jest.fn(),
    },
  }),
  { virtual: true }
);

it('unregisters on teardown only when the example requested registration', () => {
  useForms();
  mockCleanup?.();
  expect(Klaviyo.unregisterFormWillDisplayHandler).toHaveBeenCalledTimes(1);
  expect(Klaviyo.unregisterFromInAppForms).not.toHaveBeenCalled();

  useForms().handleRegisterForms();
  mockCleanup?.();
  expect(Klaviyo.unregisterFromInAppForms).toHaveBeenCalledTimes(1);
});
