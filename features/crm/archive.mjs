export function isArchived(lead, now = Date.now()) {
    if (["ganho", "perdido"].includes(lead.status)) return false;
    const timestamp = value => value ? Date.parse(String(value).replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)$/, "$1T$2Z")) : NaN;
    const changes = [lead.createdAt, lead.updatedAt, lead.lastContactAt].map(timestamp).filter(Number.isFinite);
    if (!changes.length || now - Math.max(...changes) <= 30 * 86400000) return false;
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });
    const due = lead.followUpAt;
    if (!due) return true;
    if (/^\d{4}-\d\d-\d\d$/.test(due)) return due < today.format(now);
    const next = timestamp(due);
    return Number.isFinite(next) && today.format(next) < today.format(now);
}
