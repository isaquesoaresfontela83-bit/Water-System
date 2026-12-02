export const VERSION = '15.23.12';
export const RELEASE = '2026-11-19-visible-app-motion-01';
export const PREFIX = '/assets/fama-motion-15.23.12/';
export const PERFORMANCE_CSS_PATH = '/assets/water-workspace-15.23.55.css';

export function withPremiumMotion(app, resources, workspaceCss) {
  const stylesheet = {
    type: 'text/css',
    body: resources[PREFIX + 'styles.css'].body + '\n' + workspaceCss,
  };

  return {
    ...app,
    async fetch(request, env, ctx) {
      const path = new URL(request.url).pathname;
      const readable = request.method === 'GET' || request.method === 'HEAD';
      const resource = path === PERFORMANCE_CSS_PATH ? stylesheet :
        Object.hasOwn(resources, path) ? resources[path] : null;
      if (readable && resource) {
        return new Response(request.method === 'HEAD' ? null : resource.body, { headers: {
          'Content-Type': resource.type + '; charset=utf-8',
          'Cache-Control': 'public,max-age=31536000,immutable',
          'X-Content-Type-Options': 'nosniff',
        } });
      }

      const response = await app.fetch(request, env, ctx);
      if (request.method === 'GET' && path === '/api/health' && response.ok) {
        const headers = new Headers(response.headers);
        for (const name of ['content-length', 'content-encoding', 'etag']) headers.delete(name);
        headers.set('Cache-Control', 'no-store');
        return Response.json({ ...await response.json(), version: VERSION, release: RELEASE, releaseId: RELEASE },
          { status: response.status, headers });
      }
      if (request.method !== 'GET' || !response.ok ||
          !response.headers.get('Content-Type')?.includes('text/html')) return response;

      const rewritten = new HTMLRewriter().on('head', {
        element(head) {
          head.append(`<link rel="stylesheet" href="${PERFORMANCE_CSS_PATH}" data-fama-premium-motion>`, { html: true });
        },
      }).transform(response);
      const headers = new Headers(rewritten.headers);
      for (const name of ['content-length', 'content-encoding', 'etag']) headers.delete(name);
      headers.set('Cache-Control', 'private,no-store');
      return new Response(rewritten.body, { status: rewritten.status, statusText: rewritten.statusText, headers });
    },
  };
}
