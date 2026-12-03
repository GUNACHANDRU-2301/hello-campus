import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { DesignSystemScreen } from '../screens/dev/DesignSystemScreen';
import { ThemeProvider } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

describe('DesignSystemScreen (Dev Showcase)', () => {
  it('renders full component catalog in light mode and switches cleanly to dark mode', async () => {
    const tree = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider initialMode="light">
          <ToastProvider>
            <DesignSystemScreen />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(tree.getByText('DEV · LIGHT')).toBeTruthy();
    expect(tree.getByText('Day 6')).toBeTruthy();
    expect(tree.getByText('Below 75%')).toBeTruthy();
    expect(tree.getByTestId('uikit-tabbar-section')).toBeTruthy();
    expect(tree.getByTestId('uikit-tabbar-3')).toBeTruthy();
    expect(tree.getByTestId('uikit-tabbar-4')).toBeTruthy();
    expect(tree.getByTestId('uikit-tabbar-5')).toBeTruthy();

    await fireEvent.press(tree.getByText('Scale 1.3×'));
    await fireEvent.press(tree.getByText('Dark bar'));
    await fireEvent.press(tree.getByLabelText('Dark'));
    expect(tree.getByText('DEV · DARK')).toBeTruthy();
  });
});
