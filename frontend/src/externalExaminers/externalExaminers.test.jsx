import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { api, externalExaminerHandlers, externalExaminers } from '../test/memberService';
import { renderApp } from '../test/renderApp';
import { server } from '../test/server';

// Records the requests that reach member-service's /external-examiners.
function recordRequests() {
  const requests = [];
  const record = ({ request }) => {
    if (new URL(request.url).pathname.includes('/external-examiners')) requests.push(request.method);
  };
  server.events.on('request:start', record);
  onTestFinished(() => server.events.removeListener('request:start', record));
  return requests;
}

const page = () => screen.getByRole('region', { name: 'Eksterne eksaminatorer' });
const table = () => screen.findByRole('table', { name: 'Eksterne eksaminatorer' });

// The cells of each row in the list, in order.
async function listedRows() {
  const rows = within(await table()).getAllByRole('row').slice(1);
  return rows.map((row) => within(row).getAllByRole('cell').slice(0, 2).map((cell) => cell.textContent));
}

test('an Admin opens Eksaminatorer from the menu and sees the External Examiners by last name, with affiliation', async () => {
  const { user } = renderApp('/profile', { as: 'admin' });

  const navigation = await screen.findByRole('navigation');
  await user.click(await within(navigation).findByRole('link', { name: 'Eksaminatorer' }));

  expect(await screen.findByRole('heading', { name: 'Eksterne eksaminatorer' })).toBeInTheDocument();
  expect(await listedRows()).toEqual([
    ['Jonas Andersen', 'Ikke oplyst'],
    ['Hana Park', 'Kukkiwon'],
    ['Lars Østergaard', 'Dansk Taekwondo Forbund'],
  ]);
});

test.each(['instructor', 'member'])('the %s sees no Eksaminatorer menu item', async (as) => {
  renderApp('/profile', { as });

  const navigation = await screen.findByRole('navigation');
  await within(navigation).findByRole('link', { name: 'Min profil' });
  expect(within(navigation).queryByRole('link', { name: 'Eksaminatorer' })).not.toBeInTheDocument();
});

test.each(['instructor', 'member'])(
  'the %s reaching the page is told they have no access, and nothing is requested',
  async (as) => {
    const requests = recordRequests();
    renderApp('/external-examiners', { as });

    expect(await screen.findByText('Du har ikke adgang til dette.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Eksterne eksaminatorer' })).not.toBeInTheDocument();
    expect(requests).toEqual([]);
  },
);

async function openPage() {
  const rendered = renderApp('/external-examiners', { as: 'admin' });
  await table();
  return rendered;
}

// Answers POST /external-examiners like member-service, recording the body.
function acceptCreate(id = 'e0000000-0000-0000-0000-0000000000ff') {
  const bodies = [];
  server.use(
    http.post(api('/external-examiners'), async ({ request }) => {
      const body = await request.json();
      bodies.push(body);
      return HttpResponse.json({ id, affiliation: null, ...body }, { status: 201 });
    }),
  );
  return bodies;
}

test.each([
  ['with', ' Kukkiwon ', { firstName: 'Min', lastName: 'Bae', affiliation: 'Kukkiwon' }, 'Kukkiwon'],
  ['without', '', { firstName: 'Min', lastName: 'Bae' }, 'Ikke oplyst'],
])('an Admin creates an External Examiner %s affiliation', async (_, affiliation, body, shown) => {
  const bodies = acceptCreate();
  const { user } = await openPage();

  await user.click(within(page()).getByRole('button', { name: 'Tilføj ekstern eksaminator' }));
  await user.type(within(page()).getByLabelText('Fornavn'), ' Min ');
  await user.type(within(page()).getByLabelText('Efternavn'), 'Bae');
  if (affiliation) await user.type(within(page()).getByLabelText('Tilknytning (valgfri)'), affiliation);
  await user.click(within(page()).getByRole('button', { name: 'Gem' }));

  expect(await within(await table()).findByText('Min Bae')).toBeInTheDocument();
  expect(bodies).toEqual([body]);
  expect(await listedRows()).toEqual([
    ['Jonas Andersen', 'Ikke oplyst'],
    ['Min Bae', shown],
    ['Hana Park', 'Kukkiwon'],
    ['Lars Østergaard', 'Dansk Taekwondo Forbund'],
  ]);
  expect(within(page()).queryByLabelText('Fornavn')).not.toBeInTheDocument();
});

test('an External Examiner needs a first and a last name before it is sent', async () => {
  const bodies = acceptCreate();
  const { user } = await openPage();

  await user.click(within(page()).getByRole('button', { name: 'Tilføj ekstern eksaminator' }));
  await user.type(within(page()).getByLabelText('Fornavn'), '  ');
  await user.click(within(page()).getByRole('button', { name: 'Gem' }));

  expect(within(page()).getAllByText('Skal udfyldes.')).toHaveLength(2);
  expect(bodies).toEqual([]);
});

