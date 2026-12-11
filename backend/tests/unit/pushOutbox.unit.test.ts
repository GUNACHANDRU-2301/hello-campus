import { PassThrough } from 'node:stream';

import { createLogger } from '../../src/lib/logger';
import { createFcmMessagingClient } from '../../src/modules/notifications/fcmClient';
import type { PushOutboxRepository } from '../../src/modules/notifications/pushOutbox.repository';
import {
  createPushOutboxService,
  resolveAndroidChannelId,
} from '../../src/modules/notifications/pushOutbox.service';

describe('FCM Client, Push Outbox Service & Logger Redaction', () => {
  it('keeps FCM disabled safely when FCM_ENABLED=false or credentials are missing', async () => {
    const disabled = createFcmMessagingClient({ fcm: { enabled: false } });
    expect(disabled.isEnabled()).toBe(false);
    expect(
      await disabled.sendMulticast({
        tokens: ['tok-1234567890'],
        title: 'Hi',
        body: 'Body',
        data: {},
        channelId: 'default',
      })
    ).toMatchObject({ successCount: 0, failureCount: 0 });

    const missingCreds = createFcmMessagingClient({ fcm: { enabled: true } });
    expect(missingCreds.isEnabled()).toBe(false);
  });

  it('redacts FCM device tokens and private keys in structured Pino logs', () => {
    const stream = new PassThrough();
    let output = '';
    stream.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
    });
    const logger = createLogger({ logLevel: 'info', nodeEnv: 'production' }, stream);
    logger.info(
      {
        fcmToken: 'secret-device-token-abc',
        previousToken: 'secret-old-token-xyz',
        firebasePrivateKey: 'secret-pem-material',
        userId: 'user-1',
      },
      'FCM test log'
    );
    expect(output).not.toContain('secret-device-token-abc');
    expect(output).not.toContain('secret-old-token-xyz');
    expect(output).not.toContain('secret-pem-material');
    expect(output).toContain('[REDACTED]');
    expect(output).toContain('user-1');
  });

  it('maps target kinds to Android channels and handles sent, invalid-token deactivation, retry, and no-token rows', async () => {
    expect(resolveAndroidChannelId('ANNOUNCEMENT')).toBe('announcements');
    expect(resolveAndroidChannelId('ASSIGNMENT')).toBe('assignments');
    expect(resolveAndroidChannelId('TIMETABLE')).toBe('academic_updates');

    const markOutboxResult = jest.fn().mockResolvedValue(undefined);
    const deactivateTokensByIds = jest.fn().mockResolvedValue(1);
    const repo: PushOutboxRepository = {
      claimPendingBatch: jest.fn().mockResolvedValue([
        {
          id: 'out-sent',
          userId: 'u-1',
          dedupeKey: 'd1',
          title: 'Notice',
          body: 'Campus notice',
          targetKind: 'ANNOUNCEMENT',
          targetId: 'a-1',
          attempts: 0,
        },
        {
          id: 'out-retry',
          userId: 'u-2',
          dedupeKey: 'd2',
          title: 'Lab 1',
          body: 'Due Friday',
          targetKind: 'ASSIGNMENT',
          targetId: 'asg-1',
          attempts: 1,
        },
        {
          id: 'out-notok',
          userId: 'u-3',
          dedupeKey: 'd3',
          title: 'Timetable',
          body: 'Updated',
          targetKind: 'TIMETABLE',
          targetId: 'tt-1',
          attempts: 0,
        },
      ]),
      listActiveTokensForUsers: jest.fn().mockResolvedValue([
        { id: 'tok-good', userId: 'u-1', token: 'token-good-111111' },
        { id: 'tok-dead', userId: 'u-1', token: 'token-dead-222222' },
        { id: 'tok-temp', userId: 'u-2', token: 'token-temp-333333' },
      ]),
      deactivateTokensByIds,
      markOutboxResult,
      markBatchSkippedNoCredentials: jest.fn().mockResolvedValue(0),
    };

    const sendMulticast = jest
      .fn()
      .mockResolvedValueOnce({
        successCount: 1,
        failureCount: 1,
        invalidTokens: ['token-dead-222222'],
        hasTransientFailure: false,
        firstErrorMessage: 'messaging/registration-token-not-registered',
      })
      .mockResolvedValueOnce({
        successCount: 0,
        failureCount: 1,
        invalidTokens: [],
        hasTransientFailure: true,
        firstErrorMessage: 'messaging/unavailable: temporary',
      });

    const service = createPushOutboxService(repo, {
      isEnabled: () => true,
      sendMulticast,
    });

    const summary = await service.flushPending();
    expect(summary).toEqual({
      processed: 3,
      sent: 1,
      failed: 1,
      retried: 1,
      skippedNoCredentials: 0,
      deactivatedTokens: 1,
    });
    expect(deactivateTokensByIds).toHaveBeenCalledWith(['tok-dead'], expect.any(Date));
    expect(markOutboxResult).toHaveBeenCalledWith(
      'out-sent',
      expect.objectContaining({ status: 'SENT', attempts: 1, lastError: null })
    );
    expect(markOutboxResult).toHaveBeenCalledWith(
      'out-retry',
      expect.objectContaining({ status: 'PENDING', attempts: 2, processedAt: null })
    );
    expect(markOutboxResult).toHaveBeenCalledWith(
      'out-notok',
      expect.objectContaining({
        status: 'FAILED',
        attempts: 1,
        lastError: 'No active FCM device tokens',
      })
    );
  });
});
