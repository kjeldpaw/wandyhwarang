import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setBrowserLanguages } from '../test/browser';
import { api, lea, memberHandlers, members } from '../test/memberService';
import { renderApp } from '../test/renderApp';
import { server } from '../test/server';

// Mads is Guardian of Lea, a child in Randers without a login (member-service #45).
const withLea = () => server.use(...memberHandlers([...Object.values(members), lea]));
const leaProfile = `/profile/looked-after/${lea.id}`;

test('a Guardian sees the Members they look after on their Profile, each linking to that Member’s Profile', async () => {
  withLea();
  renderApp('/profile', { as: 'member' });

  const region = await screen.findByRole('region', { name: 'Medlemmer jeg er værge for' });
  expect(within(region).getByRole('link', { name: 'Lea Lund' })).toHaveAttribute('href', leaProfile);
});

test('a Member who looks after nobody sees no such list', async () => {
  withLea();
  renderApp('/profile', { as: 'instructor' });

  await screen.findByRole('heading', { level: 2, name: 'Ida Instruktør' });
  expect(screen.queryByRole('region', { name: 'Medlemmer jeg er værge for' })).not.toBeInTheDocument();
});

test('a Guardian opens the Profile of a Member they look after, like their own', async () => {
  withLea();
  const { user } = renderApp('/profile', { as: 'member' });

  await user.click(await screen.findByRole('link', { name: 'Lea Lund' }));

  expect(await screen.findByRole('heading', { level: 2, name: 'Lea Lund' })).toBeInTheDocument();
  const personal = screen.getByRole('region', { name: 'Personlige oplysninger' });
  expect(within(personal).getByText('Storegade 12, 8900 Randers')).toBeInTheDocument();
  expect(within(personal).queryByText('E-mail')).not.toBeInTheDocument();
  expect(within(personal).getByRole('button', { name: 'Rediger' })).toBeInTheDocument();
  const clubList = screen.getByRole('region', { name: 'Klubber' });
  expect(within(clubList).getByText('Randers Taekwondo Klub')).toBeInTheDocument();
  expect(within(clubList).queryByRole('button')).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Værger' })).not.toBeInTheDocument();

  await user.click(screen.getByRole('link', { name: 'Tilbage til min profil' }));
  expect(await screen.findByRole('heading', { level: 2, name: 'Mads Medlem' })).toBeInTheDocument();
});

test('a Guardian edits the Profile of a Member they look after, which sends no email', async () => {
  withLea();
  const requests = [];
  server.use(
    http.put(api(`/profile/looked-after/${lea.id}`), async ({ request }) => {
      const body = await request.json();
      requests.push(body);
      return HttpResponse.json({ ...lea, ...body });
    }),
  );
  const { user } = renderApp(leaProfile, { as: 'member' });

  await user.click(await screen.findByRole('button', { name: 'Rediger' }));
  expect(screen.getByRole('heading', { level: 2, name: 'Rediger Lea Lund' })).toBeInTheDocument();
  expect(screen.queryByLabelText(/E-mail/)).not.toBeInTheDocument();
  await user.type(screen.getByLabelText('Telefon (valgfri)'), '11223344');
  await user.click(screen.getByRole('button', { name: 'Gem' }));

  const personal = await screen.findByRole('region', { name: 'Personlige oplysninger' });
  expect(within(personal).getByText('11223344')).toBeInTheDocument();
  expect(requests).toEqual([
    {
      firstName: 'Lea',
      lastName: 'Lund',
      address: { street: 'Storegade 12', city: 'Randers', zipCode: '8900' },
      phone: '11223344',
      dateOfBirth: null,
    },
  ]);
});