test('creating an External Examiner can be cancelled', async () => {
  const { user } = await openPage();

  await user.click(within(page()).getByRole('button', { name: 'Tilføj ekstern eksaminator' }));
  await user.click(within(page()).getByRole('button', { name: 'Annuller' }));

  expect(within(page()).queryByLabelText('Fornavn')).not.toBeInTheDocument();
  expect(await listedRows()).toHaveLength(3);
});

test('an Admin edits an External Examiner, and a cleared affiliation is left out', async () => {
  const { hana } = externalExaminers;
  const bodies = [];
  server.use(
    http.put(api(`/external-examiners/${hana.id}`), async ({ request }) => {
      const body = await request.json();
      bodies.push(body);
      return HttpResponse.json({ id: hana.id, affiliation: null, ...body });
    }),
  );
  const { user } = await openPage();

  await user.click(within(page()).getByRole('button', { name: 'Rediger Hana Park' }));
  expect(within(page()).getByLabelText('Fornavn')).toHaveValue('Hana');
  expect(within(page()).getByLabelText('Tilknytning (valgfri)')).toHaveValue('Kukkiwon');
  await user.clear(within(page()).getByLabelText('Efternavn'));
  await user.type(within(page()).getByLabelText('Efternavn'), 'Ahn');
  await user.clear(within(page()).getByLabelText('Tilknytning (valgfri)'));
  await user.click(within(page()).getByRole('button', { name: 'Gem' }));

  expect(await within(await table()).findByText('Hana Ahn')).toBeInTheDocument();
  expect(bodies).toEqual([{ firstName: 'Hana', lastName: 'Ahn' }]);
  expect(await listedRows()).toEqual([
    ['Hana Ahn', 'Ikke oplyst'],
    ['Jonas Andersen', 'Ikke oplyst'],
    ['Lars Østergaard', 'Dansk Taekwondo Forbund'],
  ]);
  expect(within(page()).queryByLabelText('Fornavn')).not.toBeInTheDocument();
});

// Answers DELETE /external-examiners/:id with `status`, recording the ids.
function answerDelete(status) {
  const ids = [];
  server.use(
    http.delete(api('/external-examiners/:id'), ({ params }) => {
      ids.push(params.id);
      return status === 409
        ? HttpResponse.json({ message: 'External Examiner is an Examiner on a Graduation' }, { status })
        : new HttpResponse(null, { status });
    }),
  );
  return ids;
}

test('an Admin deletes an External Examiner after confirming', async () => {
  const ids = answerDelete(204);
  const { user } = await openPage();

  await user.click(within(page()).getByRole('button', { name: 'Slet Jonas Andersen' }));
  expect(within(page()).getByText('Slet Jonas Andersen? Det kan ikke fortrydes.')).toBeInTheDocument();
  await user.click(within(page()).getByRole('button', { name: 'Ja, slet' }));

  await within(page()).findByRole('button', { name: 'Tilføj ekstern eksaminator' });
  expect(ids).toEqual([externalExaminers.jonas.id]);
  expect(await listedRows()).toEqual([
    ['Hana Park', 'Kukkiwon'],
    ['Lars Østergaard', 'Dansk Taekwondo Forbund'],
  ]);
});

test('deleting can be cancelled, and nothing is sent', async () => {
  const ids = answerDelete(204);
  const { user } = await openPage();

  await user.click(within(page()).getByRole('button', { name: 'Slet Jonas Andersen' }));
  await user.click(within(page()).getByRole('button', { name: 'Annuller' }));

  expect(within(page()).queryByRole('button', { name: 'Ja, slet' })).not.toBeInTheDocument();
  expect(ids).toEqual([]);
  expect(await listedRows()).toHaveLength(3);
});

test('an External Examiner who has examined Graduations is not deleted, and the Admin is told why', async () => {
  answerDelete(409);
  const { user } = await openPage();

  await user.click(within(page()).getByRole('button', { name: 'Slet Hana Park' }));
  await user.click(within(page()).getByRole('button', { name: 'Ja, slet' }));

  expect(await within(page()).findByRole('alert')).toHaveTextContent(
    'Den eksterne eksaminator har eksamineret gradueringer og kan ikke slettes.',
  );
  expect((await listedRows()).map(([name]) => name)).toEqual(['Jonas Andersen', 'Hana Park', 'Lars Østergaard']);
});

test('without External Examiners the Admin is told there are none yet', async () => {
  server.use(...externalExaminerHandlers([]));
  renderApp('/external-examiners', { as: 'admin' });

  expect(await screen.findByText('Der er ingen eksterne eksaminatorer endnu.')).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});
