import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useApi } from '../api/ApiProvider';
import ApiErrorMessage from '../api/ApiErrorMessage';
import { ERROR_KINDS } from '../api/client';
import { useWrite } from '../api/useWrite';
import { useOwnClubs } from '../auth/useOwnClubs';
import { useSession } from '../auth/useSession';
import MemberForm, { personalDetailsOf } from './MemberForm';

/**
 * /members/new: an Instructor or Admin registers a Member. With an email member-service gives
 * them a login and sends a set-password email; without one the Member has no login.
 */
export default function NewMemberPage() {
  const { isInstructor } = useSession();
  if (!isInstructor) return <ApiErrorMessage error={{ kind: ERROR_KINDS.forbidden }} />;
  return <NewMember />;
}

function NewMember() {
  const { t } = useTranslation();
  const api = useApi();
  const navigate = useNavigate();
  const { isAdmin } = useSession();
  // A new Member can join only the Clubs the Instructor works with (any Club for an Admin).
  const { data: clubs, error: loadError, loading } = useOwnClubs();
  const { busy, error, run } = useWrite();

  const create = (values) =>
    run(async () => {
      const details = personalDetailsOf(values);
      // Only Admins give a Role, and only to a Member with a login (an email); member-service
      // makes everyone else's new Members with a login plain Members.
      const role = isAdmin && details.email ? { role: values.role } : {};
      const member = await api.members.create({ ...details, clubIds: values.clubIds, ...role });
      // The Member's page says the Member was created, and where the setup email went.
      navigate(`/members/${member.id}`, { state: { created: { id: member.id, email: member.email } } });
    });

  return (
    <section className="card form-page">
      <h2>{t('members.form.newTitle')}</h2>
      {loading && (
        <p role="status" className="loading">
          {t('app.loading')}
        </p>
      )}
      <ApiErrorMessage error={loadError} />
      {clubs && (
        <MemberForm
          clubs={clubs}
          emailOptional
          emailHint={t('members.form.noEmailHint')}
          role={isAdmin ? {} : undefined}
          draftKey="member:new"
          submitLabel={t('members.form.create')}
          onSubmit={create}
          busy={busy}
        >
          <ApiErrorMessage error={error} messages={{ conflict: t('members.form.duplicateEmail') }} />
        </MemberForm>
      )}
      <p className="page-actions">
        <Link to="/" className="btn btn-secondary">
          {t('app.cancel')}
        </Link>
      </p>
    </section>
  );
}
