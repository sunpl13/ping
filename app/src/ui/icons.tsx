// 선 아이콘(design.md §2: 이모지 아이콘 대신 선 아이콘으로 통일)
import Svg, { Circle, Path } from 'react-native-svg';

import { colors } from '@/theme';

type Props = { size?: number; color?: string; strokeWidth?: number };

function base({ size = 24, color = colors.text, strokeWidth = 1.8 }: Props) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none' as const,
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
}

export const MapIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4Z" />
    <Path d="M9 4v13.5M15 6.5V20" />
  </Svg>
);
export const ListIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Path d="M9 6h11M9 12h11M9 18h11" />
    <Path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2" />
  </Svg>
);
export const BellIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z" />
    <Path d="M10 20.5a2 2 0 0 0 4 0" />
  </Svg>
);
export const GearIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Circle cx={12} cy={12} r={3} />
    <Path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </Svg>
);
export const PlusIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Path d="M12 5v14M5 12h14" />
  </Svg>
);
export const CloseIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Path d="m6 6 12 12M18 6 6 18" />
  </Svg>
);
export const SearchIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Circle cx={11} cy={11} r={6.5} />
    <Path d="m16 16 4 4" />
  </Svg>
);
export const LocateIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Circle cx={12} cy={12} r={6.5} />
    <Path d="M12 3v2.5M21 12h-2.5M12 21v-2.5M3 12h2.5" />
  </Svg>
);
export const CameraIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Path d="M4 8h3l2-2.5h6L17 8h3v11H4V8Z" />
    <Circle cx={12} cy={13} r={3.5} />
  </Svg>
);
export const ChevronRightIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Path d="m9 6 6 6-6 6" />
  </Svg>
);
export const ChevronLeftIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Path d="m15 6-6 6 6 6" />
  </Svg>
);
export const CopyIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Path d="M9 9h11v11H9z" />
    <Path d="M5 15H4V4h11v1" />
  </Svg>
);
export const CheckPath = 'M5 12.5 10 17 19 7.5';
