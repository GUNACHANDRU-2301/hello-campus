import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor, within } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Reanimated from 'react-native-reanimated';

import { AnimatedEntrance, Text, ToastProvider } from '../components';
import type { AssignmentItem, MaterialRepository } from '../repositories/types';
import { MaterialsScreen } from '../screens/shared/MaterialsScreen';
import { MoreScreen } from '../screens/shared/MoreScreen';
import { StudentAssignmentsScreen } from '../screens/student/StudentAssignmentsScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_360 = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderInApp(ui: React.ReactElement, mode: ThemeMode = 'light') {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <SafeAreaProvider initialMetrics={SAFE_360}>
      <QueryClientProvider client={client}>
        <ThemeProvider initialMode={mode}>
          <ToastProvider>
            <NavigationContainer>{ui}</NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('UI Polish Pass checks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
    useSessionStore.setState({ session: null, isDevPreview: false });
  });

  it('renders full "Submitted" filter chip without ellipsis or numberOfLines truncation and hides count labels while loading/error', async () => {
    let resolveList!: (items: readonly AssignmentItem[]) => void;
    const tree = await renderInApp(
      <StudentAssignmentsScreen
        repository={{
          listAssignments: jest.fn(
            () =>
              new Promise<readonly AssignmentItem[]>((resolve) => {
                resolveList = resolve;
              })
          ),
        }}
      />
    );

    // While loading, "TASKS · 0 TOTAL" is hidden
    expect(tree.queryByText(/TASKS · 0 TOTAL/)).toBeNull();

    await act(async () => {
      resolveList([]);
    });
    await waitFor(() => {
      expect(tree.getByTestId('student-assignments-filter')).toBeTruthy();
    });
    expect(tree.getByText('TASKS · 0 TOTAL')).toBeTruthy();

    const submittedLabel = within(tree.getByTestId('student-assignments-filter')).getByText(
      'Submitted'
    );
    expect(submittedLabel.props.numberOfLines).toBeUndefined();
    expect(submittedLabel.props.ellipsizeMode).toBeUndefined();
  });

  it('hides MATERIALS count label on loading and backend error', async () => {
    const repo: MaterialRepository = {
      listMaterials: jest.fn(async () => {
        throw new Error('Server not connected');
      }),
    };
    const tree = await renderInApp(<MaterialsScreen repository={repo} />);
    expect(tree.queryByText(/MATERIALS · 0 FILES/)).toBeNull();

    await waitFor(() => {
      expect(tree.getByTestId('materials-error')).toBeTruthy();
    });
    expect(tree.queryByText(/MATERIALS · 0 FILES/)).toBeNull();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'shows neutral MoreScreen profile when no real session exists and real name when authenticated (%s mode)',
    async (mode) => {
      useSessionStore.getState().setDevPreviewRole('student');
      const neutralTree = await renderInApp(<MoreScreen />, mode);
      expect(neutralTree.getByTestId('more-profile-header')).toBeTruthy();
      expect(neutralTree.getByTestId('more-profile-name').props.children).toBe('Campus Member');
      await neutralTree.unmount();

      useSessionStore.getState().setSession({
        accessToken: 'real-tok',
        user: {
          id: 'u1',
          fullName: 'Ananya Rao',
          email: 'ananya@hellocampus.edu',
          role: 'student',
          department: 'CSE',
        },
      });
      const authedTree = await renderInApp(<MoreScreen />, mode);
      expect(authedTree.getByTestId('more-profile-name').props.children).toBe('Ananya Rao');
    }
  );

  it('AnimatedEntrance respects Reduce Motion and passes without errors', async () => {
    const spy = jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const tree = await renderInApp(
      <AnimatedEntrance index={2}>
        <Text>Staggered Card</Text>
      </AnimatedEntrance>
    );
    expect(tree.getByText('Staggered Card')).toBeTruthy();
    spy.mockRestore();
  });
});
