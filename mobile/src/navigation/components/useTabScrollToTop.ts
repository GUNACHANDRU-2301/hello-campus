import { NavigationContext, NavigationRouteContext } from '@react-navigation/core';
import { type ComponentRef, useContext, useEffect, useRef } from 'react';
import type { ScrollView } from 'react-native';

interface TabNavLike {
  readonly addListener: (
    event: 'tabPress',
    cb: (e: { readonly target?: string }) => void
  ) => () => void;
  readonly getState?: () => { readonly type?: string } | undefined;
  readonly getParent?: () => TabNavLike | undefined;
  readonly isFocused?: () => boolean;
}

/**
 * Scrolls the attached ScrollView to top when its already-focused tab is re-pressed.
 * Safe when rendered standalone outside a BottomTabNavigator (e.g. unit tests).
 */
export function useTabScrollToTop() {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const navigation = useContext(NavigationContext) as TabNavLike | undefined;
  const route = useContext(NavigationRouteContext);

  useEffect(() => {
    if (!navigation) return;

    const tabNavs: TabNavLike[] = [];
    let current: TabNavLike | undefined = navigation;
    while (current) {
      if (current.getState?.()?.type === 'tab') {
        tabNavs.push(current);
      }
      current = current.getParent?.();
    }
    if (tabNavs.length === 0) return;

    const unsubscribers = tabNavs.map((tab) =>
      tab.addListener('tabPress', (e) => {
        const isTargetSelf = !route?.key || e.target === route.key;
        if (isTargetSelf && navigation.isFocused?.()) {
          scrollRef.current?.scrollTo({ y: 0, animated: true });
        }
      })
    );

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [navigation, route?.key]);

  return scrollRef;
}
