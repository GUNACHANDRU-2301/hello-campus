import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '../components';
import { BackendNotConnectedError } from '../repositories/authRepository';
import type { MaterialItemModel, MaterialRepository } from '../repositories/types';
import { encodeFacultyTeachingTarget } from '../repositories/teachingTarget';
import { MaterialsScreen } from '../screens/shared/MaterialsScreen';
import { useUiStore } from '../store/uiStore';
import { ThemeProvider, type ThemeMode } from '../theme';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 16 },
};

function renderFacultyMaterials(repository?: MaterialRepository, mode: ThemeMode = 'light') {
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
              <MaterialsScreen repository={repository} roleOverride="faculty" />
            </NavigationContainer>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

describe('Phase D Screen 8: MaterialsScreen Faculty Upload', () => {
  const targetA = encodeFacultyTeachingTarget({
    classId: '00000000-0000-4000-8000-000000000001',
    subjectTitle: 'Subject A',
  });
  const targetB = encodeFacultyTeachingTarget({
    classId: '00000000-0000-4000-8000-000000000002',
    subjectTitle: 'Subject B',
  });

  beforeEach(() => {
    jest.clearAllMocks();
    useUiStore.setState({ devSampleDataEnabled: false });
  });

  it.each<ThemeMode>(['light', 'dark'])(
    'validates upload form, respects canceled document picker, and uploads confirmed material in %s mode',
    async (mode) => {
      const uploadMaterial = jest.fn(async (input): Promise<MaterialItemModel> => ({
        id: 'm-uploaded',
        courseCode: input.courseCode,
        courseTitle: 'Subject A',
        title: input.title,
        fileType: 'pdf',
        sizeLabel: input.file.sizeLabel,
        uploadedAtIso: '2026-12-01T15:00:00Z',
        downloadUrl: 'https://example.invalid/uploaded.pdf',
      }));
      const repo: MaterialRepository = {
        listMaterials: jest.fn(async () => []),
        listCourseOptions: jest.fn(async () => [
          { label: 'Subject A · A1', value: targetA },
          { label: 'Subject B · B1', value: targetB },
        ]),
        uploadMaterial,
      };

      const tree = await renderFacultyMaterials(repo, mode);
      await waitFor(() => {
        expect(tree.getByTestId('materials-faculty-mode-toggle')).toBeTruthy();
      });

      await fireEvent.press(tree.getByText('Upload'));
      expect(tree.getByTestId('faculty-material-upload-form')).toBeTruthy();

      // Blank form shows validation errors
      await fireEvent.press(tree.getByTestId('upload-material-btn'));
      expect(tree.getByText('Enter a material title.')).toBeTruthy();
      expect(tree.getByText('Select a subject.')).toBeTruthy();
      expect(tree.getByText('Attach a file using the document picker.')).toBeTruthy();

      // Canceled expo-document-picker attaches nothing
      jest
        .spyOn(DocumentPicker, 'getDocumentAsync')
        .mockResolvedValueOnce({ canceled: true, assets: null });
      await fireEvent.press(tree.getByTestId('faculty-material-file-picker'));
      expect(tree.getByText('Tap to choose PDF, slides, doc, or sheet')).toBeTruthy();

      // Pick valid file and submit
      jest.spyOn(DocumentPicker, 'getDocumentAsync').mockResolvedValueOnce({
        canceled: false,
        assets: [
          {
            name: 'Unit4_Handout.pdf',
            size: 1048576,
            uri: 'file:///tmp/Unit4_Handout.pdf',
            mimeType: 'application/pdf',
            lastModified: 1,
          },
        ],
      });
      await fireEvent.press(tree.getByTestId('faculty-material-subject-select'));
      await fireEvent.press(tree.getByText('Subject A · A1'));
      await fireEvent.changeText(
        tree.getByTestId('faculty-material-title-input'),
        'Unit 4 Handout'
      );
      await fireEvent.press(tree.getByTestId('faculty-material-file-picker'));
      await waitFor(() => {
        expect(tree.getByText('Unit4_Handout.pdf')).toBeTruthy();
      });

      await fireEvent.press(tree.getByTestId('upload-material-btn'));
      await waitFor(() => {
        expect(tree.getByTestId('faculty-material-upload-success')).toBeTruthy();
      });
      expect(uploadMaterial).toHaveBeenCalledWith({
        title: 'Unit 4 Handout',
        classId: '00000000-0000-4000-8000-000000000001',
        subjectTitle: 'Subject A',
        file: {
          name: 'Unit4_Handout.pdf',
          sizeLabel: '1.0 MB',
          uri: 'file:///tmp/Unit4_Handout.pdf',
          mimeType: 'application/pdf',
        },
      });

      // Uploaded item is immediately visible in Browse tab
      await fireEvent.press(tree.getByText('Browse'));
      expect(tree.getByTestId('material-card-m-uploaded')).toBeTruthy();
    }
  );

  it('never fakes upload success and preserves draft fields on unconnected backend error', async () => {
    const repo: MaterialRepository = {
      listMaterials: jest.fn(async () => []),
      listCourseOptions: jest.fn(async () => [{ label: 'Subject B · B1', value: targetB }]),
      uploadMaterial: jest.fn(async () => {
        throw new BackendNotConnectedError();
      }),
    };
    const tree = await renderFacultyMaterials(repo);
    await waitFor(() => {
      expect(tree.getByTestId('materials-faculty-mode-toggle')).toBeTruthy();
    });

    await fireEvent.press(tree.getByText('Upload'));
    jest.spyOn(DocumentPicker, 'getDocumentAsync').mockResolvedValueOnce({
      canceled: false,
      assets: [
        { name: 'Slides.pptx', size: 204800, uri: 'file:///tmp/Slides.pptx', lastModified: 1 },
      ],
    });
    await fireEvent.press(tree.getByTestId('faculty-material-subject-select'));
    await fireEvent.press(tree.getByText('Subject B · B1'));
    await fireEvent.changeText(tree.getByTestId('faculty-material-title-input'), 'Module Slides');
    await fireEvent.press(tree.getByTestId('faculty-material-file-picker'));
    await waitFor(() => {
      expect(tree.getByText('Slides.pptx')).toBeTruthy();
    });

    await fireEvent.press(tree.getByTestId('upload-material-btn'));
    await waitFor(() => {
      expect(tree.getByTestId('faculty-material-upload-error')).toBeTruthy();
    });
    expect(tree.queryByTestId('faculty-material-upload-success')).toBeNull();
    expect(tree.getByTestId('faculty-material-title-input').props.value).toBe('Module Slides');
    expect(tree.getByText('Slides.pptx')).toBeTruthy();
  });

  it('shows no fallback subject options when faculty has no published teaching subjects', async () => {
    const repo: MaterialRepository = {
      listMaterials: jest.fn(async () => []),
      listCourseOptions: jest.fn(async () => []),
    };
    const tree = await renderFacultyMaterials(repo);
    await fireEvent.press(tree.getByText('Upload'));
    expect(
      tree.getByText('No published teaching subjects are available to upload materials for.')
    ).toBeTruthy();
    expect(tree.queryByText('SUB101 · Subject A')).toBeNull();
    expect(tree.queryByText('SUB102 · Subject B')).toBeNull();
  });
});
