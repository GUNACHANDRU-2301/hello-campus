import * as Haptics from 'expo-haptics';

/** Trigger subtle light haptic impact for primary actions (no-op on unsupported platforms). */
export function triggerLightHaptic(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {
    // Ignore on platforms/simulators without haptic engines.
  });
}

/** Trigger crisp selection tick for switches, chips, and segmented tabs. */
export function triggerSelectionHaptic(): void {
  Haptics.selectionAsync().catch(() => {
    // Ignore on platforms/simulators without haptic engines.
  });
}
