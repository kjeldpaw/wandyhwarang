import { screen, within } from '@testing-library/react';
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
