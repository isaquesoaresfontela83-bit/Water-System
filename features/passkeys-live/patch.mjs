export const releaseBaseline = 'ca6dfd12-9845-49fb-9f42-4ca84b77a07d';
const loginMarker = 'async function aI(e){try{const t=await e.json(),a=String(t.email??';
const entryMarker = 'export default {...liveApp,fetch(request,env,ctx){';

export function patchActiveIndex(source) {
  if (!source.includes('console.error("auth_login_failed"') ||
    !source.includes('a as Rr,b as gn,c as Bi') ||
    !source.includes('f as yn') || !source.includes('h as ja,i as qi') ||
    !source.includes('i as ce') || !source.includes('o as bt') || !source.includes('const i=zn(r)'))
    throw Error('The active authentication bundles do not match the reviewed version');
  if (source.split(loginMarker).length !== 2) throw Error('Cannot locate the original password handler');
  const adapter = `import{livePasskeyHandler as waterLivePasskey,canonicalOrigin as waterPasskeyOrigin,passkeyHeader as waterPasskeySignal}from "./water-passkeys-auth.mjs";
async function waterPasskeyLoginProduction(request){
 if(new URL(request.url).origin!==waterPasskeyOrigin)return Response.json({error:"Origem da solicitação inválida."},{status:403});
 return waterLivePasskey(request,{
  trusted:ot,
  async currentAccount(){const user=await qi({throwOnUnavailable:true});return user?{id:user.id,token:await Rr()}:null},
  rateLimit:(req,action,id)=>ce(req,"auth_passkeys_"+action,id??"anonymous",10,900),
  provider:(path,body,token)=>ja(path,{method:"POST",body:JSON.stringify(body)},token),
  getVerifiedUser:token=>ja("/auth/v1/user",{method:"GET"},token),
  prepareSignIn:Bi,
  async matchesSignInCompany(company,email){
   const k=zn(company),org=M()?await oe("organizations",{name_key:k,status:"active"}):await D().prepare("SELECT id FROM organizations WHERE name_key = ? AND status = 'active' LIMIT 1").bind(k).first();
   if(!org)return false;
   const id=String(org.id);
   return Boolean(M()?await oe("organization_members",{organization_id:id,user_email:email,status:"active"})??await oe("organization_members",{organization_id:id,user_email:email,status:"invited"}):await D().prepare("SELECT id FROM organization_members WHERE organization_id = ? AND user_email = ? AND status IN ('active', 'invited') LIMIT 1").bind(id,email).first());
  },
  saveSession:yn,
  audit:(actorUserId,action,metadata)=>bt({actorUserId,eventType:action==="passkey_login"?"login":"security",entityType:"auth",metadata:{action,...metadata}}).catch(()=>undefined),
 });
}
`;
  return adapter + source.replace(loginMarker, marker => marker.replace('{try{', '{if(e.headers.get(waterPasskeySignal)==="passkey")return waterPasskeyLoginProduction(e);try{'));
}

export function patchActiveEntry(source) {
  if (!source.includes('const liveApp=withHomeWidgets(withSefinWorker(beforeSefin,"system"));') ||
    source.split(entryMarker).length !== 2) throw Error('Unexpected live Worker wrapper');
  return 'import{withPasskeys as waterWrapPasskeys}from "./water-passkeys-overlay.mjs";\n' +
    source.replace(entryMarker, 'export default waterWrapPasskeys({...liveApp,fetch(request,env,ctx){').replace(/return liveApp\.fetch\(request,env,ctx\)\}\};\s*$/, 'return liveApp.fetch(request,env,ctx)}});\n');
}
