// The climb: a mountain drawn to fit its box, with a route, checkpoints and a climber.
const Mountain = (() => {
  const peak = [[-.05, 1.05], [-.05, .9], [.1, .84], [.2, .76], [.29, .6], [.38, .52], [.46, .36], [.54, .29], [.62, .14], [.68, .26], [.76, .36], [.82, .5], [.92, .6], [1.05, .78], [1.05, 1.05]];
  const shade = [[.62, .14], [.68, .26], [.76, .36], [.82, .5], [.92, .6], [1.05, .78], [1.05, 1.05], [.74, 1.05], [.7, .84], [.73, .7], [.65, .56], [.68, .42], [.62, .3]];
  const snow = [[.62, .14], [.68, .26], [.73, .325], [.7, .35], [.675, .32], [.65, .39], [.615, .33], [.585, .4], [.56, .34], [.52, .385], [.49, .33], [.54, .29]];
  const snowS = [[.62, .14], [.68, .26], [.73, .325], [.7, .35], [.675, .32], [.65, .39], [.632, .355], [.62, .3]];
  const far1 = [[-.05, 1], [-.05, .62], [.06, .5], [.13, .56], [.22, .42], [.3, .55], [.4, .6], [.5, 1]];
  const far2 = [[.6, 1], [.74, .5], [.83, .36], [.89, .45], [.96, .38], [1.05, .5], [1.05, 1]];
  const route = [[.07, .93], [.26, .87], [.5, .88], [.61, .82], [.46, .75], [.28, .7], [.42, .63], [.6, .61], [.54, .53], [.43, .48], [.52, .43], [.61, .4], [.555, .32], [.62, .145]];

  return function draw(svg, { p, plan, stops, dark }) {
    const w = svg.clientWidth, h = svg.clientHeight;
    if (!w || !h) return;
    const phone = w < 600, top = phone ? 185 : w < 960 ? 130 : 10;
    const X = x => x * w, Y = y => top + y * (h - top);
    const poly = (a, fill) => `<polygon fill="${fill}" points="${a.map(([x, y]) => X(x).toFixed(1) + ',' + Y(y).toFixed(1)).join(' ')}"/>`;
    const P = route.map(([x, y]) => [X(x), Y(y)]);
    let d = `M${P[0]}`;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i - 1] || P[i], b = P[i], c = P[i + 1], e = P[i + 2] || c, k = 7;
      d += `C${b[0] + (c[0] - a[0]) / k},${b[1] + (c[1] - a[1]) / k} ${c[0] - (e[0] - b[0]) / k},${c[1] - (e[1] - b[1]) / k} ${c[0]},${c[1]}`;
    }
    const pine = (x, y, s) => `<path fill="var(--fore)" d="M${x},${y - 46 * s}l${11 * s},${18 * s}h${-5 * s}l${9 * s},${15 * s}h${-30 * s}l${9 * s},${-15 * s}h${-5 * s}z"/>`;
    const cloud = (x, y, s) => `<path fill="var(--snow)" opacity="${dark ? .18 : .95}" d="M${x},${y}h${120 * s}a${13 * s},${13 * s} 0 0 0 0,${-26 * s}h${-14 * s}a${24 * s},${24 * s} 0 0 0 ${-45 * s},${-8 * s}a${18 * s},${18 * s} 0 0 0 ${-30 * s},${8 * s}h${-31 * s}a${13 * s},${13 * s} 0 0 0 0,${26 * s}z"/>`;
    const r = Math.min(w * .14, h * .2);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = `<circle cx="${X(.8)}" cy="${Y(.27)}" r="${r}" fill="var(--disc)"/>
      ${poly(far1, 'var(--far)')}${poly(far2, 'var(--far)')}
      ${cloud(X(phone ? .02 : .3), Y(phone ? .36 : .34), phone ? .6 : 1)}
      ${poly(peak, 'var(--mt)')}${poly(shade, 'var(--mtshade)')}${poly(snow, 'var(--snow)')}${poly(snowS, 'var(--snowshade)')}
      ${cloud(X(.78), Y(.63), phone ? .55 : 1.1)}
      <path fill="var(--fore)" d="M0,${h}V${Y(.955)}Q${X(.2)},${Y(.92)} ${X(.42)},${Y(.965)}T${X(.8)},${Y(.95)}T${w},${Y(.9)}V${h}z"/>
      ${[.86, .895, .93, .97].map((x, i) => pine(X(x), Y(.955 - i * .008), phone ? .8 : 1.2 + i % 2 * .35)).join('')}
      <path d="${d}" fill="none" stroke="var(--fore)" stroke-width="8" stroke-dasharray="2 10" stroke-linecap="round"/>
      <path d="${d}" fill="none" stroke="var(--snow)" stroke-width="4" stroke-dasharray="2 10" stroke-linecap="round"/>
      <path id="way" d="${d}" fill="none" stroke="var(--route)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <g id="marks"></g>`;
    const way = svg.querySelector('#way'), L = way.getTotalLength(), at = f => way.getPointAtLength(L * Math.max(0, Math.min(1, f)));
    way.setAttribute('stroke-dasharray', `${L * p} ${L * 2}`);
    if (p <= 0) way.setAttribute('visibility', 'hidden');
    const tw = t => t.length * 7.9 + 16;
    const pill = (q, t, side, fill = 'var(--bg)', ink = 'var(--ink)', dy = 0) => {
      const ww = tw(t), x = Math.max(4, Math.min(w - ww - 4, side > 0 ? q.x + 16 : q.x - 16 - ww));
      return `<rect x="${x}" y="${q.y - 13 + dy}" width="${ww}" height="26" rx="13" fill="${fill}"/><text x="${x + ww / 2}" y="${q.y + 5 + dy}" text-anchor="middle" fill="${ink}">${esc(t)}</text>`;
    };
    let g = '';
    stops.forEach((s, i) => {
      const q = at(s.f), last = s.f >= 1;
      g += last
        ? `<path d="M${q.x},${q.y}v-44" stroke="var(--skyink)" stroke-width="3"/><path d="M${q.x},${q.y - 44}l30,9-30,10z" fill="var(--route)"/>`
        : `<circle cx="${q.x}" cy="${q.y}" r="9" fill="${s.done ? 'var(--route)' : 'var(--snow)'}" stroke="var(--fore)" stroke-width="3"/>`;
      if (last) g += pill({ x: q.x + (phone ? 18 : 6), y: q.y - 34 }, s.label, phone ? 1 : -1, 'var(--bg)', 'var(--ink)');
      else if (stops.length < 7 || !phone) g += pill(q, s.label, i % 2 ? -1 : 1);
    });
    if (plan != null && plan > 0) {
      const q = at(plan);
      g += `<circle cx="${q.x}" cy="${q.y}" r="13" fill="none" stroke="var(--sun)" stroke-width="4"/>` + pill(q, 'Plan for today', q.x > w / 2 ? -1 : 1, 'var(--sun)', '#10194a', 28);
    }
    const c = at(p), k = phone ? 1.15 : 1.45;
    g += `<g transform="translate(${c.x},${c.y}) scale(${k})"><g class="walk" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M0,-17 -6,0M0,-17 5,-9 6,0" stroke="#10194a" stroke-width="5"/><path d="M13,-22 15,1" stroke="#10194a" stroke-width="2"/>
      <path d="M-9,-33h7v15h-7z" fill="#ffd036" stroke="#10194a" stroke-width="2"/><path d="M1,-32 0,-18" stroke="#ff4b33" stroke-width="9"/><path d="M2,-29 13,-22" stroke="#ff4b33" stroke-width="4"/>
      <circle cx="3" cy="-41" r="5.5" fill="#f3c19b"/><path d="M-3,-42a6,6 0 0 1 12,-1z" fill="#ff4b33" stroke="#10194a" stroke-width="1.5"/></g></g>`;
    svg.querySelector('#marks').innerHTML = g;
  };
})();
