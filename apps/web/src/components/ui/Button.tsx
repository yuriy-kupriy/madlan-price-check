import type { ComponentProps } from 'react';

import { Button as BaseButton } from '@base-ui/react/button';
import { compact } from 'lodash-es';

import s from './ui.module.css';

type Props = Omit<ComponentProps<typeof BaseButton>, 'className'> & { className?: string; variant?: Variant };
type Variant = 'link' | 'pill' | 'primary' | 'secondary';

export function Button({ className, variant = 'secondary', ...rest }: Props) {
  return <BaseButton {...rest} className={compact([s.button, s[variant], className]).join(' ')} />;
}
