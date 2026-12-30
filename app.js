const $ = s => document.querySelector(s), main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

/* ---------- dates: plain local yyyy-mm-dd strings ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`;
const D = s => { const [y, m, d] = String(s || '2000-01-01').split('-').map(Number); return new Date(y, m - 1, d || 1, 12); };
const today = () => iso(new Date());
const addD = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
const addM = (s, n) => { const d = D(s); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1, 12)); };
const days = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const fmt = (s, o) => D(s).toLocaleDateString(undefined, o);
const long = s => fmt(s, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const short = s => fmt(s, { month: 'short', day: 'numeric' });
const weekOf = s => addD(s, -D(s).getDay());
const pct = f => Math.round(f * 100) + '%';
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const num = v => Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 });
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function range(u, s) {
  const d = D(s), y = d.getFullYear(), m = d.getMonth(), q = Math.floor(m / 3), f = (a, b, c) => iso(new Date(a, b, c, 12));
  return u === 'week' ? [weekOf(s), addD(weekOf(s), 6)] : u === 'month' ? [f(y, m, 1), f(y, m + 1, 0)] : u === 'quarter' ? [f(y, q * 3, 1), f(y, q * 3 + 3, 0)] : [f(y, 0, 1), f(y, 11, 31)];
}
const step = (u, s, n) => u === 'week' ? addD(s, 7 * n) : addM(s, n * ({ month: 1, quarter: 3, year: 12 })[u]);
function parts(u, s) {
  const [a, b] = range(u, s), o = [];
  if (u === 'week') for (let i = 0; i < 7; i++) o.push([addD(a, i), addD(a, i), fmt(addD(a, i), { weekday: 'short' })]);
  if (u === 'month') for (let x = a; x <= b;) { const e = addD(weekOf(x), 6), z = e < b ? e : b; o.push([x, z, `${D(x).getDate()}–${D(z).getDate()}`]); x = addD(z, 1); }
  if (u === 'quarter') for (let i = 0; i < 3; i++) { const r = range('month', addM(a, i)); o.push([...r, fmt(r[0], { month: 'short' })]); }
  if (u === 'year') for (let i = 0; i < 4; i++) o.push([...range('quarter', addM(a, i * 3)), 'Q' + (i + 1)]);
  return o;
}
function periodName(u, s) {
  const [a, b] = range(u, s), y = D(s).getFullYear();
  return u === 'week' ? `${short(a)} – ${short(b)}` : u === 'month' ? fmt(s, { month: 'long', year: 'numeric' }) : u === 'quarter' ? `Q${Math.floor(D(s).getMonth() / 3) + 1} ${y}` : String(y);
}

/* ---------- goals ---------- */
const milestones = g => Object.entries(g.milestones || {}).filter(([, m]) => m).sort((a, b) => (a[1].due || '9') < (b[1].due || '9') ? -1 : (a[1].due || '9') > (b[1].due || '9') ? 1 : (a[1].at || 0) - (b[1].at || 0));
const checkins = g => Object.entries(g.checkins || {}).filter(([, c]) => c).sort((a, b) => a[1].date < b[1].date ? -1 : a[1].date > b[1].date ? 1 : (a[1].at || 0) - (b[1].at || 0));
const isNum = g => g.type !== 'milestones';
const value = (g, d = '9999') => { let v = +g.start || 0; for (const [, c] of checkins(g)) if (c.date <= d) v = +c.value; return v; };
function at(g, d) { // share of the goal done by the end of day d
  if (isNum(g)) { const s = +g.start || 0, t = +g.target; return t === s ? 0 : clamp((value(g, d) - s) / (t - s)); }
  const m = milestones(g); return m.length ? m.filter(([, x]) => x.doneOn && x.doneOn <= d).length / m.length : 0;
}
const now = g => at(g, '9999');
const done = (g, d) => d < `${g.year}-01-01` ? 0 : at(g, d); // a head start counts in the first period
function plan(g, d) { // share planned by the end of day d
  const y = +g.year, a = `${y}-01-01`, z = `${y}-12-31`;
  if (d < a) return 0; if (d >= z) return 1;
  if (!isNum(g)) { const m = milestones(g); return m.length ? m.filter(([, x]) => (x.due || z) <= d).length / m.length : 0; }
  const q = Math.floor(D(d).getMonth() / 3), [s, e] = range('quarter', d), t = [0, ...(g.quarters || [25, 50, 75]), 100];
  return (t[q] + (t[q + 1] - t[q]) * (days(s, d) + 1) / (days(s, e) + 1)) / 100;
}
const goalsOf = y => Object.entries(S.goals).filter(([, g]) => +g.year === +y).sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
const mean = (l, f) => l.length ? l.reduce((s, x) => s + f(x), 0) / l.length : 0;
const amount = (g, f) => isNum(g) ? `${num(Math.round(f * (g.target - (+g.start || 0)) * 10) / 10)} ${g.unit || ''}`.trim() : `${Math.round(f * milestones(g).length)} milestone${Math.round(f * milestones(g).length) === 1 ? '' : 's'}`;

/* ---------- habits ---------- */
const habits = () => Object.entries(S.habits).filter(([, h]) => !h.archived).sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
const onDay = (h, d) => (h.days || [0, 1, 2, 3, 4, 5, 6]).includes(D(d).getDay());
const ticked = (id, d) => !!S.hlog[id + '_' + d.slice(0, 7)]?.days?.[d.slice(8)];
const tick = (id, d, v) => patch('hlog', id + '_' + d.slice(0, 7), { habit: id, month: d.slice(0, 7), days: { [d.slice(8)]: v } });
function rate(id, a, b) {
  const h = S.habits[id]; let n = 0, k = 0;
  for (let d = a; d <= b && d <= today(); d = addD(d, 1)) if (onDay(h, d) && (d >= h.since || ticked(id, d))) { if (d === today() && !ticked(id, d)) continue; n++; k += ticked(id, d); }
  return n ? k / n : null;
}
function streak(id) {
  const h = S.habits[id]; let k = 0, d = today();
  if (!ticked(id, d)) d = addD(d, -1);
  for (let i = 0; i < 3000; i++, d = addD(d, -1)) { if (!onDay(h, d)) continue; if (!ticked(id, d)) break; k++; }
  return k;
}

/* ---------- calendar items ---------- */
function repeats(t, d) {
  if (d === t.date) return true;
  if (d < t.date || !t.repeat || t.repeat === 'none' || (t.until && d > t.until)) return false;
  if (t.repeat === 'daily') return true;
  if (t.repeat === 'weekly') return days(t.date, d) % 7 === 0;
  const a = D(t.date), b = D(d), last = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
  return b.getDate() === Math.min(a.getDate(), last);
}
const nextDay = t => { for (let d = today(), i = 0; i < 400; i++, d = addD(d, 1)) if (repeats(t, d)) return d; return t.date; };
const taskDone = (t, d) => t.repeat && t.repeat !== 'none' ? !!t.doneOn?.[d] : !!t.done;
function itemsOn(d) {
  const o = [];
  for (const [id, t] of Object.entries(S.tasks)) if (repeats(t, d)) o.push({ k: 'task', id, d, title: t.title, time: t.time || '', done: taskDone(t, d), sub: S.goals[t.goal]?.title });
  for (const [id, g] of Object.entries(S.goals)) for (const [mid, m] of milestones(g)) if (m.due === d) o.push({ k: 'ms', id, mid, d, title: m.title, time: '', done: !!m.doneOn, sub: 'Milestone, ' + g.title });
  for (const [id, p] of Object.entries(S.plans)) if (p.end === d) o.push({ k: 'plan', id, d, title: p.title, time: '', done: p.status === 'done', sub: 'Roadmap finish' });
  return o.sort((a, b) => (a.time || '99') < (b.time || '99') ? -1 : 1);
}
const item = (x, date) => `<li class="${x.done ? 'done' : ''}">
  <label class="ck"><input type="checkbox" ${x.done ? 'checked' : ''} data-act="done" data-k="${x.k}" data-id="${esc(x.id)}" data-mid="${esc(x.mid)}" data-d="${x.d}" aria-label="Done: ${esc(x.title)}"></label>
  <button class="t" data-act="edit" data-k="${x.k}" data-id="${esc(x.id)}" data-mid="${esc(x.mid)}"><span>${esc(x.title)}</span>
  <small>${[date && `<span class="${x.d < today() && !x.done ? 'late' : ''}">${fmt(x.d, { weekday: 'short', month: 'short', day: 'numeric' })}</span>`, esc(x.time), esc(x.sub)].filter(Boolean).join(' · ')}</small></button></li>`;

