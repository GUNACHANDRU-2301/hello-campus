import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Clock3,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  File,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Home,
  Info,
  Link2,
  LogOut,
  Megaphone,
  Monitor,
  Moon,
  MoreHorizontal,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User,
  Users,
  WifiOff,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react-native';
import React from 'react';

import { useTheme } from '../../theme';
import type { TextTone } from './Text';

const ICON_REGISTRY = {
  'check-circle-2': CheckCircle2,
  'x-circle': XCircle,
  'clock-3': Clock3,
  briefcase: Briefcase,
  search: Search,
  x: X,
  eye: Eye,
  'eye-off': EyeOff,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  calendar: Calendar,
  upload: Upload,
  'file-text': FileText,
  presentation: Presentation,
  'file-spreadsheet': FileSpreadsheet,
  'link-2': Link2,
  file: File,
  download: Download,
  'external-link': ExternalLink,
  bell: Bell,
  'alert-circle': AlertCircle,
  'alert-triangle': AlertTriangle,
  info: Info,
  'wifi-off': WifiOff,
  'refresh-cw': RefreshCw,
  check: Check,
  plus: Plus,
  sparkles: Sparkles,
  'book-open': BookOpen,
  user: User,
  settings: Settings,
  'log-out': LogOut,
  sun: Sun,
  moon: Moon,
  monitor: Monitor,
  home: Home,
  clock: Clock,
  'clipboard-list': ClipboardList,
  'folder-open': FolderOpen,
  'more-horizontal': MoreHorizontal,
  users: Users,
  megaphone: Megaphone,
  'shield-alert': ShieldAlert,
  'trash-2': Trash2,
  'edit-3': Edit3,
} as const satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICON_REGISTRY;
export type IconSizeToken = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAP: Record<IconSizeToken, number> = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28,
};

export interface IconProps {
  readonly name: IconName;
  readonly size?: IconSizeToken | number;
  readonly tone?: TextTone;
  readonly color?: string;
  readonly strokeWidth?: number;
}

/**
 * Single unified Lucide icon wrapper with consistent 2px stroke and theme colors.
 */
export function Icon({ name, size = 'md', tone = 'primary', color, strokeWidth = 2 }: IconProps) {
  const { theme } = useTheme();
  const { colors } = theme;

  const toneMap: Record<TextTone, string> = {
    primary: colors.textPrimary,
    secondary: colors.textSecondary,
    disabled: colors.textDisabled,
    inverse: colors.textInverse,
    onAccent: colors.onAccent,
    accent: colors.accentText,
    success: colors.semantic.success.fg,
    warning: colors.semantic.warning.fg,
    danger: colors.semantic.danger.fg,
    info: colors.semantic.info.fg,
  };

  const Component = ICON_REGISTRY[name];
  const resolvedSize = typeof size === 'number' ? size : SIZE_MAP[size];

  return (
    <Component
      size={resolvedSize}
      color={color ?? toneMap[tone]}
      strokeWidth={strokeWidth}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
