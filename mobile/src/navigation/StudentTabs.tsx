import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';

import { MoreScreen } from '../screens/shared/MoreScreen';
import { StudentAssignmentsScreen } from '../screens/student/StudentAssignmentsScreen';
import { StudentAttendanceScreen } from '../screens/student/StudentAttendanceScreen';
import { StudentHomeScreen } from '../screens/student/StudentHomeScreen';
import { StudentTimetableScreen } from '../screens/student/StudentTimetableScreen';
import { FloatingPillTabBar } from './components/FloatingPillTabBar';
import type { StudentTabParamList } from './types';

const Tab = createBottomTabNavigator<StudentTabParamList>();

export function StudentTabs() {
  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <FloatingPillTabBar {...props} />}
    >
      <Tab.Screen name="StudentHomeTab" component={StudentHomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen
        name="TimetableTab"
        component={StudentTimetableScreen}
        options={{ title: 'Timetable' }}
      />
      <Tab.Screen
        name="AttendanceTab"
        component={StudentAttendanceScreen}
        options={{ title: 'Attendance' }}
      />
      <Tab.Screen
        name="AssignmentsTab"
        component={StudentAssignmentsScreen}
        options={{ title: 'Tasks' }}
      />
      <Tab.Screen name="MoreTab" component={MoreScreen} options={{ title: 'More' }} />
    </Tab.Navigator>
  );
}
