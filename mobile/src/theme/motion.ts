export const motion = {
  duration: {
    fast: 120,
    normal: 200,
    slow: 320,
  },
  easing: {
    /** Standard ease-out for entrances & state transitions. */
    standard: [0.2, 0, 0, 1] as const,
    /** Snappy press-in / micro-feedback curve. */
    press: [0.3, 0, 0.2, 1] as const,
    /** Deceleration curve for sheets and rings. */
    decelerate: [0, 0, 0.2, 1] as const,
  },
  pressScale: 0.98,
} as const;
