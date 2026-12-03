import React from 'react';

import { useUiStore } from '../../store/uiStore';
import { Banner } from '../surfaces/Banner';

export interface WakingUpBannerProps {
  readonly visible?: boolean;
  readonly testID?: string;
}

/** Informs users calmly when Neon PostgreSQL cold start delays an API response. */
export function WakingUpBanner({
  visible,
  testID = 'server-waking-up-banner',
}: WakingUpBannerProps) {
  const isServerWakingUp = useUiStore((s) => s.isServerWakingUp);
  if (!(visible ?? isServerWakingUp)) return null;

  return (
    <Banner
      testID={testID}
      tone="info"
      title="Server is waking up"
      message="Connecting to campus servers. First request may take a few seconds..."
    />
  );
}
