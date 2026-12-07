const env = import.meta.env;

/** Backend origin. In dev, Vite proxies /auth and /api, so it is same-origin. */
export const API_URL =
  env.VITE_API_URL ?? (env.DEV ? '' : 'https://gcal.owenmoogk.com');

/** Absolute URL of a page of this app, e.g. appUrl('link') */
export function appUrl(path = '') {
  return `${window.location.origin}${env.BASE_URL}${path}`;
}

/** The static About and Privacy pages (frontend/public), linked for Google's checks. */
export const ABOUT_URL = `${env.BASE_URL}about/`;
export const PRIVACY_URL = `${env.BASE_URL}privacy/`;
