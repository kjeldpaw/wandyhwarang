import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import {
  api,
  belts,
  formerMembers,
  graduations,
  memberHandlers,
  members,
  membersWithFormer,
} from '../test/memberService';
import { renderApp } from '../test/renderApp';
import { server } from '../test/server';

// A Former Member's page (wandyhwarang#44): marked as Former, and only what applies to them.

const { bent, karen } = formerMembers;

beforeEach(() => server.use(...memberHandlers(membersWithFormer)));

async function openMember(member, as = 'instructor') {
  const rendered = renderApp(`/members/${member.id}`, { as });
  await screen.findByRole('heading', {
    level: 2,
    name: new RegExp(`^${member.firstName} ${member.lastName}`),
  });
  return rendered;
}

test('a Former Member’s page is marked as Former', async () => {
  await openMember(bent);
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Bent HolmTidligere medlem');
});

test('an Active Member’s page has no Former mark', async () => {
  await openMember(members.mads);
  expect(screen.queryByText('Tidligere medlem')).not.toBeInTheDocument();
});

const region = (name) => screen.queryByRole('region', { name });

test('a Former Member’s page has no Login, Setup Email or Guardians, and shows the contact email', async () => {
  await openMember(bent);
  expect(region('Login')).not.toBeInTheDocument();
  expect(region('Opsætningsmail')).not.toBeInTheDocument();
  expect(region('Værger')).not.toBeInTheDocument();
  expect(within(region('Personlige oplysninger')).getByText('bent.holm@example.com')).toBeInTheDocument();
  expect(region('Klubber')).toBeInTheDocument();
  expect(region('Bælte og gradueringer')).toBeInTheDocument();
  expect(region('Referencer')).toBeInTheDocument();
});

test('a Former Member without an email is offered no login', async () => {
  await openMember(karen);
  expect(region('Login')).not.toBeInTheDocument();
  expect(region('Personlige oplysninger')).toBeInTheDocument();
});

test('an Admin sees no Role on a Former Member’s page', async () => {
  await openMember(bent, 'admin');
  expect(within(region('Personlige oplysninger')).queryByText('Rolle')).not.toBeInTheDocument();
  expect(region('Login')).not.toBeInTheDocument();
  expect(region('Opsætningsmail')).not.toBeInTheDocument();
  expect(region('Værger')).not.toBeInTheDocument();
});

// Records the body of each PUT of `member` and answers with the Member as saved.
function onUpdate(member, response = (saved) => HttpResponse.json(saved)) {
  const requests = [];
  let current = member;
  server.use(
    http.get(api(`/members/${member.id}`), () => HttpResponse.json(current)),
    http.put(api(`/members/${member.id}`), async ({ request }) => {
      const body = await request.json();
      requests.push(body);
      const answer = response({ ...current, ...body });
      if (answer.status === 200) current = { ...current, ...body };
      return answer;
    }),
  );
  return requests;
}

async function editEmail(user, email) {
  const field = await screen.findByLabelText('E-mail (valgfri)');
  await user.clear(field);
  if (email) await user.type(field, email);
  await user.click(screen.getByRole('button', { name: 'Gem' }));
}

