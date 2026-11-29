import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { emailProblem } from '../MemberForm';

/**
 * A one-field form for an email, checked like MemberForm's before `onSubmit(email)` gets it
 * trimmed. `label` names the field; `onCancel` adds a Cancel button. `children` (e.g. the
 * write's error) go above the buttons. `onSubmit` resolves true to clear the field.
 */
export default function EmailForm({ label, submitLabel, busy, onSubmit, onCancel, children }) {
  const { t } = useTranslation();
  const id = useId();
  const [email, setEmail] = useState('');
  const [problem, setProblem] = useState();

  const submit = async (event) => {
    event.preventDefault();
    const found = emailProblem(email);
    setProblem(found);
    if (!found && (await onSubmit(email.trim()))) setEmail('');
  };

  return (
    <form className="inline-form" onSubmit={submit} noValidate>
      <label>
        {label}{' '}
        <input
          type="email"
          value={email}
          autoComplete="off"
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-error` : undefined}
          onChange={(event) => {
            setEmail(event.target.value);
            setProblem(undefined);
          }}
        />
      </label>{' '}
      <button type="submit" className="btn-secondary" disabled={busy}>
        {submitLabel}
      </button>
      {onCancel && (
        <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>
          {t('app.cancel')}
        </button>
      )}
      {problem && (
        <span id={`${id}-error`} className="field-error">
          {t(problem)}
        </span>
      )}
      {children}
    </form>
  );
}
