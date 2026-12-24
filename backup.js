// Google Drive backup, straight from this browser to the account you pick.
// The only permission asked for is drive.file: files this planner creates, nothing else in the Drive.
const Backup = (() => {
  const SCOPE = 'https://www.googleapis.com/auth/drive.file', API = 'https://www.googleapis.com/drive/v3/', FOLDER = 'Life planner backups';
  const HOUR = 36e5;
  let token = '', until = 0, busy = false, need = false, tried = 0;
  const conf = () => S.meta.backup || {};
  const set = d => patch('meta', 'backup', d).catch(() => {});
  const clientId = () => GOOGLE_CLIENT_ID || conf().client || '';
  const contents = () => Object.fromEntries(COLS.filter(c => c !== 'meta').map(c => [c, S[c]]));
  const print = (data, gone) => { const t = JSON.stringify(sorted({ data, gone })); let a = 5381; for (let i = 0; i < t.length; i++) a = (a * 33 ^ t.charCodeAt(i)) >>> 0; return a.toString(36) + t.length; };
  const file = extra => JSON.stringify({ app: 'life-planner', version: 2, savedAt: new Date().toISOString(), data: contents(), gone: Gone, ...extra }, null, 1);

  function readable() {
    const o = [`Life planner, saved ${long(today())}`], L = s => o.push(s), vals = c => Object.values(S[c]);
    L('\nGOALS');
    for (const g of vals('goals').sort((a, b) => a.year - b.year)) {
      L(`\n${g.title} (${g.year}, ${g.area || 'General'}): ${pct(now(g))} done`);
      if (g.why) L(`Why: ${g.why}`);
      for (const [, m] of milestones(g)) L(`  [${m.doneOn ? 'x' : ' '}] ${m.title}${m.due ? ', due ' + m.due : ''}`);
      for (const [, c] of checkins(g)) L(`  ${c.date}: ${c.value} ${g.unit || ''}${c.note ? ' - ' + c.note : ''}`);
    }
    L('\nROADMAP'); vals('plans').sort((a, b) => a.start < b.start ? -1 : 1).forEach(p => L(`${p.start} to ${p.end}: ${p.title} (${p.status})${p.notes ? ' - ' + p.notes : ''}`));
    L('\nCALENDAR'); vals('tasks').sort((a, b) => a.date < b.date ? -1 : 1).forEach(t => L(`[${t.done ? 'x' : ' '}] ${t.date} ${t.time || ''} ${t.title}${t.repeat && t.repeat !== 'none' ? ' (repeats ' + t.repeat + ')' : ''}`));
    L('\nHABITS'); for (const [id, h] of Object.entries(S.habits)) L(`${h.title}: ${pct(rate(id, addD(today(), -29), today()) || 0)} over the last 30 days`);
    L('\nVISION BOARD'); vals('vision').forEach(v => L(`- ${v.text || 'Photo'}`));
    L('\nJOURNAL'); vals('journal').sort((a, b) => a.date < b.date ? -1 : 1).forEach(j => L(`\n${long(j.date)}: ${j.title || ''}\n${j.text || ''}`));
    return o.join('\n');
  }

  /* ---------- signing in ---------- */
  const fail = (code, message) => Object.assign(new Error(message || code), { code });
  let gsi;
  const library = () => gsi ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client';
    s.onload = ok; s.onerror = () => { gsi = null; s.remove(); no(fail('offline')); }; document.head.append(s);
  });
  async function signIn(prompt) {
    if (token && Date.now() < until) return;
    await library();
    const r = await new Promise((ok, no) => google.accounts.oauth2.initTokenClient({
      client_id: clientId(), scope: SCOPE, callback: ok, error_callback: e => no(fail(e.type, e.message)), ...(conf().email ? { login_hint: conf().email } : {}),
    }).requestAccessToken({ prompt }));
    if (r.error) throw fail(r.error, r.error_description);
    if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) throw fail('scope');
    token = r.access_token; until = Date.now() + (r.expires_in - 120) * 1000;
    const me = (await call('about?fields=user(emailAddress)')).user.emailAddress;
    if (conf().email && conf().email !== me) { token = ''; throw fail('account', me); }
    if (!conf().email) await set({ email: me });
  }
  async function call(path, opt = {}, raw) {
    let r;
    try { r = await fetch(path.startsWith('https') ? path : API + path, { ...opt, headers: { ...opt.headers, Authorization: 'Bearer ' + token } }); } catch { throw fail('offline'); }
    if (r.ok) return raw ? r.blob() : r.json();
    if (r.status === 401) token = '';
    const e = (await r.json().catch(() => ({}))).error || {};
    throw fail(r.status === 401 ? 'expired' : r.status === 404 ? 'missing' : e.errors?.[0]?.reason || 'http', e.message);
  }
  const find = async q => (await call('files?' + new URLSearchParams({ q: q + ' and trashed=false', orderBy: 'createdTime desc', pageSize: 1000, fields: 'files(id,name,createdTime,appProperties)' }))).files;
  const create = (meta, body) => {
    const form = new FormData();
    if (!body) return call('files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) });
    form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' })); form.append('file', body);
    return call('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', body: form });
  };
  async function folder() {
    const have = await find(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder'`), id = have.find(f => f.id === conf().folder)?.id || have[0]?.id || (await create({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' })).id;
    if (id !== conf().folder) await set({ folder: id });
    return id;
  }
  const saved = f => find(`'${f}' in parents and appProperties has {key='planner' and value='backup'}`);

  /* ---------- backing up ---------- */
  const say = e => ({
    popup_failed_to_open: 'Your browser blocked the Google window. Press Back up now, or allow pop-ups for this site.',
    popup_closed: 'The Google window closed before you finished.', access_denied: 'Google wasn’t given permission, so nothing was backed up.',
    scope: 'Tick the Google Drive box on Google’s screen, then try again.', offline: 'Google can’t be reached. Check your connection.', expired: 'The Google sign-in ran out. Press Back up now.',
    account: `You chose ${e?.message}, but backups go to ${conf().email}. Disconnect first to change accounts.`, storageQuotaExceeded: 'That Google account is out of storage.',
    accessNotConfigured: 'The Google Drive API isn’t switched on for your sign-in ID yet. See the setup steps.', missing: 'The backup folder can’t be found in Drive. Press Back up now to try again.',
  }[e?.code] || 'The backup didn’t finish. ' + String(e?.message || '').slice(0, 160));
  const due = () => conf().on && !!conf().email && Date.now() - (conf().last || 0) > (conf().every === 'weekly' ? 164 : 20) * HOUR;

  async function photosTo(f) {
    const there = new Set((await find(`'${f}' in parents and appProperties has {key='planner' and value='photo'}`)).map(x => x.appProperties.photo));
    for (const v of Object.values(S.vision)) {
      const b = v.asset && Photos.get(v.asset); if (!b || there.has(v.asset)) continue;
      await create({ name: `Vision board ${v.asset}.jpg`, parents: [f], appProperties: { planner: 'photo', photo: v.asset } }, b); there.add(v.asset);
    }
  }
  async function photosFrom(f) {
    const want = Object.values(S.vision).map(v => v.asset).filter(a => a && !Photos.get(a)); if (!want.length) return;
    for (const x of await find(`'${f}' in parents and appProperties has {key='planner' and value='photo'}`)) {
      const id = x.appProperties.photo; if (want.includes(id) && !Photos.get(id)) await Photos.save(id, new Blob([await call(`files/${x.id}?alt=media`, {}, true)], { type: 'image/jpeg' }));
    }
  }
  const read = async id => { const j = JSON.parse(await (await call(`files/${id}?alt=media`, {}, true)).text()); if (j?.app !== 'life-planner' || !isObj(j.data)) throw fail('http', 'The newest backup can’t be read.'); return j; };

  // Combine with the newest backup (perhaps from another device), then save if anything differs.
  async function run(manual) {
    if (busy || !clientId() || !Store.ready() || Store.mem) return;
    if (!manual && !due()) return;
    busy = true; Store.onchange();
    try {
      await signIn(manual ? (conf().email ? '' : 'select_account') : 'none');
      const f = await folder(), latest = (await saved(f))[0]; let theirs = '', got = 0;
      if (latest) { const j = await read(latest.id); theirs = print(j.data, j.gone || {}); got = await combineAll(j.data, j.gone); }
      await photosFrom(f);
      if (print(contents(), Gone) !== theirs) {
        const n = new Date(), name = `Life planner ${today()} ${String(n.getHours()).padStart(2, 0)}.${String(n.getMinutes()).padStart(2, 0)}`, text = readable();
        await photosTo(f);
        await create({ name: name + '.json', parents: [f], appProperties: { planner: 'backup' } }, new Blob([file()], { type: 'application/json' }));
        await create({ name: name + ' (readable)', parents: [f], mimeType: 'application/vnd.google-apps.document' }, new Blob([text], { type: 'text/plain' }));
      }
      need = false; await set({ last: Date.now(), error: '' });
      if (manual || got) toast(got ? `Backed up. ${got} change${got > 1 ? 's' : ''} came in from another device.` : 'Backed up to Google Drive.');
    } catch (e) {
      need = due(); if (manual) { await set({ error: say(e) }); toast('Backup didn’t finish. See the Backup page.'); }
    } finally { busy = false; Store.onchange(); }
  }
  async function connect() { if (!conf().every) await set({ every: 'daily' }); await set({ on: true, error: '' }); await run(true); }
  async function disconnect() {
    if (token && window.google) google.accounts.oauth2.revoke(token, () => {});
    token = ''; need = false; await set({ on: false, email: '', folder: '', error: '', last: 0 });
  }
  // Google's window can only open straight after a click, so have its script ready beforehand.
  const warm = () => { if (clientId() && navigator.onLine) library().catch(() => {}); };
  function start() {
    if (due()) warm();
    const tick = () => { if (document.hidden || !due()) return; if (token && Date.now() < until || Date.now() - tried > 6 * HOUR) { tried = Date.now(); run(false); } else { need = true; Store.onchange(); } };
    setTimeout(tick, 2000); setInterval(tick, 5 * 60e3); document.addEventListener('visibilitychange', tick);
  }

  /* ---------- going back to an earlier copy ---------- */
  async function list() { await signIn(''); return (await saved(await folder())).slice(0, 20); }
  async function goBack(id) { await signIn(''); const j = await read(id); await overwrite(j); await photosFrom(await folder()); Store.onchange(); }
  async function overwrite(j) {
    let n = 0, bad = 0;
    for (const [id, u] of Object.entries(isObj(j.photos) ? j.photos : {})) {
      const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(u);
      if (m && /^[\w.~:@+-]{1,200}$/.test(id)) try { await Photos.save(id, new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: m[1] })); } catch { bad++; } else bad++;
    }
    for (const c of COLS) if (c !== 'meta' && isObj(j.data[c])) for (const [id, v] of Object.entries(j.data[c])) {
      if (!/^[\w-]{1,100}$/.test(id) || !isObj(v)) { bad++; continue; }
      try { await put(c, id, v); n++; } catch { bad++; }
    }
    toast(`${n} items restored.${bad ? ` ${bad} couldn’t be.` : ''}`);
  }
  async function restore(f) {
    let j; try { j = JSON.parse(await f.text()); } catch { return toast('That file isn’t a planner backup.'); }
    if (j?.app !== 'life-planner' || !isObj(j.data)) return toast('That file isn’t a planner backup.');
    await overwrite(j);
  }
  const dataUrl = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
  async function save() { // one file with everything, photos included
    const photos = {}; for (const v of Object.values(S.vision)) if (v.asset && Photos.get(v.asset)) photos[v.asset] = await dataUrl(Photos.get(v.asset));
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([file({ photos })], { type: 'application/json' }));
    a.href = u; a.download = `life-planner-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60e3);
  }
  return { start, run, warm, connect, disconnect, conf, set, clientId, restore, save, list, goBack, say, get busy() { return busy; }, get need() { return need && !busy; } };
})();
