export async function prepareVersion(cloudflare, accountId, input) {
  const path = '/accounts/' + accountId + '/workers/scripts/fama-' + input.role + '-app';
  const get = async resource => (await cloudflare.request({ method: 'GET', path: path + resource })).result;
  const assertActive = async () => {
    const active = (await get('/deployments')).deployments[0]?.versions;
    if (active?.length !== 1 || active[0].version_id !== input.baseline || active[0].percentage !== 100)
      throw new Error('Production changed for ' + input.role);
  };
  await assertActive();
  const [settings, raw] = await Promise.all([
    get('/settings'),
    cloudflare.request({ method: 'GET', path: path + '/content/v2' }),
  ]);
  if (typeof raw === 'string' && raw.includes('\uFFFD')) throw new Error('Worker source was decoded with errors');
  const prefix = typeof raw === 'string' ? raw.slice(0, 512) : new TextDecoder().decode(raw.slice(0, 512));
  const boundary = prefix.split('\r\n')[0];
  if (!boundary.startsWith('--')) throw new Error('Worker source is not multipart');
  const existing = await new Response(raw, {
    headers: { 'Content-Type': 'multipart/form-data; boundary=' + boundary.slice(2) },
  }).formData();
  if ([...existing].length !== input.moduleCount || new Set(existing.keys()).size !== input.moduleCount ||
      !existing.has('water-individual-main.mjs')) throw new Error('Unexpected Worker source');
  const updated = new Map();
  async function edit(name, editSource) {
    const part = existing.get(name);
    if (!part) throw new Error('Missing module ' + name);
    const source = typeof part === 'string' ? part : await part.text();
    updated.set(name, editSource(source));
  }
  function replaceOnce(source, before, after) {
    if (source.split(before).length !== 2) throw new Error('Unexpected Worker source marker ' + before);
    return source.replace(before, () => after);
  }
  if (input.patchModules) {
    for (const [name, patch] of Object.entries(input.patchModules))
      await edit(name, source => patch(source, replaceOnce));
  } else {
    await edit('motion-core.mjs', source => {
      if (!source.includes('export function withPremiumMotion(app, resources)') || !source.includes('response.clone().text()'))
        throw new Error('Unexpected motion implementation');
      return input.motionCore;
    });
    await edit('motion-main.mjs', source => replaceOnce(source, 'withPremiumMotion(app,resources)',
      'withPremiumMotion(app,resources,' + JSON.stringify(input.css) + ')'));
    await edit('water-individual-worker.mjs', source => replaceOnce(
      replaceOnce(source, 'releaseVersion = "15.23.54"', 'releaseVersion = ' + JSON.stringify(input.version)),
      'releaseId = "2026-12-01-water-crm-arquivo"', 'releaseId = ' + JSON.stringify(input.release),
    ));
  }

  const metadata = {
    main_module: 'water-individual-main.mjs',
    keep_assets: true,
    bindings: settings.bindings.map(({ name }) => ({ name, type: 'inherit' })),
    annotations: { 'workers/tag': input.version, 'workers/message': input.message ?? 'Menos trabalho de renderização no painel' },
  };
  for (const key of ['compatibility_date', 'compatibility_flags', 'observability', 'usage_model',
    'logpush', 'tail_consumers', 'tags', 'placement', 'limits']) {
    if (settings[key] !== undefined) metadata[key] = settings[key];
  }
  if (settings.assets?.config) metadata.assets = { config: settings.assets.config };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  let preserved = 0;
  for (const [name, part] of existing) {
    if (updated.has(name)) {
      form.append(name, new Blob([updated.get(name)], { type: 'application/javascript+module' }), name);
    } else {
      if (typeof part === 'string') throw new Error('Missing module type for ' + name);
      form.append(name, part, name);
      preserved++;
    }
  }
  await assertActive();
  if (!input.stage) return { modules: input.moduleCount, preserved, updated: [...updated.keys()] };

  const response = await cloudflare.request({
    method: 'POST', path: path + '/versions', query: { bindings_inherit: 'strict' }, body: form,
  });
  const id = response.result?.id;
  if (!id || id === input.baseline) throw new Error('Version upload returned no new ID');
  const candidate = await get('/versions/' + id);
  const baseline = await get('/versions/' + input.baseline);
  const bindingKeys = release => release.resources.bindings.map(({name, type}) => name + ':' + type).sort().join('\n');
  if (bindingKeys(candidate) !== bindingKeys(baseline) || candidate.annotations?.['workers/tag'] !== input.version)
    throw new Error('Staged version differs from expected settings');
  return { id, modules: input.moduleCount, preserved, updated: [...updated.keys()] };
}
