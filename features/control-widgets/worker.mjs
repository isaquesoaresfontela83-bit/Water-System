import { createHomeWidgets } from "../home-widgets/client.mjs";
import { controlWidgets, patchControlOverview } from "./overview.mjs";

const original = "/assets/control-app-Q6yPou2Z.js";
const published = "/assets/control-app-widget-touch-15.23.48.js";
const endpoint = "/api/control/home-widgets";
const ids = new Set(controlWidgets.map(([id]) => id));
const reply = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function preferences(app, request, env, context) {
    if (!["GET", "POST"].includes(request.method)) return reply({}, 405);
    if (request.method === "POST" && request.headers.get("Origin") !== new URL(request.url).origin)
        return reply({}, 403);
    const session = await app.fetch(new Request(new URL("/api/auth/session", request.url), {
        headers: { Cookie: request.headers.get("Cookie") || "", Accept: "application/json" },
    }), env, context);
    if (!session.ok) return reply({}, session.status >= 400 ? session.status : 401);
    const user = await session.json();
    if (user.authenticated !== true || typeof user.email !== "string" || !user.email.trim()) return reply({}, 403);
    const account = user.email.trim().toLowerCase();
    if (request.method === "GET") {
        const row = await env.DB.prepare("SELECT layout FROM control_home_widget_preferences WHERE account = ?").bind(account).first();
        return reply(row ? JSON.parse(row.layout) : { hidden: [], sizes: null });
    }
    if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") return reply({}, 415);
    const reader = request.body?.getReader();
    if (!reader) return reply({}, 400);
    const bytes = new Uint8Array(2048);
    let count = 0;
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (count + value.length > bytes.length) { await reader.cancel(); return reply({}, 413); }
            bytes.set(value, count);
            count += value.length;
        }
    } finally { reader.releaseLock(); }
    let body;
    try { body = JSON.parse(new TextDecoder().decode(bytes.subarray(0, count))); }
    catch { return reply({}, 400); }
    const hidden = body?.hidden, sizes = body?.sizes;
    if (!Array.isArray(hidden) || hidden.length > ids.size || hidden.some(id => !ids.has(id)) ||
        (sizes !== null && (!sizes || typeof sizes !== "object" || Array.isArray(sizes) ||
            Object.entries(sizes).some(([id, value]) => !ids.has(id) || !["small","medium","large"].includes(value)))))
        return reply({}, 400);
    const layout = { hidden: [...new Set(hidden)], sizes };
    await env.DB.prepare("INSERT INTO control_home_widget_preferences(account, layout) VALUES(?, ?) ON CONFLICT(account) DO UPDATE SET layout=excluded.layout")
        .bind(account, JSON.stringify(layout)).run();
    return reply(layout);
}

export function withControlWidgets(app) {
    return { ...app, async fetch(request, env, context) {
        const url = new URL(request.url);
        if (url.pathname === endpoint) {
            try { return await preferences(app, request, env, context); }
            catch { return reply({ error: "Não foi possível acessar o layout." }, 503); }
        }
        if (url.pathname === published && ["GET","HEAD"].includes(request.method)) {
            url.pathname = original;
            const response = await app.fetch(new Request(url, { method: "GET" }), env, context);
            if (!response.ok) return response;
            return new Response(request.method === "HEAD" ? null : patchControlOverview(await response.text(), createHomeWidgets),
                { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public,max-age=31536000,immutable" } });
        }
        const response = await app.fetch(request, env, context);
        if (request.method !== "GET" || !response.ok ||
            !response.headers.get("Content-Type")?.includes("text/html")) return response;
        const imports = Object.fromEntries(["", "?fama-plan=plans-15173-1", "?fama-plan=paid-only-15.23.10"]
            .map(query => [original + query, published]));
        return new HTMLRewriter().on("head", { element(head) {
            head.prepend('<script type="importmap">' + JSON.stringify({ imports }) + '</script>', { html: true });
        }}).transform(response);
    } };
}
