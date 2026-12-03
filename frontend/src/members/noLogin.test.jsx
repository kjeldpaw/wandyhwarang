import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setBrowserLanguages } from '../test/browser';
import { api, clubs, lea, memberHandlers, members, setupEmailHandler } from '../test/memberService';
import { renderApp } from '../test/renderApp';
import { server } from '../test/server';

// A Member without a login (member-service #44): no email, no Role. Lea is one, in Randers.

// Records the body of the next POST /members and answers with Lea as created.
function onCreate() {
  const requests = [];
  server.use(
    http.post(api('/members'), async ({ request }) => {
      requests.push(await request.json());
      return HttpResponse.json(lea, { status: 201 });
    }),
    ...memberHandlers([...Object.values(members), lea]),
  );
  return requests;
}

async function fillLea(user) {
  await user.type(screen.getByLabelText('Fornavn'), 'Lea');
  await user.type(screen.getByLabelText('Efternavn'), 'Lund');
  await user.type(screen.getByLabelText('Vej'), 'Storegade 12');
  await user.type(screen.getByLabelText('Postnummer'), '8900');
  await user.type(screen.getByLabelText('By'), 'Randers');
  await user.click(screen.getByRole('checkbox', { name: 'Randers Taekwondo Klub' }));
}

test('an Instructor creates a Member without an email, who gets no login', async () => {
  const requests = onCreate();
  const { user } = renderApp('/members/new', { as: 'instructor' });
  await screen.findByRole('checkbox', { name: 'Randers Taekwondo Klub' });

  expect(screen.getByLabelText('E-mail (valgfri)')).toHaveAccessibleDescription(
    'Et medlem uden e-mail får ikke noget login.',
  );
  await fillLea(user);
  await user.click(screen.getByRole('button', { name: 'Opret medlem' }));

  expect(await screen.findByRole('heading', { level: 2, name: 'Lea Lund' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Medlem oprettet uden login.');
  expect(requests).toEqual([
    {
      firstName: 'Lea',
      lastName: 'Lund',
      address: { street: 'Storegade 12', city: 'Randers', zipCode: '8900' },
      phone: null,
      email: null,
      dateOfBirth: null,
      clubIds: [clubs.randers.id],
    },
  ]);
});

test('an Admin creating a Member without an email can’t give them a Role', async () => {
  const requests = onCreate();
  const { user } = renderApp('/members/new', { as: 'admin' });
  await screen.findByRole('checkbox', { name: 'Randers Taekwondo Klub' });

  expect(screen.getByLabelText('Rolle')).toBeDisabled();
  expect(screen.getByLabelText('Rolle')).toHaveAccessibleDescription('Kun et medlem med login kan få en rolle.');
  await user.type(screen.getByLabelText('E-mail (valgfri)'), 'lea@example.com');
  expect(screen.getByLabelText('Rolle')).toBeEnabled();
  await user.clear(screen.getByLabelText('E-mail (valgfri)'));

  await fillLea(user);
  await user.click(screen.getByRole('button', { name: 'Opret medlem' }));

  await screen.findByRole('heading', { level: 2, name: 'Lea Lund' });
  expect(requests[0]).not.toHaveProperty('role');
  expect(requests[0].email).toBeNull();
});

test.each([
  [['en'], 'Email (optional)', 'A Member without an email gets no login.'],
  [['de'], 'E-Mail (optional)', 'Ein Mitglied ohne E-Mail bekommt kein Login.'],
])('the hint on the optional email is translated for %s', async (languages, label, hint) => {
  setBrowserLanguages(languages);
  renderApp('/members/new', { as: 'instructor' });

  expect(await screen.findByLabelText(label)).toHaveAccessibleDescription(hint);
});

test.each(['instructor', 'admin'])(
  'the record of a Member without a login shows no email or Role to an %s',
  async (as) => {
    server.use(...memberHandlers([...Object.values(members), lea]));
    renderApp(`/members/${lea.id}`, { as });

    const personal = await screen.findByRole('region', { name: 'Personlige oplysninger' });
    expect(within(personal).queryByText('E-mail')).not.toBeInTheDocument();
    expect(within(personal).queryByText('Rolle')).not.toBeInTheDocument();
  },
);

test('editing a Member without a login has no email field and sends no email', async () => {
  const requests = [];
  server.use(
    ...memberHandlers([...Object.values(members), lea]),
    http.put(api(`/members/${lea.id}`), async ({ request }) => {
      const body = await request.json();
      requests.push(body);
      return HttpResponse.json({ ...lea, ...body });
    }),
  );
  const { user } = renderApp(`/members/${lea.id}/edit`, { as: 'admin' });

  await user.type(await screen.findByLabelText('Telefon (valgfri)'), '11223344');
  expect(screen.queryByLabelText(/E-mail/)).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Rolle')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Gem' }));

  await screen.findByRole('heading', { level: 2, name: 'Lea Lund' });
  expect(requests).toEqual([expect.objectContaining({ phone: '11223344', email: null })]);
});

// Records POST /members/:id/login and answers with Lea, now with a login.
function onGiveLogin(response = (email) => HttpResponse.json({ ...lea, email })) {
  const requests = [];
  server.use(
    ...memberHandlers([...Object.values(members), lea]),
    http.post(api(`/members/${lea.id}/login`), async ({ request }) => {
      const body = await request.json();
      requests.push(body);
      return response(body.email);
    }),
  );
  return requests;
}

