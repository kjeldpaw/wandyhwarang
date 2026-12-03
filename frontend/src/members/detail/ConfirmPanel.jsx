import { useTranslation } from 'react-i18next';
import ApiErrorMessage from '../../api/ApiErrorMessage';

/**
 * Asks before a delete or another drastic write: the question, the write's error if it failed, and a confirm and a
 * Cancel button, both disabled while `busy`. Pass `error` only if nothing else shows it;
 * `errorMessages` overrides its text per kind, as `messages` does on <ApiErrorMessage>.
 */
export default function ConfirmPanel({ message, confirmLabel, busy, error, errorMessages, onConfirm, onCancel }) {
  const { t } = useTranslation();
  return (
    <div className="confirm-panel">
      <p>{message}</p>
      <ApiErrorMessage error={error} messages={errorMessages} />
      <button type="button" className="btn-danger" disabled={busy} onClick={onConfirm}>
        {confirmLabel}
      </button>{' '}
      <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>
        {t('app.cancel')}
      </button>
    </div>
  );
}
