import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { api, lea, memberHandlers, members } from '../test/memberService';
import { renderApp } from '../test/renderApp';
import { server } from '../test/server';

// Sending a Member's Setup Email again (member-service #38, v1.9.0): POST /members/:id/setup-email,
// no body, 204. Every Member in `members` has a login.

// Records each POST /members/:id/setup-email and answers with `response`.
function onSend(response = () => new HttpResponse(null, { status: 204 })) {
  const requests = [];
  server.use(
    http.post(api('/members/:id/setup-email'), async ({ request, params }) => {
      requests.push({ id: params.id, body: await request.text() });
      return response();
    }),
  );
  return requests;
}

test('an Admin sends a Member’s Setup Email again and sees that it was sent', async () => {
  const requests = onSend();
  const { user } = renderApp(`/members/${members.kim.id}`, { as: 'admin' });

  const section = await screen.findByRole('region', { name: 'Opsætningsmail' });
  await user.click(within(section).getByRole('button', { name: 'Send opsætningsmail igen' }));

  expect(await within(section).findByRole('status')).toHaveTextContent(
    'Opsætningsmailen er sendt til kim@example.com.',
  );
  expect(requests).toEqual([{ id: members.kim.id, body: '' }]);
});

test('an Instructor sends the Setup Email again to a Member of their Clubs, as often as needed', async () => {
  const requests = onSend();
  const { user } = renderApp(`/members/${members.mads.id}`, { as: 'instructor' });

  const section = await screen.findByRole('region', { name: 'Opsætningsmail' });
  await user.click(within(section).getByRole('button', { name: 'Send opsætningsmail igen' }));
  expect(await within(section).findByRole('status')).toHaveTextContent(
    'Opsætningsmailen er sendt til mads@example.com.',
  );
  await user.click(within(section).getByRole('button', { name: 'Send opsætningsmail igen' }));

  await within(section).findByRole('status');
  expect(requests).toEqual([
    { id: members.mads.id, body: '' },
    { id: members.mads.id, body: '' },
  ]);
});

test('the action is disabled while the Setup Email is being sent', async () => {
  let answer;
  onSend(() => new Promise((resolve) => (answer = () => resolve(new HttpResponse(null, { status: 204 })))));
  const { user } = renderApp(`/members/${members.mads.id}`, { as: 'instructor' });

  const section = await screen.findByRole('region', { name: 'Opsætningsmail' });
  const send = within(section).getByRole('button', { name: 'Send opsætningsmail igen' });
  await user.click(send);
  expect(send).toBeDisabled();
  answer();

  await within(section).findByRole('status');
  expect(send).toBeEnabled();
});

test('a failed send says the Setup Email wasn’t sent, and nothing else changes', async () => {
  const requests = onSend(() => HttpResponse.json({ message: 'Keycloak failed' }, { status: 502 }));
  const { user } = renderApp(`/members/${members.mads.id}`, { as: 'instructor' });

  const section = await screen.findByRole('region', { name: 'Opsætningsmail' });
  await user.click(within(section).getByRole('button', { name: 'Send opsætningsmail igen' }));

  expect(await within(section).findByRole('alert')).toHaveTextContent(
    'Opsætningsmailen blev ikke sendt. Prøv igen senere.',
  );
  expect(within(section).queryByRole('status')).not.toBeInTheDocument();
  expect(within(section).getByRole('button', { name: 'Send opsætningsmail igen' })).toBeEnabled();
  expect(
    within(screen.getByRole('region', { name: 'Personlige oplysninger' })).getByText('mads@example.com'),
  ).toBeInTheDocument();
  expect(requests).toHaveLength(1);
});

test('a Member who turns out to have no login says so', async () => {
  onSend(() => new HttpResponse(null, { status: 409 }));
  const { user } = renderApp(`/members/${members.mads.id}`, { as: 'admin' });

  const section = await screen.findByRole('region', { name: 'Opsætningsmail' });
  await user.click(within(section).getByRole('button', { name: 'Send opsætningsmail igen' }));

  expect(await within(section).findByRole('alert')).toHaveTextContent(
    'Medlemmet har ikke noget login, så der er ingen opsætningsmail at sende.',
  );
});

test('a Member record without a login offers no Setup Email', async () => {
  server.use(...memberHandlers([...Object.values(members), lea]));
  renderApp(`/members/${lea.id}`, { as: 'admin' });

  await screen.findByRole('region', { name: 'Login' });
  expect(screen.queryByRole('region', { name: 'Opsætningsmail' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Send opsætningsmail igen' })).not.toBeInTheDocument();
});

test('a Plain Member sees no Setup Email action on their own record', async () => {
  renderApp(`/members/${members.mads.id}`, { as: 'member' });

  await screen.findByRole('region', { name: 'Personlige oplysninger' });
  expect(screen.queryByRole('button', { name: 'Send opsætningsmail igen' })).not.toBeInTheDocument();
});

test('a Guardian sees no Setup Email action on the Profile of a Member they look after', async () => {
  server.use(...memberHandlers([...Object.values(members), { ...lea, email: 'lea@example.com' }]));
  renderApp(`/profile/looked-after/${lea.id}`, { as: 'member' });

  await screen.findByRole('region', { name: 'Personlige oplysninger' });
  expect(screen.queryByRole('button', { name: 'Send opsætningsmail igen' })).not.toBeInTheDocument();
});
