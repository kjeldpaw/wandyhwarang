import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { api, belts, externalExaminers, graduations, lea, memberHandlers, members } from '../test/memberService';
import { renderApp } from '../test/renderApp';
import { server } from '../test/server';

// External Examiners on Graduations (wandyhwarang#37): picked like Members, shown with their affiliation.

const { hana, jonas } = externalExaminers;
const section = () => screen.getByRole('region', { name: 'Bælte og gradueringer' });

function historyRows() {
  const table = within(section()).getByRole('table', { name: 'Gradueringer' });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell').slice(0, 3).map((cell) => cell.textContent));
}

test('an Instructor picks a Member and an External Examiner, labelled with affiliation or Ekstern', async () => {
  const kim = members.kim;
  let body;
  server.use(
    http.post(api(`/members/${kim.id}/graduation`), async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(
        { ...kim, graduation: graduations({ date: body.date, belt: belts.kup10, graduatedBy: [members.ole, hana] }) },
        { status: 201 },
      );
    }),
  );
  const { user } = renderApp(`/members/${kim.id}`, { as: 'instructor' });
  await screen.findByRole('heading', { level: 2, name: 'Kim Larsen' });

  await user.click(within(section()).getByRole('button', { name: 'Tilføj graduering' }));
  const form = await screen.findByRole('form', { name: 'Ny graduering' });
  await user.type(within(form).getByLabelText('Dato'), '2024-06-01');
  await user.selectOptions(await within(form).findByLabelText('Bælte'), '10. Kup');

  // "an" matches Members and External Examiners, in one list by last name.
  await user.type(within(form).getByLabelText('Søg eksaminator'), 'an');
  const results = await within(form).findByRole('list', { name: 'Søgeresultater' });
  expect(within(results).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    'Anne Admin',
    'Jonas Andersen (Ekstern)',
    'Ole Hansen',
    'Hana Park (Kukkiwon)',
  ]);
  await user.click(within(results).getByRole('button', { name: 'Hana Park (Kukkiwon)' }));
  await user.type(within(form).getByLabelText('Søg eksaminator'), 'ole');
  await user.click(
    await within(await within(form).findByRole('list', { name: 'Søgeresultater' })).findByRole('button', {
      name: 'Ole Hansen',
    }),
  );
  const chosen = within(form).getByRole('list', { name: 'Valgte eksaminatorer' });
  expect(within(chosen).getAllByRole('listitem').map((item) => item.firstChild.textContent)).toEqual([
    'Ole Hansen',
    'Hana Park (Kukkiwon)',
  ]);
  await user.click(within(form).getByRole('button', { name: 'Gem' }));

  expect(await within(section()).findByText('Nuværende bælte: 10. Kup')).toBeInTheDocument();
  expect(body).toEqual({ date: '2024-06-01', beltId: belts.kup10.id, graduatedBy: [hana.id, members.ole.id] });
  expect(historyRows()).toEqual([['1. juni 2024', '10. Kup', 'Ole Hansen, Hana Park (Kukkiwon)']]);
});

// Mads examined by Ida and Jonas (no affiliation), and Lea, whom Mads looks after, by Hana.
const madsExaminedByJonas = {
  ...members.mads,
  graduation: graduations({ date: '2024-05-01', belt: belts.kup8, graduatedBy: [jonas, members.ida] }),
};
const leaExaminedByHana = {
  ...lea,
  graduation: graduations({ date: '2025-03-01', belt: belts.kup10, graduatedBy: [hana] }),
};
const serveExamined = () =>
  server.use(
    ...memberHandlers([
      ...Object.values(members).filter((m) => m.id !== members.mads.id),
      madsExaminedByJonas,
      leaExaminedByHana,
    ]),
  );

test('an Admin sees External Examiners in a Member’s Graduation history', async () => {
  serveExamined();
  renderApp(`/members/${members.mads.id}`, { as: 'admin' });
  await screen.findByRole('heading', { level: 2, name: 'Mads Medlem' });

  expect(historyRows()).toEqual([['1. maj 2024', '8. Kup', 'Jonas Andersen (Ekstern), Ida Instruktør']]);
});

test('a plain Member sees External Examiners on their own Profile, and on a looked-after Profile', async () => {
  serveExamined();
  const { user } = renderApp('/profile', { as: 'member' });
  await screen.findByRole('heading', { level: 2, name: 'Mads Medlem' });

  expect(historyRows()).toEqual([['1. maj 2024', '8. Kup', 'Jonas Andersen (Ekstern), Ida Instruktør']]);

  await user.click(screen.getByRole('link', { name: 'Lea Lund' }));
  await screen.findByRole('heading', { level: 2, name: 'Lea Lund' });
  expect(historyRows()).toEqual([['1. marts 2025', '10. Kup', 'Hana Park (Kukkiwon)']]);
});

test.each([
  ['English', 'Jonas Andersen (External), Ida Instruktør'],
  ['Deutsch', 'Jonas Andersen (Extern), Ida Instruktør'],
])('in %s an External Examiner without affiliation is marked as external', async (language, examiners) => {
  serveExamined();
  const { user } = renderApp('/profile', { as: 'member' });
  await screen.findByRole('heading', { level: 2, name: 'Mads Medlem' });

  await user.selectOptions(screen.getByLabelText('Sprog'), language);

  const graduationsRegion = await screen.findByRole('region', { name: /Graduation|Graduierung|Gürtel|Belt/ });
  const table = within(graduationsRegion).getByRole('table');
  expect(within(table).getByText(examiners)).toBeInTheDocument();
});
