import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApi } from '../api/ApiProvider';
import ApiErrorMessage from '../api/ApiErrorMessage';
import { ERROR_KINDS } from '../api/client';
import { useApiData } from '../api/useApiData';
import { useSession } from '../auth/useSession';
import NotFound from '../NotFound';
import EditPersonalDetails from './EditPersonalDetails';
import { personalDetailsOf } from './MemberForm';
import { isFormer } from './member';

/**
 * /members/:id/edit: an Instructor or Admin edits a Member's personal details (not Clubs),
 * including the email of another Member with a login, which changes their login. An Admin also changes
 * the Member's Role, except their own. A Former Member's email is a contact address, which
 * Instructors and Admins change or clear with no verification.
 */
export default function EditMemberPage() {
  const { isInstructor } = useSession();
  if (!isInstructor) return <ApiErrorMessage error={{ kind: ERROR_KINDS.forbidden }} />;
  return <EditMember />;
}

function EditMember() {
  const { t } = useTranslation();
  const api = useApi();
  const navigate = useNavigate();
  const { id } = useParams();
  const { isAdmin, memberId } = useSession();
  const { data: member, error: loadError, loading } = useApiData((api) => api.members.get(id), [id]);

  if (loading)
    return (
      <p role="status" className="loading">
        {t('app.loading')}
      </p>
    );
  if (loadError?.kind === ERROR_KINDS.notFound) return <NotFound message={t('members.detail.notFound')} />;
  if (loadError) return <ApiErrorMessage error={loadError} />;

  // Only Admins change the Role (member-service also sends it to Instructors), and a Member
  // without a login has none. A Former Member has neither.
  const former = isFormer(member);
  const withRole = isAdmin && Boolean(member.role) && !former;
  const own = member.id === memberId;

  // The email is the login: member-service changes it in Keycloak too, and has the Member verify
  // it. A Member without a login has none to change (null); they are given a login instead. No
  // one changes their own: an Admin does that, as for the Profile. A Former Member's email is only
  // a contact address: it is changed or cleared directly, with no verification.
  const emailEditable = Boolean(member.email) && !own;
  const emailMode = former ? 'optional' : emailEditable ? 'required' : 'readOnly';
  const emailHint = former
    ? t('members.form.formerEmailHint')
    : own
      ? t('profile.emailHint')
      : emailEditable
        ? t('members.form.loginEmailHint')
        : undefined;
  // The Role is a call of its own, made only when it changed; a failure of either stops here.
  const save = async (values) => {
    await api.members.update(id, personalDetailsOf(values));
    if (withRole && !own && values.role !== member.role) await api.members.updateRole(id, values.role);
    navigate(`/members/${id}`);
  };

  return (
    <EditPersonalDetails
      member={member}
      emailMode={emailMode}
      emailHint={emailHint}
      errorMessages={{ conflict: t(former ? 'members.form.formerDuplicateEmail' : 'members.form.emailInUse') }}
      role={withRole ? { disabled: own, hint: own ? t('members.form.ownRole') : undefined } : undefined}
      draftKey={`member:${id}:edit`}
      save={save}
      cancel={
        <Link to={`/members/${id}`} className="btn btn-secondary">
          {t('app.cancel')}
        </Link>
      }
    />
  );
}
