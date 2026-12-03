import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../api/ApiProvider';
import { useWrite } from '../../api/useWrite';
import { useSession } from '../../auth/useSession';
import { fullName } from '../member';
import ConfirmPanel from './ConfirmPanel';

/**
 * Marks an Active Member as Former after confirming; member-service ends their login and Guardian
 * links and answers with the Former Member, which goes to `onChange`.
 */
export default function MarkFormer({ member, onChange }) {
  const session = useSession();
  if (!mayMarkFormer(session, member)) return null;
  return <MarkFormerAction member={member} onChange={onChange} />;
}

// member-service's rule: Admins for anyone but themselves; Instructors for Plain Members and
// Members without a login (no Role) in their own Clubs. An Instructor only sees Members of their
// own Clubs, and member-service sends them the Role of each.
function mayMarkFormer(session, member) {
  if (member.id === session.memberId) return false;
  if (session.isAdmin) return true;
  return session.isInstructor && (!member.role || member.role === 'member');
}

function MarkFormerAction({ member, onChange }) {
  const { t } = useTranslation();
  const api = useApi();
  const [confirming, setConfirming] = useState(false);
  const { busy, error, run } = useWrite();

  const mark = () => run(async () => onChange(await api.members.markFormer(member.id)));

  return (
    <div className="mark-former">
      {confirming ? (
        <ConfirmPanel
          message={t('members.markFormer.confirm', { name: fullName(member) })}
          confirmLabel={t('members.markFormer.confirmButton')}
          busy={busy}
          error={error}
          errorMessages={{ forbidden: t('members.markFormer.forbidden'), conflict: t('members.markFormer.conflict') }}
          onConfirm={mark}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <button type="button" className="btn-danger" onClick={() => setConfirming(true)}>
          {t('members.markFormer.button')}
        </button>
      )}
    </div>
  );
}
