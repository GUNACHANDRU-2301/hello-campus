export type AccentColorId =
  | 'lime'
  | 'ocean'
  | 'purple'
  | 'rose'
  | 'orange'
  | 'emerald'
  | 'crimson'
  | 'gold';

export const DEFAULT_ACCENT_COLOR_ID: AccentColorId = 'lime';

export interface AccentPresetDefinition {
  readonly id: AccentColorId;
  readonly name: string;
  readonly hex: string;
  readonly onAccent: '#171717';
  readonly light: {
    readonly pressed: string;
    readonly subtle: string;
    readonly text: string;
    readonly border: string;
  };
  readonly dark: {
    readonly pressed: string;
    readonly subtle: string;
    readonly text: string;
    readonly border: string;
  };
}

export const ACCENT_COLOR_PRESETS: readonly AccentPresetDefinition[] = [
  {
    id: 'lime',
    name: 'Original Lime',
    hex: '#B8F500',
    onAccent: '#171717',
    light: { pressed: '#9FD400', subtle: '#E7F9B8', text: '#496600', border: '#7CA600' },
    dark: { pressed: '#C5F63B', subtle: '#223100', text: '#B8F500', border: '#B8F500' },
  },
  {
    id: 'ocean',
    name: 'Ocean Blue',
    hex: '#60A5FA',
    onAccent: '#171717',
    light: { pressed: '#3B82F6', subtle: '#DBEAFE', text: '#1D4ED8', border: '#2563EB' },
    dark: { pressed: '#93C5FD', subtle: '#172554', text: '#60A5FA', border: '#60A5FA' },
  },
  {
    id: 'purple',
    name: 'Royal Purple',
    hex: '#A78BFA',
    onAccent: '#171717',
    light: { pressed: '#8B5CF6', subtle: '#EDE9FE', text: '#6D28D9', border: '#7C3AED' },
    dark: { pressed: '#C4B5FD', subtle: '#2E1065', text: '#A78BFA', border: '#A78BFA' },
  },
  {
    id: 'rose',
    name: 'Rose Pink',
    hex: '#F472B6',
    onAccent: '#171717',
    light: { pressed: '#EC4899', subtle: '#FCE7F3', text: '#BE185D', border: '#DB2777' },
    dark: { pressed: '#F9A8D4', subtle: '#500724', text: '#F472B6', border: '#F472B6' },
  },
  {
    id: 'orange',
    name: 'Sunset Orange',
    hex: '#FB923C',
    onAccent: '#171717',
    light: { pressed: '#F97316', subtle: '#FFEDD5', text: '#B43B09', border: '#C2410C' },
    dark: { pressed: '#FDBA74', subtle: '#431407', text: '#FB923C', border: '#FB923C' },
  },
  {
    id: 'emerald',
    name: 'Emerald Green',
    hex: '#34D399',
    onAccent: '#171717',
    light: { pressed: '#10B981', subtle: '#D1FAE5', text: '#047857', border: '#059669' },
    dark: { pressed: '#6EE7B7', subtle: '#022C22', text: '#34D399', border: '#34D399' },
  },
  {
    id: 'crimson',
    name: 'Crimson Red',
    hex: '#F87171',
    onAccent: '#171717',
    light: { pressed: '#EF4444', subtle: '#FEE2E2', text: '#B91C1C', border: '#DC2626' },
    dark: { pressed: '#FCA5A5', subtle: '#450A0A', text: '#F87171', border: '#F87171' },
  },
  {
    id: 'gold',
    name: 'Golden Yellow',
    hex: '#FACC15',
    onAccent: '#171717',
    light: { pressed: '#EAB308', subtle: '#FEF9C3', text: '#854D0E', border: '#A16207' },
    dark: { pressed: '#FDE047', subtle: '#422006', text: '#FACC15', border: '#FACC15' },
  },
];

const PRESET_BY_ID = new Map<AccentColorId, AccentPresetDefinition>(
  ACCENT_COLOR_PRESETS.map((preset) => [preset.id, preset])
);

/** Runtime guard validating persisted/user-supplied accent IDs. */
export function isAccentColorId(value: unknown): value is AccentColorId {
  return typeof value === 'string' && PRESET_BY_ID.has(value as AccentColorId);
}

/** Resolves an accent preset definition cleanly, falling back to Original Lime. */
export function getAccentPreset(id: AccentColorId): AccentPresetDefinition {
  return PRESET_BY_ID.get(id) ?? ACCENT_COLOR_PRESETS[0]!;
}
