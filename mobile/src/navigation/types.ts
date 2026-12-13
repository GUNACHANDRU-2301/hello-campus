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
  FacultyAttendanceTab: { readonly initialSessionId?: string } | undefined;
  FacultyAssignmentsTab: { readonly initialMode?: 'create' | 'submissions' } | undefined;
  MoreTab: undefined;
};

export type AppStackParamList = {
  MainTabs: undefined;
  Materials: { readonly initialMode?: 'browse' | 'upload' } | undefined;
  Announcements:
    { readonly initialSection?: 'announcements' | 'notifications' | 'create' } | undefined;
  ProfileSettings: undefined;
  DesignSystem: undefined;
};
