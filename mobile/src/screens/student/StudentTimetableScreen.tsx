import React from 'react';

import {
  TimetableScreenView,
  type TimetableScreenViewProps,
} from '../../features/timetable/TimetableScreenView';

export function StudentTimetableScreen(props: TimetableScreenViewProps) {
  return <TimetableScreenView title="Timetable" testID="student-timetable-screen" {...props} />;
}
