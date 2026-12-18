{
const $ = id => document.getElementById(id);
const STEP = 10, G = 9.81, RHO = 1.2, EFF = 0.97;

/* ================= settings ================= */
function lastMonday() { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const S = {rider: 70, bike: 9, diff: 60, cda: 0.32, crr: 0.004, watts: 180, ftp: 220, erg: true, plan: 'threshold', planStart: lastMonday()};
try { Object.assign(S, JSON.parse(localStorage.getItem('gpxride.wsettings') || '{}')); } catch (e) {}
{ const d = new Date(S.planStart + 'T00:00:00'); if (!isNaN(d) && d.getDay() === 0) { d.setDate(d.getDate() + 1); S.planStart = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; } }
const saveS = () => { try { localStorage.setItem('gpxride.wsettings', JSON.stringify(S)); } catch (e) {} };
const numMap = {rider: 'sRider', bike: 'sBike', diff: 'sDiff', cda: 'sCda', crr: 'sCrr', watts: 'sWatts', ftp: 'sFtp'};
for (const k in numMap) {
  $(numMap[k]).value = S[k];
  $(numMap[k]).addEventListener('input', () => {
    const v = parseFloat($(numMap[k]).value);
    if (!isNaN(v) && v >= 0) S[k] = v;
    saveS(); lastSent.t = 0; drawPreview();
  });
}
let tab = 'home';
function go(t) {
  tab = t;
  document.querySelectorAll('[data-view]').forEach(s => s.hidden = s.dataset.view !== t);
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('on', a.dataset.goto === t));
  window.scrollTo(0, 0);
  if (t === 'ride') requestAnimationFrame(() => { showRideMap(); profBase = null; draw(); });
  if (t === 'workouts') { showPlan(); renderSteps(); requestAnimationFrame(() => { drawPreview(); renderPresets(); }); }
}
document.addEventListener('click', e => { const g = e.target.closest('[data-goto]'); if (g) { e.preventDefault(); go(g.dataset.goto); } });
let toastT = null;
function status(msg, err) {
  const t = $('toast'); t.textContent = msg; t.classList.toggle('err', !!err); t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), err ? 7000 : 4000);
}

