// Small helpers for showing Members (and Examiners, which share the name fields).

export const fullName = ({ firstName, lastName }) => `${firstName} ${lastName}`;

/**
 * An Examiner's name as the Graduation pages show it: a Member by name, a Former Member marked
 * "Fornavn Efternavn (Tidligere medlem)", an External Examiner with their affiliation,
 * "Fornavn Efternavn (Kukkiwon)", or "(Ekstern)" when it is unknown. `t` translates.
 */
export function examinerName(examiner, t) {
  if (examiner.external) return `${fullName(examiner)} (${examiner.affiliation ?? t('members.graduation.external')})`;
  if (examiner.former) return `${fullName(examiner)} (${t('members.status.former')})`;
  return fullName(examiner);
}

/** Sorts by last name, then first name, in Danish collation. */
export const byName = (a, b) =>
  a.lastName.localeCompare(b.lastName, 'da') || a.firstName.localeCompare(b.firstName, 'da');

/** Clubs sorted by name. */
export const sortClubs = (clubs) => [...clubs].sort((a, b) => a.name.localeCompare(b.name, 'da'));

/** A Member's current Belt: the Belt of their latest Graduation, or undefined. */
export const currentBelt = (member) => member.graduation?.belt;

/** A Member's Graduation history, latest first, walked from member.graduation. */
export function graduationHistory(member) {
  const history = [];
  for (let graduation = member.graduation; graduation; graduation = graduation.previousGraduation) {
    history.push(graduation);
  }
  return history;
}

/**
 * Whether a new login's Setup Email couldn't be sent, from the Member member-service answered a
 * create or give-login with. Only `setupEmailSent: false` says so; a missing one, from an older
 * member-service, counts as sent.
 */
export const setupEmailFailed = ({ setupEmailSent }) => setupEmailSent === false;

/**
 * What a write that may give a login says afterwards, from `{ email, setupEmailSent }`: the text
 * of `keys.noLogin` without an email, `keys.notSent` when the Setup Email couldn't be sent, else
 * `keys.sent`. Each gets `params` and the `email`.
 */
export function loginOutcomeText(t, { email, setupEmailSent }, keys, params = {}) {
  const key = !email ? keys.noLogin : setupEmailFailed({ setupEmailSent }) ? keys.notSent : keys.sent;
  return t(key, { ...params, email });
}

// Close to what member-service's @Email accepts: something@something, no spaces, a dot in the domain.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Problems with an email as a translation key, or undefined; blank is fine only if `optional`. */
export function emailProblem(email, { optional = false } = {}) {
  if (!email.trim()) return optional ? undefined : 'members.form.required';
  return EMAIL.test(email.trim()) ? undefined : 'members.form.invalidEmail';
}

/** A Member's status as member-service sends and takes it (member-service #72). */
export const STATUS = { active: 'ACTIVE', former: 'FORMER' };

/** Whether a Member is a Former Member: no login, no Role, never Eligible. */
export const isFormer = (member) => member?.status === STATUS.former;

/**
 * The text for a 409 on a Member's email: a Former Member's own, since their email is only a
 * contact address, else the text of `activeKey`, which differs between create and edit.
 */
export const emailConflictText = (t, former, activeKey) =>
  t(former ? 'members.form.formerDuplicateEmail' : activeKey);
