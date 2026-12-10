import { useTranslation } from 'react-i18next';

import { Dialog } from '@/components/ui/Dialog';
import { useDataQuality } from '@/hooks/queries';

import ui from '@/components/ui/ui.module.css';

interface Props {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

/** Lazy-loaded; data is fetched only when the dialog is first opened. */
export default function AboutDialog({ onOpenChange, open }: Props) {
  const { t } = useTranslation();
  const q = useDataQuality();
  return (
    <Dialog closeLabel={t('close')} open={open} title={t('about')} onOpenChange={onOpenChange}>
      <p>{t('quality.intro')}</p>
      {q.isLoading && <p className={ui.muted}>…</p>}
      {q.data && (
        <table className={ui.dataTable}>
          <tbody>
            {Object.entries(q.data).map(([k, v]) => (
              <tr key={k}>
                <th>{t(`quality.${k}`)}</th>
                <td>{String(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className={`${ui.small} ${ui.muted}`}>{t('sources')}</p>
    </Dialog>
  );
}
