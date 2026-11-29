import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useApi } from '../api/ApiProvider';
import ApiErrorMessage from '../api/ApiErrorMessage';
import { ERROR_KINDS } from '../api/client';
import { useApiData } from '../api/useApiData';
import { useWrite } from '../api/useWrite';
import { useSession } from '../auth/useSession';
import Section from '../members/detail/Section';
import MemberForm, { profileDetailsOf } from '../members/MemberForm';
import { fullName } from '../members/member';
import '../styles/MemberDetail.css';
import ProfileView from './ProfileView';

/**
 * /profile: the logged-in person's own Member record, their Profile. They view it and edit
 * their personal details, but not their email. Clubs, Graduations and References are
 * read-only here for every role; Instructors and Admins change their own on /members/:id. Someone
 * who logs in without a Member record (member-service answers 404) creates their Profile here.
 * A Guardian also sees the Members they look after, each linking to that Member's Profile
 * (LookedAfterPage).
 */
export default function ProfilePage() {
  const { t } = useTranslation();
  const { data: profile, error, loading, setData: setProfile } = useApiData((api) => api.profile.get(), []);
  const api = useApi();

  if (loading)
    return (
      <p role="status" className="loading">
        {t('app.loading')}
      </p>
    );
  if (error?.kind === ERROR_KINDS.notFound) return <CreateProfile onCreated={setProfile} />;
  if (error) return <ApiErrorMessage error={error} />;

  return (
    <ProfileView
      profile={profile}
      // member-service answers a Profile update with lookedAfter, as it does GET.
      onChange={setProfile}
      update={(details) => api.profile.update(details)}
      draftKey="profile:edit"
      emailHint={t('profile.emailHint')}
    >
      <LookedAfterSection members={profile.lookedAfter ?? []} />
    </ProfileView>
  );
}

function LookedAfterSection({ members }) {
  const { t } = useTranslation();
  if (members.length === 0) return null;
  return (
    <Section title={t('profile.lookedAfter.title')}>
      <ul className="item-list">
        {members.map((member) => (
          <li key={member.id}>
            <Link to={`/profile/looked-after/${member.id}`}>{fullName(member)}</Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function CreateProfile({ onCreated }) {
  const { t } = useTranslation();
  const api = useApi();
  const session = useSession();
  // Any Club: the person isn't a Member of one yet.
  const { data: clubs, error: loadError, loading } = useApiData((api) => api.clubs.list(), []);
  const { busy, error, run } = useWrite();
  const fromLogin = { firstName: session.firstName, lastName: session.lastName, email: session.email };

  const create = (values) =>
    run(async () => onCreated(await api.profile.create({ ...profileDetailsOf(values), clubIds: values.clubIds })));

  return (
    <section className="card form-page">
      <h2>{t('profile.createTitle')}</h2>
      <p>{t('profile.createIntro')}</p>
      {loading && (
        <p role="status" className="loading">
          {t('app.loading')}
        </p>
      )}
      <ApiErrorMessage error={loadError} />
      {clubs && (
        <MemberForm
          initial={fromLogin}
          clubs={clubs}
          emailMode="readOnly"
          emailHint={t('profile.emailHint')}
          draftKey="profile:new"
          submitLabel={t('profile.create')}
          onSubmit={create}
          busy={busy}
        >
          <ApiErrorMessage error={error} messages={{ conflict: t('profile.conflict') }} />
        </MemberForm>
      )}
      {/* An Admin or Instructor may work without a Member record, e.g. the first Admin made in Keycloak. */}
      {session.isInstructor && (
        <p className="page-actions">
          <Link to="/" className="btn btn-secondary">
            {t('profile.skip')}
          </Link>
        </p>
      )}
    </section>
  );
}
