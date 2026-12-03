import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ApiErrorMessage from '../../api/ApiErrorMessage';
import { useWrite } from '../../api/useWrite';
import { fullName, setupEmailFailed } from '../member';
import EmailForm from './EmailForm';
import Section from './Section';

/**
 * For a Member without a login (no email): says so and offers to give them one, by email.
 * `give(email)` is the member-service call and resolves with the updated Member (or Profile),
 * which goes to `onChange`. member-service then sends their Setup Email, and this says where it
 * went, or that it couldn't be sent (`setupEmailSent: false`; a missing one counts as sent),
 * until the person leaves the page. `canResend` says whether the person can send it again
 * themselves (Instructors and Admins) or must ask an Instructor or Admin (Guardians).
 * Renders nothing for a Member with a login.
 */
export default function GiveLoginSection({ member, give, onChange, canResend = false }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // The new login, { email, setupEmailSent }, once given.
  const [login, setLogin] = useState();
  const { busy, error, run, reset } = useWrite();

  if (login) {
    const notSentKey = canResend ? 'members.login.givenNotSent' : 'members.login.givenNotSentAskInstructor';
    return (
      <p role="status" className="notice">
        {t(setupEmailFailed(login) ? notSentKey : 'members.login.given', {
          name: fullName(member),
          email: login.email,
        })}
      </p>
    );
  }
  if (member.email) return null;

  const submit = (email) =>
    run(async () => {
      const updated = await give(email);
      setLogin({ email: updated.email ?? email, setupEmailSent: updated.setupEmailSent });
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
