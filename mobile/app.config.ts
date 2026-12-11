import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Dynamic Expo config extending `app.json` so EAS Secret File `GOOGLE_SERVICES_JSON`
 * works cleanly in cloud builds while falling back to gitignored `./google-services.json` locally.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON?.trim() || './google-services.json';

  return {
    ...config,
    name: config.name ?? 'Hello Campus',
    slug: config.slug ?? 'hello-campus',
    android: {
      ...config.android,
      googleServicesFile,
    },
  };
};
