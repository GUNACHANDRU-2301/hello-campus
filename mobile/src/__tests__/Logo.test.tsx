import { render } from '@testing-library/react-native';
import React from 'react';

import { isValidLogoSurface, Logo } from '../components/Logo';
import { LOGO_PATHS } from '../components/Logo/logoPaths';
import { ThemeProvider } from '../theme';

describe('Logo component & brand rules', () => {
  it('enforces brand surface contrast rules (never lime on light surfaces)', () => {
    expect(isValidLogoSurface('black', 'light')).toBe(true);
    expect(isValidLogoSurface('lime', 'light')).toBe(false);
    expect(isValidLogoSurface('white', 'light')).toBe(false);

    expect(isValidLogoSurface('white', 'dark')).toBe(true);
    expect(isValidLogoSurface('lime', 'dark')).toBe(true);
    expect(isValidLogoSurface('black', 'dark')).toBe(false);
  });

  it('computes proportional dimensions and minimum stem-width clear space', async () => {
    const { getByTestId } = await render(
      <ThemeProvider initialMode="light">
        <Logo testID="brand-mark" variant="mark" tone="black" surfaceTone="light" size={40} />
      </ThemeProvider>
    );

    const container = getByTestId('brand-mark');
    const expectedClearSpace = Math.ceil((40 * LOGO_PATHS.mark.stemWidth) / LOGO_PATHS.mark.height);
    expect(container.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ padding: expectedClearSpace })])
    );
  });

  it('renders mark and full variants cleanly in both light and dark themes', async () => {
    const lightTree = await render(
      <ThemeProvider initialMode="light">
        <Logo testID="light-full" variant="full" tone="black" surfaceTone="light" size={28} />
      </ThemeProvider>
    );
    expect(lightTree.getByTestId('light-full')).toBeTruthy();
    expect(lightTree.toJSON()).toMatchSnapshot();

    const darkTree = await render(
      <ThemeProvider initialMode="dark">
        <Logo testID="dark-lime" variant="full" tone="lime" surfaceTone="dark" size={28} />
      </ThemeProvider>
    );
    expect(darkTree.getByTestId('dark-lime')).toBeTruthy();
    expect(darkTree.toJSON()).toMatchSnapshot();
  });
});
