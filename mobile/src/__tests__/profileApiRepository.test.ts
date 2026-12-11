import { apiRequest } from '../api/apiClient';
import { defaultProfileRepository } from '../repositories/campusRepositories';
import { realProfileRepository } from '../repositories/profileApiRepository';

jest.mock('../api/apiClient', () => ({
  apiRequest: jest.fn(),
}));

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;

describe('realProfileRepository & defaultProfileRepository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('wires defaultProfileRepository to realProfileRepository', () => {
    expect(defaultProfileRepository).toBe(realProfileRepository);
  });

  it('fetches profile details from /api/v1/auth/me', async () => {
    mockApiRequest.mockResolvedValueOnce({
      user: {
        id: 'u-1',
        email: 'ananya@campus.edu',
        fullName: 'Ananya Rao',
        department: 'MCA',
        classOrSection: 'II MCA A',
        rollOrStaffId: '25MCA01',
        roles: ['STUDENT'],
      },
    });

    const profile = await realProfileRepository.getProfile();
    expect(mockApiRequest).toHaveBeenCalledWith('/api/v1/auth/me');
    expect(profile).toEqual({
      id: 'u-1',
      email: 'ananya@campus.edu',
      fullName: 'Ananya Rao',
      role: 'student',
      department: 'MCA',
      classOrSection: 'II MCA A',
      rollOrStaffId: '25MCA01',
    });
  });

  it('reads and updates notification preferences via /api/v1/notifications/preferences', async () => {
    mockApiRequest.mockResolvedValueOnce({
      announcements: true,
      assignments: false,
      timetableAndAttendance: true,
    });
    const current = await realProfileRepository.getNotificationPreferences();
    expect(mockApiRequest).toHaveBeenCalledWith('/api/v1/notifications/preferences');
    expect(current).toEqual({
      announcements: true,
      assignments: false,
      timetableAndAttendance: true,
    });

    const updated = {
      announcements: false,
      assignments: true,
      timetableAndAttendance: true,
    };
    mockApiRequest.mockResolvedValueOnce(updated);
    const saved = await realProfileRepository.updateNotificationPreferences(updated);
    expect(mockApiRequest).toHaveBeenCalledWith('/api/v1/notifications/preferences', {
      method: 'PUT',
      body: updated,
    });
    expect(saved).toEqual(updated);
  });
});
