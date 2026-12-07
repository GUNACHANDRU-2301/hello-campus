export type AuthStackParamList = {
  Onboarding: undefined;
  Login: undefined;
};

export type StudentTabParamList = {
  StudentHomeTab: undefined;
  TimetableTab: undefined;
  AttendanceTab: undefined;
  AssignmentsTab: undefined;
  MoreTab: undefined;
};

export type FacultyTabParamList = {
  FacultyHomeTab: undefined;
  ClassesTab: undefined;
  FacultyAttendanceTab: undefined;
  FacultyAssignmentsTab: undefined;
  MoreTab: undefined;
};

export type AppStackParamList = {
  MainTabs: undefined;
  Materials: undefined;
  Announcements:
    { readonly initialSection?: 'announcements' | 'notifications' | 'create' } | undefined;
  ProfileSettings: undefined;
  DesignSystem: undefined;
};
