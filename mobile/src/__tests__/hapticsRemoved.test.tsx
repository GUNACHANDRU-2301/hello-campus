import { fireEvent, render } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import React from 'react';
import { Platform, Text, Vibration } from 'react-native';

import {
  AttendanceStatusToggle,
  Button,
  Card,
  Checkbox,
  Chip,
  DayOrderPill,
  IconButton,
  Radio,
  SegmentedControl,
  Switch,
} from '../components';
import {
  ensureAndroidNotificationChannels,
  resetPushSetupStateForTests,
} from '../services/pushNotifications';
import { ThemeProvider } from '../theme';

function withTheme(node: React.ReactElement) {
  return <ThemeProvider initialMode="light">{node}</ThemeProvider>;
}

describe('Phase 2D: Zero UI Tap Haptics & Preserved Notification Vibration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('triggers zero Haptics or Vibration calls across all interactive components while preserving callbacks', async () => {
    const vibrationSpy = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
    const onBtn = jest.fn();
    const onIcon = jest.fn();
    const onCard = jest.fn();
    const onChip = jest.fn();
    const onSegment = jest.fn();
    const onDayOrder = jest.fn();
    const onAttendance = jest.fn();
    const onCheckbox = jest.fn();
    const onRadio = jest.fn();
    const onSwitch = jest.fn();

    const tree = await render(
      withTheme(
        <>
          <Button testID="btn-primary" variant="primary" label="Submit" onPress={onBtn} />
          <Button testID="btn-danger" variant="danger" label="Delete" onPress={onBtn} />
          <IconButton
            testID="icon-btn"
            icon="bell"
            accessibilityLabel="Alerts"
            onPress={onIcon}
          />
          <Card testID="card-pressable" onPress={onCard}>
            <Text>Class Card</Text>
          </Card>
          <Chip testID="chip-filter" label="CSE" onPress={onChip} />
          <SegmentedControl
            testID="seg-control"
            value="day"
            onChange={onSegment}
            options={[
              { label: 'Day', value: 'day' },
              { label: 'Week', value: 'week' },
            ]}
          />
          <DayOrderPill testID="day-order-pill" dayOrder={2} onPress={onDayOrder} />
          <AttendanceStatusToggle
            testID="att-toggle"
            value="present"
            onChange={onAttendance}
          />
          <Checkbox
            testID="checkbox-item"
            checked={false}
            onChange={onCheckbox}
            label="Acknowledge"
          />
          <Radio testID="radio-item" selected={false} onPress={onRadio} label="Option A" />
          <Switch
            testID="switch-item"
            value={false}
            onValueChange={onSwitch}
            label="Push alerts"
          />
        </>
      )
    );

    await fireEvent.press(tree.getByTestId('btn-primary'));
    await fireEvent.press(tree.getByTestId('btn-danger'));
    await fireEvent.press(tree.getByTestId('icon-btn'));
    await fireEvent.press(tree.getByTestId('card-pressable'));
    await fireEvent.press(tree.getByTestId('chip-filter'));
    await fireEvent.press(tree.getByRole('tab', { name: 'Week' }));
    await fireEvent.press(tree.getByTestId('day-order-pill'));
    await fireEvent.press(tree.getByRole('radio', { name: 'Absent' }));
    await fireEvent.press(tree.getByTestId('checkbox-item'));
    await fireEvent.press(tree.getByTestId('radio-item'));
    await fireEvent.press(tree.getByTestId('switch-item'));

    expect(onBtn).toHaveBeenCalledTimes(2);
    expect(onIcon).toHaveBeenCalledTimes(1);
    expect(onCard).toHaveBeenCalledTimes(1);
    expect(onChip).toHaveBeenCalledTimes(1);
    expect(onSegment).toHaveBeenCalledWith('week');
    expect(onDayOrder).toHaveBeenCalledTimes(1);
    expect(onAttendance).toHaveBeenCalledWith('absent');
    expect(onCheckbox).toHaveBeenCalledWith(true);
    expect(onRadio).toHaveBeenCalledTimes(1);
    expect(onSwitch).toHaveBeenCalledWith(true);

    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(vibrationSpy).not.toHaveBeenCalled();
    vibrationSpy.mockRestore();
  });

  it('preserves Android push notification channel vibrationPattern configuration', async () => {
    const prevOs = Platform.OS;
    resetPushSetupStateForTests();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      await ensureAndroidNotificationChannels();
      expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          vibrationPattern: [0, 250, 250, 250],
        })
      );
    } finally {
      Object.defineProperty(Platform, 'OS', { value: prevOs, configurable: true });
    }
  });
});
