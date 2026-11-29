import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DraftRestored, useFormDraft } from '../api/formDraft';
import { sortClubs } from './member';
import '../styles/MemberForm.css';

// A Member's Role, lowest first: realm roles as member-service takes them.
export const ROLES = ['member', 'instructor', 'admin'];

/** Form values for a Member (or some of its fields): every field a string, Clubs as a list of ids. */
export const formValuesOf = (member) => ({
  firstName: member?.firstName ?? '',
  lastName: member?.lastName ?? '',
  street: member?.address?.street ?? '',
  zipCode: member?.address?.zipCode ?? '',
  city: member?.address?.city ?? '',
  phone: member?.phone ?? '',
  email: member?.email ?? '',
  dateOfBirth: member?.dateOfBirth ?? '',
  clubIds: [],
  role: member?.role ?? 'member',
});

/** The personal details of a Member as member-service takes them (without Clubs). */
export function personalDetailsOf(values) {
  const text = (name) => values[name].trim();
  return {
    firstName: text('firstName'),
    lastName: text('lastName'),
    address: { street: text('street'), city: text('city'), zipCode: text('zipCode') },
    phone: text('phone') || null,
    email: text('email') || null, // no email: a Member without a login
    dateOfBirth: values.dateOfBirth || null,
  };
}

/** A Profile's personal details as member-service takes them: without the email, which is the login. */
export function profileDetailsOf(values) {
  const { email: _, ...details } = personalDetailsOf(values);
  return details;
}

const REQUIRED = ['firstName', 'lastName', 'street', 'zipCode', 'city'];
// Close to what member-service's @Email accepts: something@something, no spaces, a dot in the domain.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Problems with an email as a translation key, or undefined; blank is fine only if `optional`. */
export function emailProblem(email, { optional = false } = {}) {
  if (!email.trim()) return optional ? undefined : 'members.form.required';
  return EMAIL.test(email.trim()) ? undefined : 'members.form.invalidEmail';
}

/**
 * Problems with the form values, as translation keys by field name (`clubIds` when Clubs are chosen).
 * A read-only email is not the person's to fix, and the caller doesn't submit it, so it isn't checked.
 */
function validate(values, { withClubs, emailReadOnly, emailOptional }) {
  const errors = {};
  for (const name of REQUIRED) if (!values[name].trim()) errors[name] = 'members.form.required';
  if (!emailReadOnly) {
    const problem = emailProblem(values.email, { optional: emailOptional });
    if (problem) errors.email = problem;
  }
  if (withClubs && values.clubIds.length === 0) errors.clubIds = 'members.form.noClub';
  return errors;
}

/**
 * The create/edit form for a Member's personal details. `clubs` (create only) are the Clubs
 * to choose from; without it the form has no Club choice. `emailReadOnly` on edit, since the
 * email is the Keycloak username; a read-only form for a Member without a login has no email
 * field. `emailOptional` on create: a Member without an email gets no login, and so no Role.
 * `emailHint` describes the email field, e.g. how to change it.
 * `role` (Admins only) adds a Role select: `{ disabled, hint }`, e.g. disabled with a hint when
 * an Admin edits their own record. With `emailOptional` it is disabled while the email is blank. `onSubmit(values)` is called with valid form values only.
 * `draftKey` (unique per form) keeps the values across a trip to the Keycloak login: if the
 * session is lost while `onSubmit` runs, the form comes back filled in, saying so, and waits
 * for the person to submit again.
 */
