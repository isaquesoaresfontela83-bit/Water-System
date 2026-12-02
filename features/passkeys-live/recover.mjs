export function recoverBaseline(index, entry, tenant, release, installedPatches) {
  const once = (source,before,after) => {
    if (source.split(before).length!==2) throw Error('Unexpected release marker: '+before.slice(0,100));
    return source.replace(before,()=>after);
  };
  const indexStart=index.indexOf('import{handleHomeWidgets as waterHandleHomeWidgets}');
  if (!index.startsWith('import{livePasskeyHandler as waterLivePasskey,')||indexStart<0) throw Error('Passkey alpha was not the last version uploaded');
  const originalIndex56=once(index.slice(indexStart),
    'async function aI(e){if(e.headers.get(waterPasskeySignal)==="passkey")return waterPasskeyLoginProduction(e);try{',
    'async function aI(e){try{');
  const originalEntry=once(once(once(entry,
    'import{withPasskeys as waterWrapPasskeys}from "./water-passkeys-overlay.mjs";\n',''),
    'export default waterWrapPasskeys({...liveApp,fetch(request,env,ctx){',
    'export default {...liveApp,fetch(request,env,ctx){'),
    'return liveApp.fetch(request,env,ctx)}});\n','return liveApp.fetch(request,env,ctx)}};\n');

  const configGuard='if(r==="status"&&!(await Ld(t.id,"configured")).configured)return Response.json({provider:"baileys",configured:!1,status:"not_configured",canManage:["owner","admin"].includes(t.role)},{headers:_i});';
  const anchor='const n=r==="messages"?{phone:hi(a.searchParams.get("phone"))}:{},o=await Ld(t.id,r,n);';
  const recoveredIndex=once(once(once(originalIndex56,anchor,configGuard+anchor),
    '...s?{}:{qr:null,qrExpiresAt:null},configured:o.configured!==false,canManage:s},{headers:_i}',
    '...s?{}:{qr:null,qrExpiresAt:null},configured:!0,canManage:s},{headers:_i}'),
    '["connect","reconnect","disconnect","send"].includes(r.action)||Object.keys(r).some(o=>!["action","phone","text","clientId"].includes(o))',
    '["connect","disconnect","send"].includes(r.action)||Object.keys(r).some(o=>!["action","phone","text","clientId"].includes(o))');
  const recoveredRelease=once(once(release,'releaseVersion = "15.23.56"','releaseVersion = "15.23.55"'),
    'releaseId = "2026-12-02-water-panel-baileys"','releaseId = "2026-12-02-water-workspace-performance"');
  let recoveredTenant=tenant;
  for (const [member, organization] of [['n','t'],['s','l']]) {
    const plan=organization+'.plan??"inicial"';
    const individual=organization+'.individual_plan';
    const blocks='x('+member+','+plan+','+individual+')';
    const features='_('+plan+','+individual+')';
    recoveredTenant=once(recoveredTenant,
      '...(await Promise.all(['+blocks+','+features+']).then(([moduleAccess,planFeatures])=>({moduleAccess,planFeatures}))),plan:String('+plan+')',
      'moduleAccess:await '+blocks+',plan:String('+plan+'),planFeatures:await '+features);
  }
  if (installedPatches['index.js'](recoveredIndex,once)!==originalIndex56 ||
      installedPatches['assets/tenant-Babv1AWx.js'](recoveredTenant,once)!==tenant ||
      installedPatches['water-individual-worker.mjs'](recoveredRelease,once)!==release)
    throw Error('Failed to reconcile the unchanged 15.23.55 baseline');
  return {'index.js':recoveredIndex,'water-individual-main.mjs':originalEntry,
    'assets/tenant-Babv1AWx.js':recoveredTenant,'water-individual-worker.mjs':recoveredRelease};
}
