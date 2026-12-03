import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { api } from './memberService';
import { renderApp } from './renderApp';
import { server } from './server';

// Helpers for tests of the Member page (/members/:id).

/** Renders the Member's page as `as` and waits for their name. Resolves with renderApp's result. */
export async function openMember(member, as = 'instructor') {
  const rendered = renderApp(`/members/${member.id}`, { as });
  await screen.findByRole('heading', { level: 2, name: new RegExp(`^${member.firstName} ${member.lastName}`) });
  return rendered;
}

/** The page's section titled `name`, or null. */
export const region = (name) => screen.queryByRole('region', { name });

/** The text a section's details list shows for `term` (e.g. 'Rolle'), or undefined without it. */
export function detailOf(container, term) {
  const terms = within(container).queryAllByRole('term');
  const index = terms.findIndex((element) => element.textContent === term);
  return index < 0 ? undefined : within(container).getAllByRole('definition')[index].textContent;
}

/**
 * Answers POST /members/:id/active of `member` like member-service: by default the Member made
 * Active, with the login's email (or none) and, with a login, the Role member-service sends to
 * Admins and Instructors; `response(email)` answers instead. Resolves with the body text of each.
 */
export function onMakeActive(member, response) {
  const requests = [];
  server.use(
    http.post(api(`/members/${member.id}/active`), async ({ request }) => {
      const body = await request.text();
      requests.push(body);
      const email = body ? JSON.parse(body).email : undefined;
      if (response) return response(email);
      const active = { ...member, status: 'ACTIVE', email: email ?? null };
      return HttpResponse.json(email ? { ...active, role: 'member', setupEmailSent: true } : active);
    }),
  );
  return requests;
}
