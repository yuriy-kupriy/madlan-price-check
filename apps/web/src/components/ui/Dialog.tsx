import type { ReactNode } from 'react';

import { Dialog as BaseDialog } from '@base-ui/react/dialog';

import s from './ui.module.css';

interface Props {
  children: ReactNode;
  closeLabel: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  title: string;
}

/** Modal with focus trap, Escape/backdrop close and aria wiring from Base UI. */
export function Dialog({ children, closeLabel, onOpenChange, open, title }: Props) {
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={s.backdrop} />
        <BaseDialog.Popup className={s.dialog}>
          <BaseDialog.Title className={s.dialogTitle}>{title}</BaseDialog.Title>
          {children}
          <div className={s.dialogActions}>
            <BaseDialog.Close className={`${s.button} ${s.secondary}`}>{closeLabel}</BaseDialog.Close>
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
