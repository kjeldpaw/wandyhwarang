import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readDraft } from '../api/drafts';
import ClubsSection from '../members/detail/ClubsSection';
import GraduationsSection from '../members/detail/GraduationsSection';
import PersonalDetailsSection from '../members/detail/PersonalDetailsSection';
import ReferencesSection from '../members/detail/ReferencesSection';
import EditPersonalDetails from '../members/EditPersonalDetails';
import { profileDetailsOf } from '../members/MemberForm';
import { fullName } from '../members/member';
import '../styles/MemberDetail.css';

/**
 * A Profile, the person's own or one they look after: personal details they edit, but not the
 * email, and read-only Clubs, Graduations and References. `update(details)` saves the personal
 * details (without email) and resolves with the saved Profile, which goes to `onChange`.
 * `draftKey` is MemberForm's; `backLink` (a link back to where the person came from) goes under
 * the heading, `children` after the details.
 */
export default function ProfileView({ profile, onChange, update, draftKey, emailHint, backLink, children }) {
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
      {backLink}
      <PersonalDetailsSection member={profile} editAction={edit} />
      {children}
      {/* Read-only for every role: Instructors and Admins change their own on /members/:id. */}
      <ClubsSection member={profile} readOnly />
      <GraduationsSection member={profile} readOnly />
      <ReferencesSection member={profile} readOnly />
    </article>
  );
}
