import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Pressable, Text } from 'react-native';

import { ThemeProvider, useTheme } from '../theme';

function ThemeProbe() {
  const { mode, resolvedMode, theme, setMode } = useTheme();
  return (
    <>
      <Text testID="mode">{mode}</Text>
      <Text testID="resolved">{resolvedMode}</Text>
      <Text testID="bg">{theme.colors.background}</Text>
      <Pressable testID="to-dark" onPress={() => setMode('dark')}>
        <Text>Dark</Text>
      </Pressable>
      <Pressable testID="to-light" onPress={() => setMode('light')}>
        <Text>Light</Text>
      </Pressable>
    </>
  );
}

describe('ThemeProvider', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('throws when useTheme is called outside ThemeProvider', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<ThemeProbe />)).rejects.toThrow(
      'useTheme must be used within a ThemeProvider'
    );
    spy.mockRestore();
  });

  it('switches between light and dark themes and persists the choice', async () => {
    const { getByTestId } = await render(
      <ThemeProvider initialMode="light">
        <ThemeProbe />
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(getByTestId('resolved').props.children).toBe('light');
    });
    expect(getByTestId('bg').props.children).toBe('#F8F8F5');

    await fireEvent.press(getByTestId('to-dark'));
    expect(getByTestId('mode').props.children).toBe('dark');
    expect(getByTestId('resolved').props.children).toBe('dark');
    expect(getByTestId('bg').props.children).toBe('#121211');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('hello_campus.theme_mode', 'dark');
  });
});
