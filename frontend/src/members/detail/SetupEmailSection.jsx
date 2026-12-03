import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../api/ApiProvider';
import ApiErrorMessage from '../../api/ApiErrorMessage';
import { useWrite } from '../../api/useWrite';
import Section from './Section';

/**
 * For a Member with a login: sends their Setup Email again (a link to set a password and confirm
 * their email), as often as needed, and says when it was sent. Renders nothing for a Member
 * without a login. Instructors and Admins only; the page gates it.
 */
export default function SetupEmailSection({ member }) {
  const { t } = useTranslation();
  const api = useApi();
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useWrite();

  if (!member.email) return null;

  const send = () =>
    run(async () => {
      setSent(false);
      await api.members.sendSetupEmail(member.id);
      setSent(true);
    });

  return (
    <Section title={t('members.setupEmail.title')}>
      <p>{t('members.setupEmail.about')}</p>
      <button type="button" className="btn-secondary" disabled={busy} onClick={send}>
        {t('members.setupEmail.send')}
      </button>
      {sent && (
        <p role="status" className="notice">
          {t('members.setupEmail.sent', { email: member.email })}
        </p>
      )}
      <ApiErrorMessage
        error={error}
        messages={{ conflict: t('members.setupEmail.noLogin'), server: t('members.setupEmail.failed') }}
      />
    </Section>
  );
}