/* ================= workouts ================= */
const PRESETS = [
  ['Threshold 2×20', '10m 40-70%\n5m 70%\n2x(20m 95%, 5m 55%)\n10m 60-40%'],
  ['Threshold 3×12', '10m 40-70%\n3x(12m 98%, 4m 55%)\n10m 55%'],
  ['Threshold 4×8', '10m 40-70%\n4x(8m 102%, 3m 55%)\n8m 50%'],
  ['Over-unders 3×9', '12m 40-70%\n3x(3x(2m 105%, 1m 92%), 5m 55%)\n8m 50%'],
  ['Sweet spot 3×15', '10m 40-70%\n3x(15m 90%, 5m 55%)\n8m 50%'],
  ['VO2max 5×4', '12m 40-75%\n5x(4m 115%, 4m 50%)\n10m 50%'],
  ['Tempo 3×15', '10m 50-70%\n3x(15m 80%, 5m 60%)\n5m 50%'],
  ['Endurance 60 min', '10m 45-65%\n45m 65%\n5m 50%'],
  ['Endurance 2 h', '10m 45-65%\n105m 65%\n5m 50%'],
  ['Recovery 40 min', '40m 50%'],
  ['Hills free + tempo', '10m 45-65%\n20m free\n2x(10m 85%, 5m 60%)\n10m free']
];
const W = { // plan workouts
  thr310: ['Threshold 3×10', '10m 40-70%\n3x(10m 95%, 5m 55%)\n10m 50%'],
  ss312: ['Sweet spot 3×12', '10m 40-70%\n3x(12m 88%, 5m 55%)\n8m 50%'],
  end90: ['Endurance 90 min', '10m 45-65%\n75m 65%\n5m 50%'],
  thr312: ['Threshold 3×12', '10m 40-70%\n3x(12m 98%, 4m 55%)\n10m 55%'],
  ss315: ['Sweet spot 3×15', '10m 40-70%\n3x(15m 90%, 5m 55%)\n8m 50%'],
  end105t: ['Endurance 105 min + tempo', '10m 45-65%\n30m 65%\n2x(15m 80%, 10m 65%)\n15m 65%\n5m 50%'],
  thr220: ['Threshold 2×20', '10m 40-70%\n5m 70%\n2x(20m 97%, 5m 55%)\n10m 60-40%'],
  ou: ['Over-unders 3×9', '12m 40-70%\n3x(3x(2m 105%, 1m 92%), 5m 55%)\n8m 50%'],
  end120t: ['Endurance 2 h + tempo', '10m 45-65%\n25m 65%\n3x(15m 80%, 10m 65%)\n5m 65%\n5m 50%'],
  open45: ['Openers 45 min', '10m 45-65%\n20m 65%\n3x(1m 110%, 2m 55%)\n6m 50%'],
  thr45: ['Threshold 4×5', '10m 40-70%\n4x(5m 100%, 3m 55%)\n8m 50%'],
  end75: ['Endurance 75 min', '10m 45-65%\n60m 65%\n5m 50%'],
  z260: ['Endurance 60 min', '10m 45-65%\n45m 65%\n5m 50%'],
  tmp315: ['Tempo 3×15', '10m 50-70%\n3x(15m 80%, 5m 60%)\n5m 50%'],
  tmp318: ['Tempo 3×18', '10m 50-70%\n3x(18m 80%, 5m 60%)\n5m 50%'],
  tmp225: ['Tempo 2×25', '10m 50-70%\n2x(25m 82%, 6m 60%)\n6m 50%'],
  tmp212: ['Tempo 2×12', '10m 50-70%\n2x(12m 78%, 5m 60%)\n8m 50%'],
  z290: ['Long endurance 90 min', '10m 45-65%\n75m 65%\n5m 50%'],
  z2105: ['Long endurance 105 min', '10m 45-65%\n90m 65%\n5m 50%'],
  z2120: ['Long endurance 2 h', '10m 45-65%\n105m 65%\n5m 50%'],
  z275: ['Endurance 75 min', '10m 45-65%\n60m 65%\n5m 50%'],
  rec40: ['Recovery 40 min', '40m 50%']
};
// day keys: 0 Sun … 6 Sat. Four-week cycle, repeats.
const PLANS = {
  none: {name: 'No plan', weeks: null},
  threshold: {name: 'Threshold builder (4 weeks, 3 rides/wk)', weeks: [
    {2: 'thr310', 4: 'ss312', 6: 'end90'},
    {2: 'thr312', 4: 'ss315', 6: 'end105t'},
    {2: 'thr220', 4: 'ou', 6: 'end120t'},
    {2: 'open45', 4: 'thr45', 6: 'end75'}]},
  ultra: {name: 'Ultra base, bike cross-training (4 weeks)', weeks: [
    {2: 'z260', 4: 'tmp315', 6: 'z290'},
    {2: 'z260', 4: 'tmp318', 6: 'z2105'},
    {2: 'z260', 4: 'tmp225', 6: 'z2120'},
    {2: 'rec40', 4: 'tmp212', 6: 'z275'}]}
};
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function parseDur(t) {
  t = t.toLowerCase();
  let m = t.match(/^(\d+):(\d{2})$/);
  if (m) return +m[1] * 60 + +m[2];
  if (!/^(\d+(\.\d+)?(h|m|min|s|sec))+$/.test(t)) return NaN;
  let sec = 0;
  for (const x of t.matchAll(/(\d+(?:\.\d+)?)(h|min|m|sec|s)/g)) sec += +x[1] * (x[2] === 'h' ? 3600 : x[2][0] === 'm' ? 60 : 1);
  return sec;
}
function splitTop(s) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if ((ch === ',' || ch === '\n' || ch === ';') && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function parseText(text) {
  const steps = [];
  const walk = (s, depth) => {
    if (depth > 5) throw new Error('Too many nested repeats.');
    for (const item of splitTop(s)) {
      let m = item.match(/^(\d+)\s*[x×]\s*\((.*)\)$/is);
      if (m) { for (let i = 0; i < +m[1]; i++) walk(m[2], depth + 1); continue; }
      m = item.match(/^(\d+)\s*[x×]\s+(.*)$/is);
      if (m) { for (let i = 0; i < +m[1]; i++) walk(m[2].replace(/\//g, ','), depth + 1); continue; }
      const parts = item.replace(/@/g, ' ').split(/\s+/).filter(Boolean);
      let dur = NaN, lo = null, hi = null, abs = false, free = false;
      for (const p of parts) {
        const d = parseDur(p);
        if (!isNaN(d)) { dur = d; continue; }
        if (/^free$/i.test(p)) { free = true; continue; }
        const pm = p.match(/^(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?(%|w)$/i);
        if (pm) {
          abs = pm[3].toLowerCase() === 'w';
          const k = abs ? 1 : 0.01;
          lo = +pm[1] * k; hi = (pm[2] ? +pm[2] : +pm[1]) * k; continue;
        }
        throw new Error(`Could not read "${p}" in "${item}".`);
      }
      if (!(dur > 0)) throw new Error(`Missing duration in "${item}".`);
      if (!free && lo == null) throw new Error(`Missing power in "${item}".`);
      steps.push(free ? {dur, free: true} : {dur, lo, hi, abs});
    }
  };
  walk(text, 0);
  if (!steps.length) throw new Error('The workout is empty.');
  return steps;
}
function parseZwo(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const wk = doc.getElementsByTagName('workout')[0];
  if (!wk) throw new Error('No <workout> found in the .zwo file.');
  const num = (el, a, d) => { const v = parseFloat(el.getAttribute(a)); return isNaN(v) ? d : v; };
  const steps = [];
  for (const el of wk.children) {
    const t = el.tagName.toLowerCase(), dur = num(el, 'Duration', 0);
    if (t === 'warmup' || t === 'cooldown' || t === 'ramp') steps.push({dur, lo: num(el, 'PowerLow', .5), hi: num(el, 'PowerHigh', .5), abs: false});
    else if (t === 'steadystate') { const p = num(el, 'Power', (num(el, 'PowerLow', .6) + num(el, 'PowerHigh', .6)) / 2); steps.push({dur, lo: p, hi: p, abs: false}); }
    else if (t === 'intervalst') {
      const n = num(el, 'Repeat', 1), on = num(el, 'OnDuration', 60), off = num(el, 'OffDuration', 60);
      const pon = num(el, 'OnPower', num(el, 'PowerOnLow', 1)), poff = num(el, 'OffPower', num(el, 'PowerOffLow', .5));
      for (let i = 0; i < n; i++) { steps.push({dur: on, lo: pon, hi: pon, abs: false}); steps.push({dur: off, lo: poff, hi: poff, abs: false}); }
    } else if ((t === 'freeride' || t === 'maxeffort') && dur > 0) steps.push({dur, free: true});
  }
  if (!steps.length) throw new Error('No steps found in the .zwo file.');
  const nm = doc.getElementsByTagName('name')[0];
  return {steps: steps.filter(s => s.dur > 0), name: nm ? nm.textContent.trim() : ''};
}
function parseErgMrc(text) {
  const abs = /MINUTES\s+WATTS/i.test(text);
  if (!abs && !/MINUTES\s+PERCENT/i.test(text)) throw new Error('ERG/MRC header must say MINUTES WATTS or MINUTES PERCENT.');
  const body = (text.split(/\[COURSE DATA\]/i)[1] || '').split(/\[END COURSE DATA\]/i)[0];
  const pts = body.trim().split(/\r?\n/).map(l => l.trim().split(/\s+/).map(Number)).filter(p => p.length >= 2 && !isNaN(p[0]) && !isNaN(p[1]));
  const steps = [], k = abs ? 1 : 0.01;
  for (let i = 0; i < pts.length - 1; i++) {
    const dur = (pts[i + 1][0] - pts[i][0]) * 60;
    if (dur > 0.5) steps.push({dur: Math.round(dur), lo: pts[i][1] * k, hi: pts[i + 1][1] * k, abs});
  }
  if (!steps.length) throw new Error('No course data found.');
  const nm = text.match(/DESCRIPTION\s*=\s*(.*)/i);
  return {steps, name: nm ? nm[1].trim() : ''};
}
function buildWorkout(steps, name, text) {
  let t = 0;
  for (const s of steps) { s.start = t; t += s.dur; }
  return {name: name || 'Custom workout', steps, total: t, text: text || ''};
}

let workout = null;
function stepAt(t) {
  if (!workout) return -1;
  const st = workout.steps;
  for (let i = 0; i < st.length; i++) if (t < st[i].start + st[i].dur) return i;
  return -1;
}
function fracAt(s, t) { return s.lo + (s.hi - s.lo) * Math.max(0, Math.min(1, (t - s.start) / s.dur)); }
function wattsOf(s, t, intensity = 1) {
  if (!s || s.free) return null;
  const f = fracAt(s, t);
  return Math.round((s.abs ? f : f * S.ftp) * intensity);
}
function stepFrac(s, t) { if (!s || s.free) return null; const f = fracAt(s, t); return s.abs ? f / S.ftp : f; }
function zoneColor(f) {
  return f == null ? '#4b5660' : f < .56 ? '#7b8a95' : f < .76 ? '#4aa3df' : f < .91 ? '#3ccf7a' : f < 1.06 ? '#e8d43c' : f < 1.21 ? '#ff9a2e' : '#ff4a4a';
}
function stats(w) {
  let ss = 0, tt = 0;
  for (const s of w.steps) for (let x = 0; x < s.dur; x += 5) { const f = s.free ? .6 : stepFrac(s, s.start + x); ss += f * f * Math.min(5, s.dur - x); tt += Math.min(5, s.dur - x); }
  const IF = Math.sqrt(ss / Math.max(1, tt));
  return {IF, tss: Math.round(ss / 3600 * 100)};
}
function fmtTime(s) {
  s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0');
}

function setWorkout(w, quiet) {
  workout = w;
  if (ride) { ride.workoutDone = false; }
  $('wbox').hidden = !w; $('wchartCard').hidden = !w; updateHome(); if (tab === 'workouts') { renderPresets(); renderSteps(); } if (typeof showPlan === 'function' && $('homePlan')) showPlan();
  $('kRem').textContent = w ? 'Lap left' : 'Remaining';
  drawPreview(); drawWorkoutChart();
  if (!quiet) status(w ? `Workout ready: ${w.name}, ${fmtTime(w.total)}.` : 'Free ride: no workout, the trainer follows the route gradient.');
  if (!quiet && w && ride && ride.rec.length) status(`Workout changed to ${w.name}. It starts from 0:00 now.`);
  if (!quiet && ride) { ride.wt = 0; }
}
function useText(name) {
  try { setWorkout(buildWorkout(parseText($('wText').value), name || 'Custom workout', $('wText').value)); }
  catch (e) { status(e.message, true); }
}
function renderPresets() {
  const L = $('presetList');
  L.innerHTML = PRESETS.map(p => {
    const w = buildWorkout(parseText(p[1]), p[0]), st = stats(w);
    return `<button class="${workout && workout.name === p[0] ? 'on' : ''}"><canvas class="bar"></canvas><span><span class="t">${p[0]}</span><span class="sub">${fmtTime(w.total)} · IF ${st.IF.toFixed(2)} · TSS ${st.tss}</span></span><svg class="i go"><use href="#i-chev"/></svg></button>`;
  }).join('');
  L.querySelectorAll('button').forEach((b, i) => {
    b.onclick = () => { $('wText').value = PRESETS[i][1]; useText(PRESETS[i][0]); renderPresets(); };
    drawBars(b.querySelector('canvas'), buildWorkout(parseText(PRESETS[i][1]), ''), null, null, true);
  });
}
$('btUseText').onclick = () => useText();
$('btNoWork').onclick = () => setWorkout(null);
$('wFile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const t = await f.text();
    const r = /\.zwo$/i.test(f.name) || /<workout_file/i.test(t) ? parseZwo(t) : parseErgMrc(t);
    setWorkout(buildWorkout(r.steps, r.name || f.name.replace(/\.\w+$/, '')));
    $('wText').value = '';
  } catch (err) { status('Could not import: ' + err.message, true); }
  e.target.value = '';
});

/* ---- plan of the day ---- */
$('sPlan').innerHTML = Object.entries(PLANS).map(([k, p]) => `<option value="${k}">${p.name}</option>`).join('');
$('sPlan').value = PLANS[S.plan] ? S.plan : 'none';
$('sPlanStart').value = S.planStart;
$('sPlan').onchange = () => { S.plan = $('sPlan').value; saveS(); showPlan(); };
$('sPlanStart').onchange = () => { S.planStart = $('sPlanStart').value; saveS(); showPlan(); };
function planDay(offset) {
  const p = PLANS[S.plan];
  if (!p || !p.weeks || !S.planStart) return null;
  const start = new Date(S.planStart + 'T00:00:00'), d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + offset);
  const idx = Math.round((d - start) / 864e5);
  if (idx < 0) return {before: true, start};
  const week = Math.floor(idx / 7) % p.weeks.length, key = p.weeks[week][d.getDay()];
  return {week: week + 1, cycle: Math.floor(idx / 7 / p.weeks.length) + 1, day: DAYS[d.getDay()], date: d, key, w: key ? W[key] : null};
}
let planPick = null, selOff = 0;
function nextRide(off) { for (let o = off + 1; o < off + 8; o++) { const d = planDay(o); if (d && d.w) return d; } return null; }
const dayWord = (off, d) => off === 0 ? 'Today' : off === 1 ? 'Tomorrow' : off === -1 ? 'Yesterday' : d.day;
function dayHtml(off) {
  const p = PLANS[S.plan];
  if (!p || !p.weeks) return '<div class="sub">No training plan selected. Choose one under Workouts, or pick a preset.</div>';
  const d = planDay(off);
  if (!d) return '<div class="sub">Set the plan start date under Workouts.</div>';
  if (d.before) return `<div class="sub">Your plan starts on ${d.start.toDateString()}.</div>`;
  const head = `${dayWord(off, d)} · ${p.name.replace(/ \(.*/, '')} · week ${d.week} of 4`;
  if (d.w) {
    const w = buildWorkout(parseText(d.w[1]), d.w[0]), st = stats(w);
    const loaded = workout && workout.name === d.w[0];
    return `<div class="item"><span class="ic"><svg class="i"><use href="#i-bolt"/></svg></span><span style="min-width:0"><span class="t">${d.w[0]}</span><span class="sub">${head}</span></span></div>
      <div class="foot"><span class="b ${loaded ? 'dark' : ''}"><span class="d ${loaded ? 'g' : 'y'}"></span>${loaded ? 'Loaded' : 'Planned'}</span>
      <span class="meta">${fmtTime(w.total)} · TSS ${st.tss}${loaded ? '' : `<button class="b-btn" data-load="${off}">Load</button>`}</span></div>`;
  }
  const nx = nextRide(off);
  return `<div class="item"><span class="ic"><svg class="i"><use href="#i-moon"/></svg></span><span style="min-width:0"><span class="t">Rest or run day</span><span class="sub">${head}</span></span></div>
    <div class="foot"><span class="b"><span class="d"></span>Rest</span>${nx ? `<span class="meta">Next: ${nx.day.slice(0, 3)}<button class="b-btn ghost" data-load="${off}">Ride ${nx.w[0]}</button></span>` : ''}</div>`;
}
function renderWeek() {
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const dowMon = (now.getDay() + 6) % 7;
  let html = '';
  for (let i = 0; i < 7; i++) {
    const off = i - dowMon, dt = new Date(now); dt.setDate(now.getDate() + off);
    const pd = planDay(off);
    let sub = '–';
    if (pd && !pd.before) sub = pd.w ? Math.round(buildWorkout(parseText(pd.w[1]), '').total / 60) + ' min' : 'rest';
    html += `<button class="day${off === selOff ? ' on' : ''}${off === 0 ? ' today' : ''}" data-off="${off}"><span class="w">${DAYS[dt.getDay()].slice(0, 3)}</span><span class="n">${dt.getDate()}</span><span class="s">${sub}</span></button>`;
  }
  $('week').innerHTML = html;
  $('week').querySelectorAll('.day').forEach(b => b.onclick = () => { selOff = +b.dataset.off; showPlan(); });
  $('vMonth').textContent = now.toLocaleDateString('en-GB', {month: 'short', year: 'numeric'});
}
function showPlan() {
  $('planToday').innerHTML = dayHtml(0);
  $('homePlan').innerHTML = dayHtml(selOff);
  $('homePlanTitle').textContent = selOff === 0 ? "Today's plan" : (planDay(selOff) ? dayWord(selOff, planDay(selOff)) + "'s plan" : 'Plan');
  const d0 = planDay(0);
  planPick = d0 && d0.w ? d0.w : (nextRide(0) || {}).w || null;
  document.querySelectorAll('[data-load]').forEach(x => x.onclick = e => {
    e.stopPropagation();
    const off = +x.dataset.load, d = planDay(off), w = (d && d.w) || (nextRide(off) || {}).w;
    if (w) { $('wText').value = w[1]; useText(w[0]); }
  });
  renderWeek();
}
function loadPlanPick() {
  if (!planPick) { status('No planned ride this week. Pick a preset under Workouts.'); go('workouts'); return; }
  $('wText').value = planPick[1]; useText(planPick[0]);
}

function zoneName(f) { return f == null ? 'Free ride' : f < .56 ? 'Recovery' : f < .76 ? 'Endurance' : f < .91 ? 'Tempo' : f < 1.06 ? 'Threshold' : f < 1.21 ? 'VO2max' : 'Anaerobic'; }
function zoneBadge(f) {
  if (f == null) return '<span class="b"><span class="d"></span>Free ride</span>';
  if (f >= 1.06) return `<span class="b salmon">${zoneName(f)}</span>`;
  if (f >= .91) return `<span class="b dark">${zoneName(f)}</span>`;
  return `<span class="b"><span class="d ${f >= .76 ? 'y' : 'g'}"></span>${zoneName(f)}</span>`;
}
function renderSteps() {
  const box = $('steps');
  if (!workout) { box.innerHTML = '<span></span><button class="slot" id="slotPick"><svg class="i"><use href="#i-plus"/></svg>No workout, free ride. Pick one below</button>'; $('stepsTitle').textContent = 'Current workout'; const s = $('slotPick'); if (s) s.onclick = () => $('presetList').scrollIntoView({behavior: 'smooth'}); return; }
  $('stepsTitle').textContent = workout.name;
  const cur = ride && !ride.workoutDone && ride.t > 0 ? stepAt(ride.wt) : -1;
  const show = workout.steps.slice(0, 60);
  box.innerHTML = show.map((s, i) => {
    const t = fmtTime(s.start).split(':'), mid = s.start + s.dur / 2, f = s.free ? null : stepFrac(s, mid);
    const lo = s.free ? '' : Math.round((s.abs ? s.lo / S.ftp : s.lo) * 100), hi = s.free ? '' : Math.round((s.abs ? s.hi / S.ftp : s.hi) * 100);
    const title = s.free ? 'Ride the route' : lo !== hi ? `Ramp ${lo}–${hi}% FTP` : `${lo}% FTP`;
    const watts = s.free ? 'sim mode, no ERG' : lo !== hi ? `${wattsOf(s, s.start)}–${wattsOf(s, s.start + s.dur)} W` : `${wattsOf(s, s.start)} W`;
    const time = t.length === 3 ? `${t[0]}:${t[1]}<small>h:mm</small>` : `${t[0]}:${t[1]}<small>min</small>`;
    return `<div class="time">${time}</div><div class="card${i === cur ? ' cur' : ''}"><div class="item" style="justify-content:space-between"><span style="min-width:0"><span class="t">${title}</span><span class="sub">${fmtTime(s.dur)} · ${watts}</span></span>${zoneBadge(f)}</div></div>`;
  }).join('') + (workout.steps.length > 60 ? `<span></span><div class="sub">…and ${workout.steps.length - 60} more steps</div>` : '');
}
function sizeCanvas(c) {
  const Wd = c.clientWidth, H = c.clientHeight;
  c.width = Math.max(1, Wd * devicePixelRatio); c.height = Math.max(1, H * devicePixelRatio);
  const x = c.getContext('2d'); x.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  return {x, W: Wd, H};
}
function drawBars(c, w, nowT, rec, mini) {
  const {x, W: Wd, H} = sizeCanvas(c);
  if (!w || !Wd) return;
  const top = 8, base = H - 4, maxF = Math.max(1.3, ...w.steps.map(s => s.free ? 0 : Math.max(stepFrac(s, s.start), stepFrac(s, s.start + s.dur))));
  const X = t => t / w.total * Wd, Y = f => base - f / maxF * (base - top);
  for (const s of w.steps) {
    const n = Math.max(1, Math.ceil(X(s.dur) / 3));
    for (let i = 0; i < n; i++) {
      const t0 = s.start + s.dur * i / n, t1 = s.start + s.dur * (i + 1) / n;
      const f0 = s.free ? .45 : stepFrac(s, t0), f1 = s.free ? .45 : stepFrac(s, t1);
      x.fillStyle = zoneColor(s.free ? null : (f0 + f1) / 2);
      x.beginPath(); x.moveTo(X(t0), base); x.lineTo(X(t0), Y(f0)); x.lineTo(X(t1) + .6, Y(f1)); x.lineTo(X(t1) + .6, base); x.fill();
    }
  }
  if (!mini) {
    x.strokeStyle = 'rgba(12,26,51,.35)'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(0, Y(1)); x.lineTo(Wd, Y(1)); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#8b877f'; x.font = '700 11px Inter, sans-serif'; x.fillText('FTP', Wd - 26, Y(1) - 4);
  }
  if (nowT != null) {
    const px = X(Math.min(w.total, nowT));
    x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(0, 0, px, H);
    if (rec && rec.length) {
      x.strokeStyle = '#151515'; x.lineWidth = 2; x.beginPath();
      let first = true;
      for (let i = 0; i < rec.length; i += Math.max(1, Math.floor(rec.length / Wd))) {
        const r = rec[i]; if (r.wt == null || r.wt > w.total) continue;
        const yy = Y(Math.min(maxF, r.p / S.ftp));
        first ? x.moveTo(X(r.wt), yy) : x.lineTo(X(r.wt), yy); first = false;
      }
      x.stroke();
    }
    x.strokeStyle = '#e0663f'; x.lineWidth = 2; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, H); x.stroke();
  }
}
function drawPreview() {
  if (tab !== 'workouts') return;
  drawBars($('wprev'), workout, null);
  if (workout) { const st = stats(workout); $('wsum').textContent = `${workout.name} · ${fmtTime(workout.total)} · ${workout.steps.length} steps · IF ${st.IF.toFixed(2)} · TSS ${st.tss} at FTP ${S.ftp} W`; }
  else $('wsum').textContent = 'No workout: free ride on the route in sim mode.';
}
function drawWorkoutChart() { if (workout && ride) drawBars($('wchart'), workout, ride.wt, ride.rec); }

/* ================= route ================= */
let route = null, routeText = '';
function hav(a, b, c, d) {
  const R = 6371000, r = Math.PI / 180, dLa = (c - a) * r, dLo = (d - b) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function parseGPX(text, name) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This file is not valid GPX/XML.');
  let nodes = doc.getElementsByTagNameNS('*', 'trkpt');
  if (!nodes.length) nodes = doc.getElementsByTagNameNS('*', 'rtept');
  if (nodes.length < 2) throw new Error('No track or route points found in the GPX.');
  const raw = []; let noEle = 0;
  for (const n of nodes) {
    const lat = parseFloat(n.getAttribute('lat')), lon = parseFloat(n.getAttribute('lon'));
    if (isNaN(lat) || isNaN(lon)) continue;
    const e = n.getElementsByTagNameNS('*', 'ele')[0];
    let ele = e ? parseFloat(e.textContent) : NaN;
    if (isNaN(ele)) { ele = raw.length ? raw[raw.length - 1].ele : 0; noEle++; }
    raw.push({lat, lon, ele});
  }
  const pts = [raw[0]]; pts[0].d = 0;
  for (let i = 1; i < raw.length; i++) {
    const p = pts[pts.length - 1], q = raw[i], dd = hav(p.lat, p.lon, q.lat, q.lon);
    if (dd < 0.5) continue;
    q.d = p.d + dd; pts.push(q);
  }
  const total = pts[pts.length - 1].d;
  if (total < 100) throw new Error('Route is shorter than 100 m.');
  const n = Math.floor(total / STEP) + 1;
  const lat = new Float64Array(n), lon = new Float64Array(n), ele0 = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * STEP;
    while (j < pts.length - 2 && pts[j + 1].d < s) j++;
    const a = pts[j], b = pts[j + 1], f = Math.min(1, Math.max(0, (s - a.d) / (b.d - a.d)));
    lat[i] = a.lat + (b.lat - a.lat) * f; lon[i] = a.lon + (b.lon - a.lon) * f; ele0[i] = a.ele + (b.ele - a.ele) * f;
  }
  let ele = ele0;
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let sum = 0, c = 0;
      for (let k = Math.max(0, i - 3); k <= Math.min(n - 1, i + 3); k++) { sum += ele[k]; c++; }
      out[i] = sum / c;
    }
    ele = out;
  }
  const grade = new Float64Array(n); let gain = 0;
  for (let i = 0; i < n - 1; i++) {
    const de = ele[i + 1] - ele[i];
    grade[i] = Math.max(-20, Math.min(20, de / STEP * 100));
    if (de > 0) gain += de;
  }
  grade[n - 1] = grade[n - 2] || 0;
  let lo = Infinity, hi = -Infinity;
  for (const e of ele) { lo = Math.min(lo, e); hi = Math.max(hi, e); }
  return {name, lat, lon, ele, grade, n, total: (n - 1) * STEP, gain, lo, hi, noEle};
}
function at(d) {
  const r = route, x = Math.max(0, Math.min(r.total, d)) / STEP;
  const i = Math.min(r.n - 2, Math.floor(x)), f = x - i;
  return {lat: r.lat[i] + (r.lat[i + 1] - r.lat[i]) * f, lon: r.lon[i] + (r.lon[i + 1] - r.lon[i]) * f, ele: r.ele[i] + (r.ele[i + 1] - r.ele[i]) * f, grade: r.grade[i]};
}
function avgGrade(d, len) {
  const e = Math.min(route.total, d + len), L = e - d;
  return L > 1 ? (at(e).ele - at(d).ele) / L * 100 : at(d).grade;
}
function loadText(text, name, saved) {
  try { route = parseGPX(text, name); } catch (e) { status(e.message, true); return; }
  routeText = text;
  $('resume').hidden = true; $('rideEmpty').hidden = true; $('rideApp').hidden = false;
  $('btGo').disabled = false; $('btReset').disabled = false;
  $('rName').textContent = name.replace(/\.gpx$/i, '');
  $('rInfo').textContent = `${(route.total / 1000).toFixed(1)} km`; $('rInfo2').textContent = `${(route.total / 1000).toFixed(1)} km · ${Math.round(route.gain)} m climbing`;
  resetRide(!!saved);
  setupMap();
  if (saved) {
    if (saved.workout) setWorkout(saved.workout, true); else setWorkout(null, true);
    Object.assign(ride, saved.ride, {running: false, v: 0, recAcc: 0, saveAcc: 0, start: saved.ride.start ? new Date(saved.ride.start) : null});
    $('btGo').textContent = ride.finished ? 'Finished' : 'Resume';
    $('btFinish').disabled = ride.finished || ride.rec.length < 2;
    updateMap(at(ride.pos));
    requestAnimationFrame(() => { profBase = null; draw(); });
    status(ride.finished ? 'Finished ride restored. You can still save it.' : `Saved ride restored at ${(ride.dist / 1000).toFixed(2)} km, workout ${fmtTime(ride.wt)}. Connect the trainer, then press Resume.`);
    if (ride.finished) finish(true);
    return;
  }
  requestAnimationFrame(() => { profBase = null; draw(); });
  status(route.noEle ? `Loaded. ${route.noEle} points had no elevation, so those parts are flat.` : 'Route loaded. Connect your trainer, then tap Start Ride.');
}
function readFile(f) { if (f) f.text().then(t => loadText(t, f.name)); }
$('file').addEventListener('change', e => readFile(e.target.files[0]));
['dragenter', 'dragover'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); document.body.classList.add('drag'); }));
['dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); document.body.classList.remove('drag'); }));
document.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (!f) return; if (/\.(zwo|erg|mrc)$/i.test(f.name)) { $('wFile').files = e.dataTransfer.files; $('wFile').dispatchEvent(new Event('change')); } else readFile(f); });

