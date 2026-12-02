export function canUsePasskeys(register = false) {
    const key = globalThis.PublicKeyCredential;
    const method = register ? "create" : "get";
    const parser = register ? "parseCreationOptionsFromJSON" : "parseRequestOptionsFromJSON";
    return globalThis.isSecureContext && typeof key?.[parser] === "function" &&
        typeof key?.prototype?.toJSON === "function" && typeof globalThis.navigator?.credentials?.[method] === "function";
}

export async function runPasskeyCeremony(register = false, company = "") {
    if (!canUsePasskeys(register))
        throw new Error("Este navegador não oferece suporte a chaves de acesso. Use a senha ou atualize o navegador.");
    const mode = register ? "register" : "login";
    async function send(action, rest = {}) {
        const response = await fetch("/api/auth/passkeys", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: mode + "-" + action, ...rest }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error ?? "Não foi possível usar a chave de acesso.");
        return payload;
    }
    const { challengeId, options } = await send("start");
    let credential;
    try {
        const key = globalThis.PublicKeyCredential;
        credential = register
            ? await navigator.credentials.create({ publicKey: key.parseCreationOptionsFromJSON(options) })
            : await navigator.credentials.get({ publicKey: key.parseRequestOptionsFromJSON(options) });
    } catch (error) {
        if (["NotAllowedError", "AbortError"].includes(error?.name))
            throw new Error("A operação foi cancelada ou não há uma chave disponível neste aparelho.");
        throw new Error("O navegador não conseguiu usar a chave de acesso.");
    }
    if (!credential) throw new Error("Nenhuma chave de acesso foi selecionada.");
    return send("finish", { challengeId, credential: credential.toJSON(), ...(register ? {} : { company }) });
}
