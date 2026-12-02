import client from './water-passkeys-client.txt';

const canonical = 'https://watersystem.online';
const javascript = '/assets/water-passkeys-15.23.55b.js';
const signIn = '/entrar/chave-de-acesso';
const register = '/conta/chave-de-acesso';
const apiPath = '/api/auth/passkeys';
const json = (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

function screen(isRegister) {
  const title = isRegister ? 'Cadastrar chave de acesso' : 'Entrar com chave de acesso';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${title} | Water System</title>
  <style>
  *{box-sizing:border-box}body{margin:0;min-height:100vh;background:#eef3f7;color:#122037;font:16px system-ui,sans-serif;display:grid;place-items:center;padding:24px}main{background:white;border:1px solid #c5d5e2;border-radius:20px;padding:clamp(24px,5vw,40px);max-width:470px;width:100%;box-shadow:0 18px 55px #0d2c4217}h1{font-size:clamp(23px,6vw,32px);margin:12px 0}p{line-height:1.5}button,input{font:inherit;border-radius:10px;padding:11px 14px;width:100%}button{border:0;background:#075c8e;color:white;font-weight:650;cursor:pointer}button:disabled{opacity:.6;cursor:wait}input{border:1px solid #8aa2b6;background:transparent;color:inherit;margin:6px 0 12px}a{color:#075c8e}a:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #3e9bd2;outline-offset:2px}.brand{font-size:13px;text-transform:uppercase;letter-spacing:.1em;font-weight:800;color:#075c8e}#water-passkey-feedback{min-height:1.5em}#water-passkey-feedback[data-error=true]{color:#a42724}@media(prefers-color-scheme:dark){body{background:#101923;color:#ecf6ff}main{background:#172738;border-color:#33485a}a,.brand{color:#80ccfa}#water-passkey-feedback[data-error=true]{color:#ffaeaa}}
  </style></head><body><main id="water-passkeys-screen" data-mode="${isRegister ? 'register' : 'login'}"><span class="brand">Water System</span><h1>${title}</h1>
  <p>${isRegister ? 'Use a biometria, o PIN do aparelho ou uma chave de segurança. Você precisa estar conectado à sua conta do Water.' : 'Confirme a entrada com a biometria, o PIN do aparelho ou uma chave de segurança já cadastrada.'}</p>
  ${isRegister ? '' : '<label for="water-passkey-company">Empresa (opcional)</label><input id="water-passkey-company" maxlength="254" autocomplete="organization">'}
  <button id="water-passkey-action" type="button">${title}</button><p id="water-passkey-feedback" aria-live="polite"></p>
  <form id="water-passkey-totp" hidden><label for="water-passkey-code">Código do aplicativo autenticador</label><input id="water-passkey-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" required><button type="submit">Validar código</button></form>
  <p><a href="${isRegister ? '/' : '/entrar'}">${isRegister ? 'Voltar ao Water System' : 'Voltar para entrar com senha'}</a></p></main><script src="${javascript}" defer></script></body></html>`;
}

export function withPasskeys(app) {
  return { ...app, async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const isLive = url.origin === canonical;
    const publicGet = request.method === 'GET' || request.method === 'HEAD';
    // Preview serves the UI and health checks but never authenticates against the production RP.
    if (url.pathname === apiPath) {
      if (!isLive || request.headers.get('origin') !== canonical || !['same-origin', null].includes(request.headers.get('sec-fetch-site')))
        return json({ error:'Origem da solicitação inválida.' }, 403);
      if (request.method !== 'POST') return json({ error:'Método inválido.' }, 405);
      const headers = new Headers(request.headers);
      headers.set('x-water-auth-method','passkey');
      return app.fetch(new Request(new Request(new URL('/api/auth/login', url), request), {headers}), env, ctx);
    }
    if (publicGet && url.pathname === javascript)
      return new Response(request.method === 'HEAD' ? null : client, { headers:{
        'Content-Type':'application/javascript; charset=utf-8', 'Cache-Control':'public, max-age=300',
        'X-Content-Type-Options':'nosniff',
      } });
    if (publicGet && [signIn, register].includes(url.pathname)) {
      if (isLive && url.pathname === register) {
        const headers = new Headers();
        for (const key of ['cookie', 'x-fama-account']) {
          const value = request.headers.get(key);
          if (value) headers.set(key,value);
        }
        const response = await app.fetch(new Request(new URL('/api/auth/session',url),{headers}),env,ctx);
        if (!response.ok || !(await response.json().catch(()=>null))?.authenticated)
          return Response.redirect(new URL('/entrar',url),303);
      }
      return new Response(request.method === 'HEAD' ? null : screen(url.pathname === register), { headers:{
        'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'private, no-store',
        'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'same-origin',
        'X-Robots-Tag':'noindex, nofollow', 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; form-action 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      } });
    }
    const response = await app.fetch(request,env,ctx);
    if (request.method !== 'GET' || !response.ok || !['/entrar','/'].includes(url.pathname) ||
        url.searchParams.get('add_account') === '1' || !response.headers.get('content-type')?.includes('text/html')) return response;
    const result = new HTMLRewriter().on('head',{element(e){e.append(`<script src="${javascript}" defer></script>`,{html:true});}}).transform(response);
    const hdr = new Headers(result.headers);
    hdr.delete('content-length');
    hdr.delete('etag');
    return new Response(result.body,{status:result.status,statusText:result.statusText,headers:hdr});
  } };
}
