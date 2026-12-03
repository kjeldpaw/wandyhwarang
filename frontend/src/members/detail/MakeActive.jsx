import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ApiErrorMessage from '../../api/ApiErrorMessage';
import { useApi } from '../../api/ApiProvider';
import { useWrite } from '../../api/useWrite';
import { useSession } from '../../auth/useSession';
import { emailProblem, fullName, isFormer, setupEmailFailed } from '../member';
import Section from './Section';

/**
 * Instructors and Admins: makes a Former Member Active again, optionally with a login (the
 * stored email filled in), and the updated Member goes to `onChange`, so the page shows the
 * Active sections. Afterwards it says so, and where the Setup Email went or that it couldn't be
 * sent, until the person leaves the page. Renders nothing for an Active Member it hasn't made Active.
 */
export default function MakeActive({ member, onChange }) {
  const { t } = useTranslation();
  const api = useApi();
  const { isInstructor } = useSession();
  const id = useId();
  const [withLogin, setWithLogin] = useState(false);
  const [email, setEmail] = useState(member.email ?? '');
  const [problem, setProblem] = useState();
  // What was done, { email?, setupEmailSent? }, once the Member is Active.
  const [done, setDone] = useState();
  const { busy, error, run } = useWrite();

  if (done)
    return (
      <p role="status" className="notice">
        {doneMessage(t, fullName(member), done)}
      </p>
    );
  if (!isInstructor || !isFormer(member)) return null;

  const submit = (event) => {
    event.preventDefault();
    const found = withLogin ? emailProblem(email) : undefined;
    setProblem(found);
    if (found) return;
    const login = withLogin ? email.trim() : undefined;
    run(async () => {
      const updated = await api.members.makeActive(member.id, login);
      setDone({ email: login && (updated.email ?? login), setupEmailSent: updated.setupEmailSent });
      onChange(updated);
    });
  };

  return (
    <Section title={t('members.makeActive.title')}>
      <form className="make-active" onSubmit={submit} noValidate>
        <label className="checkbox">
          <input type="checkbox" checked={withLogin} onChange={(event) => setWithLogin(event.target.checked)} />{' '}
          {t('members.makeActive.withLogin')}
        </label>
        {/* member-service keeps no email for an Active Member without a login. */}
        {!withLogin && member.email && <p>{t('members.makeActive.emailCleared', { email: member.email })}</p>}
        {withLogin && (
          <label>
            {t('members.fields.email')}{' '}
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
          </label>
        )}
        {problem && (
          <span id={`${id}-error`} className="field-error">
            {t(problem)}
          </span>
        )}
        <ApiErrorMessage
          error={error}
          messages={{ conflict: t('members.makeActive.conflict'), validation: t('members.form.invalidEmail') }}
        />
        <div>
          <button type="submit" className="btn-secondary" disabled={busy}>
            {t('members.makeActive.button')}
          </button>
        </div>
      </form>
    </Section>
  );
}

function doneMessage(t, name, { email, setupEmailSent }) {
  if (!email) return t('members.makeActive.done', { name });
  if (setupEmailFailed({ setupEmailSent })) return t('members.makeActive.doneNotSent', { name, email });
  return t('members.makeActive.doneWithLogin', { name, email });
}