/* ---- map ---- */
let map = null, marker = null, poly = null, follow = false;
let mapFit = false;
function showRideMap() {
  if (!map || tab !== 'ride') return;
  map.invalidateSize();
  if (mapFit && poly) { map.fitBounds(poly.getBounds(), {padding: [24, 24]}); mapFit = false; }
}
function setupMap() {
  const ll = [];
  for (let i = 0; i < route.n; i += Math.max(1, Math.floor(route.n / 3000))) ll.push([route.lat[i], route.lon[i]]);
  ll.push([route.lat[route.n - 1], route.lon[route.n - 1]]);
  if (window.L) {
    if (!map) {
      map = L.map('map');
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© OpenStreetMap'}).addTo(map);
      map.on('dragstart', () => { follow = false; });
      map.on('dblclick', () => { follow = true; });
      map.doubleClickZoom.disable();
    }
    if (poly) poly.remove(); if (marker) marker.remove();
    poly = L.polyline(ll, {color: '#e0663f', weight: 4}).addTo(map);
    marker = L.circleMarker(ll[0], {radius: 8, color: '#fff', weight: 3, fillColor: '#e0663f', fillOpacity: 1}).addTo(map);
    mapFit = true; showRideMap();
  } else $('mapfb').style.display = 'block';
}
function updateMap(p) {
  if (marker) { marker.setLatLng([p.lat, p.lon]); if (follow) map.setView([p.lat, p.lon], Math.max(map.getZoom(), 15)); }
}
function drawMapFallback(p) {
  const c = $('mapfb'); if (c.style.display !== 'block') return;
  const {x, W: Wd, H} = sizeCanvas(c); if (!Wd) return;
  let a = Infinity, b = -Infinity, cc = Infinity, d = -Infinity;
  for (let i = 0; i < route.n; i++) { a = Math.min(a, route.lat[i]); b = Math.max(b, route.lat[i]); cc = Math.min(cc, route.lon[i]); d = Math.max(d, route.lon[i]); }
  const k = Math.cos((a + b) / 2 * Math.PI / 180), sc = Math.min((Wd - 30) / ((d - cc) * k || 1e-9), (H - 30) / ((b - a) || 1e-9));
  const X = lo => 15 + (lo - cc) * k * sc, Y = la => H - 15 - (la - a) * sc;
  x.strokeStyle = '#e0663f'; x.lineWidth = 3; x.beginPath();
  for (let i = 0; i < route.n; i++) i ? x.lineTo(X(route.lon[i]), Y(route.lat[i])) : x.moveTo(X(route.lon[i]), Y(route.lat[i]));
  x.stroke(); x.fillStyle = '#151515'; x.beginPath(); x.arc(X(p.lon), Y(p.lat), 7, 0, 7); x.fill();
}

