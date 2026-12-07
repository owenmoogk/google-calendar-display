import type { PairStart } from '@gcal/shared';
import { parseResponse } from 'hono/client';

import { API_URL } from '@global/config';

import { client, errorStatus } from './client';

export async function getMe() {
  try {
    return {
      status: 'signedIn' as const,
      me: await parseResponse(client.auth.me.$get()),
    };
  } catch (error) {
    if (errorStatus(error) === 401) {
      return { status: 'anonymous' as const };
    }
    // Network error or 5xx: the backend is unreachable.
    return { status: 'offline' as const };
  }
}

export type MeResult = Awaited<ReturnType<typeof getMe>>;

export function loginUrl(returnTo = window.location.href) {
  return `${API_URL}/auth/login?returnTo=${encodeURIComponent(returnTo)}`;
}

export async function logout() {
  await parseResponse(client.auth.logout.$post());
}

/** Asks for a code to show on this display. */
export async function startPairing(): Promise<PairStart> {
  return parseResponse(client.auth.pair.$post());
}

export async function pairingStatus(pairId: string) {
  return parseResponse(client.auth.pair[':pairId'].$get({ param: { pairId } }));
}

/** Links the display showing `code` to the signed-in account. */
export async function approvePairing(code: string) {
  await parseResponse(client.auth.pair.approve.$post({ json: { code } }));
}
