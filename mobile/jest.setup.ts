import { notifyManager } from '@tanstack/react-query';

notifyManager.setScheduler((cb) => {
  queueMicrotask(cb);
});

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
      setItem: jest.fn((key: string, value: string) => {
        store.set(key, value);
        return Promise.resolve();
      }),
      removeItem: jest.fn((key: string) => {
        store.delete(key);
        return Promise.resolve();
      }),
      multiRemove: jest.fn((keys: readonly string[]) => {
        keys.forEach((key) => store.delete(key));
        return Promise.resolve();
      }),
      clear: jest.fn(() => {
        store.clear();
        return Promise.resolve();
      }),
    },
  };
});

jest.mock('expo-secure-store', () => {
  const secureMap = new Map<string, string>();
  return {
    getItemAsync: jest.fn((key: string) => Promise.resolve(secureMap.get(key) ?? null)),
    setItemAsync: jest.fn((key: string, value: string) => {
      secureMap.set(key, value);
      return Promise.resolve();
    }),
    deleteItemAsync: jest.fn((key: string) => {
      secureMap.delete(key);
      return Promise.resolve();
    }),
  };
});

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));

jest.mock('expo-image', () => {
  const mockReact = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  const MockExpoImage = mockReact.forwardRef(function MockExpoImage(
    props: Record<string, unknown>,
    ref: unknown
  ) {
    return mockReact.createElement(View, { ...props, ref });
  });
  return { Image: MockExpoImage };
});

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  manipulateAsync: jest.fn(async (uri: string) => ({
    uri,
    width: 1200,
    height: 800,
  })),
}));

jest.mock('expo-navigation-bar', () => ({
  NavigationBar: Object.assign(
    jest.fn(() => null),
    { setStyle: jest.fn(), setHidden: jest.fn() }
  ),
  setStyle: jest.fn(),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('react-native-reanimated', () => {
  const { View, Text, Image, ScrollView } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: {
      View,
      Text,
      Image,
      ScrollView,
      createAnimatedComponent: <P extends object>(Component: React.ComponentType<P>) => Component,
    },
    View,
    Text,
    Image,
    ScrollView,
    createAnimatedComponent: <P extends object>(Component: React.ComponentType<P>) => Component,
    useSharedValue: <T,>(initial: T) => {
      let current = initial;
      return {
        get value() {
          return current;
        },
        set value(next: T) {
          current = next;
        },
        get: () => current,
        set: (next: unknown) => {
          current = typeof next === 'function' ? (next as CallableFunction)(current) : (next as T);
        },
      };
    },
    useAnimatedStyle: <T,>(updater: () => T) => updater(),
    useAnimatedProps: <T,>(updater: () => T) => updater(),
    useReducedMotion: () => false,
    withTiming: <T,>(toValue: T) => toValue,
    withSpring: <T,>(toValue: T) => toValue,
    withDelay: <T,>(_delayMs: number, animation: T) => animation,
    withRepeat: <T,>(animation: T) => animation,
  };
});
