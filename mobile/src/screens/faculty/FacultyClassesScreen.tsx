import React from 'react';

import {
  TimetableScreenView,
  type TimetableScreenViewProps,
} from '../../features/timetable/TimetableScreenView';

export function FacultyClassesScreen(props: TimetableScreenViewProps) {
  return <TimetableScreenView title="Classes" testID="faculty-classes-screen" {...props} />;
}
