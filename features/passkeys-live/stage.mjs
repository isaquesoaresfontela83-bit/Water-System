export async function stageVersion(cloudflare, accountId, input, patchActiveIndex, patchActiveEntry) {
  const name = 'fama-system-app';
  const base = '/accounts/' + accountId + '/workers';
  const path = base + '/scripts/' + name;
  const get = async s => (await cloudflare.request({ method:'GET', path:s })).result;
  const live = async () => {
    const rows = (await get(path+'/deployments')).deployments[0].versions;
    if (rows.length!==1 || rows[0].percentage!==100 || rows[0].version_id!==input.baseline)
      throw Error('The production release changed');
  };
  await live();
  const [settings, raw, sub] = await Promise.all([
    get(path+'/settings'),cloudflare.request({method:'GET',path:path+'/content/v2'}),get(base+'/subdomain'),
  ]);
  if (typeof raw==='string' && raw.includes('\uFFFD')) throw Error('Invalid UTF-8 in Worker contents');
  const prefix=typeof raw==='string'?raw.slice(0,512):new TextDecoder().decode(raw.slice(0,512));
  const boundary=prefix.split('\r\n')[0];
  if (!boundary.startsWith('--')) throw Error('Invalid Worker content envelope');
  const original=await new Response(raw,{headers:{'Content-Type':'multipart/form-data; boundary='+boundary.slice(2)}}).formData();
  const names=[...original.keys()];
  if (names.length!==164 || new Set(names).size!==names.length) throw Error('Unexpected production module list');
  const entry='water-individual-main.mjs', index='index.js';
  const originalEntry=await original.get(entry).text();
  const edits = new Map([
    [entry,patchActiveEntry(originalEntry)],
    [index,patchActiveIndex(await original.get(index).text())],
  ]);
  if (!edits.get(entry).endsWith('return liveApp.fetch(request,env,ctx)}});\n')) throw Error('Entrypoint is not wrapped as expected');
  const additions = {
    'water-passkeys-overlay.mjs': [input.overlay, 'application/javascript+module'],
    'water-passkeys-auth.mjs': [input.auth, 'application/javascript+module'],
    'water-passkeys-client.txt': [input.client, 'text/plain'],
  };
  if (Object.keys(additions).some(n=>original.has(n))) throw Error('Cannot overwrite an existing module');

  const metadata={
    main_module:entry, keep_assets:true,
    bindings:settings.bindings.map(({name})=>({name,type:'inherit'})),
    annotations:{'workers/tag':'15.23.55-passkeys','workers/message':'Add optional passkeys without replacing live modules'},
  };
  for (const key of ['compatibility_date','compatibility_flags','observability','usage_model','logpush','tail_consumers','tags','placement','limits'])
    if (settings[key] !== undefined) metadata[key]=settings[key];
  if (settings.assets?.config) metadata.assets={config:settings.assets.config};
  const form=new FormData();
  form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}));
  for (const [file,part] of original) {
    if (typeof part==='string') throw Error('Incomplete Worker part');
    const text=edits.get(file);
    form.append(file,text?new Blob([text],{type:'application/javascript+module'}):part,file);
  }
  for (const [file,[content,type]] of Object.entries(additions)) form.append(file,new Blob([content],{type}),file);
  await live();
  const version=(await cloudflare.request({method:'POST',path:path+'/versions',query:{bindings_inherit:'strict'},body:form})).result;
  if (!version.id || version.id===input.baseline) throw Error('No new revision was returned');
  const [next,previous]=await Promise.all([get(path+'/versions/'+version.id),get(path+'/versions/'+input.baseline)]);
  const bindings=v=>v.resources.bindings.map(({name,type})=>name+':'+type).sort().join('\n');
  if (bindings(next)!==bindings(previous) || next.annotations?.['workers/tag']!=='15.23.55-passkeys')
    throw Error('Candidate bindings or metadata differ from production');
  return {id:version.id,baseline:input.baseline,retained:names.length,exactlyPreserved:names.length-edits.size,added:Object.keys(additions),preview:'https://'+version.id.slice(0,8)+'-'+name+'.'+sub.subdomain+'.workers.dev'};
}
