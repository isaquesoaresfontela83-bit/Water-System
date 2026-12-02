import { handlePasskeys } from '../../apps/system/lib/passkeys-server.js';

export const canonicalOrigin = 'https://watersystem.online';
export const passkeyHeader = 'x-water-auth-method';
export const passkeyApiPath = '/api/auth/passkeys';

function responseCookie(name, value, options) {
  return `${name}=${value}; Path=/; Max-Age=${options.maxAge}; Secure; HttpOnly; SameSite=Strict`;
}

export async function livePasskeyHandler(request, deps) {
  const outstanding = [];
  const source = request.headers.get('cookie') ?? '';
  const response = await handlePasskeys(request, {
    ...deps, enabled: true, origin: canonicalOrigin,
    cookies: async () => ({
      get(name) {
        const matches = source.split(';').map(s => s.trim()).filter(s => s.startsWith(name + '='));
        return matches.length === 1 ? { value: matches[0].slice(name.length + 1) } : undefined;
      },
      set(name, value, options) {
        if (!/^[a-f\d:-]*$/i.test(value)) throw Error('Invalid passkey challenge cookie');
        outstanding.push(responseCookie(name, value, options));
      },
    }),
  });
  for (const cookie of outstanding) response.headers.append('Set-Cookie', cookie);
  return response;
}
