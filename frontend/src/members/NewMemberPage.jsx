import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useApi } from '../api/ApiProvider';
import ApiErrorMessage from '../api/ApiErrorMessage';
import { ERROR_KINDS } from '../api/client';
import { useWrite } from '../api/useWrite';
import { useOwnClubs } from '../auth/useOwnClubs';
import { useSession } from '../auth/useSession';
import MemberForm, { personalDetailsOf } from './MemberForm';
import { emailConflictText, STATUS } from './member';

/**
 * /members/new: an Instructor or Admin registers a Member. With an email member-service gives
 * them a login and sends their Setup Email; without one the Member has no login. A Former Member
 * never gets a login: their email, if any, is only a contact address.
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
  // Whether the last create sent a Former Member, which decides what a 409 means.
  const [sentAsFormer, setSentAsFormer] = useState(false);

  const create = (values) => {
    const asFormer = values.status === STATUS.former;
    setSentAsFormer(asFormer);
    return run(async () => {
      // MemberForm gives a Role only through an Admin's Role select, and only to an Active Member
      // with an email; member-service makes every other new Member with a login a plain Member.
      const role = values.role ? { role: values.role } : {};
      const status = asFormer ? { status: STATUS.former } : {};
      const member = await api.members.create({
        ...personalDetailsOf(values),
        clubIds: values.clubIds,
        ...role,
        ...status,
      });
      // The Member's page says the Member was created, and where the Setup Email went, or that it
      // couldn't be sent (setupEmailSent: false; a missing one, from an older member-service, counts as sent).
      const { id, email, setupEmailSent } = member;
      navigate(`/members/${id}`, { state: { created: { id, email, setupEmailSent, former: asFormer } } });
    });
  };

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
          emailMode="optional"
          emailHint={t('members.form.noEmailHint')}
          role={isAdmin ? {} : undefined}
          statusChoice
          draftKey="member:new"
          submitLabel={t('members.form.create')}
          onSubmit={create}
          busy={busy}
        >
          <ApiErrorMessage
            error={error}
            messages={{ conflict: emailConflictText(t, sentAsFormer, 'members.form.duplicateEmail') }}
          />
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