/* ---- elevation profile ---- */
function gradeText(g) { return g < -1 ? '#2f7fbf' : g < 2 ? '#3f8f4a' : g < 5 ? '#957900' : g < 8 ? '#c4650f' : g < 11 ? '#c6461d' : '#b0173f'; }
function gradeColor(g) { return g < -1 ? '#4aa3df' : g < 2 ? '#3ccf7a' : g < 5 ? '#e8d43c' : g < 8 ? '#ff9a2e' : g < 11 ? '#e0663f' : '#e0245e'; }
let profBase = null;
function drawProfileBase() {
  const c = $('prof'), Wd = c.clientWidth, H = c.clientHeight;
  if (!Wd) return;
  const off = document.createElement('canvas'); off.width = Wd * devicePixelRatio; off.height = H * devicePixelRatio;
  const x = off.getContext('2d'); x.scale(devicePixelRatio, devicePixelRatio);
  const pad = Math.max(5, (route.hi - route.lo) * .1), lo = route.lo - pad, hi = route.hi + pad;
  const X = d => d / route.total * Wd, Y = e => H - 16 - (e - lo) / (hi - lo) * (H - 22);
  const cols = Math.min(route.n - 1, Math.floor(Wd));
  for (let i = 0; i < cols; i++) {
    const d0 = i / cols * route.total, d1 = (i + 1) / cols * route.total, e0 = at(d0).ele, e1 = at(d1).ele;
    x.fillStyle = gradeColor((e1 - e0) / (d1 - d0) * 100);
    x.beginPath(); x.moveTo(X(d0), H - 16); x.lineTo(X(d0), Y(e0)); x.lineTo(X(d1) + .6, Y(e1)); x.lineTo(X(d1) + .6, H - 16); x.fill();
  }
  x.fillStyle = '#8b877f'; x.font = '600 12px Inter, sans-serif';
  x.fillText(Math.round(route.hi) + ' m', 4, 12); x.fillText(Math.round(route.lo) + ' m', 4, H - 3);
  const km = route.total / 1000, sk = km > 80 ? 20 : km > 30 ? 10 : km > 10 ? 5 : km > 4 ? 1 : .5;
  for (let k = sk; k < km; k += sk) { const px = X(k * 1000); if (px > 40 && px < Wd - 30) x.fillText(String(+k.toFixed(1)), px - 4, H - 3); }
  profBase = {off, W: Wd, X};
}
function drawProfile(d) {
  const c = $('prof');
  if (!profBase || profBase.W !== c.clientWidth) drawProfileBase();
  if (!profBase) return;
  const {x, W: Wd, H} = sizeCanvas(c);
  x.drawImage(profBase.off, 0, 0, Wd, H);
  const px = profBase.X(d);
  x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(0, 0, px, H - 16);
  x.strokeStyle = '#151515'; x.lineWidth = 2; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, H - 16); x.stroke();
  const a = sizeCanvas($('ahead')), len = Math.min(2000, route.total - d);
  if (len < 20) return;
  let lo = Infinity, hi = -Infinity;
  for (let s = 0; s <= len; s += STEP) { const e = at(d + s).ele; lo = Math.min(lo, e); hi = Math.max(hi, e); }
  const span = Math.max(20, hi - lo), mid = (hi + lo) / 2;
  const AX = s => s / 2000 * a.W, AY = e => a.H - 14 - ((e - (mid - span / 2)) / span) * (a.H - 18);
  for (let s = 0; s < len; s += STEP * 2) {
    const s1 = Math.min(len, s + STEP * 2), e0 = at(d + s).ele, e1 = at(d + s1).ele;
    a.x.fillStyle = gradeColor((e1 - e0) / (s1 - s) * 100);
    a.x.beginPath(); a.x.moveTo(AX(s), a.H - 14); a.x.lineTo(AX(s), AY(e0)); a.x.lineTo(AX(s1) + .6, AY(e1)); a.x.lineTo(AX(s1) + .6, a.H - 14); a.x.fill();
  }
  a.x.fillStyle = '#8b877f'; a.x.font = '600 12px Inter, sans-serif';
  a.x.fillText('Next 2 km', 4, a.H - 2); a.x.fillText(`${(hi - lo).toFixed(0)} m range`, a.W - 80, a.H - 2);
}
const ro = new ResizeObserver(() => { profBase = null; draw(); drawPreview(); });
ro.observe(document.body);

