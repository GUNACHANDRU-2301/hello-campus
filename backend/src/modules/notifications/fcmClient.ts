import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';
import type { Logger } from 'pino';

import type { AppEnv } from '../../config/env';

const PERMANENT_INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

const TRANSIENT_FCM_CODES = new Set([
  'messaging/unavailable',
  'messaging/internal-error',
  'messaging/server-unavailable',
  'messaging/quota-exceeded',
  'messaging/device-message-rate-exceeded',
  'messaging/too-many-requests',
]);

export interface FcmMulticastInput {
  readonly tokens: readonly string[];
  readonly title: string;
  readonly body: string;
  readonly data: Readonly<Record<string, string>>;
  readonly channelId: string;
}

export interface FcmMulticastResult {
  readonly successCount: number;
  readonly failureCount: number;
  readonly invalidTokens: readonly string[];
  readonly hasTransientFailure: boolean;
  readonly firstErrorMessage: string | null;
}

export interface FcmMessagingClient {
  isEnabled(): boolean;
  sendMulticast(input: FcmMulticastInput): Promise<FcmMulticastResult>;
}

const TOKEN_LIKE_PATTERN = /[A-Za-z0-9_-]{24,}:[A-Za-z0-9_-]{20,}|[A-Za-z0-9:_-]{80,}/g;

/** Strips any accidental token-like strings from FCM error text before persistence. */
export function sanitizeFcmErrorMessage(raw: string): string {
  return raw.replace(TOKEN_LIKE_PATTERN, '[REDACTED_TOKEN]').slice(0, 300);
}

function getOrCreateFirebaseApp(
  projectId: string,
  clientEmail: string,
  privateKey: string
): App {
  const appName = `hello-campus-fcm-${projectId}`;
  const existing = getApps().find((a) => a.name === appName);
  if (existing) return existing;
  return initializeApp(
    {
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId,
    },
    appName
  );
}

/** Creates an env-driven Firebase Admin FCM client; stays safely disabled if unconfigured. */
export function createFcmMessagingClient(
  env: Pick<AppEnv, 'fcm'>,
  logger?: Logger
): FcmMessagingClient {
  const fcm = env.fcm;
  if (!fcm?.enabled || !fcm.projectId || !fcm.clientEmail || !fcm.privateKey) {
    if (fcm?.enabled) {
      logger?.warn('FCM_ENABLED=true but Firebase Admin credentials are missing; FCM disabled');
    }
    return {
      isEnabled: () => false,
      sendMulticast: () =>
        Promise.resolve({
          successCount: 0,
          failureCount: 0,
          invalidTokens: [],
          hasTransientFailure: false,
          firstErrorMessage: 'FCM is disabled',
        }),
    };
  }

  let messaging: Messaging | null = null;
  try {
    const app = getOrCreateFirebaseApp(fcm.projectId, fcm.clientEmail, fcm.privateKey);
    messaging = getMessaging(app);
    logger?.info({ projectId: fcm.projectId }, 'Firebase Admin FCM initialized');
  } catch (err) {
    logger?.error(
      { errorMessage: err instanceof Error ? err.message : 'Firebase Admin init failed' },
      'Firebase Admin initialization failed; FCM disabled'
    );
    return {
      isEnabled: () => false,
      sendMulticast: () =>
        Promise.resolve({
          successCount: 0,
          failureCount: 0,
          invalidTokens: [],
          hasTransientFailure: false,
          firstErrorMessage: 'Firebase Admin initialization failed',
        }),
    };
  }

  return {
    isEnabled: () => true,
    async sendMulticast(input) {
      if (!messaging || input.tokens.length === 0) {
        return {
          successCount: 0,
          failureCount: 0,
          invalidTokens: [],
          hasTransientFailure: false,
          firstErrorMessage: null,
        };
      }

      let successCount = 0;
      let failureCount = 0;
      const invalidTokens: string[] = [];
      let hasTransientFailure = false;
      let firstErrorMessage: string | null = null;

      for (let i = 0; i < input.tokens.length; i += 500) {
        const chunk = input.tokens.slice(i, i + 500);
        try {
          const response = await messaging.sendEachForMulticast({
            tokens: chunk,
            notification: { title: input.title, body: input.body },
            data: { ...input.data },
            android: {
              priority: 'high',
              notification: { channelId: input.channelId },
            },
          });
          successCount += response.successCount;
          failureCount += response.failureCount;

          response.responses.forEach((item, idx) => {
            if (item.success || !item.error) return;
            const code = item.error.code;
            if (!firstErrorMessage) {
              firstErrorMessage = sanitizeFcmErrorMessage(`${code}: ${item.error.message}`);
            }
            if (PERMANENT_INVALID_TOKEN_CODES.has(code)) {
              const badToken = chunk[idx];
              if (badToken) invalidTokens.push(badToken);
            } else if (TRANSIENT_FCM_CODES.has(code)) {
              hasTransientFailure = true;
            }
          });
        } catch (err) {
          failureCount += chunk.length;
          hasTransientFailure = true;
          if (!firstErrorMessage) {
            firstErrorMessage = sanitizeFcmErrorMessage(
              err instanceof Error ? err.message : 'FCM batch error'
            );
          }
        }
      }

      return {
        successCount,
        failureCount,
        invalidTokens,
        hasTransientFailure,
        firstErrorMessage,
      };
    },
  };
}
