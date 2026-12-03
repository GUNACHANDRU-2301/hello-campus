import { create } from 'zustand';

interface UiStoreState {
  readonly isOnboardingDismissed: boolean;
  readonly dismissOnboarding: () => void;
  /** True while an initial/cold-start Neon API request takes longer than the wake threshold. */
  readonly isServerWakingUp: boolean;
  readonly setServerWakingUp: (waking: boolean) => void;
  /**
   * DEV-ONLY fixture preview toggle. Strictly gated to `__DEV__` and
   * never enables sample data in release builds.
   */
  readonly devSampleDataEnabled: boolean;
  readonly setDevSampleDataEnabled: (enabled: boolean) => void;
}

export const useUiStore = create<UiStoreState>((set) => ({
  isOnboardingDismissed: false,
  dismissOnboarding: () => set({ isOnboardingDismissed: true }),
  isServerWakingUp: false,
  setServerWakingUp: (waking) => set({ isServerWakingUp: waking }),
  devSampleDataEnabled: false,
  setDevSampleDataEnabled: (enabled) => {
    if (!__DEV__) {
      set({ devSampleDataEnabled: false });
      return;
    }
    set({ devSampleDataEnabled: enabled });
  },
}));