/* ================= Bluetooth ================= */
const FTMS = 0x1826, IBD = 0x2ad2, CPT = 0x2ad9;
const sens = {power: null, cad: null, hr: null, last: 0};
let trainer = null, cp = null, cpQ = Promise.resolve(), trainerOK = false, hrDev = null;
const lastSent = {mode: null, g: null, w: null, t: 0};
function cpWrite(bytes) {
  cpQ = cpQ.then(() => cp && cp.writeValueWithResponse(bytes)).catch(e => console.warn('Control point write failed', e));
  return cpQ;
}
function parseIBD(dv) {
  const len = dv.byteLength; if (len < 2) return;
  const f = dv.getUint16(0, true); let o = 2;
  const has = n => o + n <= len;
  if (!(f & 1)) o += 2;
  if (f & 2) o += 2;
  if (f & 4) { if (has(2)) sens.cad = dv.getUint16(o, true) / 2; o += 2; }
  if (f & 8) o += 2;
  if (f & 16) o += 3;
  if (f & 32) o += 2;
  if (f & 64) { if (has(2)) { sens.power = dv.getInt16(o, true); sens.last = performance.now(); } o += 2; }
  if (f & 128) o += 2;
  if (f & 256) o += 5;
  if (f & 512) { if (has(1) && !hrDev) sens.hr = dv.getUint8(o) || sens.hr; o += 1; }
}
async function connectTrainer() {
  if (!navigator.bluetooth) { status('Web Bluetooth is not available. Open this file in Chrome on a laptop or Android, with Bluetooth on.', true); return; }
  try {
    if (!trainer) {
      trainer = await navigator.bluetooth.requestDevice({filters: [{services: [FTMS]}]});
      trainer.addEventListener('gattserverdisconnected', () => { trainerOK = false; cp = null; setConn('trainer', false); status('Trainer disconnected. Click Trainer to reconnect.', true); });
    }
    status('Connecting to ' + (trainer.name || 'trainer') + '…');
    const svc = await (await trainer.gatt.connect()).getPrimaryService(FTMS);
    const ibd = await svc.getCharacteristic(IBD);
    ibd.addEventListener('characteristicvaluechanged', e => parseIBD(e.target.value));
    await ibd.startNotifications();
    cp = await svc.getCharacteristic(CPT);
    cp.addEventListener('characteristicvaluechanged', e => {
      const v = e.target.value;
      if (v.getUint8(0) === 0x80 && v.byteLength >= 3 && v.getUint8(2) !== 1) console.warn('Trainer refused op', v.getUint8(1), 'result', v.getUint8(2));
    });
    await cp.startNotifications();
    await cpWrite(new Uint8Array([0x00])); await cpWrite(new Uint8Array([0x07]));
    trainerOK = true; lastSent.mode = null; lastSent.t = 0;
    setConn('trainer', true, trainer.name);
    status((trainer.name || 'Trainer') + ' connected.');
  } catch (e) { status(e.name === 'NotFoundError' ? 'No trainer selected.' : 'Trainer connection failed: ' + e.message, e.name !== 'NotFoundError'); }
}
function sendGrade(g) {
  if (!trainerOK) return;
  const b = new DataView(new ArrayBuffer(7));
  b.setUint8(0, 0x11); b.setInt16(1, 0, true);
  b.setInt16(3, Math.round(Math.max(-40, Math.min(40, g)) * 100), true);
  b.setUint8(5, Math.max(0, Math.min(255, Math.round(S.crr * 10000))));
  b.setUint8(6, Math.max(0, Math.min(255, Math.round(0.5 * RHO * S.cda * 100))));
  cpWrite(new Uint8Array(b.buffer));
}
function sendPower(w) {
  if (!trainerOK) return;
  const b = new DataView(new ArrayBuffer(3));
  b.setUint8(0, 0x05); b.setInt16(1, Math.max(0, Math.min(2000, Math.round(w))), true);
  cpWrite(new Uint8Array(b.buffer));
}
function setConn(kind, on, name) {
  document.querySelectorAll(`[data-conn=${kind}]`).forEach(b => b.classList.toggle('on', on));
  document.querySelectorAll(`[data-connlbl=${kind}]`).forEach(l => l.textContent = on ? (name || 'Connected') : 'Not connected');
}
document.querySelectorAll('[data-act=trainer]').forEach(b => b.onclick = connectTrainer);
const connectHr = async () => {
  if (!navigator.bluetooth) { status('Web Bluetooth is not available in this browser.', true); return; }
  try {
    if (!hrDev) {
      hrDev = await navigator.bluetooth.requestDevice({filters: [{services: ['heart_rate']}]});
      hrDev.addEventListener('gattserverdisconnected', () => { setConn('hr', false); status('Heart rate strap disconnected.', true); });
    }
    const ch = await (await (await hrDev.gatt.connect()).getPrimaryService('heart_rate')).getCharacteristic('heart_rate_measurement');
    ch.addEventListener('characteristicvaluechanged', e => { const v = e.target.value; sens.hr = v.getUint8(0) & 1 ? v.getUint16(1, true) : v.getUint8(1); });
    await ch.startNotifications();
    setConn('hr', true, hrDev.name); status('Heart rate connected.');
  } catch (e) { if (e.name !== 'NotFoundError') status('Heart rate failed: ' + e.message, true); if (hrDev && !hrDev.gatt.connected) hrDev = null; }
};
document.querySelectorAll('[data-act=hr]').forEach(b => b.onclick = connectHr);

