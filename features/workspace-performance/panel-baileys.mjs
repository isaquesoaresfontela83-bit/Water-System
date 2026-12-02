// The deployed bundles precede the QR-renewal contract in the source tree.
export function panelBaileysPatches(role, version, release) {
  const releasePatch = (source, replace) => replace(
    replace(source, 'releaseVersion = "15.23.55"', 'releaseVersion = ' + JSON.stringify(version)),
    'releaseId = "2026-12-02-water-workspace-performance"', 'releaseId = ' + JSON.stringify(release),
  );
  if (role === 'control') return {
    'water-individual-worker.mjs': releasePatch,
    'index.js': (source, replace) => {
      source = replace(source, 'const r="/v1/companies/"+t.organizationId,n={status:["/session","GET"],connect:["/session","POST"],disconnect:',
        'if(t.action==="status"&&!a)return Response.json({provider:"baileys",configured:false,status:"not_configured"},{headers:gh});const r="/v1/companies/"+t.organizationId,n={status:["/session","GET"],connect:["/session","POST"],reconnect:["/session","POST"],disconnect:');
      return replace(source, 't.action==="send"?{phone:t.phone,text:t.text,clientId:t.clientId}:void 0);return Response.json(o,{headers:gh})',
        't.action==="send"?{phone:t.phone,text:t.text,clientId:t.clientId}:t.action==="reconnect"?{reconnect:true}:t.action==="connect"?{}:void 0);return Response.json(o,{headers:gh})');
    },
  };
  if (role !== 'system') throw new Error('Unexpected application');
  return {
    'water-individual-worker.mjs': releasePatch,
    'index.js': (source, replace) => {
      source = replace(source, 'if(r==="status"&&!(await Ld(t.id,"configured")).configured)return Response.json({provider:"baileys",configured:!1,status:"not_configured",canManage:["owner","admin"].includes(t.role)},{headers:_i});', '');
      source = replace(source, '...s?{}:{qr:null,qrExpiresAt:null},configured:!0,canManage:s},{headers:_i}',
        '...s?{}:{qr:null,qrExpiresAt:null},configured:o.configured!==false,canManage:s},{headers:_i}');
      return replace(source, '["connect","disconnect","send"].includes(r.action)||Object.keys(r).some(o=>!["action","phone","text","clientId"].includes(o))',
        '["connect","reconnect","disconnect","send"].includes(r.action)||Object.keys(r).some(o=>!["action","phone","text","clientId"].includes(o))');
    },
    'assets/tenant-Babv1AWx.js': (source, replace) => {
      for (const [member, organization] of [['n', 't'], ['s', 'l']]) {
        const plan = organization + '.plan??"inicial"';
        const individual = organization + '.individual_plan';
        const blocks = 'x(' + member + ',' + plan + ',' + individual + ')';
        const features = '_(' + plan + ',' + individual + ')';
        source = replace(source, 'moduleAccess:await ' + blocks + ',plan:String(' + plan + '),planFeatures:await ' + features,
          '...(await Promise.all([' + blocks + ',' + features + ']).then(([moduleAccess,planFeatures])=>({moduleAccess,planFeatures}))),plan:String(' + plan + ')');
      }
      return source;
    },
  };
}
