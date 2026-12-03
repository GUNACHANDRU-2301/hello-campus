import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  Button,
  Checkbox,
  DatePicker,
  FilePicker,
  IconButton,
  RadioGroup,
  SearchBar,
  SegmentedControl,
  Select,
  Switch,
  TextInput,
} from '../components';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function wrap(ui: React.ReactElement, mode: ThemeMode) {
  return (
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <ThemeProvider initialMode={mode}>{ui}</ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('Inputs (Light & Dark Themes)', () => {
  it.each<ThemeMode>(['light', 'dark'])(
    'renders and handles interactions across input components in %s mode',
    async (mode) => {
      const onPrimary = jest.fn();
      const onCheck = jest.fn();
      const onSwitch = jest.fn();
      const onSegment = jest.fn();
      const onSearch = jest.fn();
      const onSelect = jest.fn();
      const onPickFile = jest.fn();

      const tree = await render(
        wrap(
          <>
            <Button label="Submit" variant="primary" onPress={onPrimary} testID="btn-primary" />
            <Button label="Busy" loading onPress={onPrimary} testID="btn-loading" />
            <IconButton
              icon="bell"
              accessibilityLabel="Notifications"
              onPress={onPrimary}
              testID="icon-btn"
            />
            <TextInput
              label="Password"
              isPassword
              value="secret123"
              error="Invalid credentials"
              testID="pwd-input"
            />
            <SearchBar value="DBMS" onChangeText={onSearch} testID="search-bar" />
            <Checkbox label="Confirm" checked={false} onChange={onCheck} testID="chk" />
            <RadioGroup
              value="a"
              onChange={() => {}}
              options={[
                { label: 'Option A', value: 'a' },
                { label: 'Option B', value: 'b' },
              ]}
            />
            <Switch label="Alerts" value={false} onValueChange={onSwitch} testID="sw" />
            <SegmentedControl
              value="day"
              onChange={onSegment}
              options={[
                { label: 'Day', value: 'day' },
                { label: 'Week', value: 'week' },
              ]}
            />
            <Select
              label="Department"
              value="cse"
              onChange={onSelect}
              options={[
                { label: 'CSE', value: 'cse' },
                { label: 'ECE', value: 'ece' },
              ]}
              testID="select-trigger"
            />
            <DatePicker
              label="Date"
              value={new Date(2026, 10, 30)}
              onChange={() => {}}
              testID="date-trigger"
            />
            <FilePicker
              label="Upload"
              selectedFile={null}
              onPick={onPickFile}
              testID="file-picker"
            />
          </>,
          mode
        )
      );

      await fireEvent.press(tree.getByTestId('btn-primary'));
      await fireEvent.press(tree.getByTestId('btn-loading'));
      expect(onPrimary).toHaveBeenCalledTimes(1);

      await fireEvent.press(tree.getByLabelText('Show password'));
      expect(tree.getByLabelText('Hide password')).toBeTruthy();
      expect(tree.getByText('Invalid credentials')).toBeTruthy();

      await fireEvent.press(tree.getByLabelText('Clear search'));
      expect(onSearch).toHaveBeenCalledWith('');

      await fireEvent.press(tree.getByTestId('chk'));
      expect(onCheck).toHaveBeenCalledWith(true);

      await fireEvent.press(tree.getByTestId('sw'));
      expect(onSwitch).toHaveBeenCalledWith(true);

      await fireEvent.press(tree.getByLabelText('Week'));
      expect(onSegment).toHaveBeenCalledWith('week');

      await fireEvent.press(tree.getByTestId('file-picker'));
      expect(onPickFile).toHaveBeenCalledTimes(1);
    }
  );
});
