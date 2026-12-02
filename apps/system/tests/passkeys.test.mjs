import assert from "node:assert/strict";
import { test } from "node:test";
import { handlePasskeys } from "../lib/passkeys-server.js";

const origin = "https://water.example.test";
const challengeId = "01234567-0123-4567-89ab-012345678901";
const credential = { id: "credential-id", type: "public-key", response: { clientDataJSON: "AQ" } };

function fixture(overrides = {}) {
    const log = [];
    const stored = new Map();
    const deps = {
        enabled: true, origin, trusted: () => true,
        cookies: async () => ({
            get: (name) => stored.get(name),
            set: (name, value, options) => {
                if (options.maxAge) stored.set(name, { value, options });
                else stored.delete(name);
            },
        }),
        currentAccount: async () => ({ id: "account", token: "existing-token" }),
        rateLimit: async (...args) => { log.push(["rate", ...args.slice(1)]); },
        provider: async (path, body, token) => {
            log.push(["provider", path, body, token]);
            return path.endsWith("/options") ? { challenge_id: challengeId, options: { challenge: "AQ" } }
                : path.includes("registration") ? { id: "new-passkey" }
                : { access_token: "private-access", refresh_token: "private-refresh", user: { id: "untrusted-shape" } };
        },
        getVerifiedUser: async (token) => {
            assert.equal(token, "private-access");
            return { id: "verified", email: "verified@example.test", factors: [] };
        },
        prepareSignIn: async (email) => { log.push(["prepare", email]); },
        saveSession: async (session, pending) => { log.push(["save", session.access_token, pending]); },
        audit: async (...args) => { log.push(["audit", ...args]); },
        ...overrides,
    };
    async function post(body, from = origin) {
        const headers = { "Content-Type": "application/json", ...(from ? { Origin: from } : {}) };
        return handlePasskeys(new Request(origin + "/api/auth/passkeys", {
            headers, method: "POST", body: JSON.stringify(body),
        }), deps);
    }
    return { post, log, stored };
}

test("the feature flag blocks all WebAuthn activity by default", async () => {
    const { post, log } = fixture({ enabled: false });
    assert.equal((await post({ action: "login-start" })).status, 404);
    assert.deepEqual(log, []);
});

test("cross-origin and missing-origin requests do not reach the provider", async () => {
    const { post, log } = fixture();
    assert.equal((await post({ action: "login-start" }, "https://evil.example.test")).status, 403);
    assert.equal((await post({ action: "login-start" }, "")).status, 403);
    assert.deepEqual(log, []);
});

test("oversized and unknown action requests are rejected before provider I/O", async () => {
    const { post, log } = fixture();
    assert.equal((await post({ action: "login-start", data: "a".repeat(65536) })).status, 400);
    assert.equal((await post({ action: "constructor" })).status, 400);
    assert.deepEqual(log, []);
});

test("sign-in requires the browser's issued challenge and returns no session tokens", async () => {
    const { post, log, stored } = fixture();
    assert.equal((await post({ action: "login-finish", challengeId, credential })).status, 400);
    const start = await post({ action: "login-start" });
    assert.equal(start.headers.get("cache-control"), "no-store");
    assert.deepEqual(await start.json(), { challengeId, options: { challenge: "AQ" } });
    const cookie = stored.get("__Host-water-passkey-login");
    assert.equal(cookie.options.httpOnly, true);
    assert.equal(cookie.options.secure, true);
    assert.equal(cookie.options.sameSite, "strict");
    const result = await post({ action: "login-finish", challengeId, credential });
    assert.deepEqual(await result.json(), { authenticated: true, requiresMfa: false, factorId: null });
    assert.deepEqual(log.find(row => row[0] === "prepare"), ["prepare", "verified@example.test"]);
    assert.deepEqual(log.find(row => row[0] === "save"), ["save", "private-access", false]);
    assert.equal((await post({ action: "login-finish", challengeId, credential })).status, 400);
});

