import { env } from "cloudflare:workers";
import { cookies } from "next/headers";
import { getFamaUser, getSupabaseAccessToken, prepareAccountSignIn, setSupabaseSession, supabaseAuthRequest } from "@/app/system-auth";
import { handlePasskeys } from "@/lib/passkeys-server";
import { isTrustedMutation, requestPublicUrl } from "@/lib/request-security";
import { matchesSignInCompany } from "@/lib/sign-in-company";
import { assertRateLimit, logAudit } from "@/lib/security";

export async function POST(request) {
    return handlePasskeys(request, {
        enabled: env.FAMA_PASSKEYS_ENABLED === "true",
        origin: requestPublicUrl(request).origin,
        trusted: isTrustedMutation,
        cookies,
        async currentAccount() {
            const user = await getFamaUser({ throwOnUnavailable: true });
            if (!user) return null;
            return { id: user.id, token: await getSupabaseAccessToken() };
        },
        rateLimit: (req, action, id) => assertRateLimit(req, `auth_passkeys_${action}`, id ?? "anonymous", 10, 900),
        provider: (path, body, token) => supabaseAuthRequest(path, { method: "POST", body: JSON.stringify(body) }, token),
        getVerifiedUser: (token) => supabaseAuthRequest("/auth/v1/user", { method: "GET" }, token),
        prepareSignIn: prepareAccountSignIn,
        matchesSignInCompany,
        saveSession: setSupabaseSession,
        audit: (actorUserId, action, metadata) => logAudit({
            actorUserId, eventType: action === "passkey_login" ? "login" : "security", entityType: "auth",
            metadata: { action, ...metadata },
        }).catch(() => undefined),
    });
}