/* ================= ride ================= */
let ride = null;
function resetRide(keepSaved) {
  ride = {running: false, pos: 0, dist: 0, lap: 1, v: 0, t: 0, wt: 0, intensity: 1, climb: 0, lastEle: route ? at(0).ele : 0,
    rec: [], wsum: 0, start: null, recAcc: 0, saveAcc: 0, finished: false, workoutDone: false};
  if (!keepSaved) idb.del('wsession');
  $('btGo').textContent = 'Start'; $('btFinish').disabled = true;
  $('vInt').textContent = '100%';
  draw();
}
function currentStep() { return workout && ride && !ride.workoutDone ? stepAt(ride.wt) : -1; }
function targetWatts() { const i = currentStep(); return i < 0 ? null : wattsOf(workout.steps[i], ride.wt, ride.intensity); }
function power() {
  if (trainerOK) return performance.now() - sens.last > 3000 ? 0 : Math.max(0, sens.power || 0);
  const t = targetWatts();
  return t != null ? t : Math.max(0, S.watts || 0);
}
let wake = null;
async function keepAwake(on) { try { if (on && 'wakeLock' in navigator) wake = await navigator.wakeLock.request('screen'); else if (wake) { await wake.release(); wake = null; } } catch (e) {} }
let actx = null;
function beep(f, ms) {
  try {
    if (!actx) return;
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = f; g.gain.value = .15; o.connect(g); g.connect(actx.destination);
    o.start(); o.stop(actx.currentTime + ms / 1000);
  } catch (e) {}
}
function toggle() {
  if (!route || ride.finished) return;
  ride.running = !ride.running;
  try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) {}
  if (ride.running && !ride.start) ride.start = new Date();
  $('btGo').textContent = ride.running ? 'Pause' : 'Resume';
  keepAwake(ride.running);
  if (ride.running) { lastSent.mode = null; lastSent.t = 0; ensureFolderPermission(); }
  else {
    if (trainerOK) { sendGrade(0); lastSent.mode = 'sim'; }   // release ERG while paused
    saveSession().then(ok => ok && status(`Paused and saved at ${(ride.dist / 1000).toFixed(2)} km. It is safe to close the page.`));
  }
}
$('btGo').onclick = toggle;
$('btFinish').onclick = () => { if (ride && ride.rec.length >= 2 && !ride.finished) finish(); };
$('btReset').onclick = () => {
  const b = $('btReset');
  if (ride.rec.length > 30 && !ride.finished && b.dataset.arm !== '1') {
    b.dataset.arm = '1'; b.textContent = 'Tap again to restart';
    setTimeout(() => { b.dataset.arm = ''; b.textContent = 'Restart'; }, 3000);
    return;
  }
  b.dataset.arm = ''; b.textContent = 'Restart';
  keepAwake(false); resetRide(); if (trainerOK) sendGrade(0); status('Back at the start of the route and workout.');
};
$('btErg').onclick = () => { S.erg = !S.erg; saveS(); $('btErg').classList.toggle('on', S.erg); lastSent.mode = null; status(S.erg ? 'ERG on: the trainer holds the target watts.' : 'ERG off: the trainer follows the route gradient; ride to the target yourself.'); };
$('btErg').classList.toggle('on', S.erg);
function setInt(d) { if (!ride) return; ride.intensity = Math.max(.5, Math.min(1.5, Math.round((ride.intensity + d) * 100) / 100)); $('vInt').textContent = Math.round(ride.intensity * 100) + '%'; lastSent.w = null; }
$('btMinus').onclick = () => setInt(-.05);
$('btPlus').onclick = () => setInt(.05);
$('btSkip').onclick = () => {
  const i = currentStep(); if (i < 0) return;
  const s = workout.steps[i]; ride.wt = s.start + s.dur; lastSent.w = null;
  status(`Skipped to ${i + 1 < workout.steps.length ? 'the next interval' : 'the end of the workout'}.`);
};
document.addEventListener('keydown', e => { if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); toggle(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) saveSession(); else if (ride && ride.running) keepAwake(true); });
window.addEventListener('pagehide', () => saveSession());

function controlTrainer(now) {
  if (!trainerOK) return;
  const tgt = targetWatts();
  if (S.erg && tgt != null) {
    if (lastSent.mode !== 'erg' || (now - lastSent.t >= 1000 && (lastSent.w == null || Math.abs(tgt - lastSent.w) >= 1))) {
      sendPower(tgt); Object.assign(lastSent, {mode: 'erg', w: tgt, g: null, t: now});
    }
  } else {
    const g = avgGrade(ride.pos, Math.max(20, ride.v * 2)), gs = g * (S.diff / 100) * (g < 0 ? .5 : 1);
    if (lastSent.mode !== 'sim' || (now - lastSent.t > 1000 && (lastSent.g == null || Math.abs(gs - lastSent.g) >= .1 || now - lastSent.t > 5000))) {
      sendGrade(gs); Object.assign(lastSent, {mode: 'sim', g: gs, w: null, t: now});
    }
  }
}

let lastTick = performance.now();
function tick() {
  const now = performance.now(), dt = Math.min(1, (now - lastTick) / 1000);
  lastTick = now;
  if (!route || !ride) return;
  const P = power();
  if (ride.running) {
    const m = S.rider + S.bike, th = Math.atan(at(ride.pos).grade / 100), v = ride.v;
    const resist = m * G * (Math.sin(th) + S.crr * Math.cos(th)) + .5 * RHO * S.cda * v * v;
    ride.v = Math.max(0, Math.min(25, v + ((P * EFF / Math.max(v, 1)) - resist) / (m + 1.5) * dt));
    const step = ride.v * dt;
    ride.pos += step; ride.dist += step; ride.t += dt; ride.wsum += P * dt;
    // workout clock + countdown beeps
    if (workout && !ride.workoutDone) {
      const i0 = stepAt(ride.wt);
      const left0 = i0 >= 0 ? workout.steps[i0].start + workout.steps[i0].dur - ride.wt : 0;
      ride.wt += dt;
      const left1 = left0 - dt;
      if (i0 >= 0 && [3, 2, 1].some(k => left0 > k && left1 <= k)) beep(660, 120);
      if (ride.wt >= workout.total) {
        ride.workoutDone = true; beep(990, 400);
        status('Workout complete. Keep riding the route in sim mode, or press Finish.');
        lastSent.mode = null;
      } else if (stepAt(ride.wt) !== i0) beep(990, 250);
    }
    // route end: loop while the workout is running, otherwise finish
    if (ride.pos >= route.total) {
      if (workout && !ride.workoutDone) { ride.pos -= route.total; ride.lap++; ride.lastEle = at(ride.pos).ele; status(`Lap ${ride.lap} of the route.`); }
      else { ride.pos = route.total; finish(); }
    }
    const e = at(ride.pos).ele;
    if (e > ride.lastEle) ride.climb += e - ride.lastEle;
    ride.lastEle = e;
    ride.recAcc += dt;
    if (ride.recAcc >= 1) {
      ride.recAcc -= 1;
      const q = at(ride.pos), si = workout && !ride.workoutDone ? stepAt(ride.wt) : -1;
      ride.rec.push({ts: Date.now(), lat: q.lat, lon: q.lon, ele: q.ele, d: ride.dist, v: ride.v, p: Math.round(P), cad: sens.cad, hr: sens.hr,
        wt: workout ? Math.round(ride.wt) : null, si, tg: targetWatts()});
      updateMap(q);
      $('btFinish').disabled = ride.rec.length < 2;
    }
    if (!ride.finished) controlTrainer(now);
    ride.saveAcc += dt;
    if (ride.saveAcc >= 30) { ride.saveAcc = 0; saveSession(); }
  }
  draw(P);
}
setInterval(tick, 250);

