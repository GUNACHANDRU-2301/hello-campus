import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';

import { FacultyAssignmentsScreen } from '../screens/faculty/FacultyAssignmentsScreen';
import { FacultyAttendanceScreen } from '../screens/faculty/FacultyAttendanceScreen';
import { FacultyClassesScreen } from '../screens/faculty/FacultyClassesScreen';
import { FacultyHomeScreen } from '../screens/faculty/FacultyHomeScreen';
import { MoreScreen } from '../screens/shared/MoreScreen';
import { FloatingPillTabBar } from './components/FloatingPillTabBar';
import type { FacultyTabParamList } from './types';

const Tab = createBottomTabNavigator<FacultyTabParamList>();

export function FacultyTabs() {
  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <FloatingPillTabBar {...props} />}
    >
      <Tab.Screen name="FacultyHomeTab" component={FacultyHomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen
        name="ClassesTab"
        component={FacultyClassesScreen}
        options={{ title: 'Classes' }}
      />
      <Tab.Screen
        name="FacultyAttendanceTab"
        component={FacultyAttendanceScreen}
        options={{ title: 'Mark' }}
      />
      <Tab.Screen
        name="FacultyAssignmentsTab"
        component={FacultyAssignmentsScreen}
        options={{ title: 'Tasks' }}
      />
      <Tab.Screen name="MoreTab" component={MoreScreen} options={{ title: 'More' }} />
    </Tab.Navigator>
  );
}