test("verified TOTP remains mandatory and other verified factors are not bypassed", async () => {
    for (const factor_type of ["totp", "phone"]) {
        const { post, log } = fixture({ getVerifiedUser: async () => ({
            id: "verified", email: "verified@example.test", factors: [{ factor_type, id: "factor", status: "verified" }],
        }) });
        await post({ action: "login-start" });
        const result = await post({ action: "login-finish", challengeId, credential });
        if (factor_type === "totp") {
            assert.deepEqual(await result.json(), { authenticated: false, requiresMfa: true, factorId: "factor" });
            assert.deepEqual(log.find(row => row[0] === "save"), ["save", "private-access", true]);
        } else {
            assert.equal(result.status, 403);
            assert.equal(log.some(row => row[0] === "save"), false);
        }
    }
});

test("registration is session-bound and the authenticated credential never leaves the server", async () => {
    const loggedOut = fixture({ currentAccount: async () => null });
    assert.equal((await loggedOut.post({ action: "register-start" })).status, 401);
    assert.deepEqual(loggedOut.log, []);
    let id = "account";
    const { post, log } = fixture({ currentAccount: async () => ({ id, token: "existing-token" }) });
    await post({ action: "register-start" });
    id = "different-account";
    assert.equal((await post({ action: "register-finish", challengeId, credential })).status, 400);
    id = "account";
    const result = await post({ action: "register-finish", challengeId, credential });
    assert.deepEqual(await result.json(), { registered: true });
    assert.deepEqual(log.filter(row => row[0] === "provider"),
        [["provider", "/auth/v1/passkeys/registration/options", {}, "existing-token"],
         ["provider", "/auth/v1/passkeys/registration/verify", { challenge_id: challengeId, credential }, "existing-token"]]);
});

test("server-side account limit and disabled provider produce fallback responses instead of sessions", async () => {
    const full = fixture({ prepareSignIn: async () => { throw Object.assign(new Error("internal"), { code: "ACCOUNT_LIMIT" }); } });
    await full.post({ action: "login-start" });
    assert.equal((await full.post({ action: "login-finish", challengeId, credential })).status, 409);
    assert.equal(full.log.some(row => row[0] === "save"), false);
    const off = fixture({ provider: async () => { throw Object.assign(new Error("internal"), { code: "passkey_disabled", status: 400 }); } });
    assert.equal((await off.post({ action: "login-start" })).status, 404);
});

test("a company provided at login is checked against verified identity before cookies are issued", async () => {
    const { post, log } = fixture({ matchesSignInCompany: async (company, email) => {
        assert.equal(company, "Outra empresa");
        assert.equal(email, "verified@example.test");
        return false;
    } });
    await post({ action: "login-start" });
    assert.equal((await post({ action: "login-finish", challengeId, credential, company: "Outra empresa" })).status, 401);
    assert.equal(log.some(row => row[0] === "save"), false);
});

test("client uses native WebAuthn and stops before verification when the user cancels", async (t) => {
    const { runPasskeyCeremony } = await import("../lib/passkeys-client.js");
    class Key {
        static parseRequestOptionsFromJSON(options) { return { native: options }; }
        static parseCreationOptionsFromJSON(options) { return { native: options }; }
        toJSON() { return credential; }
    }
    for (const [name, value] of Object.entries({ isSecureContext: true, PublicKeyCredential: Key })) {
        const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
        Object.defineProperty(globalThis, name, { configurable: true, value });
        t.after(() => descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]);
    }
    const calls = [];
    t.mock.method(globalThis, "fetch", async (relative, init) => {
        const body = JSON.parse(init.body);
        calls.push([relative, body]);
        return Response.json(body.action.endsWith("-start")
            ? { challengeId, options: { challenge: "AQ" } }
            : { authenticated: true });
    });
    const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis.navigator, "credentials");
    let cancel = false;
    Object.defineProperty(globalThis.navigator, "credentials", { configurable: true, value: {
        async get(options) {
            assert.deepEqual(options, { publicKey: { native: { challenge: "AQ" } } });
            if (cancel) throw new DOMException("cancelled", "NotAllowedError");
            return new Key();
        },
    } });
    t.after(() => navigatorDescriptor ? Object.defineProperty(globalThis.navigator, "credentials", navigatorDescriptor) : delete globalThis.navigator.credentials);
    assert.deepEqual(await runPasskeyCeremony(false, "Empresa"), { authenticated: true });
    assert.deepEqual(calls[1], ["/api/auth/passkeys", { action: "login-finish", challengeId, credential, company: "Empresa" }]);
    cancel = true;
    await assert.rejects(runPasskeyCeremony(), /cancelada/);
    assert.equal(calls.length, 3);
});