function setV(id, val, unit) { $(id).innerHTML = val + (unit ? `<small>${unit}</small>` : ''); }
function draw(P) {
  updateHome();
  if (!route || !ride) return;
  const pw = Math.round(P ?? power()), tgt = targetWatts();
  setV('vPow', pw, 'W');
  $('vPow').style.color = tgt == null ? '' : Math.abs(pw - tgt) <= tgt * .05 ? 'var(--ok)' : pw < tgt ? '#ff9a2e' : '#ff6b6b';
  const g = avgGrade(ride.pos, 30);
  setV('vGrade', g.toFixed(1), '%'); $('vGrade').style.color = gradeText(g);
  setV('vSpd', (ride.v * 3.6).toFixed(1), 'km/h');
  setV('vCad', sens.cad == null ? '–' : Math.round(sens.cad), 'rpm');
  setV('vHr', sens.hr == null ? '–' : sens.hr, 'bpm');
  setV('vDist', (ride.dist / 1000).toFixed(2), 'km');
  setV('vRem', ((route.total - ride.pos) / 1000).toFixed(2), 'km');
  $('kRem').textContent = workout ? `Lap ${ride.lap} left` : 'Remaining';
  setV('vTime', fmtTime(ride.t));
  setV('vClimb', Math.round(ride.climb), 'm');
  setV('vAvgP', ride.t > 0 ? Math.round(ride.wsum / ride.t) : 0, 'W');
  const n5 = avgGrade(ride.pos, 500);
  setV('vNext', n5.toFixed(1), '%'); $('vNext').style.color = gradeText(n5);
  if (workout) {
    const i = currentStep(), s = i >= 0 ? workout.steps[i] : null;
    if (ride.workoutDone || !s) {
      setV('vTarget', 'Done'); $('sTarget').textContent = 'Free ride in sim mode';
      setV('vLeft', '–'); $('sStep').textContent = ''; setV('vNextStep', '–'); $('sNextStep').textContent = '';
    } else {
      $('kTarget').textContent = s.free ? 'Free section' : (S.erg && trainerOK ? 'ERG target' : 'Target');
      if (s.free) { setV('vTarget', 'Free'); $('sTarget').textContent = 'Trainer follows the gradient'; }
      else { setV('vTarget', tgt, 'W'); $('sTarget').textContent = `${Math.round(stepFrac(s, ride.wt) * ride.intensity * 100)}% FTP`; $('vTarget').style.color = zoneColor(stepFrac(s, ride.wt) * ride.intensity); }
      if (s.free) $('vTarget').style.color = '';
      setV('vLeft', fmtTime(s.start + s.dur - ride.wt));
      $('sStep').textContent = `Step ${i + 1} of ${workout.steps.length} · ${fmtTime(workout.total - ride.wt)} to go`;
      const nx = workout.steps[i + 1];
      if (nx) { const nw = wattsOf(nx, nx.start, ride.intensity); setV('vNextStep', nx.free ? 'Free' : nw, nx.free ? '' : 'W'); $('sNextStep').textContent = `for ${fmtTime(nx.dur)}${nx.lo !== nx.hi && !nx.free ? ' (ramp)' : ''}`; }
      else { setV('vNextStep', 'End'); $('sNextStep').textContent = 'Cool-down done'; }
    }
    drawWorkoutChart();
    if (tab === 'workouts' && ride.running && Math.floor(ride.t) % 5 === 0) renderSteps();
  }
  drawProfile(ride.pos);
  if (!marker) drawMapFallback(at(ride.pos));
}

/* ================= finish, export, storage ================= */
function finish(restored) {
  ride.running = false; ride.finished = true;
  if (!restored) { keepAwake(false); if (trainerOK) sendGrade(0); saveSession(); }
  $('btGo').textContent = 'Finished'; $('btFinish').disabled = true;
  const hrs = ride.rec.filter(r => r.hr).map(r => r.hr);
  let np = 0;
  if (ride.rec.length > 30) {
    const p = ride.rec.map(r => r.p), roll = [];
    let s = 0; for (let i = 0; i < p.length; i++) { s += p[i]; if (i >= 30) s -= p[i - 30]; if (i >= 29) roll.push((s / 30) ** 4); }
    np = Math.round((roll.reduce((a, b) => a + b, 0) / roll.length) ** .25);
  }
  const IF = np ? np / S.ftp : 0;
  const rows = [
    ['Workout', workout ? workout.name : 'Free ride'], ['Distance', (ride.dist / 1000).toFixed(2) + ' km' + (ride.lap > 1 ? ` (${ride.lap} laps)` : '')],
    ['Time', fmtTime(ride.t)], ['Average power', Math.round(ride.wsum / Math.max(1, ride.t)) + ' W'],
    ['Normalized power', np ? np + ' W' : '–'], ['IF / TSS', np ? `${IF.toFixed(2)} / ${Math.round(ride.t * np * IF / (S.ftp * 3600) * 100)}` : '–'],
    ['Climbed', Math.round(ride.climb) + ' m'], ['Average HR', hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) + ' bpm' : '–'],
    ['Energy', Math.round(ride.wsum / 1000) + ' kJ']
  ];
  $('doneStats').innerHTML = rows.map(r => `<dt>${r[0]}</dt><dd>${String(r[1]).replace(/[<&>]/g, '')}</dd>`).join('');
  $('btFolderSave').hidden = !dirHandle; $('btShare').hidden = !canShareFiles();
  note(''); $('done').classList.add('open');
  if (dirHandle && !restored) saveToFolder(false).then(ok => note(ok ? `Saved to ${dirHandle.name}/${fileName()}. OneDrive will sync it.` : `Tap "Save to folder" to allow saving into ${dirHandle.name}.`, ok));
}
function note(t, ok) { $('saveNote').textContent = t; $('saveNote').classList.toggle('ok', !!ok); }
$('btClose').onclick = () => $('done').classList.remove('open');

