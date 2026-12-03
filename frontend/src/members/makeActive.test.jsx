import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import {
  api,
  formerMembers,
  memberHandlers,
  members,
  membersWithFormer,
  setupEmailHandler,
} from '../test/memberService';
import { onMakeActive, openMember, region } from '../test/memberPage';
import { server } from '../test/server';

// Making a Former Member Active again (wandyhwarang#46, member-service #75):
// POST /members/:id/active, no body without a login, { email } with one.

const { bent, karen } = formerMembers;

beforeEach(() => server.use(...memberHandlers(membersWithFormer)));

test('an Instructor makes a Former Member without an email Active, without a login', async () => {
  const requests = onMakeActive(karen);
  const { user } = await openMember(karen, 'instructor');

  const section = region('Gør aktiv');
  await user.click(within(section).getByRole('button', { name: 'Gør aktiv' }));

  expect(await screen.findByRole('status')).toHaveTextContent('Karen Dahl er aktivt medlem igen.');
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/^Karen Dahl$/);
  expect(region('Gør aktiv')).not.toBeInTheDocument();
  expect(within(region('Login')).getByText('Karen Dahl har ikke noget login.')).toBeInTheDocument();
  expect(region('Værger')).toBeInTheDocument();
  expect(requests).toEqual(['']);
});

test.each(['instructor', 'admin'])(
  'an %s makes a Former Member Active with a login, from the stored email, edited',
  async (as) => {
    const requests = onMakeActive(bent);
    const { user } = await openMember(bent, as);

    const section = region('Gør aktiv');
    await user.click(within(section).getByRole('checkbox', { name: 'Giv login' }));
    const field = within(section).getByLabelText('E-mail');
    expect(field).toHaveValue('bent.holm@example.com');
    await user.clear(field);
    await user.type(field, 'bent@example.org');
    await user.click(within(section).getByRole('button', { name: 'Gør aktiv' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Bent Holm er aktivt medlem igen og har fået et login. Der er sendt en e-mail til bent@example.org om at vælge en adgangskode.',
    );
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/^Bent Holm$/);
    const personal = region('Personlige oplysninger');
    expect(within(personal).getByText('bent@example.org')).toBeInTheDocument();
    expect(within(personal).getByText('Medlem')).toBeInTheDocument();
    expect(region('Opsætningsmail')).toBeInTheDocument();
    expect(region('Værger')).toBeInTheDocument();
    expect(region('Login')).not.toBeInTheDocument();
    expect(requests).toEqual([JSON.stringify({ email: 'bent@example.org' })]);
  },
);

test('making a Member Active with a login whose Setup Email failed says so, and it can be sent again', async () => {
  onMakeActive(bent, (email) =>
    HttpResponse.json({ ...bent, status: 'ACTIVE', email, role: 'member', setupEmailSent: false }),
  );
  const sent = [];
  server.use(setupEmailHandler(sent));
  const { user } = await openMember(bent, 'instructor');

  const section = region('Gør aktiv');
  await user.click(within(section).getByRole('checkbox', { name: 'Giv login' }));
  await user.click(within(section).getByRole('button', { name: 'Gør aktiv' }));

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Bent Holm er aktivt medlem igen og har fået et login, men opsætningsmailen til bent.holm@example.com kunne ikke sendes. Send den igen med »Send opsætningsmail igen«.',
  );
  const setupEmail = region('Opsætningsmail');
  await user.click(within(setupEmail).getByRole('button', { name: 'Send opsætningsmail igen' }));
  expect(await within(setupEmail).findByRole('status')).toHaveTextContent(
    'Opsætningsmailen er sendt til bent.holm@example.com.',
  );
  expect(sent).toEqual([{ id: bent.id, body: '' }]);
});

test('without a login, it says the stored email will be cleared', async () => {
  const requests = onMakeActive(bent);
  const { user } = await openMember(bent, 'instructor');

  const section = region('Gør aktiv');
  expect(
    within(section).getByText('Uden login bliver den gemte e-mail (bent.holm@example.com) slettet.'),
  ).toBeInTheDocument();
  await user.click(within(section).getByRole('checkbox', { name: 'Giv login' }));
  expect(within(section).queryByText(/bliver den gemte e-mail/)).not.toBeInTheDocument();
  await user.click(within(section).getByRole('checkbox', { name: 'Giv login' }));
  await user.click(within(section).getByRole('button', { name: 'Gør aktiv' }));

  expect(await screen.findByRole('status')).toHaveTextContent('Bent Holm er aktivt medlem igen.');
  expect(within(region('Personlige oplysninger')).queryByText('bent.holm@example.com')).not.toBeInTheDocument();
  expect(region('Login')).toBeInTheDocument();
  expect(requests).toEqual(['']);
});

test('a 409 (email in use, or already Active) is shown, and the Member stays Former', async () => {
  onMakeActive(bent, () => HttpResponse.json({ message: 'Email already in use' }, { status: 409 }));
  const { user } = await openMember(bent, 'admin');

  const section = region('Gør aktiv');
  await user.click(within(section).getByRole('checkbox', { name: 'Giv login' }));
  await user.click(within(section).getByRole('button', { name: 'Gør aktiv' }));

  expect(await within(section).findByRole('alert')).toHaveTextContent(
    'Medlemmet er allerede aktivt, eller e-mailen er i brug af en anden.',
  );
  expect(screen.queryByText('Email already in use')).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Bent HolmTidligere medlem');
});

test('a login needs a valid email, checked before anything is sent', async () => {
  const requests = onMakeActive(bent);
  const { user } = await openMember(bent, 'instructor');

  const section = region('Gør aktiv');
  await user.click(within(section).getByRole('checkbox', { name: 'Giv login' }));
  const field = within(section).getByLabelText('E-mail');
  await user.clear(field);
  await user.click(within(section).getByRole('button', { name: 'Gør aktiv' }));
  expect(field).toHaveAccessibleDescription('Skal udfyldes.');
  await user.type(field, 'bent@');
  await user.click(within(section).getByRole('button', { name: 'Gør aktiv' }));
  expect(field).toHaveAccessibleDescription('Indtast en gyldig e-mail-adresse.');
  expect(requests).toEqual([]);
});

test.each(['instructor', 'admin'])('an %s is not offered to make an Active Member Active', async (as) => {
  await openMember(members.mads, as);
  expect(region('Gør aktiv')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Gør aktiv' })).not.toBeInTheDocument();
});

test('a Member made Active and then marked as Former again is offered Make Active, not the old notice', async () => {
  onMakeActive(karen);
  server.use(
    http.post(api(`/members/${karen.id}/former`), () => HttpResponse.json({ ...karen, status: 'FORMER', email: null })),
  );
  const { user } = await openMember(karen, 'instructor');

  await user.click(within(region('Gør aktiv')).getByRole('button', { name: 'Gør aktiv' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Karen Dahl er aktivt medlem igen.');
  await user.click(screen.getByRole('button', { name: 'Markér som tidligere medlem' }));
  await user.click(screen.getByRole('button', { name: 'Ja, markér som tidligere medlem' }));

  expect(await screen.findByRole('heading', { level: 2, name: 'Karen DahlTidligere medlem' })).toBeInTheDocument();
  expect(screen.queryByText('Karen Dahl er aktivt medlem igen.')).not.toBeInTheDocument();
  const section = region('Gør aktiv');
  expect(within(section).getByRole('checkbox', { name: 'Giv login' })).not.toBeChecked();
  expect(within(section).getByRole('button', { name: 'Gør aktiv' })).toBeInTheDocument();
});
