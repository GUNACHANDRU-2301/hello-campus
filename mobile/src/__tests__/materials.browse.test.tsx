import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type { MaterialItemModel, MaterialRepository } from '../repositories/types';
import { MaterialsScreen } from '../screens/shared/MaterialsScreen';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function makeMaterials(): readonly MaterialItemModel[] {
  return [
    {
      id: 'm-older',
      courseCode: 'SUB102',
      courseTitle: 'Subject B',
      title: 'Older Architecture Deck',
      fileType: 'slides',
      sizeLabel: '2.4 MB',
      uploadedAtIso: '2026-11-20T10:00:00Z',
      downloadUrl: 'https://example.invalid/m-older.pptx',
    },
    {
      id: 'm-newest',
      courseCode: 'SUB101',
      courseTitle: 'Subject A',
      title: 'Newest Unit 4 Notes',
      fileType: 'pdf',
      sizeLabel: '1.5 MB',
      uploadedAtIso: '2026-12-01T10:00:00Z',
      downloadUrl: 'https://example.invalid/m-newest.pdf',
    },
    {
      id: 'm-mid',
      courseCode: 'SUB103',
      courseTitle: 'Subject C Lab',
      title: 'Lab Sheet Matrix',
      fileType: 'sheet',
      sizeLabel: '540 KB',
      uploadedAtIso: '2026-11-26T10:00:00Z',
      downloadUrl: 'https://example.invalid/m-mid.xlsx',
    },
  ];
}

function renderMaterials(
  props: { repository?: MaterialRepository; isOffline?: boolean } = {},
  mode: ThemeMode = 'light'
) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <QueryClientProvider client={client}>
        <ThemeProvider initialMode={mode}>
          <ToastProvider>
            <NavigationContainer>
              <MaterialsScreen {...props} roleOverride="student" />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 8: MaterialsScreen Browse', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
    useSessionStore.setState({ session: null, isDevPreview: false });
  });

  it('shows skeleton while loading, then error + retry on unconnected repo, and never fakes data', async () => {
    let rejectList!: (err: Error) => void;
    const listMaterials = jest.fn(
      () =>
        new Promise<readonly MaterialItemModel[]>((_, reject) => {
          rejectList = reject;
        })
    );
    const tree = await renderMaterials({ repository: { listMaterials } });
    expect(tree.getByTestId('materials-skeleton')).toBeTruthy();

    await act(async () => {
      rejectList(new BackendNotConnectedError());
    });
    await waitFor(() => {
      expect(tree.getByTestId('materials-error')).toBeTruthy();
    });
    await fireEvent.press(tree.getByText('Try again'));
    expect(listMaterials).toHaveBeenCalledTimes(2);
    await act(async () => {
      rejectList(new BackendNotConnectedError());
    });

    const defaultTree = await renderMaterials();
    await waitFor(() => {
      expect(defaultTree.getByTestId('materials-error')).toBeTruthy();
    });
    expect(defaultTree.queryByTestId('materials-list')).toBeNull();
    expect(defaultTree.queryByTestId('sample-data-badge')).toBeNull();
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'sorts recent-first, filters by subject & search, opens via repo cleanly, and handles refresh/offline in %s mode',
    async (mode) => {
      const listMaterials = jest.fn(async () => makeMaterials());
      const openMaterial = jest.fn(async (mat: MaterialItemModel) => ({
        openedUrl: mat.downloadUrl,
        message: `Opened ${mat.title}`,
      }));

      const tree = await renderMaterials(
        { repository: { listMaterials, openMaterial }, isOffline: true },
        mode
      );

      await waitFor(() => {
        expect(tree.getByTestId('materials-list')).toBeTruthy();
      });
      expect(tree.getByTestId('materials-offline')).toBeTruthy();

      // Recent-first order check: m-newest before m-mid before m-older
      const list = tree.getByTestId('materials-list');
      const cardIds = (list.props.children as React.ReactElement[]).map(
        (el) => (el.props as { testID?: string }).testID
      );
      expect(cardIds).toEqual([
        'material-card-m-newest',
        'material-card-m-mid',
        'material-card-m-older',
      ]);

      // Subject chip enforces >= 48dp touch height and filters list
      const chipSub101 = tree.getByTestId('material-subject-chip-SUB101');
      expect(StyleSheet.flatten(chipSub101.props.style).minHeight).toBeGreaterThanOrEqual(48);
      await fireEvent.press(chipSub101);
      expect(tree.getByTestId('material-card-m-newest')).toBeTruthy();
      expect(tree.queryByTestId('material-card-m-older')).toBeNull();

      // Search with zero matches displays filtered EmptyState & Clear filters restores all
      await fireEvent.changeText(tree.getByTestId('materials-search-bar'), 'nonexistent-xyz');
      expect(tree.getByTestId('materials-filtered-empty')).toBeTruthy();
      await fireEvent.press(tree.getByText('Clear filters'));
      expect(tree.getByTestId('material-card-m-older')).toBeTruthy();

      // Search narrows to single matching material and opens via repository
      await fireEvent.changeText(tree.getByTestId('materials-search-bar'), 'Deck');
      expect(tree.getByTestId('material-card-m-older')).toBeTruthy();
      expect(tree.queryByTestId('material-card-m-newest')).toBeNull();

      await fireEvent.press(tree.getByTestId('material-card-m-older'));
      await waitFor(() => {
        expect(tree.getByTestId('material-open-success')).toBeTruthy();
      });
      expect(openMaterial).toHaveBeenCalledWith(expect.objectContaining({ id: 'm-older' }));

      const scroll = tree.getByTestId('materials-scroll');
      await act(async () => {
        scroll.props.refreshControl.props.onRefresh();
      });
      await waitFor(() => {
        expect(listMaterials).toHaveBeenCalledTimes(2);
        expect(scroll.props.refreshControl.props.refreshing).toBe(false);
      });
    }
  );

  it('shows error banner without fake success when openMaterial fails, and EmptyState when empty', async () => {
    const repo: MaterialRepository = {
      listMaterials: jest.fn(async () => [makeMaterials()[1]!]),
      openMaterial: jest.fn(async () => {
        throw new BackendNotConnectedError();
      }),
    };
    const tree = await renderMaterials({ repository: repo });
    await waitFor(() => {
      expect(tree.getByTestId('material-card-m-newest')).toBeTruthy();
    });
    await fireEvent.press(tree.getByTestId('material-card-m-newest'));
    await waitFor(() => {
      expect(tree.getByTestId('material-open-error')).toBeTruthy();
    });
    expect(tree.queryByTestId('material-open-success')).toBeNull();

    const emptyTree = await renderMaterials({
      repository: { listMaterials: jest.fn(async () => []) },
    });
    await waitFor(() => {
      expect(emptyTree.getByTestId('materials-empty')).toBeTruthy();
    });
  });
});