test('an Instructor gives a Member without a login their own login', async () => {
  const requests = onGiveLogin();
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const login = await screen.findByRole('region', { name: 'Login' });
  expect(within(login).getByText('Lea Lund har ikke noget login.')).toBeInTheDocument();
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));
  await user.type(within(login).getByLabelText('E-mail'), 'lea@example.com');
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Lea Lund har fået et login. Der er sendt en e-mail til lea@example.com om at vælge en adgangskode.',
  );
  const personal = screen.getByRole('region', { name: 'Personlige oplysninger' });
  expect(within(personal).getByText('lea@example.com')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Giv login' })).not.toBeInTheDocument();
  expect(requests).toEqual([{ email: 'lea@example.com' }]);
});

test.each(['instructor', 'admin'])(
  'an %s giving a login whose Setup Email failed is told so, and can send it again',
  async (as) => {
    const requests = onGiveLogin((email) => HttpResponse.json({ ...lea, email, setupEmailSent: false }));
    const sent = [];
    server.use(setupEmailHandler(sent));
    const { user } = renderApp(`/members/${lea.id}`, { as });

    const login = await screen.findByRole('region', { name: 'Login' });
    await user.click(within(login).getByRole('button', { name: 'Giv login' }));
    await user.type(within(login).getByLabelText('E-mail'), 'lea@example.com');
    await user.click(within(login).getByRole('button', { name: 'Giv login' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Lea Lund har fået et login, men opsætningsmailen til lea@example.com kunne ikke sendes. Send den igen med »Send opsætningsmail igen«.',
    );
    const section = screen.getByRole('region', { name: 'Opsætningsmail' });
    await user.click(within(section).getByRole('button', { name: 'Send opsætningsmail igen' }));
    expect(await within(section).findByRole('status')).toHaveTextContent(
      'Opsætningsmailen er sendt til lea@example.com.',
    );
    expect(requests).toEqual([{ email: 'lea@example.com' }]);
    expect(sent).toEqual([{ id: lea.id, body: '' }]);
  },
);

test('giving a login whose Setup Email was sent says where it went', async () => {
  onGiveLogin((email) => HttpResponse.json({ ...lea, email, setupEmailSent: true }));
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const login = await screen.findByRole('region', { name: 'Login' });
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));
  await user.type(within(login).getByLabelText('E-mail'), 'lea@example.com');
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Lea Lund har fået et login. Der er sendt en e-mail til lea@example.com om at vælge en adgangskode.',
  );
});

test('giving a login with an older member-service, which doesn’t say whether the Setup Email was sent, says where it went', async () => {
  onGiveLogin((email) => HttpResponse.json({ ...lea, email }));
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const login = await screen.findByRole('region', { name: 'Login' });
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));
  await user.type(within(login).getByLabelText('E-mail'), 'lea@example.com');
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Lea Lund har fået et login. Der er sendt en e-mail til lea@example.com om at vælge en adgangskode.',
  );
});

test('a Member with a login is not offered to give them one', async () => {
  renderApp(`/members/${members.mads.id}`, { as: 'instructor' });

  await screen.findByRole('region', { name: 'Personlige oplysninger' });
  expect(screen.queryByRole('region', { name: 'Login' })).not.toBeInTheDocument();
});

test('giving a login checks the email before anything is sent', async () => {
  const requests = onGiveLogin();
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const login = await screen.findByRole('region', { name: 'Login' });
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));
  expect(within(login).getByLabelText('E-mail')).toHaveAccessibleDescription('Skal udfyldes.');
  await user.type(within(login).getByLabelText('E-mail'), 'lea@');
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));
  expect(within(login).getByLabelText('E-mail')).toHaveAccessibleDescription('Indtast en gyldig e-mail-adresse.');
  expect(requests).toEqual([]);
});

test('an email in use, or a Member who already has a login, says so', async () => {
  onGiveLogin(() => new HttpResponse(null, { status: 409 }));
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const login = await screen.findByRole('region', { name: 'Login' });
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));
  await user.type(within(login).getByLabelText('E-mail'), 'mads@example.com');
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));

  expect(await within(login).findByRole('alert')).toHaveTextContent(
    'Medlemmet har allerede et login, eller e-mailen er i brug.',
  );
  expect(within(login).getByLabelText('E-mail')).toHaveValue('mads@example.com');
});

test('an Admin who gives a Member a login sees their Role, Medlem', async () => {
  onGiveLogin((email) => HttpResponse.json({ ...lea, email, role: 'member' }));
  const { user } = renderApp(`/members/${lea.id}`, { as: 'admin' });

  const login = await screen.findByRole('region', { name: 'Login' });
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));
  await user.type(within(login).getByLabelText('E-mail'), 'lea@example.com');
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));

  await screen.findByRole('status');
  const personal = screen.getByRole('region', { name: 'Personlige oplysninger' });
  expect(within(personal).getByText('Rolle')).toBeInTheDocument();
  expect(within(personal).getByText('Medlem')).toBeInTheDocument();
});

test('an email member-service finds invalid says so', async () => {
  onGiveLogin(() => new HttpResponse(null, { status: 400 }));
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const login = await screen.findByRole('region', { name: 'Login' });
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));
  await user.type(within(login).getByLabelText('E-mail'), 'lea@example.com');
  await user.click(within(login).getByRole('button', { name: 'Giv login' }));

  expect(await within(login).findByRole('alert')).toHaveTextContent('Indtast en gyldig e-mail-adresse.');
});
