import type { ComponentProps } from 'react';

const base = {
  'aria-hidden': true,
  fill: 'none',
  height: 16,
  stroke: 'currentColor',
  viewBox: '0 0 16 16',
  width: 16,
} as const;

export const ChevronIcon = (p: ComponentProps<'svg'>) => (
  <svg {...base} {...p}>
    <path d="m4 6 4 4 4-4" />
  </svg>
);
export const CheckIcon = (p: ComponentProps<'svg'>) => (
  <svg {...base} {...p}>
    <path d="m2.5 8.5 4 4 7-9" />
  </svg>
);
export const ClearIcon = (p: ComponentProps<'svg'>) => (
  <svg {...base} {...p}>
    <path d="m4 4 8 8M12 4l-8 8" />
  </svg>
);
