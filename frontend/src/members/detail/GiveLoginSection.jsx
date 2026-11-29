import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ApiErrorMessage from '../../api/ApiErrorMessage';
import { useWrite } from '../../api/useWrite';
import { fullName } from '../member';
import EmailForm from './EmailForm';
import Section from './Section';

/**
 * For a Member without a login (no email): says so and offers to give them one, by email.
 * `give(email)` is the member-service call and resolves with the updated Member (or Profile),
 * which goes to `onChange`. member-service then sends a set-password email, which this says
 * until the person leaves the page. Renders nothing for a Member with a login.
 */
export default function GiveLoginSection({ member, give, onChange }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [given, setGiven] = useState();
  const { busy, error, run, reset } = useWrite();

  if (given)
    return (
      <p role="status" className="notice">
        {t('members.login.given', { name: fullName(member), email: given })}
      </p>
    );
  if (member.email) return null;

  const submit = (email) =>
    run(async () => {
      const updated = await give(email);
      setGiven(updated.email ?? email);
      onChange(updated);
    });

  return (
    <Section title={t('members.login.title')}>
      <p>{t('members.login.none', { name: fullName(member) })}</p>
      {open ? (
        <EmailForm
          label={t('members.fields.email')}
          submitLabel={t('members.login.give')}
          busy={busy}
          onSubmit={submit}
          onCancel={() => {
            reset();
            setOpen(false);
          }}
        >
          <ApiErrorMessage
            error={error}
            messages={{ conflict: t('members.login.conflict'), validation: t('members.form.invalidEmail') }}
          />
        </EmailForm>
      ) : (
        <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>
          {t('members.login.give')}
        </button>
      )}
    </Section>
  );
}