test('a Guardian who edits their own Profile still sees the Members they look after', async () => {
  withLea();
  // member-service answers a Profile update with the Members the caller looks after, as GET does.
  server.use(
    http.put(api('/profile'), async ({ request }) =>
      HttpResponse.json({
        ...members.mads,
        ...(await request.json()),
        lookedAfter: [{ id: lea.id, firstName: lea.firstName, lastName: lea.lastName }],
      }),
    ),
  );
  const { user } = renderApp('/profile', { as: 'member' });

  await user.click(await screen.findByRole('button', { name: 'Rediger' }));
  await user.clear(screen.getByLabelText('Telefon (valgfri)'));
  await user.type(screen.getByLabelText('Telefon (valgfri)'), '11223344');
  await user.click(screen.getByRole('button', { name: 'Gem' }));

  const personal = await screen.findByRole('region', { name: 'Personlige oplysninger' });
  expect(within(personal).getByText('11223344')).toBeInTheDocument();
  const region = screen.getByRole('region', { name: 'Medlemmer jeg er værge for' });
  expect(within(region).getByRole('link', { name: 'Lea Lund' })).toHaveAttribute('href', leaProfile);
});

test('a Guardian gives a Member they look after their own login', async () => {
  withLea();
  const requests = [];
  server.use(
    http.post(api(`/profile/looked-after/${lea.id}/login`), async ({ request }) => {
      const body = await request.json();
      requests.push(body);
      return HttpResponse.json({ ...lea, email: body.email });
    }),
  );
  const { user } = renderApp(leaProfile, { as: 'member' });

  const login = await screen.findByRole('region', { name: 'Login' });
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));
  await user.type(within(login).getByLabelText('E-mail'), 'lea@example.com');
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Lea Lund har fået et login. Der er sendt en e-mail til lea@example.com om at vælge en adgangskode.',
  );
  expect(
    within(screen.getByRole('region', { name: 'Personlige oplysninger' })).getByText('lea@example.com'),
  ).toBeInTheDocument();
  expect(requests).toEqual([{ email: 'lea@example.com' }]);
});

test.each([
  [
    'couldn’t be sent is told to ask an Instructor or Admin',
    false,
    'Lea Lund har fået et login, men opsætningsmailen til lea@example.com kunne ikke sendes. Bed en Instruktør eller Admin om at sende den igen.',
  ],
  [
    'was sent is told where it went',
    true,
    'Lea Lund har fået et login. Der er sendt en e-mail til lea@example.com om at vælge en adgangskode.',
  ],
])('a Guardian giving a login whose Setup Email %s', async (_, setupEmailSent, message) => {
  withLea();
  server.use(
    http.post(api(`/profile/looked-after/${lea.id}/login`), async ({ request }) => {
      const { email } = await request.json();
      return HttpResponse.json({ ...lea, email, setupEmailSent });
    }),
  );
  const { user } = renderApp(leaProfile, { as: 'member' });

  const login = await screen.findByRole('region', { name: 'Login' });
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));
  await user.type(within(login).getByLabelText('E-mail'), 'lea@example.com');
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));

  expect(await screen.findByRole('status')).toHaveTextContent(message);
  expect(screen.queryByRole('button', { name: 'Send opsætningsmail igen' })).not.toBeInTheDocument();
});

test('a looked-after Member who has a login is not offered one', async () => {
  server.use(...memberHandlers([...Object.values(members), { ...lea, email: 'lea@example.com' }]));
  renderApp(leaProfile, { as: 'member' });

  await screen.findByRole('heading', { level: 2, name: 'Lea Lund' });
  expect(screen.queryByRole('region', { name: 'Login' })).not.toBeInTheDocument();
});

test('the Profile of a Member someone doesn’t look after is not found', async () => {
  withLea();
  renderApp(leaProfile, { as: 'admin' });

  expect(await screen.findByRole('heading', { level: 2, name: 'Ikke fundet' })).toBeInTheDocument();
});

test.each([
  [['en'], 'Members I look after', 'Back to my Profile'],
  [['de'], 'Mitglieder, die ich betreue', 'Zurück zu meinem Profil'],
])('the looked-after list and Profile are translated for %s', async (languages, title, back) => {
  setBrowserLanguages(languages);
  withLea();
  const { user } = renderApp('/profile', { as: 'member' });

  const region = await screen.findByRole('region', { name: title });
  await user.click(within(region).getByRole('link', { name: 'Lea Lund' }));
  expect(await screen.findByRole('link', { name: back })).toHaveAttribute('href', '/profile');
});