test.each(['instructor', 'admin'])(
  'as %s, a Former Member’s contact email is changed without verification',
  async (as) => {
    const requests = onUpdate(bent);
    const { user } = renderApp(`/members/${bent.id}/edit`, { as });

    await screen.findByRole('heading', { level: 2, name: 'Rediger Bent Holm' });
    const field = screen.getByLabelText('E-mail (valgfri)');
    expect(field).toHaveValue('bent.holm@example.com');
    expect(field).not.toHaveAttribute('readonly');
    expect(field).toHaveAccessibleDescription(
      'Et tidligere medlem får ikke noget login. E-mailen bruges kun til at kontakte medlemmet.',
    );
    expect(screen.queryByText(/bekræfte den nye adresse/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Rolle')).not.toBeInTheDocument();

    await editEmail(user, 'bent@example.org');

    expect(await screen.findByText('bent@example.org')).toBeInTheDocument();
    expect(requests.map((body) => body.email)).toEqual(['bent@example.org']);
  },
);

test('an Instructor clears a Former Member’s email', async () => {
  const requests = onUpdate(bent);
  const { user } = renderApp(`/members/${bent.id}/edit`, { as: 'instructor' });

  await editEmail(user, '');

  await screen.findByRole('heading', { level: 2, name: /^Bent Holm/ });
  expect(requests.map((body) => body.email)).toEqual([null]);
  expect(screen.queryByText('bent.holm@example.com')).not.toBeInTheDocument();
});

test('an Instructor gives a Former Member without an email a contact email', async () => {
  const requests = onUpdate(karen);
  const { user } = renderApp(`/members/${karen.id}/edit`, { as: 'instructor' });

  expect(await screen.findByLabelText('E-mail (valgfri)')).toHaveValue('');
  await editEmail(user, 'karen@example.com');

  expect(await screen.findByText('karen@example.com')).toBeInTheDocument();
  expect(requests.map((body) => body.email)).toEqual(['karen@example.com']);
});

test('a Former Member’s email another Member has is refused', async () => {
  onUpdate(bent, () => new HttpResponse(null, { status: 409 }));
  const { user } = renderApp(`/members/${bent.id}/edit`, { as: 'instructor' });

  await editEmail(user, 'mads@example.com');

  expect(await screen.findByRole('alert')).toHaveTextContent('Et andet medlem har allerede denne e-mail.');
  expect(screen.getByRole('heading', { level: 2, name: 'Rediger Bent Holm' })).toBeInTheDocument();
});

test('an Active Member’s email is still the login, changed with verification', async () => {
  renderApp(`/members/${members.mads.id}/edit`, { as: 'instructor' });
  const field = await screen.findByLabelText('E-mail');
  expect(field).toHaveAccessibleDescription(
    'E-mailen er medlemmets login. Ændres den, får medlemmet en e-mail om at bekræfte den nye adresse.',
  );
});

test('the Examiner picker and the Graduation history mark Former Members', async () => {
  const kim = members.kim;
  let body;
  server.use(
    http.post(api(`/members/${kim.id}/graduation`), async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(
        {
          ...kim,
          graduation: graduations({
            date: body.date,
            belt: belts.kup10,
            graduatedBy: [bent],
          }),
        },
        { status: 201 },
      );
    }),
  );
  const { user } = await openMember(kim);
  const section = () => region('Bælte og gradueringer');

  await user.click(within(section()).getByRole('button', { name: 'Tilføj graduering' }));
  const form = await screen.findByRole('form', { name: 'Ny graduering' });
  await user.type(within(form).getByLabelText('Dato'), '2024-06-01');
  await user.selectOptions(await within(form).findByLabelText('Bælte'), '10. Kup');

  await user.type(within(form).getByLabelText('Søg eksaminator'), 'holm');
  const results = await within(form).findByRole('list', {
    name: 'Søgeresultater',
  });
  expect(
    within(results)
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  ).toEqual(['Bent Holm (Tidligere medlem)']);
  await user.click(
    within(results).getByRole('button', {
      name: 'Bent Holm (Tidligere medlem)',
    }),
  );
  const chosen = within(form).getByRole('list', {
    name: 'Valgte eksaminatorer',
  });
  expect(
    within(chosen)
      .getAllByRole('listitem')
      .map((item) => item.firstChild.textContent),
  ).toEqual(['Bent Holm (Tidligere medlem)']);
  await user.click(within(form).getByRole('button', { name: 'Gem' }));

  expect(await within(section()).findByText('Nuværende bælte: 10. Kup')).toBeInTheDocument();
  expect(body.graduatedBy).toEqual([bent.id]);
  const table = within(section()).getByRole('table', { name: 'Gradueringer' });
  expect(within(table).getAllByRole('row')[1]).toHaveTextContent('Bent Holm (Tidligere medlem)');
});

test('an Instructor corrects a Former Member’s Graduation', async () => {
  const graduation = 'graduation-2012-05-01-17';
  let body;
  server.use(
    http.put(api(`/members/${bent.id}/graduation/${graduation}`), async ({ request }) => {
      body = await request.json();
      return HttpResponse.json({
        ...bent,
        graduation: graduations({
          date: '2012-06-01',
          belt: belts.kup3,
          graduatedBy: [members.ida],
        }),
      });
    }),
  );
  const { user } = await openMember(bent);

  await user.click(
    within(region('Bælte og gradueringer')).getByRole('button', {
      name: 'Ret gradueringen 1. maj 2012',
    }),
  );
  const form = await screen.findByRole('form', { name: 'Ret graduering' });
  await user.clear(within(form).getByLabelText('Dato'));
  await user.type(within(form).getByLabelText('Dato'), '2012-06-01');
  await user.click(within(form).getByRole('button', { name: 'Gem' }));

  expect(await within(region('Bælte og gradueringer')).findByText('1. juni 2012')).toBeInTheDocument();
  expect(body).toEqual({
    date: '2012-06-01',
    beltId: belts.kup3.id,
    graduatedBy: [members.ida.id],
  });
});

test('an Instructor adds a Reference to a Former Member', async () => {
  let body;
  server.use(
    http.post(api(`/members/${karen.id}/reference`), async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(
        {
          ...karen,
          references: [{ id: 'reference-new', type: 'KukkiWon', reference: '05987654' }],
        },
        { status: 201 },
      );
    }),
  );
  const { user } = await openMember(karen);
  const references = () => region('Referencer');

  await user.click(within(references()).getByRole('button', { name: 'Tilføj reference' }));
  await user.selectOptions(within(references()).getByLabelText('Type'), 'Kukkiwon');
  await user.type(within(references()).getByLabelText('Nummer'), '05987654');
  await user.click(within(references()).getByRole('button', { name: 'Gem' }));

  expect(await within(references()).findByText('05987654')).toBeInTheDocument();
  expect(body).toEqual({ type: 'KukkiWon', reference: '05987654' });
});
