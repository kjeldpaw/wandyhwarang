import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../api/ApiProvider';
import ApiErrorMessage from '../api/ApiErrorMessage';
import { ERROR_KINDS } from '../api/client';
import { useApiData } from '../api/useApiData';
import GiveLoginSection from '../members/detail/GiveLoginSection';
import NotFound from '../NotFound';
import { ProfileView } from './ProfilePage';

/**
 * /profile/looked-after/:id: the Profile of a Member the logged-in person is Guardian of, which
 * they view and edit as if it were their own. If the Member has no login they give them one.
 * member-service answers 404 to anyone else, Admins and Instructors included.
 */
export default function LookedAfterPage() {
  const { t } = useTranslation();
  const api = useApi();
  const { id } = useParams();
  const {
    data: profile,
    error,
    loading,
    setData: setProfile,
  } = useApiData((api) => api.profile.lookedAfter.get(id), [id]);

  if (loading)
    return (
      <p role="status" className="loading">
        {t('app.loading')}
      </p>
    );
  if (error?.kind === ERROR_KINDS.notFound) return <NotFound message={t('members.detail.notFound')} />;
  if (error) return <ApiErrorMessage error={error} />;

  return (
    <ProfileView
      key={id}
      profile={profile}
      onChange={setProfile}
      update={(details) => api.profile.lookedAfter.update(id, details)}
      draftKey={`profile:looked-after:${id}:edit`}
      emailHint={t('profile.lookedAfter.emailHint')}
      before={
        <p className="page-actions">
          <Link to="/profile" className="btn btn-secondary">
            {t('profile.lookedAfter.back')}
          </Link>
        </p>
      }
    >
      <GiveLoginSection
        member={profile}
        give={(email) => api.profile.lookedAfter.giveLogin(id, email)}
        onChange={setProfile}
      />
    </ProfileView>
  );
}
