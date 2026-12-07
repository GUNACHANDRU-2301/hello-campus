import { normalizeApiBaseUrl } from '../config/apiConfig';

describe('Mobile EXPO_PUBLIC_API_BASE_URL production HTTPS enforcement', () => {
  it('allows LAN http and https in __DEV__ mode cleanly', () => {
    expect(normalizeApiBaseUrl('http://192.168.1.40:4000/', true)).toBe('http://192.168.1.40:4000');
    expect(normalizeApiBaseUrl('https://pilot-api.onrender.com/', true)).toBe(
      'https://pilot-api.onrender.com'
    );
    expect(normalizeApiBaseUrl('  ', true)).toBeNull();
  });

  it('requires credential-free https URLs in release builds (isDev=false)', () => {
    expect(normalizeApiBaseUrl('https://pilot-api.onrender.com/', false)).toBe(
      'https://pilot-api.onrender.com'
    );
    expect(normalizeApiBaseUrl('http://pilot-api.onrender.com', false)).toBeNull();
    expect(normalizeApiBaseUrl('http://10.0.2.2:4000', false)).toBeNull();
    expect(normalizeApiBaseUrl('https://user:pass@pilot-api.onrender.com', false)).toBeNull();
    expect(normalizeApiBaseUrl('not-a-valid-url', false)).toBeNull();
  });
});
