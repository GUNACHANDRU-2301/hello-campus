import { z } from 'zod';

export interface FcmEnvConfig {
  readonly enabled: boolean;
  readonly projectId?: string;
  readonly clientEmail?: string;
  readonly privateKey?: string;
}

const serviceAccountJsonSchema = z.object({
  project_id: z.string().trim().min(1),
  client_email: z.string().trim().min(1),
  private_key: z.string().min(1),
});

export function normalizePrivateKey(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  const unquoted =
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
      ? trimmed.slice(1, -1)
      : trimmed;
  return unquoted.replace(/\\n/g, '\n');
}

function decodeBase64ServiceAccount(raw: string): {
  readonly projectId: string;
  readonly clientEmail: string;
  readonly privateKey: string;
} {
  let parsedJson: unknown;
  try {
    const decoded = Buffer.from(raw.trim(), 'base64').toString('utf8');
    parsedJson = JSON.parse(decoded);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON_BASE64 must be valid base64-encoded JSON');
  }
  const result = serviceAccountJsonSchema.safeParse(parsedJson);
  if (!result.success) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_JSON_BASE64 must contain project_id, client_email, and private_key'
    );
  }
  return {
    projectId: result.data.project_id,
    clientEmail: result.data.client_email,
    privateKey: normalizePrivateKey(result.data.private_key) ?? result.data.private_key,
  };
}

/** Parses optional FCM environment variables safely; missing credentials leave FCM disabled. */
export function parseFcmEnv(source: Record<string, string | undefined>): FcmEnvConfig {
  const rawEnabled = source.FCM_ENABLED?.trim().toLowerCase();
  if (rawEnabled && rawEnabled !== 'true' && rawEnabled !== 'false') {
    throw new Error('Invalid environment configuration: FCM_ENABLED must be "true" or "false"');
  }
  const enabled = rawEnabled === 'true';
  if (!enabled) {
    return { enabled: false };
  }

  let projectId = source.FIREBASE_PROJECT_ID?.trim() || undefined;
  let clientEmail = source.FIREBASE_CLIENT_EMAIL?.trim() || undefined;
  let privateKey = normalizePrivateKey(source.FIREBASE_PRIVATE_KEY);

  const b64 = source.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64?.trim();
  if (b64) {
    const decoded = decodeBase64ServiceAccount(b64);
    projectId = projectId ?? decoded.projectId;
    clientEmail = clientEmail ?? decoded.clientEmail;
    privateKey = privateKey ?? decoded.privateKey;
  }

  if (!projectId || !clientEmail || !privateKey) {
    return { enabled: true };
  }

  return { enabled: true, projectId, clientEmail, privateKey };
}
