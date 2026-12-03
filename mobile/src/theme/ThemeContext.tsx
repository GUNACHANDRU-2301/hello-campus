import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';

import {
  darkColors,
  lightColors,
  type ResolvedThemeMode,
  type ThemeColors,
  type ThemeMode,
} from './colors';
import { motion } from './motion';
import { darkShadows, lightShadows, radii, spacing, type ElevationLevel } from './spacing';
import { typography } from './typography';

const THEME_STORAGE_KEY = 'hello_campus.theme_mode';

export interface Theme {
  readonly mode: ThemeMode;
  readonly resolvedMode: ResolvedThemeMode;
  readonly isDark: boolean;
  readonly colors: ThemeColors;
  readonly typography: typeof typography;
  readonly spacing: typeof spacing;
  readonly radii: typeof radii;
  readonly shadows: typeof lightShadows;
  readonly motion: typeof motion;
  readonly elevation: (level: ElevationLevel) => ReturnType<() => (typeof lightShadows)['sm']>;
}

export interface ThemeContextValue {
  readonly theme: Theme;
  readonly mode: ThemeMode;
  readonly resolvedMode: ResolvedThemeMode;
  readonly isDark: boolean;
  readonly isThemeLoaded: boolean;
  readonly setMode: (nextMode: ThemeMode) => void;
  readonly cycleMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  readonly children: React.ReactNode;
  readonly initialMode?: ThemeMode;
}

export function ThemeProvider({ children, initialMode = 'system' }: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>(initialMode);
  const [isThemeLoaded, setIsThemeLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((stored) => {
        if (!active) return;
        if (stored === 'light' || stored === 'dark' || stored === 'system') {
          setModeState(stored);
        }
      })
      .catch(() => {
        // Storage read failure safely keeps the default mode.
      })
      .finally(() => {
        if (active) setIsThemeLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const resolvedMode: ResolvedThemeMode =
    mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;
  const isDark = resolvedMode === 'dark';

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    try {
      NavigationBar.setStyle(isDark ? 'light' : 'dark');
    } catch {
      // Edge-to-edge hosts or test environments may ignore navigation bar styling.
    }
  }, [isDark]);

  const setMode = useCallback((nextMode: ThemeMode) => {
    setModeState(nextMode);
    AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode).catch(() => {
      // Persistence failure should not block UI theme switching.
    });
  }, []);

  const cycleMode = useCallback(() => {
    const order: readonly ThemeMode[] = ['light', 'dark', 'system'];
    const currentIndex = order.indexOf(mode);
    const next = order[(currentIndex + 1) % order.length] ?? 'system';
    setMode(next);
  }, [mode, setMode]);

  const theme = useMemo<Theme>(() => {
    const colors = isDark ? darkColors : lightColors;
    const shadows = isDark ? darkShadows : lightShadows;
    return {
      mode,
      resolvedMode,
      isDark,
      colors,
      typography,
      spacing,
      radii,
      shadows,
      motion,
      elevation: (level: ElevationLevel) => shadows[level],
    };
  }, [isDark, mode, resolvedMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      mode,
      resolvedMode,
      isDark,
      isThemeLoaded,
      setMode,
      cycleMode,
    }),
    [theme, mode, resolvedMode, isDark, isThemeLoaded, setMode, cycleMode]
  );

  return (
    <ThemeContext.Provider value={value}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {children}
    </ThemeContext.Provider>
  );
}

/** Access the current Hello Campus theme tokens and mode controls. */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
