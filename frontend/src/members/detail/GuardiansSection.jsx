import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../api/ApiProvider';
import ApiErrorMessage from '../../api/ApiErrorMessage';
import { useWrite } from '../../api/useWrite';
import { useSession } from '../../auth/useSession';
import { byName, fullName } from '../member';
import EmailForm from './EmailForm';
import Section from './Section';

/**
 * Instructors and Admins only: the Member's Guardians (name, email, phone), who look after the
 * Member's Profile. They add a Guardian by the email of any Member, from any Club, and remove one.
 */
export default function GuardiansSection({ member, onChange }) {
  const { isInstructor } = useSession();
  if (!isInstructor) return null;
  return <ManageGuardians member={member} onChange={onChange} />;
}

function ManageGuardians({ member, onChange }) {
  const { t } = useTranslation();
  const api = useApi();
  const { busy, error, run } = useWrite();
  // member-service answers 400 both to the Member's own email and to an email its check finds
  // invalid, with no way to tell them apart, so the email tried tells which it was.
  const [tried, setTried] = useState('');
  const own = Boolean(member.email) && tried.toLowerCase() === member.email.toLowerCase();
  const guardians = [...(member.guardians ?? [])].sort(byName);

  const write = (call) => run(async () => onChange(await call()));

  return (
    <Section title={t('members.guardians.title')}>
      {guardians.length === 0 ? (
        <p>{t('members.guardians.none')}</p>
      ) : (
        <ul className="item-list">
          {guardians.map((guardian) => (
            <li key={guardian.id}>
              <span className="guardian">
                <span>{fullName(guardian)}</span>
                <span>{guardian.email}</span>
                {guardian.phone && <span>{guardian.phone}</span>}
              </span>{' '}
              <button
                type="button"
                className="btn-danger btn-small"
                disabled={busy}
                aria-label={t('members.guardians.removeOne', { name: fullName(guardian) })}
                onClick={() => write(() => api.members.removeGuardian(member.id, guardian.id))}
              >
                {t('members.guardians.remove')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <EmailForm
        label={t('members.guardians.email')}
        submitLabel={t('members.guardians.add')}
        busy={busy}
        onSubmit={(email) => {
          setTried(email);
          return write(() => api.members.addGuardian(member.id, email));
        }}
      >
        <ApiErrorMessage
          error={error}
          messages={{
            notFound: t('members.guardians.notFound'),
            validation: t(own ? 'members.guardians.self' : 'members.form.invalidEmail'),
          }}
        />
      </EmailForm>
    </Section>
  );
}
