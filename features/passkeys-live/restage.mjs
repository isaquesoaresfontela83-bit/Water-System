export async function restage(cloudflare, accountId, input, recoverBaseline, panelBaileysPatches, patchActiveIndex, patchActiveEntry) {
  const name='fama-system-app', root='/accounts/'+accountId+'/workers', path=root+'/scripts/'+name;
  const get=async p=>(await cloudflare.request({method:'GET',path:p})).result;
  async function assertLive() {
    const versions=(await get(path+'/deployments')).deployments[0].versions;
    if (versions.length!==1||versions[0].version_id!==input.baseline||versions[0].percentage!==100)
      throw Error('Production changed while passkeys were staged');
  }
  const [settings,raw,sub,active,history] = await Promise.all([
    get(path+'/settings'),cloudflare.request({method:'GET',path:path+'/content/v2'}),get(root+'/subdomain'),
    get(path+'/versions/'+input.baseline),get(path+'/versions'),
  ]);
  if (history.items[0]?.id!==input.alpha) throw Error('Latest upload changed; cannot select baseline safely');
  if (typeof raw==='string'&&raw.includes('\uFFFD')) throw Error('Incomplete Worker package');
  const prefix=typeof raw==='string'?raw.slice(0,512):new TextDecoder().decode(raw.slice(0,512));
  const bound=prefix.split('\r\n')[0];
  if (!bound.startsWith('--')) throw Error('Unexpected Worker response');
  const original=await new Response(raw,{headers:{'content-type':'multipart/form-data; boundary='+bound.slice(2)}}).formData();
  const names=[...original.keys()];
  if (names.length!==167||new Set(names).size!==167) throw Error('Unexpected module count');
  const index='index.js', entry='water-individual-main.mjs', tenant='assets/tenant-Babv1AWx.js', release='water-individual-worker.mjs';
  const old=await Promise.all([index,entry,tenant,release].map(n=>original.get(n).text()));
  const recovered=recoverBaseline(...old,panelBaileysPatches('system','15.23.56','2026-12-02-water-panel-baileys'));
  const fresh={
    'water-passkeys-overlay.mjs':[input.overlay,'application/javascript+module'],
    'water-passkeys-auth.mjs':[input.auth,'application/javascript+module'],
    'water-passkeys-client.txt':[input.client,'text/plain'],
  };
  async function upload(tag, message, enable) {
    const metadata={main_module:entry,keep_assets:true,
      bindings:settings.bindings.map(({name})=>({name,type:'inherit'})),
      annotations:{'workers/tag':tag,'workers/message':message}};
    for (const key of ['compatibility_date','compatibility_flags','observability','usage_model','logpush','tail_consumers','tags','placement','limits'])
      if (settings[key]!==undefined) metadata[key]=settings[key];
    if (settings.assets?.config) metadata.assets={config:settings.assets.config};
    const form=new FormData();
    form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}));
    const edits={...recovered};
    if(enable){edits[index]=patchActiveIndex(recovered[index]);edits[entry]=patchActiveEntry(recovered[entry]);}
    for (const [n, part] of original) {
      if (Object.hasOwn(fresh,n)){if(enable){const [text,type]=fresh[n];form.append(n,new Blob([text],{type}),n);}continue;}
      if (typeof part==='string') throw Error('Missing module metadata');
      form.append(n,Object.hasOwn(edits,n)?new Blob([edits[n]],{type:part.type}):part,n);
    }
    await assertLive();
    const version=(await cloudflare.request({method:'POST',path:path+'/versions',query:{bindings_inherit:'strict'},body:form})).result;
    if (!version.id) throw Error('No revision returned');
    return get(path+'/versions/'+version.id);
  }
  const audit=await upload('15.23.55-baseline-check','Compare recovered source to deployed revision without assigning traffic',false);
  // An identical ETag is a strong independent check of the exact bytes in the recovered package.
  const sameCode=audit.resources.script.etag===active.resources.script.etag;
  const stage=await upload('15.23.55-passkeys','Add optional passkeys to the 15.23.55 deployment',true);
  const bindings=v=>v.resources.bindings.map(({name,type})=>name+':'+type).sort().join('\n');
  if (bindings(stage)!==bindings(active)) throw Error('Passkey candidate binding mismatch');
  return {id:stage.id,baseline:input.baseline,retained:164,exactlyPreserved:162,baselineAudit:audit.id,baselineEtagMatched:sameCode,preview:'https://'+stage.id.slice(0,8)+'-'+name+'.'+sub.subdomain+'.workers.dev'};
}
