import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useApi } from '../api/ApiProvider';
import { readDraft } from '../api/drafts';
import ApiErrorMessage from '../api/ApiErrorMessage';
import { ERROR_KINDS } from '../api/client';
import { useApiData } from '../api/useApiData';
import { useWrite } from '../api/useWrite';
import { useSession } from '../auth/useSession';
import ClubsSection from '../members/detail/ClubsSection';
import GraduationsSection from '../members/detail/GraduationsSection';
import PersonalDetailsSection from '../members/detail/PersonalDetailsSection';
import ReferencesSection from '../members/detail/ReferencesSection';
import Section from '../members/detail/Section';
import EditPersonalDetails from '../members/EditPersonalDetails';
import MemberForm, { profileDetailsOf } from '../members/MemberForm';
import { fullName } from '../members/member';
import '../styles/MemberDetail.css';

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
      // A write's answer carries no lookedAfter: keep the list loaded with the Profile.
      onChange={(saved) => setProfile({ ...saved, lookedAfter: profile.lookedAfter })}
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

/**
 * A Profile, the person's own or one they look after: personal details they edit, but not the
 * email, and read-only Clubs, Graduations and References. `update(details)` saves the personal
 * details (without email) and resolves with the saved Profile, which goes to `onChange`.
 * `draftKey` is MemberForm's; `before` goes under the heading, `children` after the details.
 */
export function ProfileView({ profile, onChange, update, draftKey, emailHint, before, children }) {
  const { t } = useTranslation();
  // Edited details kept across a login (see MemberForm's draftKey) reopen the edit form.
  const [editing, setEditing] = useState(() => Boolean(readDraft(draftKey)));

  if (editing)
    return (
      <EditPersonalDetails
        member={profile}
        emailHint={emailHint}
        draftKey={draftKey}
        save={async (values) => {
          onChange(await update(profileDetailsOf(values)));
          setEditing(false);
        }}
        cancel={
          <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>
            {t('app.cancel')}
          </button>
        }
      />
    );

  const edit = (
    <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
      {t('members.form.edit')}
    </button>
  );
  return (
    <article className="card member-detail">
      <h2>{fullName(profile)}</h2>
      {before}
      <PersonalDetailsSection member={profile} editAction={edit} />
      {children}
      {/* Read-only for every role: Instructors and Admins change their own on /members/:id. */}
      <ClubsSection member={profile} readOnly />
      <GraduationsSection member={profile} readOnly />
      <ReferencesSection member={profile} readOnly />
    </article>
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
          emailReadOnly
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
