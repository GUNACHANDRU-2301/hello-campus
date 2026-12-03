import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { Avatar, Badge, Box, Chip, Divider, HStack, Spacer, Tag, Text } from '../components';
import { ThemeProvider, type ThemeMode } from '../theme';

function wrapTheme(ui: React.ReactElement, mode: ThemeMode) {
  return <ThemeProvider initialMode={mode}>{ui}</ThemeProvider>;
}

describe('Primitives (Light & Dark Themes)', () => {
  it.each<ThemeMode>(['light', 'dark'])(
    'renders Text, Box, HStack, Spacer, Divider, Avatar, Badge, Chip, and Tag in %s mode',
    async (mode) => {
      const onChipPress = jest.fn();
      const tree = await render(
        wrapTheme(
          <Box bg="surface" p={16} radius="xl" border>
            <Text variant="h2">Campus Overview</Text>
            <Spacer size={8} />
            <Divider />
            <HStack gap={8}>
              <Avatar name="Ananya Rao" testID="avatar" />
              <Badge count={120} maxCount={99} testID="badge" />
              <Badge dot testID="badge-dot" />
              <Tag label="Present" tone="success" icon="check-circle-2" testID="tag" />
              <Chip label="Today" selected onPress={onChipPress} testID="chip" />
            </HStack>
          </Box>,
          mode
        )
      );

      expect(tree.getByText('Campus Overview')).toBeTruthy();
      expect(tree.getByText('AR')).toBeTruthy();
      expect(tree.getByText('99+')).toBeTruthy();
      expect(tree.getByTestId('badge-dot')).toBeTruthy();
      expect(tree.getByTestId('tag')).toBeTruthy();

      await fireEvent.press(tree.getByTestId('chip'));
      expect(onChipPress).toHaveBeenCalledTimes(1);
      expect(tree.toJSON()).toMatchSnapshot();
    }
  );
});