function tcx() {
  const r = ride.rec, iso = t => new Date(t).toISOString();
  // one lap per workout step (consecutive records with the same step), else one lap
  const groups = [];
  for (const x of r) { const g = groups[groups.length - 1]; if (g && g.si === x.si) g.recs.push(x); else groups.push({si: x.si, recs: [x]}); }
  const tp = x => `<Trackpoint><Time>${iso(x.ts)}</Time><Position><LatitudeDegrees>${x.lat.toFixed(7)}</LatitudeDegrees><LongitudeDegrees>${x.lon.toFixed(7)}</LongitudeDegrees></Position><AltitudeMeters>${x.ele.toFixed(1)}</AltitudeMeters><DistanceMeters>${x.d.toFixed(1)}</DistanceMeters>` +
    (x.hr ? `<HeartRateBpm><Value>${x.hr}</Value></HeartRateBpm>` : '') + (x.cad != null ? `<Cadence>${Math.min(254, Math.round(x.cad))}</Cadence>` : '') +
    `<Extensions><ns3:TPX><ns3:Speed>${x.v.toFixed(2)}</ns3:Speed><ns3:Watts>${x.p}</ns3:Watts></ns3:TPX></Extensions></Trackpoint>`;
  let prevD = 0;
  const laps = groups.map(g => {
    const last = g.recs[g.recs.length - 1], dist = last.d - prevD; prevD = last.d;
    const kj = g.recs.reduce((a, b) => a + b.p, 0) / 1000;
    return `<Lap StartTime="${iso(g.recs[0].ts)}"><TotalTimeSeconds>${g.recs.length}</TotalTimeSeconds><DistanceMeters>${dist.toFixed(1)}</DistanceMeters><Calories>${Math.round(kj)}</Calories><Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>\n${g.recs.map(tp).join('\n')}\n</Track></Lap>`;
  }).join('\n');
  const esc = s => String(s).replace(/[<&>]/g, '');
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
<Activities><Activity Sport="Biking"><Id>${iso(r[0].ts)}</Id>
${laps}
<Notes>GPX Ride: ${esc(route.name || 'route')}${workout ? ' · ' + esc(workout.name) : ''}</Notes>
</Activity></Activities></TrainingCenterDatabase>`;
}
function fileName() {
  const d = new Date(ride.rec[0].ts), p = n => String(n).padStart(2, '0');
  const rn = ((workout ? workout.name + '-' : '') + (route.name || 'route').replace(/\.gpx$/i, '')).replace(/[^\w-]+/g, '_').slice(0, 50);
  return `ride-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}-${rn}.tcx`;
}
const tcxBlob = () => new Blob([tcx()], {type: 'application/vnd.garmin.tcx+xml'});
$('btExport').onclick = () => {
  if (!ride || ride.rec.length < 2) { note('Nothing recorded yet.'); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(tcxBlob()); a.download = fileName();
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  note('Downloaded. On Strava, set the activity type to Virtual Ride.', true);
};

const idb = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('gpxride', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const run = (mode, fn) => open().then(db => new Promise((res, rej) => {
    const tx = db.transaction('kv', mode), q = fn(tx.objectStore('kv'));
    tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error);
  }));
  return {
    get: k => run('readonly', s => s.get(k)).catch(() => undefined),
    set: (k, v) => run('readwrite', s => s.put(v, k)).then(() => true).catch(e => { console.warn(e); return false; }),
    del: k => run('readwrite', s => s.delete(k)).catch(() => {})
  };
})();
function saveSession() {
  if (!route || !ride || !ride.rec.length) return Promise.resolve(false);
  const r = ride;
  return idb.set('wsession', {
    text: routeText, name: route.name, savedAt: Date.now(), workout,
    ride: {pos: r.pos, dist: r.dist, lap: r.lap, t: r.t, wt: r.wt, intensity: r.intensity, climb: r.climb, lastEle: r.lastEle, rec: r.rec, wsum: r.wsum,
      start: r.start ? r.start.getTime() : null, finished: r.finished, workoutDone: r.workoutDone}
  });
}
let pending = null;
idb.get('wsession').then(s => {
  if (!s || !s.ride || route) return;
  pending = s;
  const esc = t => String(t).replace(/[<&>]/g, '');
  $('resumeInfo').innerHTML = `Saved ride: <b>${esc((s.name || 'Route').replace(/\.gpx$/i, ''))}</b> · ${(s.ride.dist / 1000).toFixed(1)} km · ${fmtTime(s.ride.t)}${s.ride.finished ? ' · finished' : ''}`;
  $('resume').hidden = false;
});
$('btResume').onclick = () => { if (pending) loadText(pending.text, pending.name, pending); };
$('btDiscard').onclick = () => { idb.del('wsession'); pending = null; $('resume').hidden = true; };

let dirHandle = null;
function showFolder() {
  $('folderName').textContent = dirHandle ? dirHandle.name : (window.showDirectoryPicker ? 'Not chosen. Finished rides download instead.' : 'Not supported in this browser. Use Download or Share.');
  $('btFolder').disabled = !window.showDirectoryPicker;
}
idb.get('dir').then(h => { if (h) dirHandle = h; showFolder(); });
$('btFolder').onclick = async () => {
  try { dirHandle = await window.showDirectoryPicker({id: 'gpxride', mode: 'readwrite'}); await idb.set('dir', dirHandle); showFolder(); status('Finished rides will be saved to ' + dirHandle.name + '.'); }
  catch (e) { if (e.name !== 'AbortError') status('Could not use that folder: ' + e.message, true); }
};
async function ensureFolderPermission() {
  if (!dirHandle) return;
  try { if (await dirHandle.queryPermission({mode: 'readwrite'}) !== 'granted') await dirHandle.requestPermission({mode: 'readwrite'}); } catch (e) {}
}
async function saveToFolder(interactive) {
  if (!dirHandle || !ride || ride.rec.length < 2) return false;
  try {
    let p = await dirHandle.queryPermission({mode: 'readwrite'});
    if (p !== 'granted' && interactive) p = await dirHandle.requestPermission({mode: 'readwrite'});
    if (p !== 'granted') return false;
    const w = await (await dirHandle.getFileHandle(fileName(), {create: true})).createWritable();
    await w.write(tcxBlob()); await w.close();
    return true;
  } catch (e) { console.warn(e); return false; }
}
$('btFolderSave').onclick = async () => { const ok = await saveToFolder(true); note(ok ? `Saved to ${dirHandle.name}/${fileName()}. OneDrive will sync it.` : 'Could not write to the folder. Use Download instead.', ok); };
function canShareFiles() { try { return !!(navigator.canShare && navigator.canShare({files: [new File(['x'], 'x.tcx', {type: 'text/xml'})]})); } catch (e) { return false; } }
$('btShare').onclick = async () => {
  try { await navigator.share({files: [new File([tcxBlob()], fileName(), {type: 'application/vnd.garmin.tcx+xml'})], title: 'Ride'}); note('Shared.', true); }
  catch (e) { if (e.name !== 'AbortError') note('Share failed: ' + e.message); }
};
window.addEventListener('beforeunload', () => saveSession());

// start with today's planned workout pre-loaded if there is one
{
  const d = planDay(0);
  if (d && d.w) { $('wText').value = d.w[1]; try { setWorkout(buildWorkout(parseText(d.w[1]), d.w[0]), true); } catch (e) {} }
  else { $('wText').value = PRESETS[1][1]; }
}
function updateHome() {
  $('hRoute').textContent = route ? route.name.replace(/\.gpx$/i, '') : 'No route loaded';
  $('hRouteSub').textContent = route ? `${(route.total / 1000).toFixed(1)} km · ${Math.round(route.gain)} m climbing` : 'Tap to load a GPX file';
  const rb = !route ? '<span class="d r"></span>Not loaded' : ride && ride.finished ? 'Finished' : ride && ride.running ? '<span class="d g"></span>Riding' : ride && ride.t > 0 ? '<span class="d y"></span>Paused' : '<span class="d g"></span>Ready';
  if ($('hRouteBadge').dataset.h !== rb) { $('hRouteBadge').dataset.h = rb; $('hRouteBadge').innerHTML = rb; $('hRouteBadge').className = 'b' + (ride && ride.finished ? ' dark' : ''); }
  $('hWork').textContent = workout ? workout.name : 'Free ride';
  $('hWorkSub').textContent = workout ? `${fmtTime(workout.total)} · ${workout.steps.length} steps · FTP ${S.ftp} W` : "Trainer follows the route's hills";
  const wb = workout ? '<span class="d g"></span>ERG workout' : '<span class="d"></span>Sim mode';
  if ($('hWorkBadge').dataset.h !== wb) { $('hWorkBadge').dataset.h = wb; $('hWorkBadge').innerHTML = wb; }
  $('segFree').classList.toggle('on', !workout); $('segWork').classList.toggle('on', !!workout);
  $('rWork').textContent = workout ? `${workout.name} · ${fmtTime(workout.total)}` : 'Free ride on the route';
  if (!route) { $('rName').textContent = 'Ride'; }
  const lbl = !route ? 'Load a Route' : ride && ride.finished ? 'Ride Finished' : ride && ride.running ? 'Back to Ride' : ride && ride.t > 0 ? 'Resume Ride' : 'Start Ride';
  const b = $('btStart');
  if (b.dataset.l !== lbl) { b.dataset.l = lbl; b.innerHTML = lbl + ' <svg class="i"><use href="#i-arrow"/></svg>'; }
}
$('fRoute').onclick = () => $('file').click();
$('btAddRoute').onclick = () => $('file').click();
$('btLoad2').onclick = () => $('file').click();
$('fWork').onclick = () => go('workouts');
$('btImport').onclick = () => $('wFile').click();
$('btNewWork').onclick = () => { $('wText').focus(); $('ownTitle').scrollIntoView({behavior: 'smooth'}); };
$('segFree').onclick = () => { if (workout) setWorkout(null); };
$('segWork').onclick = () => { if (!workout) { if (planPick) loadPlanPick(); else go('workouts'); } };
$('btStart').onclick = () => {
  if (!route) { $('file').click(); return; }
  go('ride');
  if (!ride.running && !ride.finished) toggle();
};
updateHome(); showPlan();
window.gpxRideDebug = {get ride() { return ride; }, get workout() { return workout; }, tcx, parseText, parseZwo, parseErgMrc};
}
