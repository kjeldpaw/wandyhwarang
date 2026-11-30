import { useTranslation } from 'react-i18next';
import ApiErrorMessage from '../api/ApiErrorMessage';
import { ERROR_KINDS } from '../api/client';
import { useApiData } from '../api/useApiData';
import { useSession } from '../auth/useSession';
import { byName, fullName } from '../members/member';
import '../styles/MemberList.css';

/**
 * /external-examiners, "Eksaminatorer": an Admin manages the External Examiners, Examiners
 * who are not Members (member-service's /external-examiners).
 */
export default function ExternalExaminersPage() {
  const { isAdmin } = useSession();
  if (!isAdmin) return <ApiErrorMessage error={{ kind: ERROR_KINDS.forbidden }} />;
  return <ExternalExaminers />;
}

function ExternalExaminers() {
  const { t } = useTranslation();
  const { data, error, loading } = useApiData((api) => api.externalExaminers.list(), []);
  const shown = data && [...data].sort(byName);

  return (
    <section className="card external-examiners">
      <div className="card-header">
        <h2 id="external-examiners-title">{t('externalExaminers.title')}</h2>
      </div>
      {loading && (
        <p role="status" className="loading">
          {t('app.loading')}
        </p>
      )}
      <ApiErrorMessage error={error} />
      {shown && (
        <table aria-labelledby="external-examiners-title" className="data-table">
          <thead>
            <tr>
              <th scope="col">{t('externalExaminers.name')}</th>
              <th scope="col">{t('externalExaminers.affiliation')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((examiner) => (
              <tr key={examiner.id}>
                <td>{fullName(examiner)}</td>
                <td>{examiner.affiliation ?? t('externalExaminers.noAffiliation')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