export default function MemberForm({
  initial,
  clubs,
  emailReadOnly = false,
  emailOptional = false,
  emailHint,
  role,
  draftKey,
  submitLabel,
  onSubmit,
  busy,
  children,
}) {
  const { t } = useTranslation();
  const draft = useFormDraft(draftKey);
  const [values, setValues] = useState(() => draft.values ?? formValuesOf(initial));
  const [errors, setErrors] = useState({});
  const idPrefix = useId();
  const errorId = (name) => `${idPrefix}-${name}-error`;
  const errorFor = (name) =>
    errors[name] && (
      <span id={errorId(name)} className="field-error">
        {t(errors[name])}
      </span>
    );

  const set = (name) => (event) => setValues((previous) => ({ ...previous, [name]: event.target.value }));
  const toggleClub = (id) => (event) =>
    setValues((previous) => ({
      ...previous,
      clubIds: event.target.checked ? [...previous.clubIds, id] : previous.clubIds.filter((c) => c !== id),
    }));

  /** One labelled input. `input` are extra attributes for it; `hint` describes it below. */
  const field = (name, label, { input = {}, hint } = {}) => {
    const hintId = `${idPrefix}-${name}-hint`;
    const describedBy = [errors[name] && errorId(name), hint && hintId].filter(Boolean).join(' ');
    return (
      <p className="form-group">
        <label>
          {label}{' '}
          <input
            name={name}
            value={values[name]}
            onChange={set(name)}
            aria-invalid={errors[name] ? true : undefined}
            aria-describedby={describedBy || undefined}
            {...input}
          />
        </label>{' '}
        {errorFor(name)}
        {hint && (
          <span id={hintId} className="field-hint">
            {hint}
          </span>
        )}
      </p>
    );
  };

  // Only a Member with a login has a Role.
  const roleState =
    emailOptional && !values.email.trim() ? { disabled: true, hint: t('members.form.roleNeedsLogin') } : role;

  const submit = (event) => {
    event.preventDefault();
    const problems = validate(values, { withClubs: Boolean(clubs), emailReadOnly, emailOptional });
    setErrors(problems);
    if (Object.keys(problems).length === 0) draft.keep(values, () => onSubmit(values));
  };

  return (
    <form className="member-form" onSubmit={submit} noValidate>
      {draft.restored && <DraftRestored action={submitLabel} />}
      {field('firstName', t('members.form.firstName'), { input: { autoComplete: 'given-name' } })}
      {field('lastName', t('members.form.lastName'), { input: { autoComplete: 'family-name' } })}
      {field('street', t('members.form.street'), { input: { autoComplete: 'street-address' } })}
      {field('zipCode', t('members.form.zipCode'), { input: { autoComplete: 'postal-code' } })}
      {field('city', t('members.form.city'), { input: { autoComplete: 'address-level2' } })}
      {field('phone', t('members.form.optional', { field: t('members.fields.phone') }), { input: { type: 'tel' } })}
      {!(emailReadOnly && !values.email) &&
        field('email', emailOptional ? t('members.form.optional', { field: t('members.fields.email') }) : t('members.fields.email'), {
          input: { type: 'email', readOnly: emailReadOnly },
          hint: emailHint,
        })}
      {field('dateOfBirth', t('members.form.optional', { field: t('members.fields.dateOfBirth') }), {
        input: { type: 'date' },
      })}
      {clubs && (
        <fieldset
          className="form-group checkbox-group"
          aria-describedby={errors.clubIds ? errorId('clubIds') : undefined}
        >
          <legend>{t('members.form.clubs')}</legend>
          {errorFor('clubIds')}
          {sortClubs(clubs).map((club) => (
            <label key={club.id} className="checkbox">
              <input type="checkbox" checked={values.clubIds.includes(club.id)} onChange={toggleClub(club.id)} />{' '}
              {club.name}
            </label>
          ))}
        </fieldset>
      )}
      {role && <RoleSelect {...roleState} value={values.role} onChange={set('role')} idPrefix={idPrefix} />}
      {children}
      <div className="form-actions">
        <button type="submit" disabled={busy}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

function RoleSelect({ value, onChange, disabled, hint, idPrefix }) {
  const { t } = useTranslation();
  return (
        <p className="form-group">
          <label>
            {t('members.fields.role')}{' '}
            <select
              name="role"
              value={value}
              onChange={onChange}
              disabled={disabled}
              aria-describedby={hint ? `${idPrefix}-role-hint` : undefined}
            >
              {ROLES.map((name) => (
                <option key={name} value={name}>
                  {t(`roles.${name}`)}
                </option>
              ))}
            </select>
          </label>{' '}
          {hint && (
            <span id={`${idPrefix}-role-hint`} className="field-hint">
              {hint}
            </span>
          )}
        </p>
  );
}
