import { CAMPUS_RULES, getDayOrderLabels } from '../config/campusRules';
import {
  computeBreakDurationLabel,
  formatTime12h,
  formatTimeRange12h,
} from '../features/shared/dateFormat';
import {
  ACCENT_COLOR_PRESETS,
  auditAllAccentPresetsContrast,
  auditThemeContrast,
  BRAND_COLORS,
  DEFAULT_ACCENT_COLOR_ID,
  LIME_SCALE,
  radii,
  spacing,
  typography,
} from '../theme';

describe('Hello Campus Theme Tokens & WCAG Contrast', () => {
  it('uses the official brand colors', () => {
    expect(BRAND_COLORS.lime).toBe('#B8F500');
    expect(BRAND_COLORS.black).toBe('#171717');
    expect(BRAND_COLORS.offWhite).toBe('#F8F8F5');
    expect(LIME_SCALE[400]).toBe(BRAND_COLORS.lime);
  });

  it('passes WCAG AA contrast (>= 4.5:1) for every light and dark theme pair', () => {
    const results = auditThemeContrast();
    expect(results.length).toBeGreaterThan(28);
    const pairNames = results.map((r) => `${r.theme}:${r.pair}`);
    expect(pairNames).toContain('light:offWhite / tabBarBg');
    expect(pairNames).toContain('light:tabBarInactive (65% offWhite) / tabBarBg');
    expect(pairNames).toContain('dark:tabBarInactive (65% offWhite) / tabBarBg');
    expect(pairNames).toContain('light:accent (lime) / tabBarBg');
    for (const entry of results) {
      expect({
        pair: `${entry.theme}:${entry.pair}`,
        passes: entry.passes,
        ratio: entry.ratio,
      }).toEqual(expect.objectContaining({ passes: true }));
    }
  });

  it('passes WCAG AA contrast (>= 4.5:1) across all 8 accent presets in both Light and Dark modes', () => {
    expect(DEFAULT_ACCENT_COLOR_ID).toBe('lime');
    expect(ACCENT_COLOR_PRESETS.map((p) => ({ name: p.name, hex: p.hex }))).toEqual([
      { name: 'Original Lime', hex: '#B8F500' },
      { name: 'Ocean Blue', hex: '#60A5FA' },
      { name: 'Royal Purple', hex: '#A78BFA' },
      { name: 'Rose Pink', hex: '#F472B6' },
      { name: 'Sunset Orange', hex: '#FB923C' },
      { name: 'Emerald Green', hex: '#34D399' },
      { name: 'Crimson Red', hex: '#F87171' },
      { name: 'Golden Yellow', hex: '#FACC15' },
    ]);

    const presetAudits = auditAllAccentPresetsContrast();
    expect(presetAudits).toHaveLength(8);
    for (const presetAudit of presetAudits) {
      for (const entry of presetAudit.entries) {
        expect({
          accentId: presetAudit.accentId,
          pair: `${entry.theme}:${entry.pair}`,
          passes: entry.passes,
          ratio: entry.ratio,
        }).toEqual(expect.objectContaining({ passes: true }));
      }
    }
  });

  it('enforces the 4pt spacing grid and generous pill/card radii', () => {
    const gridValues = [4, 8, 12, 16, 20, 24, 32, 40, 48] as const;
    for (const val of gridValues) {
      expect(spacing[val]).toBe(val);
      expect(val % 4).toBe(0);
    }
    expect(radii).toEqual({
      sm: 8,
      md: 12,
      lg: 16,
      xl: 24,
      pill: 999,
    });
  });

  it('defines the complete typography scale with Plus Jakarta Sans', () => {
    const keys = [
      'display',
      'h1',
      'h2',
      'h3',
      'title',
      'body',
      'bodySmall',
      'label',
      'caption',
    ] as const;
    for (const key of keys) {
      expect(typography[key].fontFamily).toContain('PlusJakartaSans');
      expect(typography[key].lineHeight).toBeGreaterThan(typography[key].fontSize);
    }
  });

  it('centralizes campus business rules cleanly with dynamic day-order cycle', () => {
    expect(CAMPUS_RULES.dayOrderCycleLength).toBe(6);
    expect(getDayOrderLabels()).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6']);
    expect(getDayOrderLabels(5)).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5']);
    expect(CAMPUS_RULES.lowAttendanceThresholdPercent).toBe(75);
    expect(CAMPUS_RULES.periodsPerDay).toBe(6);
    expect(CAMPUS_RULES.periodLengthMinutes).toBe(50);
    expect(CAMPUS_RULES.periodTimes).toHaveLength(CAMPUS_RULES.periodsPerDay);
    expect(CAMPUS_RULES.periodTimes[0]).toEqual({
      periodNumber: 1,
      startTime: '09:00',
      endTime: '09:50',
    });
    expect(CAMPUS_RULES.periodTimes[5]).toEqual({
      periodNumber: 6,
      startTime: '13:30',
      endTime: '14:20',
    });
    expect(CAMPUS_RULES.breakAfterPeriods).toEqual([
      {
        afterPeriod: 3,
        label: 'Lunch',
        durationLabel: '20 min',
        startTime: '11:30',
        endTime: '11:50',
      },
    ]);
    expect(CAMPUS_RULES.attendanceEditWindowHours).toBeGreaterThan(0);
    expect(CAMPUS_RULES.adminMobilePolicy).toBe('web_portal_only');
  });

  it('formats 24-hour times and break durations cleanly in 12-hour AM/PM for display', () => {
    expect(formatTime12h('00:00')).toBe('12:00 AM');
    expect(formatTime12h('12:00')).toBe('12:00 PM');
    expect(formatTime12h('12:30')).toBe('12:30 PM');
    expect(formatTime12h('13:05')).toBe('1:05 PM');
    expect(formatTime12h('23:59')).toBe('11:59 PM');
    expect(formatTimeRange12h('11:30', '12:10', '–')).toBe('11:30 AM–12:10 PM');
    expect(computeBreakDurationLabel('11:30', '12:10')).toBe('40 min');
  });
});
