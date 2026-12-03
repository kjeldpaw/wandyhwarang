import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import {
  api,
  clubs,
  formerMembers,
  jens,
  lea,
  memberHandlers,
  members,
  membersWithFormer,
} from '../test/memberService';
import { renderApp } from '../test/renderApp';
import { server } from '../test/server';

// Mark as Former (member-service #74): an Admin for anyone but themselves, an Instructor for Plain
// Members and Members without a login in their own Clubs. member-service ends the login and the
// Guardian links and answers with the Former Member.

/** Records each POST /members/:id/former; `response` answers it (default: the Member, now Former). */
function onMarkFormer(response = (member) => HttpResponse.json({ ...member, status: 'FORMER', guardians: [] })) {
  const marked = [];
  server.use(
    http.post(api('/members/:id/former'), ({ params }) => {
      marked.push(params.id);
      const member = [...Object.values(members), lea].find((m) => m.id === params.id);
      return response(member);
    }),
  );
  return marked;
}

const markButton = () => screen.queryByRole('button', { name: 'Markér som tidligere medlem' });

test('an Admin marks a Member as Former after confirming, and the page shows them as Former', async () => {
  const marked = onMarkFormer();
  const { user } = renderApp(`/members/${members.mads.id}`, { as: 'admin' });

  await user.click(await screen.findByRole('button', { name: 'Markér som tidligere medlem' }));

  expect(marked).toEqual([]);
  expect(
    screen.getByText('Markér Mads Medlem som tidligere medlem? Medlemmets login og forbindelser til værger fjernes.'),
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Ja, markér som tidligere medlem' }));

  expect(await screen.findByRole('heading', { level: 2, name: 'Mads MedlemTidligere medlem' })).toBeInTheDocument();
  expect(marked).toEqual([members.mads.id]);
  expect(screen.queryByRole('region', { name: 'Login' })).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Værger' })).not.toBeInTheDocument();
  expect(markButton()).not.toBeInTheDocument();
});

test('an Admin does not see Mark as Former on their own record', async () => {
  renderApp(`/members/${members.anne.id}`, { as: 'admin' });

  await screen.findByRole('heading', { level: 2, name: 'Anne Admin' });
  expect(markButton()).not.toBeInTheDocument();
});

test('an Instructor marks a Plain Member of their Club as Former', async () => {
  const marked = onMarkFormer();
  const { user } = renderApp(`/members/${members.mads.id}`, { as: 'instructor' });

  await user.click(await screen.findByRole('button', { name: 'Markér som tidligere medlem' }));
  await user.click(screen.getByRole('button', { name: 'Ja, markér som tidligere medlem' }));

  expect(await screen.findByRole('heading', { level: 2, name: 'Mads MedlemTidligere medlem' })).toBeInTheDocument();
  expect(marked).toEqual([members.mads.id]);
});

test('an Instructor does not see Mark as Former on another Instructor of their Club', async () => {
  server.use(...memberHandlers([...Object.values(members), jens]));

  renderApp(`/members/${jens.id}`, { as: 'instructor' });
  await screen.findByRole('heading', { level: 2, name: 'Jens Jensen' });
  expect(markButton()).not.toBeInTheDocument();
});

test('an Instructor does not see Mark as Former on an Admin of their Club', async () => {
  const anneInRanders = { ...members.anne, clubs: [clubs.randers] };
  server.use(...memberHandlers([...Object.values(members).filter((m) => m !== members.anne), anneInRanders]));

  renderApp(`/members/${members.anne.id}`, { as: 'instructor' });
  await screen.findByRole('heading', { level: 2, name: 'Anne Admin' });
  expect(markButton()).not.toBeInTheDocument();
});

test('an Instructor marks a Member without a login as Former', async () => {
  server.use(...memberHandlers([...Object.values(members), lea]));
  const marked = onMarkFormer();
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  await user.click(await screen.findByRole('button', { name: 'Markér som tidligere medlem' }));
  await user.click(screen.getByRole('button', { name: 'Ja, markér som tidligere medlem' }));

  expect(await screen.findByRole('heading', { level: 2, name: 'Lea LundTidligere medlem' })).toBeInTheDocument();
  expect(marked).toEqual([lea.id]);
});

test.each([
  [403, 'Du må ikke markere dette medlem som tidligere medlem.'],
  [409, 'Medlemmet er allerede et tidligere medlem.'],
])('a %i on Mark as Former shows a translated message and keeps the Member Active', async (status, message) => {
  onMarkFormer(() => new HttpResponse(null, { status }));
  const { user } = renderApp(`/members/${members.mads.id}`, { as: 'admin' });

  await user.click(await screen.findByRole('button', { name: 'Markér som tidligere medlem' }));
  await user.click(screen.getByRole('button', { name: 'Ja, markér som tidligere medlem' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.getByRole('heading', { level: 2, name: 'Mads Medlem' })).toBeInTheDocument();
});

test('an Admin can cancel marking a Member as Former', async () => {
  const marked = onMarkFormer();
  const { user } = renderApp(`/members/${members.mads.id}`, { as: 'admin' });

  await user.click(await screen.findByRole('button', { name: 'Markér som tidligere medlem' }));
  await user.click(screen.getByRole('button', { name: 'Annuller' }));

  expect(screen.queryByRole('button', { name: 'Ja, markér som tidligere medlem' })).not.toBeInTheDocument();
  expect(markButton()).toBeInTheDocument();
  expect(marked).toEqual([]);
});

test('a Plain Member does not see Mark as Former on their own record', async () => {
  renderApp(`/members/${members.mads.id}`, { as: 'member' });

  await screen.findByRole('heading', { level: 2, name: 'Mads Medlem' });
  expect(markButton()).not.toBeInTheDocument();
});

test('a Former Member has no Mark as Former', async () => {
  server.use(...memberHandlers(membersWithFormer));
  renderApp(`/members/${formerMembers.bent.id}`, { as: 'admin' });

  await screen.findByRole('heading', { level: 2, name: /^Bent Holm/ });
  expect(markButton()).not.toBeInTheDocument();
});

// Make Active (#46) answers like member-service: with a login the Member has a Role, without one none.
function onMakeActive(member) {
  server.use(
    http.post(api(`/members/${member.id}/active`), async ({ request }) => {
      const email = request.headers.get('Content-Type') ? (await request.json()).email : null;
      const active = { ...member, status: 'ACTIVE', email };
      return HttpResponse.json(email ? { ...active, role: 'member', setupEmailSent: true } : active);
    }),
  );
}

const roleShown = () => {
  const personal = screen.getByRole('region', { name: 'Personlige oplysninger' });
  return within(personal).queryByText('Rolle')?.nextElementSibling.textContent;
};

async function markFormer(user, name) {
  await user.click(await screen.findByRole('button', { name: 'Markér som tidligere medlem' }));
  await user.click(screen.getByRole('button', { name: 'Ja, markér som tidligere medlem' }));
  await screen.findByRole('heading', { level: 2, name: `${name}Tidligere medlem` });
}

test('a Member marked Former and made Active again without a login shows no Role', async () => {
  onMarkFormer();
  onMakeActive(members.mads);
  const { user } = renderApp(`/members/${members.mads.id}`, { as: 'instructor' });
  await screen.findByRole('heading', { level: 2, name: 'Mads Medlem' });
  expect(roleShown()).toBe('Medlem');

  await markFormer(user, 'Mads Medlem');
  const section = screen.getByRole('region', { name: 'Gør aktiv' });
  await user.click(within(section).getByRole('button', { name: 'Gør aktiv' }));

  expect(await screen.findByRole('heading', { level: 2, name: 'Mads Medlem' })).toBeInTheDocument();
  expect(roleShown()).toBeUndefined();
  expect(markButton()).toBeInTheDocument();
});

test('a Member marked Former and made Active again with a login shows the Role from the answer', async () => {
  onMarkFormer();
  onMakeActive(members.ida);
  const { user } = renderApp(`/members/${members.ida.id}`, { as: 'admin' });
  await screen.findByRole('heading', { level: 2, name: 'Ida Instruktør' });
  expect(roleShown()).toBe('Instruktør');

  await markFormer(user, 'Ida Instruktør');
  const section = screen.getByRole('region', { name: 'Gør aktiv' });
  await user.click(within(section).getByRole('checkbox', { name: 'Giv login' }));
  await user.click(within(section).getByRole('button', { name: 'Gør aktiv' }));

  expect(await screen.findByRole('heading', { level: 2, name: 'Ida Instruktør' })).toBeInTheDocument();
  expect(roleShown()).toBe('Medlem');
  expect(markButton()).toBeInTheDocument();
});
