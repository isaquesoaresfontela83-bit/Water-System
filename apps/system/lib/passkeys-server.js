const actions = {
    "login-start": "/authentication/options",
    "login-finish": "/authentication/verify",
    "register-start": "/registration/options",
    "register-finish": "/registration/verify",
};
const challengePattern = /^[a-f0-9-]{36}$/i;
const challengeCookie = (register) => `__Host-water-passkey-${register ? "register" : "login"}`;
const limitBytes = 64 * 1024;

function reply(body, status = 200) {
    return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function readRequest(request) {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "") || !request.body)
        throw new Error("invalid body");
    const reader = request.body.getReader();
    const chunks = [];
    let length = 0;
    try {
        for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            length += value.byteLength;
            if (length > limitBytes) {
                await reader.cancel();
                throw new Error("body too large");
            }
            chunks.push(value);
        }
    } finally {
        reader.releaseLock();
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder().decode(bytes));
}

export async function handlePasskeys(request, deps) {
    if (!deps.enabled) return reply({ error: "As chaves de acesso ainda não estão disponíveis." }, 404);
    if (request.headers.get("origin") !== deps.origin || !deps.trusted(request))
        return reply({ error: "Origem da solicitação inválida." }, 403);
    let body;
    try {
        body = await readRequest(request);
    } catch {
        return reply({ error: "Solicitação inválida." }, 400);
    }
    if (!body || typeof body.action !== "string" || !Object.hasOwn(actions, body.action))
        return reply({ error: "Ação inválida." }, 400);
    const { action } = body;
    const register = action.startsWith("register");
    const start = action.endsWith("-start");
    const name = challengeCookie(register);
    const cookieOptions = { httpOnly: true, secure: true, sameSite: "strict", path: "/" };
    try {
        const account = register ? await deps.currentAccount() : null;
        if (register && !account?.token) return reply({ error: "Entre na sua conta para cadastrar uma chave." }, 401);
        const path = "/auth/v1/passkeys" + actions[action];
        await deps.rateLimit(request, action, account?.id);
        const cookies = await deps.cookies();
        if (start) {
            const challenge = await deps.provider(path, {}, account?.token);
            if (!challengePattern.test(challenge?.challenge_id ?? "") || !challenge?.options?.challenge)
                return reply({ error: "O serviço não enviou um desafio válido." }, 503);
            cookies.set(name, `${challenge.challenge_id}:${account?.id ?? ""}`, { ...cookieOptions, maxAge: 300 });
            return reply({ challengeId: challenge.challenge_id, options: challenge.options });
        }
        if (typeof body.challengeId !== "string" || !challengePattern.test(body.challengeId) ||
            cookies.get(name)?.value !== `${body.challengeId}:${account?.id ?? ""}` ||
            !body.credential || body.credential.type !== "public-key" || typeof body.credential.id !== "string" ||
            !body.credential.response?.clientDataJSON) {
            return reply({ error: "Inicie uma nova tentativa de chave de acesso." }, 400);
        }
        cookies.set(name, "", { ...cookieOptions, maxAge: 0 });
        const result = await deps.provider(path, { challenge_id: body.challengeId, credential: body.credential }, account?.token);
        if (register) {
            if (!result?.id) return reply({ error: "O Supabase não confirmou o cadastro da chave." }, 503);
            await deps.audit(account.id, "passkey_registered");
            return reply({ registered: true });
        }
        if (!result?.access_token || !result?.refresh_token)
            return reply({ error: "O Supabase não confirmou uma sessão." }, 503);
        const user = await deps.getVerifiedUser(result.access_token);
        if (!user?.id || !user.email) return reply({ error: "A sessão não pôde ser confirmada." }, 401);
        const email = user.email.trim().toLowerCase();
        const company = typeof body.company === "string" ? body.company.trim() : "";
        if (company && (company.length > 254 || !(await deps.matchesSignInCompany(company, email))))
            return reply({ error: "A chave não pertence a uma conta da empresa informada." }, 401);
        await deps.prepareSignIn(email);
        const factors = (user.factors ?? []).filter(factor => factor.status === "verified");
        const totp = factors.find(factor => factor.factor_type === "totp");
        // A passkey is an alternative first factor, not permission to skip configured MFA.
        if (factors.length && !totp) return reply({ error: "Use a senha e a verificação da sua conta para entrar." }, 403);
        await deps.saveSession(result, !!totp);
        await deps.audit(user.id, "passkey_login", { mfa_required: !!totp });
        return reply({ authenticated: !totp, requiresMfa: !!totp, factorId: totp?.id ?? null });
    } catch (error) {
        const code = error?.code;
        if (code === "passkey_disabled" || error?.status === 404)
            return reply({ error: "As chaves de acesso ainda não estão disponíveis. Use sua senha para entrar." }, 404);
        if (code === "ACCOUNT_LIMIT")
            return reply({ error: "Duas contas já estão conectadas. Remova uma para adicionar outra." }, 409);
        if (error?.status === 429)
            return reply({ error: "Muitas tentativas. Aguarde um pouco e tente novamente." }, 429);
        if (typeof error?.status === "number" && error.status < 500)
            return reply({ error: "Não foi possível confirmar a chave. Tente novamente ou use sua senha." }, 400);
        return reply({ error: "Serviço de chaves de acesso indisponível no momento." }, 503);
    }
}
