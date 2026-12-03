import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import ApiErrorMessage from '../api/ApiErrorMessage';
import { ERROR_KINDS } from '../api/client';
import { useApi } from '../api/ApiProvider';
import { useApiData } from '../api/useApiData';
import { useSession } from '../auth/useSession';
import NotFound from '../NotFound';
import ClubsSection from './detail/ClubsSection';
import DeleteMember from './detail/DeleteMember';
import GiveLoginSection from './detail/GiveLoginSection';
import GuardiansSection from './detail/GuardiansSection';
import MakeActive from './detail/MakeActive';
import GraduationsSection from './detail/GraduationsSection';
import MarkFormer from './detail/MarkFormer';
import PersonalDetailsSection from './detail/PersonalDetailsSection';
import ReferencesSection from './detail/ReferencesSection';
import SetupEmailSection from './detail/SetupEmailSection';
import { fullName, isFormer, setupEmailFailed } from './member';
import '../styles/MemberDetail.css';

/**
 * A Member's detail page (/members/:id). It loads the Member and lays out one section per
 * part of the record. Each section gets the Member and `onChange(updatedMember)`: every
 * member-service write on a Member resolves with the whole updated Member, so a section
 * that writes passes that result to onChange and the page re-renders all sections. Most of
 * those results carry no Role, so the page keeps the one it loaded while the Member has a login.
 * Instructors and Admins give a Member without a login their own login here. Right after the Member is
 * created (router state `created: { id, email, setupEmailSent }` from /members/new) it says so,
 * and whether the Setup Email could be sent, until the person leaves the page. Instructors and
 * Admins send a Member's Setup Email again here. A Former Member's page is marked as Former and
 * has no login, Setup Email or Guardians: only personal details, Clubs, Graduations and References.
 * Admins and Instructors mark an Active Member as Former here (see MarkFormer for who may).
 * Instructors and Admins make a Former Member Active again here, and the Active sections return.
 */
export default function MemberPage() {
  const { t } = useTranslation();
  const api = useApi();
  const { isInstructor } = useSession();
  const { id } = useParams();
  const { data: member, error, loading, setData: setMember } = useApiData((api) => api.members.get(id), [id]);
  const location = useLocation();
  const navigate = useNavigate();
  const [created] = useState(() => location.state?.created);
  // Drop the router state, so going back to this page or reloading it doesn't say it again.
  useEffect(() => {
    if (location.state?.created) navigate(location.pathname, { replace: true, state: null });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading)
    return (
      <p role="status" className="loading">
        {t('app.loading')}
      </p>
    );
  if (error?.kind === ERROR_KINDS.notFound) return <NotFound message={t('members.detail.notFound')} />;
  if (error) return <ApiErrorMessage error={error} />;

  // Writes that leave the login alone answer without a Role, so the loaded one is kept. A Member
  // who just got a login comes with their Role; one without a login (no email, or Former) has none,
  // so Mark as Former and then Make Active without a login drop it.
  const former = isFormer(member);
  const keepsRole = (updated) => updated.email && !isFormer(updated);
  const onChange = (updated) =>
    setMember({ ...updated, role: updated.role ?? (keepsRole(updated) ? member.role : undefined) });
  return (
    <article className="card member-detail">
      <h2>
        {fullName(member)}
        {former && <span className="former-mark">{t('members.status.former')}</span>}
      </h2>
      {created?.id === member.id && (
        <p role="status" className="notice">
          {createdMessage(t, created)}
        </p>
      )}
      <DeleteMember member={member} />
      {!former && <MarkFormer member={member} onChange={onChange} />}
      <MakeActive member={member} onChange={onChange} />
      <PersonalDetailsSection member={member} onChange={onChange} />
      {/* Gated here, not in GiveLoginSection: a Guardian gives a login too, on LookedAfterPage. */}
      {isInstructor && !former && (
        <GiveLoginSection
          member={member}
          give={(email) => api.members.giveLogin(member.id, email)}
          onChange={onChange}
          canResend
        />
      )}
      {/* A Former Member's email is only a contact address: there is no login to set up. */}
      {isInstructor && !former && <SetupEmailSection member={member} />}
      <ClubsSection member={member} onChange={onChange} />
      {!former && <GuardiansSection member={member} onChange={onChange} />}
      <GraduationsSection member={member} onChange={onChange} />
      <ReferencesSection member={member} onChange={onChange} />
    </article>
  );
}

function createdMessage(t, created) {
  const { email } = created;
  if (created.former) return t('members.detail.createdFormer');
  if (!email) return t('members.detail.createdNoLogin');
  if (setupEmailFailed(created)) return t('members.detail.createdNotSent', { email });
  return t('members.detail.created', { email });
}
