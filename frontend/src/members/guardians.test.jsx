import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setBrowserLanguages } from '../test/browser';
import { api, guardianOf, lea, memberHandlers, members } from '../test/memberService';
import { renderApp } from '../test/renderApp';
import { server } from '../test/server';

// Guardians (member-service #45): Lea, a child in Randers, is looked after by Mads.

const guardians = () => screen.findByRole('region', { name: 'Værger' });
const guardianItems = (region) =>
  within(region)
    .queryAllByRole('listitem')
    .map((item) => item.textContent);

// Serves Lea (or `member`, a Lea of another kind) and records the Guardian writes, answering each
// with her updated like member-service would.
function onGuardianWrites(respond, { member = lea } = {}) {
  let current = member;
  const writes = [];
  const all = () => [...Object.values(members), current];
  server.use(
    http.get(api(`/members/${lea.id}`), () => HttpResponse.json(current)),
    ...memberHandlers(all()),
    http.post(api(`/members/${lea.id}/guardians`), async ({ request }) => {
      const { email } = await request.json();
      writes.push({ add: email });
      if (respond) return respond(email);
      const guardian = Object.values(members).find((m) => m.email === email);
      if (!guardian) return new HttpResponse(null, { status: 404 });
      current = { ...current, guardians: [...current.guardians, guardianOf(guardian)] };
      return HttpResponse.json(current, { status: 201 });
    }),
    http.delete(api(`/members/${lea.id}/guardians/:guardianId`), ({ params }) => {
      writes.push({ remove: params.guardianId });
      current = { ...current, guardians: current.guardians.filter((g) => g.id !== params.guardianId) };
      return HttpResponse.json(current);
    }),
  );
  return writes;
}

test.each(['instructor', 'admin'])('an %s sees a Member’s Guardians with their email and phone', async (as) => {
  onGuardianWrites();
  renderApp(`/members/${lea.id}`, { as });

  const region = await guardians();
  const mads = within(region).getByRole('listitem');
  expect(within(mads).getByText('Mads Medlem')).toBeInTheDocument();
  expect(within(mads).getByText('mads@example.com')).toBeInTheDocument();
  expect(within(mads).getByText('12345678')).toBeInTheDocument();
});

test('a Member without Guardians says so', async () => {
  renderApp(`/members/${members.kim.id}`, { as: 'instructor' });

  expect(within(await guardians()).getByText('Ingen værger.')).toBeInTheDocument();
});

test('an Instructor adds a Guardian by email, from any Club', async () => {
  const writes = onGuardianWrites();
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const region = await guardians();
  await user.type(within(region).getByLabelText('Værgens e-mail'), ' ole@example.com ');
  await user.click(within(region).getByRole('button', { name: 'Tilføj værge' }));

  expect(await within(region).findByText('Ole Hansen')).toBeInTheDocument();
  expect(guardianItems(region)).toHaveLength(2);
  expect(within(region).getByLabelText('Værgens e-mail')).toHaveValue('');
  expect(writes).toEqual([{ add: 'ole@example.com' }]);
});

test('an Instructor removes a Guardian', async () => {
  const writes = onGuardianWrites();
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const region = await guardians();
  await user.click(within(region).getByRole('button', { name: 'Fjern Mads Medlem som værge' }));

  expect(await within(region).findByText('Ingen værger.')).toBeInTheDocument();
  expect(writes).toEqual([{ remove: members.mads.id }]);
});

test('adding a Guardian checks the email before anything is sent', async () => {
  const writes = onGuardianWrites();
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const region = await guardians();
  await user.type(within(region).getByLabelText('Værgens e-mail'), 'ole@');
  await user.click(within(region).getByRole('button', { name: 'Tilføj værge' }));

  expect(within(region).getByLabelText('Værgens e-mail')).toHaveAccessibleDescription(
    'Indtast en gyldig e-mail-adresse.',
  );
  expect(writes).toEqual([]);
});

test('an email no Member has says so', async () => {
  onGuardianWrites();
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const region = await guardians();
  await user.type(within(region).getByLabelText('Værgens e-mail'), 'nobody@example.com');
  await user.click(within(region).getByRole('button', { name: 'Tilføj værge' }));

  expect(await within(region).findByRole('alert')).toHaveTextContent('Der findes intet medlem med denne e-mail.');
  expect(within(region).getByLabelText('Værgens e-mail')).toHaveValue('nobody@example.com');
});

test('a Member can’t be their own Guardian', async () => {
  onGuardianWrites(() => new HttpResponse(null, { status: 400 }), { member: { ...lea, email: 'lea@example.com' } });
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const region = await guardians();
  await user.type(within(region).getByLabelText('Værgens e-mail'), 'Lea@Example.com');
  await user.click(within(region).getByRole('button', { name: 'Tilføj værge' }));

  expect(await within(region).findByRole('alert')).toHaveTextContent('Et medlem kan ikke være sin egen værge.');
});

test('an email member-service finds invalid says so', async () => {
  // member-service's @Email check, which the form's is only close to, answers 400 with a violation report.
  onGuardianWrites(() => HttpResponse.json({ title: 'Constraint Violation', status: 400 }, { status: 400 }));
  const { user } = renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const region = await guardians();
  await user.type(within(region).getByLabelText('Værgens e-mail'), 'ole@example.com');
  await user.click(within(region).getByRole('button', { name: 'Tilføj værge' }));

  expect(await within(region).findByRole('alert')).toHaveTextContent('Indtast en gyldig e-mail-adresse.');
});

test('a plain Member sees no Guardians section on a Member record', async () => {
  renderApp(`/members/${members.mads.id}`, { as: 'member' });

  await screen.findByRole('region', { name: 'Personlige oplysninger' });
  expect(screen.queryByRole('region', { name: 'Værger' })).not.toBeInTheDocument();
});

test.each([
  [['en'], 'Guardians', 'Guardian’s email', 'Add Guardian'],
  [['de'], 'Betreuer', 'E-Mail des Betreuers', 'Betreuer hinzufügen'],
])('the Guardians section is translated for %s', async (languages, title, label, button) => {
  setBrowserLanguages(languages);
  onGuardianWrites();
  renderApp(`/members/${lea.id}`, { as: 'instructor' });

  const region = await screen.findByRole('region', { name: title });
  expect(within(region).getByLabelText(label)).toBeInTheDocument();
  expect(within(region).getByRole('button', { name: button })).toBeInTheDocument();
});
