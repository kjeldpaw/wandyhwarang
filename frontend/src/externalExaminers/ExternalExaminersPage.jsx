import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ApiErrorMessage from '../api/ApiErrorMessage';
import { useApi } from '../api/ApiProvider';
import { ERROR_KINDS } from '../api/client';
import { DraftRestored, openDraft, useFormDraft } from '../api/formDraft';
import { useApiData } from '../api/useApiData';
import { useWrite } from '../api/useWrite';
import { useSession } from '../auth/useSession';
import ConfirmPanel from '../members/detail/ConfirmPanel';
import { byName, fullName } from '../members/member';
import '../styles/ExternalExaminers.css';
import '../styles/MemberDetail.css';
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

// A form kept across a login (see ExternalExaminerForm) opens again.
const DRAFT_KEY = 'external-examiners';

function ExternalExaminers() {
  const { t } = useTranslation();
  const api = useApi();
  const { data, error, loading, setData } = useApiData((api) => api.externalExaminers.list(), []);
  // null | { kind: 'add' } | { kind: 'edit', id } | { kind: 'remove', id }
  const [panel, setPanel] = useState(() => openDraft(DRAFT_KEY) || null);
  const { busy, error: writeError, run: runWrite, reset } = useWrite();
  const shown = data && [...data].sort(byName);
  const chosen = data?.find((examiner) => examiner.id === panel?.id);

  const start = (next) => {
    reset();
    setPanel(next);
  };

  const run = (write) =>
    runWrite(async () => {
      setData(await write(data));
      setPanel(null);
    });

  const create = (body) => run(async (list) => [...list, await api.externalExaminers.create(body)]);
  const update = (id, body) =>
    run(async (list) => {
      const updated = await api.externalExaminers.update(id, body);
      return list.map((examiner) => (examiner.id === id ? updated : examiner));
    });
  const remove = (id) =>
    run(async (list) => {
      await api.externalExaminers.remove(id);
      return list.filter((examiner) => examiner.id !== id);
    });

  return (
    <section className="card external-examiners" aria-labelledby="external-examiners-title">
      <div className="card-header">
        <h2 id="external-examiners-title">{t('externalExaminers.title')}</h2>
        {data && panel?.kind !== 'add' && (
          <p>
            <button type="button" onClick={() => start({ kind: 'add' })}>
              {t('externalExaminers.add')}
            </button>
          </p>
        )}
      </div>
      {loading && (
        <p role="status" className="loading">
          {t('app.loading')}
        </p>
      )}
      <ApiErrorMessage error={error} />
      {data && panel?.kind === 'add' && (
        <ExternalExaminerForm panel={panel} busy={busy} onSave={create} onCancel={() => start(null)} />
      )}
      {panel?.kind === 'edit' && chosen && (
        <ExternalExaminerForm
          key={chosen.id}
          initial={chosen}
          panel={panel}
          busy={busy}
          onSave={(body) => update(chosen.id, body)}
          onCancel={() => start(null)}
        />
      )}
      {panel?.kind === 'remove' && chosen && (
        <ConfirmPanel
          message={t('externalExaminers.deleteConfirm', { name: fullName(chosen) })}
          confirmLabel={t('externalExaminers.confirmDelete')}
          busy={busy}
          onConfirm={() => remove(chosen.id)}
          onCancel={() => start(null)}
        />
      )}
      <ApiErrorMessage error={writeError} messages={{ conflict: t('externalExaminers.inUse') }} />
      {shown && shown.length === 0 && <p className="empty">{t('externalExaminers.none')}</p>}
      {shown && shown.length > 0 && (
        <table aria-labelledby="external-examiners-title" className="data-table">
          <thead>
            <tr>
              <th scope="col">{t('externalExaminers.name')}</th>
              <th scope="col">{t('externalExaminers.affiliation')}</th>
              <th scope="col">{t('externalExaminers.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((examiner) => {
              const name = fullName(examiner);
              return (
                <tr key={examiner.id}>
                  <td>{name}</td>
                  <td>{examiner.affiliation ?? t('externalExaminers.noAffiliation')}</td>
                  <td className="actions">
                    <button
                      type="button"
                      className="btn-secondary btn-small"
                      aria-label={t('externalExaminers.editOne', { name })}
                      onClick={() => start({ kind: 'edit', id: examiner.id })}
                    >
                      {t('externalExaminers.edit')}
                    </button>{' '}
                    <button
                      type="button"
                      className="btn-danger btn-small"
                      aria-label={t('externalExaminers.deleteOne', { name })}
                      onClick={() => start({ kind: 'remove', id: examiner.id })}
                    >
                      {t('externalExaminers.delete')}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

/**
 * Create form or, given `initial`, edit form for an External Examiner. Both names are required;
 * a blank affiliation is left out, which member-service stores as none. The values are kept
 * across a trip to the Keycloak login, with `panel` to open the form again.
 */
function ExternalExaminerForm({ initial, panel, busy, onSave, onCancel }) {
  const { t } = useTranslation();
  const id = useId();
  const draft = useFormDraft(DRAFT_KEY, panel);
  const [values, setValues] = useState(
    () =>
      draft.values ?? {
        firstName: initial?.firstName ?? '',
        lastName: initial?.lastName ?? '',
        affiliation: initial?.affiliation ?? '',
      },
  );
  const [missing, setMissing] = useState({});

  const submit = (event) => {
    event.preventDefault();
    const firstName = values.firstName.trim();
    const lastName = values.lastName.trim();
    const affiliation = values.affiliation.trim();
    if (!firstName || !lastName) {
      setMissing({ firstName: !firstName, lastName: !lastName });
      return;
    }
    draft.keep(values, () => onSave({ firstName, lastName, ...(affiliation && { affiliation }) }));
  };

  const field = (name, label, required) => (
    <>
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <input
        id={`${id}-${name}`}
        value={values[name]}
        required={required}
        aria-invalid={missing[name] || undefined}
        aria-describedby={missing[name] ? `${id}-${name}-missing` : undefined}
        onChange={(event) => {
          setValues((previous) => ({ ...previous, [name]: event.target.value }));
          setMissing((previous) => ({ ...previous, [name]: false }));
        }}
      />
      {missing[name] && (
        <p id={`${id}-${name}-missing`} className="field-error">
          {t('members.form.required')}
        </p>
      )}
    </>
  );

  return (
    <form className="panel-form external-examiner-form" onSubmit={submit} noValidate>
      {draft.restored && <DraftRestored action={t('app.save')} />}
      {field('firstName', t('members.form.firstName'), true)}
      {field('lastName', t('members.form.lastName'), true)}
      {field('affiliation', t('members.form.optional', { field: t('externalExaminers.affiliation') }), false)}
      <div className="form-actions">
        <button type="submit" disabled={busy}>
          {t('app.save')}
        </button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>
          {t('app.cancel')}
        </button>
      </div>
    </form>
  );
}
