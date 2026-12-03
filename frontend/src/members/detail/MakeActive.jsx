import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ApiErrorMessage from '../../api/ApiErrorMessage';
import { useApi } from '../../api/ApiProvider';
import { useWrite } from '../../api/useWrite';
import { useSession } from '../../auth/useSession';
import { emailProblem, fullName, isFormer, loginOutcomeText } from '../member';
import Section from './Section';

/**
 * Instructors and Admins: makes a Former Member Active again, optionally with a login (the
 * stored email filled in), and the updated Member goes to `onChange`, so the page shows the
 * Active sections. Afterwards it says so, and where the Setup Email went or that it couldn't be
 * sent, while the Member stays Active and until the person leaves the page. Renders nothing
 * else for an Active Member.
 */
export default function MakeActive({ member, onChange }) {
  const { t } = useTranslation();
  const { isInstructor } = useSession();
  // What was done, { email?, setupEmailSent? }, once the Member is Active.
  const [done, setDone] = useState();

  if (!isFormer(member))
    return done ? (
      <p role="status" className="notice">
        {doneMessage(t, fullName(member), done)}
      </p>
    ) : null;
  if (!isInstructor) return null;
  // Mounted only while the Member is Former, so a Member marked as Former again gets a fresh form.
  return (
    <MakeActiveForm
      member={member}
      onChange={(updated, what) => {
        setDone(what);
        onChange(updated);
      }}
    />
  );
}

function MakeActiveForm({ member, onChange }) {
  const { t } = useTranslation();
  const api = useApi();
  const id = useId();
  const [withLogin, setWithLogin] = useState(false);
  const [email, setEmail] = useState(member.email ?? '');
  const [problem, setProblem] = useState();
  const { busy, error, run } = useWrite();

  const submit = (event) => {
    event.preventDefault();
    const found = withLogin ? emailProblem(email) : undefined;
    setProblem(found);
    if (found) return;
    const login = withLogin ? email.trim() : undefined;
    run(async () => {
      const updated = await api.members.makeActive(member.id, login);
      onChange(updated, { email: login && (updated.email ?? login), setupEmailSent: updated.setupEmailSent });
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
        {/* One 409 text: member-service's "already Active" and "email in use" differ only in free text. */}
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

function doneMessage(t, name, done) {
  return loginOutcomeText(
    t,
    done,
    {
      noLogin: 'members.makeActive.done',
      notSent: 'members.makeActive.doneNotSent',
      sent: 'members.makeActive.doneWithLogin',
    },
    { name },
  );
}