/* ---------- page state ---------- */
const V = { view: 'today', year: 0, focus: '', unit: 'quarter', anchor: '', open: '', span: 'short', month: '', day: today(), week: weekOf(today()), entry: '', find: '', form: null };
const assets = Photos;
const year = () => V.year || (D(today()).getMonth() === 11 && !goalsOf(D(today()).getFullYear()).length ? D(today()).getFullYear() + 1 : D(today()).getFullYear());
const inYear = () => { const y = year(), t = today(); return t < `${y}-01-01` ? `${y}-01-01` : t > `${y}-12-31` ? `${y}-12-31` : t; };
const anchor = () => V.anchor || inYear();
function yearPick() {
  const y = D(today()).getFullYear(), l = new Set([year(), ...Object.values(S.goals).map(g => +g.year)]); for (let i = 0; i < 6; i++) l.add(y + i);
  return `<select id="yr" aria-label="Year">${[...l].sort().map(x => `<option ${x === year() ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
}
const btn = (label, act, cls = '', data = {}) => `<button type="button" class="b ${cls}" data-act="${act}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}>${label}</button>`;
const seg = (act, cur, o, label) => `<div class="seg" role="group" aria-label="${label}">${Object.entries(o).map(([k, t]) => `<button data-act="${act}" data-v="${k}" aria-pressed="${k === cur}">${t}</button>`).join('')}</div>`;
const head = (t, p, right = '') => `<div class="head"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div><div class="row">${right}</div></div>`;
const wrap = (h, c = '') => `<section class="band ${c}"><div class="in">${h}</div></section>`;

/* ---------- views ---------- */
const views = {
  today() {
    const y = year(), gs = goalsOf(y), one = S.goals[V.focus] && +S.goals[V.focus].year === y ? S.goals[V.focus] : null, t = today();
    const p = one ? now(one) : mean(gs, ([, g]) => now(g)), pl = one ? plan(one, t) : mean(gs, ([, g]) => plan(g, t));
    const away = days(t, `${y}-01-01`), gap = p - pl;
    const line = !gs.length ? 'Set your first goal and the climb begins from base camp.' : p >= 1 ? 'You reached the summit.' : away > 0 ? `${y} starts in ${away} day${away === 1 ? '' : 's'}. ${p > 0 ? 'You have a head start.' : 'You’re at base camp.'}` : gap >= .02 ? `${pct(gap)} ahead of your plan.` : gap <= -.02 ? `${pct(-gap)} behind your plan for today.` : 'Right on plan.';
    const hs = habits().filter(([, h]) => onDay(h, t)), todo = itemsOn(t), late = [], soon = [];
    for (const [id, k] of Object.entries(S.tasks)) if (!k.done && (!k.repeat || k.repeat === 'none') && k.date < t) late.push({ k: 'task', id, d: k.date, title: k.title, time: k.time || '', done: false, sub: S.goals[k.goal]?.title });
    for (const [id, g] of Object.entries(S.goals)) for (const [mid, m] of milestones(g)) if (m.due && m.due < t && !m.doneOn) late.push({ k: 'ms', id, mid, d: m.due, title: m.title, time: '', done: false, sub: 'Milestone, ' + g.title });
    for (const [id, p] of Object.entries(S.plans)) if (p.end < t && p.status !== 'done') late.push({ k: 'plan', id, d: p.end, title: p.title, time: '', done: false, sub: 'Roadmap finish' });
    late.sort((a, b) => a.d < b.d ? -1 : 1);
    for (let i = 1; i <= 60 && soon.length < 6; i++) soon.push(...itemsOn(addD(t, i)).filter(x => !x.done && !(x.k === 'task' && (S.tasks[x.id].repeat === 'daily' || soon.some(o => o.k === 'task' && o.id === x.id)))));
    return `<section class="sky"><div class="pick">${gs.length ? `<select id="focus" aria-label="Goal shown on the mountain"><option value="">All goals</option>${gs.map(([id, g]) => `<option value="${esc(id)}" ${g === one ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select>` : ''}${yearPick()}</div>
      <div class="say"><h1>${one ? esc(one.title) : `${y} climb`}</h1>${gs.length ? `<div class="big">${pct(p)}</div>` : ''}<p>${line}</p>${gs.length ? '' : btn('Set a goal', 'new', 'pri', { k: 'goal' })}</div>
      <svg id="mtn" role="img" aria-label="Mountain route. ${pct(p)} of the way up, planned for today ${pct(pl)}."></svg></section>
    ${wrap(`<div class="cols">
      <div><div class="head"><h2>Habits today</h2>${btn('+', 'new', 'ic q', { k: 'habit' }).replace('>+', ' aria-label="Add habit">+')}</div>
        ${hs.length ? `<ul class="list">${hs.map(([id, h]) => `<li class="${ticked(id, t) ? 'done' : ''}"><label class="ck"><input type="checkbox" data-act="habit" data-id="${esc(id)}" data-d="${t}" ${ticked(id, t) ? 'checked' : ''} aria-label="${esc(h.title)}"></label><div class="t"><span>${esc(h.title)}</span><small>${h.cue ? esc(h.cue) : ''}</small></div><small>${streak(id) ? `${streak(id)} in a row` : ''}</small></li>`).join('')}</ul>` : `<div class="empty">${habits().length ? 'Nothing scheduled today. Rest counts too.' : 'Pick one small thing to do every day.'}${habits().length ? '' : '<br>' + btn('Add a habit', 'new', '', { k: 'habit' })}</div>`}</div>
      <div><div class="head"><h2>${fmt(t, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>${btn('+', 'new', 'ic q', { k: 'task', date: t }).replace('>+', ' aria-label="Add task for today">+')}</div>
        ${todo.length || late.length ? `<ul class="list">${late.map(x => item(x, 1)).join('')}${todo.map(x => item(x)).join('')}</ul>` : `<div class="empty">No tasks for today.<br>${btn('Add a task', 'new', '', { k: 'task', date: t })}</div>`}</div>
      <div><div class="head"><h2>Coming up</h2></div>${soon.length ? `<ul class="list">${soon.slice(0, 6).map(x => item(x, 1)).join('')}</ul>` : '<p class="empty">Milestones and tasks for the next 60 days show here.</p>'}</div></div>`)}
    ${gs.length ? wrap(`<div class="head"><h2>${y} goals</h2><a class="b q" href="#goals">Track by period</a></div><div class="cols">${gs.map(([id, g]) => `<div><h3>${esc(g.title)}</h3>${bar(g)}<div class="row" style="justify-content:space-between"><small>${status(g)}</small>${isNum(g) ? btn('Log progress', 'new', '', { k: 'checkin', id }) : btn('Milestones', 'goopen', '', { id })}</div></div>`).join('')}</div>`, 'tint') : ''}`;
  },

  goals() {
    const y = year(), gs = goalsOf(y), a = anchor(), [s, e] = range(V.unit, a), before = addD(s, -1), t = today();
    const got = g => done(g, e) - done(g, before), want = g => plan(g, e) - plan(g, before);
    return wrap(head('Goals', gs.length ? 'What you planned for each period, and what you did.' : '', yearPick() + btn('New goal', 'new', 'pri', { k: 'goal' })) +
      (gs.length ? `<div class="head">${seg('unit', V.unit, { week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year' }, 'Period')}
        <div class="row">${V.unit === 'year' ? '' : btn('‹', 'shift', 'ic', { n: -1 }).replace('>‹', ' aria-label="Previous period">‹')}<h2 style="min-width:9.5em;text-align:center">${periodName(V.unit, a)}</h2>${V.unit === 'year' ? '' : btn('›', 'shift', 'ic', { n: 1 }).replace('>›', ' aria-label="Next period">›')}</div>
        <p class="key"><span><i></i>Done</span><span><b></b>Planned</span></p></div>
      ${gs.map(([id, g]) => {
        const ps = parts(V.unit, a).map(([x, z, l]) => [done(g, z) - done(g, addD(x, -1)), plan(g, z) - plan(g, addD(x, -1)), l, t >= x && t <= z]), top = Math.max(.0001, ...ps.flatMap(q => [q[0], q[1]]));
        return `<article class="goal"><div class="top"><div><h2>${esc(g.title)}</h2><small>${esc(g.area || 'General')}. ${status(g)}</small><p style="margin-top:6px"><span class="num">${amount(g, got(g))}</span> <span class="soft">of ${amount(g, want(g))} planned</span></p></div>
          <div class="subs" role="img" aria-label="${esc(ps.map(q => `${q[2]}: ${amount(g, q[0])} of ${amount(g, q[1])}`).join('; '))}">${ps.map(q => `<div class="${q[3] ? 'now' : ''}"><div class="c"><i style="height:${clamp(q[0] / top) * 92}%"></i>${q[1] > 0 ? `<b style="bottom:calc(${clamp(q[1] / top) * 92}% - 1px)"></b>` : ''}</div>${q[2]}</div>`).join('')}</div>
          <button class="b ic" data-act="open" data-id="${esc(id)}" aria-expanded="${V.open === id}" aria-label="Details for ${esc(g.title)}">${V.open === id ? '−' : '+'}</button></div>${V.open === id ? detail(id, g) : ''}</article>`;
      }).join('')}` : `<div class="empty"><h2>What would make ${y} a good year?</h2><p style="margin-top:8px">Write your own goal, or start from one of these and change it.</p><div class="chips">${PRESETS.map((x, i) => btn(esc(x.title), 'preset', '', { i })).join('')}</div></div>`));
  },

  roadmap() {
    const n = V.span === 'short' ? 4 : 5, y = year(), a = V.span === 'short' ? `${y}-01-01` : `${y}-01-01`, z = V.span === 'short' ? `${y}-12-31` : `${y + 4}-12-31`, tot = days(a, z) + 1;
    const pos = d => clamp(days(a, d) / tot) * 100, ps = Object.entries(S.plans).filter(([, p]) => p.start <= z && p.end >= a).sort((p, q) => p[1].start < q[1].start ? -1 : 1);
    const hidden = Object.keys(S.plans).length - ps.length, areas = [...new Set(ps.map(([, p]) => p.area || 'General'))].sort(), t = today(), line = t >= a && t <= z ? `<i class="today" style="left:${pos(t)}%"></i>` : '';
    return wrap(head('Roadmap', V.span === 'short' ? 'The next steps, quarter by quarter.' : 'Where you’re heading over five years.', seg('span', V.span, { short: 'Short term', long: 'Long term' }, 'Horizon') + yearPick() + btn('Add to roadmap', 'new', 'pri', { k: 'plan' })) +
      `<div class="tl" style="--n:${n}"><div class="axis"><span></span><div class="ticks">${Array.from({ length: n }, (_, i) => `<span>${V.span === 'short' ? 'Q' + (i + 1) : y + i}</span>`).join('')}</div></div>
      ${areas.map(ar => `<h3 class="grp">${esc(ar)}</h3>${ps.filter(([, p]) => (p.area || 'General') === ar).map(([id, p]) => {
        const l = pos(p.start), w = Math.max(1.5, pos(addD(p.end, 1)) - l), g = S.goals[p.goal];
        return `<div class="lane"><button class="plain" data-act="edit" data-k="plan" data-id="${esc(id)}"><b>${esc(p.title)}</b><br><small>${short(p.start)}${p.start.slice(0, 4) !== p.end.slice(0, 4) ? ' ' + p.start.slice(0, 4) : ''} – ${short(p.end)} ${p.end.slice(0, 4)}, ${({ idea: 'idea', planned: 'planned', doing: 'in progress', done: 'done' })[p.status] || 'planned'}</small></button><div class="track">${line}<button class="s-${esc(p.status)}" style="left:${l}%;width:${w}%" data-act="edit" data-k="plan" data-id="${esc(id)}" aria-label="Edit ${esc(p.title)}"></button>${g ? milestones(g).filter(([, m]) => m.due >= a && m.due <= z).map(([, m]) => `<i class="ms" style="left:${pos(m.due)}%" title="${esc(m.title)}"></i>`).join('') : ''}</div></div>`;
      }).join('')}`).join('')}</div>` + (ps.length ? '<p class="soft" style="margin-top:14px">Diamonds are milestones of the goal a step is linked to. The upright line is today.</p>' : `<div class="empty">Nothing on the map for ${V.span === 'short' ? y : `${y} to ${y + 4}`}. Add a course, a move, a trip or a savings push, with a rough start and finish.</div>`) + (hidden ? `<p class="soft">${hidden} more outside these dates. Change the year or horizon to see ${hidden > 1 ? 'them' : 'it'}.</p>` : ''));
  },

  calendar() {
    const m = V.month || V.day.slice(0, 7) + '-01', s = weekOf(m), e = addD(weekOf(range('month', m)[1]), 6), cells = [];
    for (let d = s; d <= e; d = addD(d, 1)) {
      const x = itemsOn(d);
      cells.push(`<button data-act="day" data-v="${d}" class="${d.slice(0, 7) !== m.slice(0, 7) ? 'out' : ''} ${d === today() ? 'now' : ''}" aria-pressed="${d === V.day}" aria-label="${long(d)}, ${x.length} item${x.length === 1 ? '' : 's'}"><span class="n">${D(d).getDate()}</span><span class="dots">${x.slice(0, 3).map(i => `<span class="e ${i.k === 'ms' ? 'm' : i.k === 'plan' ? 'p' : ''} ${i.done ? 'x' : ''}">${esc(i.title)}</span>`).join('')}</span>${x.length > 3 ? `<small>+${x.length - 3}</small>` : ''}</button>`);
    }
    const l = itemsOn(V.day);
    return wrap(head(fmt(m, { month: 'long', year: 'numeric' }), '', btn('‹', 'month', 'ic', { n: -1 }).replace('>‹', ' aria-label="Previous month">‹') + btn('Today', 'month', '', { n: 0 }) + btn('›', 'month', 'ic', { n: 1 }).replace('>›', ' aria-label="Next month">›') + btn('New task', 'new', 'pri', { k: 'task', date: V.day })) +
      `<div class="two"><div class="cal">${DOW.map(d => `<div class="dow">${d.slice(0, 3)}</div>`).join('')}${cells.join('')}</div>
      <div><h2>${fmt(V.day, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>${l.length ? `<ul class="list" style="margin-top:10px">${l.map(x => item(x)).join('')}</ul>` : '<p class="empty">Nothing planned for this day.</p>'}<div class="chips">${btn('Add task', 'new', '', { k: 'task', date: V.day })}${Object.keys(S.goals).length ? btn('Add milestone', 'new', '', { k: 'ms', date: V.day }) : ''}</div></div></div>`);
  },

  habits() {
    const w = V.week, t = today(), hs = habits(), old = Object.entries(S.habits).filter(([, h]) => h.archived), wk = Array.from({ length: 12 }, (_, i) => addD(weekOf(t), 7 * (i - 11)));
    const all = wk.map(a => { const r = hs.map(([id]) => rate(id, a, addD(a, 6))).filter(x => x != null); return r.length ? mean(r, x => x) : null; });
    return wrap(head('Habits', hs.length ? 'Tick each day you did it. Dashed days are off days.' : '', btn('New habit', 'new', 'pri', { k: 'habit' })) + (hs.length ? `
      <div class="head"><div class="row">${btn('‹', 'week', 'ic', { n: -7 }).replace('>‹', ' aria-label="Previous week">‹')}<h2 style="min-width:9em;text-align:center">${w === weekOf(t) ? 'This week' : periodName('week', w)}</h2>${btn('›', 'week', 'ic', { n: 7 }).replace('>›', `${w >= weekOf(t) ? ' disabled' : ''} aria-label="Next week">›`)}</div></div>
      ${hs.map(([id, h]) => `<div class="hab"><button class="plain" data-act="edit" data-k="habit" data-id="${esc(id)}"><b>${esc(h.title)}</b>${h.cue ? `<br><small>${esc(h.cue)}</small>` : ''}</button>
        <div class="days">${Array.from({ length: 7 }, (_, i) => { const d = addD(w, i), on = ticked(id, d); return `<button data-act="habit" data-id="${esc(id)}" data-d="${d}" class="${onDay(h, d) ? '' : 'off'}" aria-pressed="${on}" ${d > t ? 'disabled' : ''} aria-label="${esc(h.title)}, ${long(d)}">${on ? '✓' : DOW[i][0]}</button>`; }).join('')}</div>
        <div class="st"><b>${streak(id)} in a row</b> <small style="display:block">${rate(id, addD(t, -29), t) == null ? 'Just started' : pct(rate(id, addD(t, -29), t)) + ' in 30 days'}</small></div></div>`).join('')}` : `<div class="empty"><h2>Start smaller than you think.</h2><p style="margin-top:8px">A habit that takes two minutes is easier to keep. Pick one, or write your own.</p><div class="chips">${['Drink water', 'Walk 20 minutes', 'Read 10 pages', 'Write three lines', 'Stretch', 'Sleep by 11'].map(x => btn(x, 'quickhabit', '', { v: x })).join('')}</div></div>`)) +
      (hs.length ? wrap(`<h2>Last 12 weeks</h2><p class="soft">Share of scheduled habits done each week.</p><div class="hist">${wk.map((a, i) => `<div class="${i % 3 ? 'odd' : ''}"><div class="c" title="${short(a)}: ${all[i] == null ? 'no habits' : pct(all[i])}"><i style="height:${(all[i] || 0) * 100}%"></i></div><span>${short(a)}</span></div>`).join('')}</div>`, 'tint') : '') +
      (old.length ? wrap(`<h2>Paused</h2><div class="chips">${old.map(([id, h]) => btn('Resume ' + esc(h.title), 'resume', '', { id })).join('')}</div>`) : '');
  },

  vision() {
    const l = Object.entries(S.vision).sort((a, b) => a[1].pos - b[1].pos);
    return wrap(head('Vision board', l.length ? '' : 'Pictures and words for the life you’re building.', (assets ? `${btn('Add photos', 'photos', 'pri')}<input type="file" id="files" accept="image/*" multiple hidden>` : '') + btn('Add words', 'new', assets ? '' : 'pri', { k: 'words' })) +
      (l.length ? `<div class="board" id="board">${l.map(([id, v]) => `<div class="pin ${v.asset ? '' : 'k-' + esc(v.color || 'blue')}"><button class="pic" data-act="edit" data-k="${v.asset ? 'photo' : 'words'}" data-id="${esc(id)}">${v.asset ? `<img src="${esc(Photos.url(v.asset))}" alt="${esc(v.text || 'Vision board photo')}" ${v.w ? `width="${+v.w}" height="${+v.h}"` : ''} loading="lazy">${v.text ? `<span class="cap">${esc(v.text)}</span>` : ''}` : `<span class="words">${esc(v.text)}</span>`}</button></div>`).join('')}</div>` : `<div class="board" id="board">${[['sun', 'A place you want to wake up in'], ['blue', 'The work you’d be proud of'], ['red', 'Who you want around the table'], ['sky', 'How an ordinary Tuesday feels']].map(([c, x]) => `<div class="pin k-${c}"><button class="pic" data-act="new" data-k="words" data-hint="${esc(x)}"><span class="words">${x}</span></button></div>`).join('')}</div><p class="soft">These four are prompts. Press one to answer it${assets ? ', or drop photos anywhere on this page' : ''}.</p>`));
  },

  journal() {
    const f = V.find.toLowerCase(), l = Object.entries(S.journal).filter(([, j]) => !f || `${j.title} ${j.text} ${j.kind}`.toLowerCase().includes(f)).sort((a, b) => a[1].date < b[1].date ? 1 : a[1].date > b[1].date ? -1 : (b[1].at || 0) - (a[1].at || 0));
    const j = S.journal[V.entry];
    return wrap(head('Journal', '', Object.entries(KINDS).map(([k, x]) => btn(x.name, 'write', k === 'free' ? 'pri' : '', { v: k })).join('')) + `<div class="jr"><div class="side"><input id="find" type="search" placeholder="Search entries" aria-label="Search entries" value="${esc(V.find)}">
      <ul class="scrollist" id="jlist">${jlist(l)}</ul></div>
      ${j ? `<div class="page"><div class="row" style="justify-content:space-between"><b>${KINDS[j.kind]?.name || 'Entry'}</b><div class="row"><input id="jdate" type="date" aria-label="Entry date" value="${esc(j.date)}" style="width:auto"><button class="b red" data-act="jdel">Delete</button></div></div>
        ${j.kind !== 'free' ? `<ul class="facts">${facts(j).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        <input id="jtitle" class="title" aria-label="Title" placeholder="Title" value="${esc(j.title)}"><textarea id="jtext" aria-label="Entry" placeholder="Start anywhere.">${esc(j.text)}</textarea><small id="jsaved">Saves as you type</small></div>` : `<div class="page"><h2>${l.length ? 'Pick an entry, or write a new one.' : 'A place to look back from.'}</h2><p style="margin-top:8px;max-width:56ch">Weekly, monthly and quarterly reviews open with your real numbers for that period and a few questions. A blank page has neither.</p></div>`}</div>`);
  },

  backup() {
    const c = Backup.conf(), id = Backup.clientId(), on = !!c.email;
    return wrap(head('Backup', 'Your planner is saved in this browser, on this device. A Drive backup keeps a second copy and brings your other devices up to date.') + `<div class="two"><div>
      <h2>Google Drive</h2>
      ${!id ? `<p class="soft" style="margin:8px 0 14px;max-width:60ch">Backups need a Google sign-in ID of your own. It’s free and you set it up once. The steps are in the <a href="setup.html" target="_blank" rel="noopener">setup guide</a>.</p><label class="lab" for="cid">Google sign-in ID</label><div class="row" style="flex-wrap:nowrap"><input id="cid" autocomplete="off" spellcheck="false" placeholder="….apps.googleusercontent.com">${btn('Save', 'cid', 'pri')}</div>`
      : !on ? `<p class="soft" style="margin:8px 0 14px;max-width:60ch">Pick any Google account. The planner can only see files it creates there, not the rest of that Drive.</p>${c.error ? `<p class="late" style="margin-bottom:14px">${esc(c.error)}</p>` : ''}<div class="row">${btn(Backup.busy ? 'Connecting…' : 'Connect Google Drive', 'connect', 'pri')}${GOOGLE_CLIENT_ID ? '' : btn('Change sign-in ID', 'cidclear')}</div>` : `
      <ul class="list" style="margin:10px 0 16px"><li><span class="t">Account</span><b>${esc(c.email)}</b></li>
      <li><label class="ck"><input type="checkbox" id="bon" data-act="bon" ${c.on ? 'checked' : ''}></label><label class="t" for="bon"><span>Back up on a schedule</span><small>Runs when the planner is open. If your browser blocks Google’s window, you’ll see a button to press instead.</small></label></li>
      <li><label class="t" for="bevery">How often</label><select id="bevery"><option value="daily" ${c.every !== 'weekly' ? 'selected' : ''}>Every day</option><option value="weekly" ${c.every === 'weekly' ? 'selected' : ''}>Every week</option></select></li>
      <li><span class="t">Last backup</span><b>${c.last ? new Date(c.last).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'None yet'}</b></li></ul>
      ${c.error ? `<p class="late" style="margin-bottom:14px">${esc(c.error)}</p>` : ''}
      <div class="row">${btn(Backup.busy ? 'Backing up…' : 'Back up now', 'bnow', 'pri')}${c.folder ? `<a class="b" href="https://drive.google.com/drive/folders/${encodeURIComponent(c.folder)}" target="_blank" rel="noopener">Open folder</a>` : ''}${btn('Disconnect', 'bdis')}</div>
      <p class="soft" style="margin-top:16px;max-width:60ch">On another device, connect the same account and press Back up now. The two are combined, and the later change to each item wins. Old backups stay in the folder until you delete them.</p>
      <h3 style="margin-top:24px">Earlier copies</h3>${V.copies ? `<ul class="list">${V.copies.map(f => `<li><span class="t">${new Date(f.createdTime).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>${V.sure === f.id ? btn('Yes, bring it back', 'goback', 'red', { id: f.id }) : btn('Restore', 'sure', '', { id: f.id })}</li>`).join('') || '<li>No backups yet.</li>'}</ul><p class="soft">Restoring puts items back as they were in that copy. Items added since are kept.</p>` : `<div class="chips">${btn('Show earlier copies', 'copies')}</div>`}`}</div>
      <div><h2>Files</h2><p class="soft" style="margin:8px 0 14px">Moving from the planner on Claude? Download a copy there, then load it here. A file overwrites items that already exist and keeps the rest.</p><div class="row">${btn('Load a file', 'restore')}${btn('Download a copy', 'export')}</div><input type="file" id="rfile" accept=".json,application/json" hidden></div></div>`);
  }
};
const bar = g => `<div class="bar" role="img" aria-label="${pct(now(g))} done, ${pct(plan(g, today()))} planned by today"><i style="width:${now(g) * 100}%"></i>${plan(g, today()) > 0 ? `<b style="left:${plan(g, today()) * 100}%"></b>` : ''}</div>`;
const status = g => isNum(g) ? `${num(value(g))} of ${num(g.target)} ${esc(g.unit || '')}` : milestones(g).length ? `${milestones(g).filter(([, m]) => m.doneOn).length} of ${milestones(g).length} milestones` : 'No milestones yet';
const jlist = l => l.map(([id, j]) => `<li><button data-act="entry" data-id="${esc(id)}" ${id === V.entry ? 'aria-current="true"' : ''}><b>${esc(j.title || 'Untitled')}</b><small>${fmt(j.date, { month: 'short', day: 'numeric', year: 'numeric' })}</small></button></li>`).join('') || `<li class="empty">${V.find ? 'No entries match.' : 'No entries yet.'}</li>`;

function detail(id, g) {
  const cs = checkins(g).reverse(), linked = Object.entries(S.tasks).filter(([, t]) => t.goal === id), hs = habits().filter(([, h]) => h.goal === id);
  return `<div class="det">${g.why ? `<p style="margin-bottom:14px;max-width:65ch"><b>Why it matters.</b> ${esc(g.why)}</p>` : ''}<div class="cols">
    <div><h3>Milestones</h3><ul class="list">${milestones(g).map(([mid, m]) => item({ k: 'ms', id, mid, d: m.due || '', title: m.title, done: !!m.doneOn, sub: m.due ? 'Due ' + short(m.due) : 'No date' })).join('')}</ul>${btn('Add milestone', 'new', '', { k: 'ms', id })}</div>
    <div>${isNum(g) ? `<h3>Progress log</h3><ul class="list">${cs.slice(0, 8).map(([cid, c]) => `<li><button class="t" data-act="edit" data-k="checkin" data-id="${esc(id)}" data-mid="${esc(cid)}"><b>${num(c.value)} ${esc(g.unit || '')}</b><small>${short(c.date)}${c.note ? ', ' + esc(c.note) : ''}</small></button></li>`).join('')}</ul>${btn('Log progress', 'new', '', { k: 'checkin', id })}` : `<h3>How progress counts</h3><p class="soft">Each milestone you finish moves you one step up.</p>`}</div>
    <div><h3>Linked habits and tasks</h3><ul class="list">${hs.map(([hid, h]) => `<li><span class="t">${esc(h.title)}<small>${streak(hid)} in a row</small></span></li>`).join('')}${linked.slice(0, 6).map(([tid, t]) => item({ k: 'task', id: tid, d: t.repeat && t.repeat !== 'none' ? nextDay(t) : t.date, title: t.title, time: '', done: taskDone(t, nextDay(t)), sub: short(t.date) })).join('')}</ul>${btn('Add task', 'new', '', { k: 'task', goal: id })}</div></div>
    <div class="chips">${btn('Edit goal', 'edit', '', { k: 'goal', id })}</div></div>`;
}

const PRESETS = [{ title: 'Read 24 books', area: 'Learning', type: 'number', target: 24, unit: 'books' }, { title: 'Build an emergency fund', area: 'Money', type: 'number', target: '', unit: 'saved' }, { title: 'Run 500 km', area: 'Health', type: 'number', target: 500, unit: 'km' }, { title: 'Learn a new skill', area: 'Learning', type: 'milestones' }, { title: 'Take a dream trip', area: 'Travel', type: 'milestones' }];
const KINDS = {
  free: { name: 'Blank page', q: [] },
  day: { name: 'Daily note', u: 'day', q: ['What went well today?', 'What do I want from tomorrow?'] },
  week: { name: 'Weekly review', u: 'week', q: ['What moved forward this week?', 'What got in the way?', 'What is the one thing for next week?'] },
  month: { name: 'Monthly review', u: 'month', q: ['What am I proud of this month?', 'Which goal needs more attention, and why?', 'What will I change next month?'] },
  quarter: { name: 'Quarterly review', u: 'quarter', q: ['How far did I climb this quarter?', 'Do these goals still matter to me?', 'What do I drop, keep or start?'] },
};
function facts(j) {
  const u = j.kind; if (u === 'day') { const h = habits().filter(([, x]) => onDay(x, j.date)); return [`${h.filter(([id]) => ticked(id, j.date)).length} of ${h.length} habits done`, `${itemsOn(j.date).filter(x => x.done).length} of ${itemsOn(j.date).length} calendar items done`]; }
  if (!KINDS[u]?.u) return [];
  const [a, b] = range(u, j.date), hs = habits().map(([id]) => rate(id, a, b)).filter(x => x != null), gs = goalsOf(D(j.date).getFullYear());
  return [`Period: ${periodName(u, j.date)}`, ...(hs.length ? [`Habits kept: ${pct(mean(hs, x => x))}`] : []), ...gs.map(([, g]) => `${g.title}: ${amount(g, done(g, b) - done(g, addD(a, -1)))} of ${amount(g, plan(g, b) - plan(g, addD(a, -1)))} planned`)];
}

/* ---------- drawing the page ---------- */
const NAV = [['today', 'Today', 'M3 20 10 8l4 6 2-3 5 9z'], ['goals', 'Goals', 'M5 21V4h12l-3 4 3 4H5'], ['roadmap', 'Roadmap', 'M4 6h9M8 12h10M5 18h7'], ['calendar', 'Calendar', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'], ['habits', 'Habits', 'M4 12l5 5L20 6'], ['vision', 'Vision board', 'M4 4h7v9H4zM14 4h6v5h-6zM14 12h6v8h-6zM4 16h7v4H4z'], ['journal', 'Journal', 'M6 3h13v18H6zM6 3v18M10 8h5M10 12h5'], ['backup', 'Backup', 'M7 18a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.500 3.500 0 0 1 0 7M12 20v-8M9 14l3-3 3 3']];
const icon = p => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`, PHONE = ['today', 'goals', 'calendar', 'habits'];
function drawNav() {
  $('#nav').innerHTML = NAV.map(([k, n, p]) => `<a href="#${k}" class="${PHONE.includes(k) ? '' : 'desk'}" ${V.view === k ? 'aria-current="page"' : ''}>${icon(p)}${n}</a>`).join('') + `<button class="mob" data-act="more" ${PHONE.includes(V.view) ? '' : 'aria-current="page"'}>${icon('M5 12h.01M12 12h.01M19 12h.01')}More</button>`;
  $('#moreList').innerHTML = NAV.filter(([k]) => !PHONE.includes(k)).map(([k, n, p]) => `<a href="#${k}">${icon(p)}${n}</a>`).join('');
}
let pressing = false, waiting = false;
const editing = () => { const a = document.activeElement; return main.contains(a) && a.matches('input:not([type=checkbox],[type=file]),textarea'); };
function render(force) {
  if (!force && (pressing || editing())) { waiting = true; return; }
  waiting = false;
  if (!Store.ready()) return;
  if (draft) flush();
  const a = document.activeElement, sel = a && main.contains(a) ? (a.id ? '#' + CSS.escape(a.id) : a.dataset.act ? '[data-act="' + a.dataset.act + '"]' + ['id', 'mid', 'd', 'v', 'k', 'n'].filter(k => a.dataset[k]).map(k => `[data-${k}="${CSS.escape(a.dataset[k])}"]`).join('') : '') : '';
  const top = $('#jlist')?.scrollTop;
  main.innerHTML = views[V.view]();
  if (top) $('#jlist') && ($('#jlist').scrollTop = top);
  if (sel) main.querySelector(sel)?.focus({ preventScroll: true });
  climb();
}
function climb() {
  const svg = $('#mtn'); if (!svg) return;
  const y = year(), gs = goalsOf(y), one = S.goals[V.focus] && +S.goals[V.focus].year === y ? S.goals[V.focus] : null, t = today();
  const p = one ? now(one) : mean(gs, ([, g]) => now(g)), narrow = svg.clientWidth < 600;
  let stops = [1, 2, 3, 4].map(q => ({ f: q / 4, label: q === 4 ? (narrow ? 'Summit' : `Summit, Dec ${y}`) : narrow ? 'Q' + q : `End of Q${q}`, done: p >= q / 4 }));
  if (one && !isNum(one) && milestones(one).length) { const m = milestones(one).sort((a, b) => !!b[1].doneOn - !!a[1].doneOn); stops = m.map(([, x], i) => ({ f: (i + 1) / m.length, label: x.title.length > (narrow ? 16 : 26) ? x.title.slice(0, narrow ? 15 : 25) + '…' : x.title, done: !!x.doneOn })); }
  const dark = getComputedStyle(svg).getPropertyValue('color-scheme').trim() === 'dark' || document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme:dark)').matches);
  Mountain(svg, { p, plan: !gs.length || p >= 1 ? null : one ? plan(one, t) : mean(gs, ([, g]) => plan(g, t)), stops, dark });
}
function go() {
  const h = location.hash.slice(1); V.view = views[h] ? h : 'today'; V.copies = null; V.sure = '';
  if (V.view === 'backup') Backup.warm();
  $('#more').open && $('#more').close(); flush(); drawNav(); render(true); scrollTo(0, 0);
}
let undo = null, tt;
function toast(msg, back) {
  undo = back; const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${back ? '<button data-act="undo">Undo</button>' : ''}`; t.hidden = false;
  clearTimeout(tt); tt = setTimeout(() => t.hidden = true, back ? 8000 : 4000);
}
const remove = (col, id, name) => { const old = drop(col, id); toast(`${name} deleted`, () => put(col, id, old).catch(() => {})); };

/* ---------- forms ---------- */
const AREAS = ['Health', 'Career', 'Money', 'Learning', 'Relationships', 'Home', 'Travel', 'Creativity', 'General'];
const goalOpts = () => [['', 'None'], ...Object.entries(S.goals).sort((a, b) => b[1].year - a[1].year).map(([id, g]) => [id, `${g.title} (${g.year})`])];
const quarterMarks = v => ['q1', 'q2', 'q3'].map((k, i) => v[k] === '' || v[k] == null ? [25, 50, 75][i] : (v[k] - (+v.start || 0)) / (v.target - (+v.start || 0)) * 100);
const F = {
  goal: { name: 'goal', col: 'goals', f: v => [['title', 'Goal', 'text', { req: 1, ph: 'Read 24 books' }], ['year', 'Year', 'number', { pair: 1, req: 1 }], ['area', 'Area of life', 'select', { o: AREAS.map(a => [a, a]), pair: 1 }], ['type', 'Measure it by', 'select', { o: [['number', 'A number I reach'], ['milestones', 'Milestones I finish']] }],
    ['start', 'Starting at', 'number', { pair: 2, when: 'number' }], ['target', 'Target', 'number', { pair: 2, when: 'number', req: 1 }], ['unit', 'Unit', 'text', { pair: 2, when: 'number', ph: 'books' }],
    ['q1', 'By end of Q1', 'number', { pair: 3, when: 'number', ph: 'Even' }], ['q2', 'By end of Q2', 'number', { pair: 3, when: 'number', ph: 'Even' }], ['q3', 'By end of Q3', 'number', { pair: 3, when: 'number', ph: 'Even' }],
    ...(v._id ? [] : [['steps', 'Milestones, one per line', 'textarea', { hint: 'You can add dates afterwards.' }]]), ['why', 'Why it matters to you', 'textarea', {}]],
    init: () => ({ year: year(), type: 'number', start: 0, area: 'General' }),
    // quarters are kept as % of the way there, and shown in the goal's own unit
    load: g => { const q = g.quarters || [25, 50, 75], f = i => q[i] === [25, 50, 75][i] ? '' : Math.round((+g.start + (g.target - g.start) * q[i] / 100) * 100) / 100; return { ...g, q1: f(0), q2: f(1), q3: f(2) }; },
    check: v => v.type === 'number' && +v.target === +v.start ? 'The target needs to differ from the starting number.' : v.type === 'number' && !quarterMarks(v).every((x, i, a) => x >= (a[i - 1] ?? 0) && x <= 100) ? 'Each quarter’s number should move from the start towards the target.' : +v.year < 2000 || +v.year > 2100 ? 'Enter a year such as 2027.' : '',
    out: (v, id) => { const o = { title: v.title, year: +v.year, area: v.area, type: v.type, why: v.why, start: +v.start || 0, target: +v.target || 0, unit: v.unit, quarters: v.type === 'number' ? quarterMarks(v) : [25, 50, 75] }; if (!id) o.milestones = Object.fromEntries((v.steps || '').split('\n').map(s => s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean).map((s, i) => [newId() + i, { title: s, due: '', doneOn: '', at: Date.now() + i }])); return o; },
    after: v => { if (+v.year !== year()) V.anchor = ''; V.year = +v.year; } },
  task: { name: 'task', col: 'tasks', f: () => [['title', 'Task', 'text', { req: 1 }], ['date', 'Date', 'date', { req: 1, pair: 1 }], ['time', 'Time', 'time', { pair: 1 }], ['repeat', 'Repeat', 'select', { pair: 2, o: [['none', 'Doesn’t repeat'], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month']] }], ['until', 'Repeat until', 'date', { pair: 2 }], ['goal', 'Goal it helps', 'select', { o: goalOpts() }], ['notes', 'Notes', 'textarea', {}]], init: c => ({ date: c.date || today(), repeat: 'none', goal: c.goal || '' }), after: v => { V.day = v.date; V.month = ''; } },
  plan: { name: 'roadmap step', col: 'plans', f: () => [['title', 'Step', 'text', { req: 1, ph: 'Finish the diploma' }], ['start', 'Starts', 'date', { req: 1, pair: 1 }], ['end', 'Finishes', 'date', { req: 1, pair: 1 }], ['status', 'Status', 'select', { pair: 2, o: [['idea', 'Idea'], ['planned', 'Planned'], ['doing', 'In progress'], ['done', 'Done']] }], ['area', 'Area of life', 'select', { pair: 2, o: AREAS.map(a => [a, a]) }], ['goal', 'Linked goal', 'select', { o: goalOpts() }], ['notes', 'Notes', 'textarea', {}]], init: () => ({ start: inYear(), end: V.span === 'short' ? range('quarter', inYear())[1] : `${year() + 2}-12-31`, status: 'planned', area: 'General' }), check: v => v.end < v.start ? 'The finish is before the start.' : '' },
  habit: { name: 'habit', col: 'habits', f: () => [['title', 'Habit', 'text', { req: 1, ph: 'Walk 20 minutes' }], ['cue', 'When or after what', 'text', { ph: 'After breakfast' }], ['days', 'Days', 'days', {}], ['goal', 'Goal it helps', 'select', { o: goalOpts() }]], init: () => ({ days: [0, 1, 2, 3, 4, 5, 6] }), check: v => v.days.length ? '' : 'Pick at least one day.', out: (v, id) => ({ title: v.title, cue: v.cue, days: v.days, goal: v.goal, ...(id ? {} : { since: today(), archived: false }) }), extra: ['Pause habit', id => { patch('habits', id, { archived: true }); toast('Habit paused', () => patch('habits', id, { archived: false })); }] },
  words: { name: 'words', col: 'vision', f: () => [['text', 'Words', 'textarea', { req: 1 }], ['color', 'Color', 'select', { o: [['blue', 'Blue'], ['sun', 'Yellow'], ['red', 'Red'], ['sky', 'Pale blue']] }], ['first', 'Move to the front of the board', 'check', {}]], init: c => ({ color: 'blue', hint: c.hint }), out: pinOut },
  photo: { name: 'photo', col: 'vision', f: () => [['text', 'Caption', 'text', {}], ['first', 'Move to the front of the board', 'check', {}]], out: pinOut },
  ms: { name: 'milestone', sub: 'milestones', f: v => [...(v._id ? [] : [['goal', 'Goal', 'select', { o: goalOpts().slice(1) }]]), ['title', 'Milestone', 'text', { req: 1 }], ['due', 'Due', 'date', { pair: 1 }], ['doneOn', 'Finished on', 'date', { pair: 1 }]], init: c => ({ due: c.date || '' }), out: (v, id) => ({ title: v.title, due: v.due, doneOn: v.doneOn, ...(id ? {} : { at: Date.now() }) }) },
  checkin: { name: 'progress', sub: 'checkins', f: v => { const g = S.goals[v._id] || {}; return [['value', `New total${g.unit ? ' (' + g.unit + ')' : ''}`, 'number', { req: 1, hint: `Now at ${num(value(g))} of ${num(g.target)}. Enter where you are, not what you added.` }], ['date', 'Date', 'date', { req: 1 }], ['note', 'Note', 'text', {}]]; }, init: c => ({ value: value(S.goals[c.id]), date: today() }), out: (v, id) => ({ value: +v.value, date: v.date, note: v.note, ...(id ? {} : { at: Date.now() }) }) },
};
function pinOut(v, id) { const p = Object.values(S.vision).map(x => x.pos || 0); return { text: v.text, ...(v.color ? { color: v.color } : {}), ...(v.first ? { pos: Math.min(0, ...p) - 1 } : id ? {} : { pos: Math.max(0, ...p) + 1 }) }; }

// ctx: {k, id, mid, date, goal, hint}; for milestones and progress, id is the goal and mid the entry
function openForm(ctx, vals) {
  const f = F[ctx.k], own = f.sub ? S.goals[ctx.id]?.[f.sub]?.[ctx.mid] : S[f.col][ctx.id], isNew = !own;
  V.form = ctx;
  const v = { ...(isNew ? f.init?.(ctx) : f.load ? f.load(own) : own), ...vals, _id: ctx.id };
  let h = `<h2 id="dlgt">${isNew ? (f.name === 'progress' ? 'Log progress' : f.name === 'words' ? 'Add words' : 'New ' + f.name) : 'Edit ' + f.name}</h2>`, pair = 0;
  for (const [n, label, type, o] of f.f(v)) {
    if (pair && pair !== o.pair) { h += '</div>'; pair = 0; }
    if (o.pair && !pair) { h += '<div class="pair">'; pair = o.pair; }
    const a = `id="f-${n}" name="${n}" ${o.req ? 'required' : ''} ${o.ph || (n === 'text' && v.hint) ? `placeholder="${esc(o.ph || v.hint)}"` : ''}`, x = v[n] ?? '';
    h += type === 'days' ? `<fieldset><legend>${label}</legend><div class="dd">${DOW.map((d, i) => `<label><input type="checkbox" name="days" id="f-day${i}" value="${i}" ${x.includes?.(i) ? 'checked' : ''} aria-label="${d}"><span>${d[0]}</span></label>`).join('')}</div></fieldset>`
      : type === 'check' ? `<label class="row"><input type="checkbox" ${a} ${x ? 'checked' : ''}>${label}</label>`
      : `<label class="f" ${o.when ? `data-when="${o.when}"` : ''}>${label}${type === 'textarea' ? `<textarea rows="3" ${a}>${esc(x)}</textarea>` : type === 'select' ? `<select ${a}>${o.o.map(([k, t]) => `<option value="${esc(k)}" ${k === x ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : `<input type="${type}" ${type === 'number' ? 'step="any"' : ''} ${a} value="${esc(x)}">`}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</label>`;
  }
  if (pair) h += '</div>';
  $('#form').innerHTML = h + `<p class="err" id="ferr" role="alert" hidden></p><div class="foot"><button class="b pri" type="submit">Save</button>${btn('Cancel', 'close')}${!isNew && f.extra ? btn(f.extra[0], 'extra') : ''}${isNew ? '' : btn('Delete', 'fdel', 'red')}</div>`;
  when(); $('#dlg').open || $('#dlg').showModal();
}
const formVals = () => { const o = {}, d = new FormData($('#form')); for (const [k, x] of d) if (k !== 'days') o[k] = x.trim(); if ($('#f-day0')) o.days = d.getAll('days').map(Number); return o; };
const when = () => { const t = $('#f-type')?.value; document.querySelectorAll('[data-when]').forEach(e => e.hidden = e.dataset.when !== t); };
$('#form').addEventListener('change', when);
$('#form').addEventListener('submit', e => {
  e.preventDefault();
  const c = V.form, f = F[c.k], v = formVals();
  const miss = [...$('#form').elements].find(x => x.required && !x.value.trim() && !x.closest('[hidden]')), bad = [...$('#form').elements].find(x => x.validity?.badInput);
  const err = miss || bad ? `Fill in “${(miss || bad).closest('label').firstChild.textContent}”.` : f.check?.(v);
  if (err) { $('#ferr').textContent = err; $('#ferr').hidden = false; (miss || bad)?.focus(); return; }
  if (f.sub) {
    const gid = c.id || v.goal, mid = c.mid || newId();
    if (S.goals[gid]) patch('goals', gid, { [f.sub]: { [mid]: f.out(v, c.mid) } }).catch(() => {});
  } else {
    const o = f.out ? f.out(v, c.id) : v;
    if (c.id) patch(f.col, c.id, o).catch(() => {}); else put(f.col, newId(), { ...o, at: Date.now() }).catch(() => {});
    f.after?.(v);
  }
  closeForm(); render(true);
});
function closeForm() { V.form = null; $('#dlg').open && $('#dlg').close(); }
$('#dlg').addEventListener('close', () => { V.form = null; });

/* ---------- photos ---------- */
async function shrink(file) {
  const u = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = u; await im.decode();
    const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    return { blob: await new Promise(r => c.toBlob(r, 'image/jpeg', .84)), w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(u); }
}
async function addPhotos(files) {
  if (!assets) return;
  let ok = 0, bad = 0; toast('Adding photos…');
  for (const f of files) {
    try { const { blob, w, h } = await shrink(f), a = await assets.upload(blob); await put('vision', newId(), { asset: a.id, text: '', w, h, pos: Math.max(0, ...Object.values(S.vision).map(v => v.pos || 0)) + 1, at: Date.now() }); ok++; } catch { bad++; }
  }
  toast((ok ? `${ok} photo${ok > 1 ? 's' : ''} added. ` : '') + (bad ? `${bad} couldn’t be added. Try a JPEG or PNG.` : ''));
}
addEventListener('dragover', e => { if (V.view === 'vision' && assets) { e.preventDefault(); $('#board')?.classList.add('drop'); } });
addEventListener('drop', e => { if (V.view === 'vision' && assets) { e.preventDefault(); $('#board')?.classList.remove('drop'); const f = [...e.dataTransfer.files].filter(x => x.type.startsWith('image/')); f.length && addPhotos(f); } });

/* ---------- journal typing ---------- */
let draft = null, jt;
function flush() {
  clearTimeout(jt); if (!draft) return;
  const { id, ...d } = draft; draft = null; if (!S.journal[id]) return;
  patch('journal', id, d).then(() => { const s = $('#jsaved'); if (s && V.entry === id && !draft) s.textContent = 'Saved'; }).catch(() => { const s = $('#jsaved'); if (s) s.textContent = 'Not saved. Keep this page open and type again to retry.'; });
}
main.addEventListener('input', e => {
  if (e.target.id === 'find') { V.find = e.target.value; const f = V.find.toLowerCase(); $('#jlist').innerHTML = jlist(Object.entries(S.journal).filter(([, j]) => `${j.title} ${j.text} ${j.kind}`.toLowerCase().includes(f)).sort((a, b) => a[1].date < b[1].date ? 1 : -1)); return; }
  if (!['jtitle', 'jtext', 'jdate'].includes(e.target.id) || !V.entry) return;
  draft = { id: V.entry, title: $('#jtitle').value, text: $('#jtext').value, ...($('#jdate').value ? { date: $('#jdate').value } : {}) };
  $('#jsaved').textContent = 'Saving…'; clearTimeout(jt); jt = setTimeout(flush, 900);
});
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => document.hidden && flush());

/* ---------- actions ---------- */
const act = {
  new: d => openForm({ k: d.k, id: d.id, date: d.date, goal: d.goal, hint: d.hint }),
  edit: d => openForm({ k: d.k, id: d.id, mid: d.mid }),
  preset: d => openForm({ k: 'goal' }, PRESETS[d.i]),
  close: closeForm, more: () => $('#more').showModal(),
  undo: () => { $('#toast').hidden = true; undo?.(); undo = null; },
  extra: () => { const c = V.form; closeForm(); F[c.k].extra[1](c.id); },
  fdel: () => {
    const c = V.form, f = F[c.k]; closeForm();
    const Name = f.name[0].toUpperCase() + f.name.slice(1);
    if (!f.sub) return remove(f.col, c.id, Name);
    const old = S.goals[c.id][f.sub][c.mid]; patch('goals', c.id, { [f.sub]: { [c.mid]: null } }).catch(() => {});
    toast(Name + ' deleted', () => patch('goals', c.id, { [f.sub]: { [c.mid]: old } }).catch(() => {}));
  },
  habit: d => tick(d.id, d.d, !ticked(d.id, d.d)).catch(() => {}),
  done: d => {
    if (d.k === 'ms') return patch('goals', d.id, { milestones: { [d.mid]: { doneOn: S.goals[d.id].milestones[d.mid].doneOn ? '' : today() } } }).catch(() => {});
    if (d.k === 'plan') return patch('plans', d.id, { status: S.plans[d.id].status === 'done' ? 'doing' : 'done' }).catch(() => {});
    const t = S.tasks[d.id]; patch('tasks', d.id, t.repeat && t.repeat !== 'none' ? { doneOn: { [d.d]: !t.doneOn?.[d.d] } } : { done: !t.done }).catch(() => {});
  },
  quickhabit: d => put('habits', newId(), { title: d.v, cue: '', days: [0, 1, 2, 3, 4, 5, 6], goal: '', since: today(), archived: false, at: Date.now() }).catch(() => {}),
  resume: d => patch('habits', d.id, { archived: false }).catch(() => {}),
  unit: d => { V.unit = d.v; render(true); },
  shift: d => { const n = step(V.unit, anchor(), +d.n), y = year(); V.anchor = n < `${y}-01-01` ? `${y}-01-01` : n > `${y}-12-31` ? `${y}-12-31` : n; render(true); },
  span: d => { V.span = d.v; render(true); },
  open: d => { V.open = V.open === d.id ? '' : d.id; render(true); },
  goopen: d => { V.open = d.id; location.hash = 'goals'; },
  day: d => { V.day = d.v; V.month = V.month || d.v.slice(0, 7) + '-01'; render(true); },
  month: d => { if (+d.n) V.month = addM(V.month || V.day, +d.n); else { V.month = ''; V.day = today(); } render(true); },
  week: d => { V.week = addD(V.week, +d.n); render(true); },
  photos: () => $('#files').click(),
  write: d => {
    flush(); const k = KINDS[d.v], id = newId(), t = today();
    put('journal', id, { kind: d.v, date: t, title: k.u === 'day' ? fmt(t, { weekday: 'long', month: 'long', day: 'numeric' }) : k.u ? `${k.name}, ${periodName(k.u, t)}` : '', text: k.q.join('\n\n\n') + (k.q.length ? '\n' : ''), at: Date.now() }).catch(() => {});
    V.entry = id; render(true); $(k.u ? '#jtext' : '#jtitle').focus();
    if (k.u) { const n = k.q[0].length + 1; $('#jtext').setSelectionRange(n, n); }
  },
  entry: d => { flush(); V.entry = d.id; render(true); },
  jdel: () => { clearTimeout(jt); draft = null; const id = V.entry; V.entry = ''; remove('journal', id, 'Entry'); render(true); },
  cid: () => { const v = $('#cid').value.trim(); if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) return toast('That doesn’t look like a sign-in ID. It ends in .apps.googleusercontent.com'); Backup.set({ client: v }); Backup.warm(); render(true); },
  cidclear: () => Backup.set({ client: '', error: '' }),
  connect: () => Backup.connect(),
  bon: () => Backup.set({ on: !Backup.conf().on }),
  bnow: () => Backup.run(true),
  bdis: () => { V.copies = null; Backup.disconnect(); toast('Disconnected. Your backups stay in Drive.'); },
  copies: async () => { try { V.copies = await Backup.list(); } catch (e) { toast(Backup.say(e)); } render(true); },
  sure: d => { V.sure = d.id; render(true); },
  goback: async d => { V.sure = ''; try { await Backup.goBack(d.id); } catch (e) { toast(Backup.say(e)); } render(true); },
  restore: () => $('#rfile').click(),
  export: () => Backup.save(),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) act[b.dataset.act]?.(b.dataset); });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'yr') { V.year = +t.value; V.anchor = ''; V.focus = ''; render(true); }
  if (t.id === 'focus') { V.focus = t.value; render(true); }
  if (t.id === 'files' && t.files.length) addPhotos([...t.files]);
  if (t.id === 'rfile' && t.files[0]) { Backup.restore(t.files[0]); t.value = ''; }
  if (t.id === 'bevery') Backup.set({ every: t.value });
});
$('#more').addEventListener('click', e => e.target.closest('a') && $('#more').close());
document.addEventListener('pointerdown', () => pressing = true, true);
for (const x of ['pointerup', 'pointercancel']) document.addEventListener(x, () => setTimeout(() => { pressing = false; waiting && render(); }, 30), true);
main.addEventListener('focusout', () => setTimeout(() => waiting && render(), 60));

/* ---------- start ---------- */
Store.onchange = () => { render(); $('#due').hidden = !Backup.need; };
Store.onstatus = (s, e) => {
  const n = $('#note'), m = { mem: 'This browser isn’t letting the planner save, so nothing here will be kept. Private windows often do this.', save: e?.name === 'QuotaExceededError' ? 'This device is out of space, so the last change wasn’t saved.' : 'The last change wasn’t saved. Try it again.' }[s];
  n.hidden = !m; n.textContent = m || '';
};
const mtn = new ResizeObserver(() => climb()); mtn.observe(main);
new MutationObserver(climb).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
addEventListener('hashchange', go);
let shownDay = today();
setInterval(() => { if (today() !== shownDay) { if (V.day === shownDay) V.day = today(); shownDay = today(); V.week = weekOf(today()); render(); } }, 60000);

go();
Store.start().then(() => Backup.start());
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
