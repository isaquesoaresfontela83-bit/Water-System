import { normalizeCompanyName } from "@/lib/plans";
import { database } from "@/lib/database";
import { selectOne, usesSupabase } from "@/lib/supabase";

export async function matchesSignInCompany(company, email) {
    const key = normalizeCompanyName(company);
    const organization = usesSupabase()
        ? await selectOne("organizations", { name_key: key, status: "active" })
        : await database().prepare("SELECT id FROM organizations WHERE name_key = ? AND status = 'active' LIMIT 1").bind(key).first();
    if (!organization) return false;
    const member = usesSupabase()
        ? (await selectOne("organization_members", { organization_id: String(organization.id), user_email: email, status: "active" })
            ?? await selectOne("organization_members", { organization_id: String(organization.id), user_email: email, status: "invited" }))
        : await database().prepare("SELECT id FROM organization_members WHERE organization_id = ? AND user_email = ? AND status IN ('active', 'invited') LIMIT 1").bind(String(organization.id), email).first();
    return Boolean(member);
}
