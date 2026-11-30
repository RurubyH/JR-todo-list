'use strict';
/* =========================================================
 * 待辦 App 前端（GitHub Pages）
 * 唯一要改的地方：把下面的網址換成你的 GAS 網頁應用程式網址
 * ========================================================= */
const API_URL = 'https://script.google.com/macros/s/AKfycbw2xLXigE5dpZpSDFLwWIx_lLWj8zU23iLCLaXw48SeaMYboVxDRhFD63iLRwsLftnE/exec';

/* ---------- 小工具 ---------- */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseD = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return fmt(d); };
const todayS = () => fmt(new Date());
const tomorrowS = () => addDays(todayS(), 1);
const nowLocal = () => { const d = new Date(); return `${fmt(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const WD = ['日', '一', '二', '三', '四', '五', '六'];
const WD7 = ['', '一', '二', '三', '四', '五', '六', '日'];
/* 日期一律 MM/DD */
const md = (s) => { const d = parseD(s); return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`; };
const longDate = (s) => `${md(s)} 週${WD[parseD(s).getDay()]}`;
const shortDate = (s) => (s ? md(s) : '');
const stampText = (iso) => { const t = String(iso || ''); return t.length >= 16 ? `${t.slice(5, 7)}/${t.slice(8, 10)} ${t.slice(11, 16)}` : t; };
const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const fromMin = (n) => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;

const PRI = {
  3: { n: '高', c: '#C8352B', b: '#FCEBEA' },
  2: { n: '中', c: '#8F5A00', b: '#FDF1DC' },
  1: { n: '低', c: '#2453D6', b: '#E8EEFC' },
  0: { n: '無', c: '#9AA0AA', b: '#EEF0F3' }
};
const ALARMS = [['', '無'], ['0', '準時'], ['10', '前 10 分'], ['30', '前 30 分'], ['1440', '前 1 天']];

const svg = (d, s = 22, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  today: '<rect x="4" y="5" width="16" height="15" rx="2"></rect><path d="M4 10h16M9 3v4M15 3v4"></path>',
  plan: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"></path>',
  matrix: '<rect x="4" y="4" width="7" height="7" rx="1.5"></rect><rect x="13" y="4" width="7" height="7" rx="1.5"></rect><rect x="4" y="13" width="7" height="7" rx="1.5"></rect><rect x="13" y="13" width="7" height="7" rx="1.5"></rect>',
  lists: '<path d="M9 6h11M9 12h11M9 18h11"></path><circle cx="4.5" cy="6" r="1"></circle><circle cx="4.5" cy="12" r="1"></circle><circle cx="4.5" cy="18" r="1"></circle>',
  plus: '<path d="M12 5v14M5 12h14"></path>',
  back: '<path d="M15 5l-7 7 7 7"></path>',
  check: '<path d="M5 12l5 5 9-10"></path>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4"></path>',
  repeat: '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5"></path>',
  inbox: '<path d="M4 13l3-8h10l3 8v6H4zM4 13h5l1 2h4l1-2h5"></path>',
  warn: '<path d="M12 7v6M12 17h.01"></path>',
  circle: '<circle cx="12" cy="12" r="7"></circle>'
};

/* ---------- 儲存 ---------- */
const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 空間不足或私密模式 */ } }
};

/* ---------- 狀態 ---------- */
const S = {
  lists: [], tasks: [], recurring: [], me: null, members: [], who: 'me', ldraft: null, lineSheet: null,
  view: 'day', day: todayS(), seg: 'open', filter: null, mscope: 'today',
  edit: null, editNew: false, rdraft: null, pick: null, showDone: false
};

/* 專屬連結 ?k=xxxx：存起來，網址保留（加到主畫面時才會帶著） */
const TOKEN = (() => {
  const k = new URL(location.href).searchParams.get('k');
  if (k) LS.set('todo_k', k);
  return LS.get('todo_k', '');
})();

/* ---------- 與後端溝通 ---------- */
async function api(action, payload = {}) {
  const res = await fetch(API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ k: TOKEN, action }, payload)) });
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'ERROR');
  return j.data;
}

let queue = LS.get('todo_queue', []);
let flushing = false;
function enqueue(action, payload) {
  queue.push({ action, payload });
  LS.set('todo_queue', queue);
  flush();
}
async function flush() {
  if (flushing) return;
  flushing = true;
  let needRefresh = false;
  setSync('同步中…');
  while (queue.length) {
    const job = queue[0];
    try {
      await api(job.action, job.payload);
      if (job.action === 'saveRecurring' || job.action === 'deleteRecurring') needRefresh = true;
    } catch (e) {
      if (e instanceof TypeError) { setSync('離線中，恢復連線後自動同步'); flushing = false; return; }
      if (String(e.message).includes('UNAUTHORIZED')) { queue = []; LS.set('todo_queue', queue); flushing = false; showLocked(); return; }
      toast('有一筆沒存成功：' + e.message);
    }
    queue.shift();
    LS.set('todo_queue', queue);
  }
  flushing = false;
  setSync('已同步');
  if (needRefresh) refresh();
}

async function refresh() {
  if (!TOKEN || API_URL.startsWith('PASTE')) return;
  if (queue.length) { await flush(); if (queue.length) return; }
  try {
    const d = await api('bootstrap');
    S.lists = d.lists.sort((a, b) => Number(a.order) - Number(b.order));
    S.tasks = d.tasks.map(normTask);
    S.recurring = d.recurring.map(normRule);
    S.me = d.me;
    S.members = d.members || [];
    saveCache();
    setSync('已同步');
    render();
  } catch (e) {
    if (String(e.message).includes('UNAUTHORIZED')) showLocked();
    else setSync('離線中，顯示上次的資料');
  }
}

function normTask(t) {
  let subs = [];
  if (Array.isArray(t.subtasks)) subs = t.subtasks;
  else { try { subs = t.subtasks ? JSON.parse(t.subtasks) : []; } catch (e) { subs = []; } }
  return Object.assign({}, t, { priority: Number(t.priority || 0), done: t.done === '1' || t.done === true, subtasks: subs });
}
function serTask(t) {
  const o = Object.assign({}, t);
  o.priority = String(t.priority || 0);
  o.done = t.done ? '1' : '';
  o.subtasks = JSON.stringify(t.subtasks || []);
  return o;
}
function normRule(r) {
  let rule = {};
  if (r.rule && typeof r.rule === 'object') rule = r.rule;
  else { try { rule = JSON.parse(r.rule || '{}'); } catch (e) { rule = {}; } }
  return Object.assign({}, r, { rule, priority: Number(r.priority || 0), lead: Number(r.lead || 0) });
}
function saveCache() { LS.set('todo_cache', { lists: S.lists, tasks: S.tasks, recurring: S.recurring, me: S.me, members: S.members }); }

/* ---------- 資料修改（先改畫面，再背景同步） ---------- */
function putTask(t) {
  t.updated = nowLocal();
  if (!t.created) t.created = t.updated;
  const i = S.tasks.findIndex((x) => x.id === t.id);
  if (i >= 0) S.tasks[i] = t; else S.tasks.push(t);
  saveCache();
  enqueue('saveTask', { task: serTask(t) });
}
function putTasks(list) {
  if (!list.length) return;
  const n = nowLocal();
  list.forEach((t) => {
    t.updated = n;
    const i = S.tasks.findIndex((x) => x.id === t.id);
    if (i >= 0) S.tasks[i] = t;
  });
  saveCache();
  enqueue('saveTasks', { tasks: list.map(serTask) });
}
const getTask = (id) => S.tasks.find((t) => t.id === id);

/* ---------- 查詢 ---------- */
const live = () => S.tasks.filter((t) => t.deleted !== '1');
const openT = () => live().filter((t) => !t.done);
const isOverdue = (t) => !t.done && t.date && t.date < todayS();
const listOf = (id) => S.lists.find((l) => l.id === id);
const memberOf = (id) => S.members.find((m) => m.id === id);
const myId = () => (S.me ? S.me.id : '');
const isShared = (listId) => { const l = listOf(listId); return !!(l && l.shared === '1'); };
const multi = () => S.members.length > 1;
/* 「我的」＝指派給我，或沒指派的（共同的、我自己的） */
const mine = (t) => !t.assignee || t.assignee === myId();
const scopedOpen = () => openT().filter((t) => S.who === 'all' || mine(t));
const whoName = (id) => (id === myId() ? '我' : (memberOf(id) || {}).name || '');
function whoChips() {
  if (!multi()) return '';
  return `<div class="who">${['me', 'all'].map((v) => `<button class="${S.who === v ? 'on' : ''}" data-act="who" data-v="${v}">${v === 'me' ? '我的' : '全部'}</button>`).join('')}</div>`;
}
const sortTasks = (a, b) =>
  (a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 :
  b.priority - a.priority || (a.created < b.created ? -1 : 1);
const sortByDate = (a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : sortTasks(a, b);

function counts() {
  const t = todayS(), o = scopedOpen();
  return {
    today: o.filter((x) => x.date && x.date <= t).length,
    tomorrow: o.filter((x) => x.date === addDays(t, 1)).length,
    inbox: o.filter((x) => !x.list).length,
    open: o.length,
    done: live().filter((x) => x.done).length,
    overdue: o.filter(isOverdue).length
  };
}

/* ---------- 快速輸入解析：「明天 10點 叫貨 !高 #飪點」 ---------- */
function parseQuick(text) {
  let s = ' ' + text + ' ';
  const r = {};
  const t0 = todayS();
  s = s.replace(/[!！](高|中|低|無)/, (m, p) => { r.priority = { 高: 3, 中: 2, 低: 1, 無: 0 }[p]; return ' '; });
  s = s.replace(/[#＃]([^\s#＃!！]+)/, (m, name) => {
    const l = S.lists.find((x) => x.name === name) || S.lists.find((x) => x.name.startsWith(name));
    if (l) { r.list = l.id; return ' '; }
    return m;
  });
  s = s.replace(/[@＠]([^\s@＠#＃!！]+)/, (m, name) => {
    if (name === '我') { r.assignee = myId(); return ' '; }
    const mm = S.members.find((x) => x.name === name) || S.members.find((x) => x.name.startsWith(name));
    if (mm) { r.assignee = mm.id; return ' '; }
    return m;
  });
  const rel = { 今天: 0, 今日: 0, 明天: 1, 明日: 1, 後天: 2, 大後天: 3 };
  s = s.replace(/(大後天|後天|明天|明日|今天|今日)/, (m) => { r.date = addDays(t0, rel[m]); return ' '; });
  if (!r.date) {
    s = s.replace(/(下)?(?:週|周|星期|禮拜)([一二三四五六日天])/, (m, nx, w) => {
      const target = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 }[w];
      const cur = parseD(t0).getDay() || 7;
      let diff = target - cur;
      if (nx) diff = 7 - cur + target;
      else if (diff < 0) diff += 7;
      r.date = addDays(t0, diff);
      return ' ';
    });
  }
  if (!r.date) {
    s = s.replace(/(\d{1,2})[/月](\d{1,2})[日號号]?/, (m, mo, d) => {
      if (Number(mo) > 12 || Number(d) > 31) return m;
      const y = parseD(t0).getFullYear();
      let ds = `${y}-${pad(mo)}-${pad(d)}`;
      if (ds < t0) ds = `${y + 1}-${pad(mo)}-${pad(d)}`;
      r.date = ds;
      return ' ';
    });
  }
  s = s.replace(/(上午|早上|中午|下午|晚上)?\s*(\d{1,2})\s*(?:[:：](\d{2})|[點点](半|(\d{1,2})分?)?)/, (m, ap, h, mm1, g4, mm2) => {
    let hh = Number(h);
    const mi = mm1 ? Number(mm1) : g4 === '半' ? 30 : mm2 ? Number(mm2) : 0;
    if ((ap === '下午' || ap === '晚上') && hh < 12) hh += 12;
    if (ap === '中午' && hh < 11) hh += 12;
    if (hh > 23 || mi > 59) return m;
    r.time = `${pad(hh)}:${pad(mi)}`;
    return ' ';
  });
  if (r.time && !r.date) r.date = t0;
  r.title = s.replace(/\s+/g, ' ').trim();
  return r;
}
function previewText(r) {
  const p = [];
  if (r.date) p.push(shortDate(r.date));
  if (r.time) p.push(r.time);
  if (r.priority != null) p.push('優先度' + PRI[r.priority].n);
  if (r.list) p.push(listOf(r.list).name);
  if (r.assignee) p.push('負責：' + whoName(r.assignee));
  return p.length ? '→ ' + p.join('・') : '';
}

/* ---------- 固定事項的文字說明 ---------- */
function ruleText(rule) {
  switch (rule.type) {
    case 'daily': return '每天';
    case 'weekdays': return '每個工作日';
    case 'weekly': return '每週' + (rule.days || []).slice().sort().map((d) => WD7[d]).join('、');
    case 'monthly': return `每月 ${rule.day} 號`;
    case 'monthLast': return '每月最後一天';
    case 'monthNth': return `每月第${Number(rule.n) === 5 ? '最後一' : ' ' + rule.n + ' '}個週${WD7[rule.wd]}`;
    case 'bimonthly': return `${rule.parity === 'odd' ? '單' : '雙'}月 ${rule.day} 號`;
    case 'yearly': return `每年 ${rule.month}/${rule.day}`;
    default: return '未設定';
  }
}
const RULE_DEFAULTS = {
  daily: {}, weekdays: {}, weekly: { days: [3] }, monthly: { day: 5 }, monthLast: {},
  monthNth: { n: 1, wd: 1 }, bimonthly: { parity: 'odd', day: 15 }, yearly: { month: 1, day: 1 }
};

/* =========================================================
 * 畫面
 * ========================================================= */
function badge(p) {
  if (!p) return '';
  return `<span class="badge" style="color:${PRI[p].c};background:${PRI[p].b}">${PRI[p].n}</span>`;
}
function rowHTML(t, opt = {}) {
  const l = listOf(t.list);
  const m = [];
  m.push(l ? `<span><span class="dotc" style="color:${l.color}">●</span> ${esc(l.name)}</span>` : '<span>未分類</span>');
  if (t.date && (opt.showDate || isOverdue(t))) m.push(`<span class="${isOverdue(t) ? 'od' : ''}">${shortDate(t.date)}</span>`);
  if (t.time) m.push(`<span>${t.time}${t.endTime ? '–' + t.endTime : ''}</span>`);
  if (t.alarm !== '' && t.alarm != null && t.time) m.push(`<span>${svg(IC.bell, 12, 2.2)}</span>`);
  if (t.recurId) m.push(`<span>${svg(IC.repeat, 12, 2.2)}</span>`);
  if (t.subtasks && t.subtasks.length) m.push(`<span>${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length}</span>`);
  if (opt.due) m.push(`<span class="od">${shortDate(t.date)} 到期</span>`);
  if (t.notes) m.push('<span>備註</span>');
  if (multi() && t.assignee && t.assignee !== myId()) m.push(`<span class="whotag">→ ${esc(whoName(t.assignee))}</span>`);
  if (multi() && t.done && t.doneBy && t.doneBy !== myId()) m.push(`<span class="whotag">${esc(whoName(t.doneBy))} 完成</span>`);
  const sel = S.edit && S.edit.id === t.id ? ' sel' : '';
  return `<div class="row${t.done ? ' done' : ''}${sel}" data-act="open" data-id="${t.id}">
    <button class="cb p${t.priority}${t.done ? ' on' : ''}" data-act="toggle" data-id="${t.id}" aria-label="${t.done ? '標為未完成' : '完成'}">${t.done ? svg(IC.check, 14, 3) : ''}</button>
    <div class="body"><div class="tt">${esc(t.title)}</div><div class="meta">${m.join('')}</div></div>
    ${t.done ? '' : badge(t.priority)}
  </div>`;
}
function group(title, tasks, opt = {}) {
  if (!tasks.length) return '';
  const act = opt.actions ? `<span class="act">${opt.actions}</span>` : '';
  return `<div class="gh${opt.red ? ' red' : ''}"><span>${title}</span>${act}</div>
    <div class="card">${tasks.map((t) => rowHTML(t, opt)).join('')}</div>`;
}
function header(sub, title, right = '', back = '') {
  const b = back ? `<button class="iconbtn back" data-act="${back}" aria-label="返回">${svg(IC.back)}</button>` : '';
  return `<div class="sync" id="sync">${esc(S.syncText || '')}</div>
  <div class="hd">${b}<div class="t"><div class="sub">${sub}</div><h1>${title}</h1></div>${right}</div>`;
}

/* ----- 今天（任一天） ----- */
function viewDay() {
  const d = S.day, t0 = todayS(), isToday = d === t0;
  const o = scopedOpen();
  const dayOpen = o.filter((t) => t.date === d).sort(sortTasks);
  const upcoming = isToday ? o.filter((t) => t.start && t.start <= d && t.date > d).sort(sortByDate) : [];
  const overdue = o.filter(isOverdue).sort(sortByDate);
  const doneDay = live().filter((t) => t.done && (S.who === 'all' || mine(t)) && (t.date === d || (t.doneAt || '').slice(0, 10) === d))
    .sort((a, b) => (a.doneAt < b.doneAt ? 1 : -1));
  const title = isToday ? '今天' : d === addDays(t0, 1) ? '明天' : md(d);
  const right = whoChips() + (isToday ? '' : `<button class="pillbtn" data-act="goToday">回到今天</button>`);

  // 週曆（週一開始）
  const dd = parseD(d);
  const monday = addDays(d, -((dd.getDay() || 7) - 1));
  let week = '<div class="week">';
  for (let i = 0; i < 7; i++) {
    const ds = addDays(monday, i);
    const has = o.some((t) => t.date === ds);
    week += `<button class="${ds === d ? 'on' : ''} ${ds === t0 ? 'today' : ''}" data-act="setDay" data-d="${ds}">${WD7[i + 1]}
      <div class="n">${md(ds)}${has ? '<i class="dot"></i>' : ''}</div></button>`;
  }
  week += '</div>';

  const nOpen = dayOpen.length + upcoming.length + (isToday ? overdue.length : 0);
  const seg = `<div class="seg">
    <button class="${S.seg === 'open' ? 'on' : ''}" data-act="seg" data-v="open"><b>${nOpen}</b>未完成</button>
    <button class="g ${S.seg === 'done' ? 'on' : ''}" data-act="seg" data-v="done"><b>${doneDay.length}</b>已完成</button>
    <button class="r ${S.seg === 'overdue' ? 'on' : ''}" data-act="seg" data-v="overdue"><b>${overdue.length}</b>逾期</button>
  </div>`;

  let body = '';
  const moveBtns = '<button data-act="moveOverdue" data-to="today">全部移到今天</button><button data-act="moveOverdue" data-to="tomorrow">移到明天</button>';
  if (S.seg === 'open') {
    if (isToday) body += group('逾期', overdue, { red: true, actions: moveBtns });
    body += group('上午', dayOpen.filter((t) => t.time && t.time < '12:00'));
    body += group('下午', dayOpen.filter((t) => t.time && t.time >= '12:00'));
    body += group('不限時間', dayOpen.filter((t) => !t.time));
    body += group('即將到期', upcoming, { due: true });
    if (!body) body = `<div class="empty">${isToday ? '今天沒有待辦，好好休息' : '這天還沒有待辦'}</div>`;
    if (doneDay.length) body += `<button class="more" data-act="seg" data-v="done">已完成 ${doneDay.length}<span>顯示 ›</span></button>`;
  } else if (S.seg === 'done') {
    body = group('已完成', doneDay) || '<div class="empty">還沒有完成的待辦</div>';
  } else {
    body = group('逾期', overdue, { red: true, showDate: true, actions: moveBtns }) || '<div class="empty">沒有逾期的待辦 ✓</div>';
  }
  return header(longDate(d), title, right) + week + seg + body;
}

/* ----- 明天規劃 ----- */
function viewPlan() {
  const t0 = todayS(), t1 = addDays(t0, 1);
  const o = scopedOpen();
  const leftovers = o.filter((t) => t.date && t.date <= t0);
  const inbox = openT().filter((t) => !t.list && !t.date);
  const tm = o.filter((t) => t.date === t1).sort(sortTasks);
  const unsched = tm.filter((t) => !t.time);
  const sched = tm.filter((t) => t.time);
  const s1 = !leftovers.length && !inbox.length;
  const s2 = s1 && unsched.every((t) => t.priority > 0);
  const s3 = s2 && !unsched.length;
  const st = (ok, n, label) => `<div style="${ok ? 'color:var(--txt);font-weight:600' : ''}"><span>${ok ? '✓' : n}</span>${label}</div>`;

  let html = header(longDate(t1), '明天', whoChips() + `<button class="pillbtn pri" data-act="planDone">完成規劃</button>`);
  html += `<div class="steps">${st(s1, 1, '收進未完成')}${st(s2, 2, '標優先度')}${st(s3, 3, '排進時段')}</div>`;

  // 1. 收進未完成
  if (leftovers.length || inbox.length) {
    html += `<div class="gh"><span>① 收進未完成</span></div><div class="card">`;
    if (leftovers.length) {
      html += `<div class="mini"><div class="tt" data-act="goOverdue">今天和逾期沒做完 <b>${leftovers.length}</b> 件</div><button class="small" data-act="leftToTomorrow">全部移到明天</button></div>`;
    }
    html += inbox.map((t) => `<div class="mini"><span class="dotc" style="color:var(--mut)">●</span><div class="tt" data-act="open" data-id="${t.id}">${esc(t.title)}</div><button class="small" data-act="toTomorrow" data-id="${t.id}">排到明天</button></div>`).join('');
    html += '</div>';
  }

  // 2. 標優先度＋選要排時段的
  html += `<div class="gh"><span>② 待排入時段</span><span style="font-weight:400">點圓點換優先度</span></div>`;
  if (unsched.length) {
    html += '<div class="card">' + unsched.map((t) => {
      const l = listOf(t.list);
      return `<div class="mini${S.pick === t.id ? ' picked' : ''}">
        <button class="pdot" data-act="cyclePri" data-id="${t.id}" aria-label="優先度：${PRI[t.priority].n}"><i style="background:${PRI[t.priority].c}"></i></button>
        <div class="tt" data-act="open" data-id="${t.id}">${esc(t.title)}${l ? ` <span class="dotc" style="color:${l.color}">●</span><span style="font-size:12px;color:var(--mut)"> ${esc(l.name)}</span>` : ''}</div>
        <button class="small" data-act="pick" data-id="${t.id}">${S.pick === t.id ? '取消' : '排時段'}</button></div>`;
    }).join('') + '</div>';
  } else {
    html += '<div class="empty" style="padding:14px">明天的待辦都排好時間了</div>';
  }

  // 已排入時段：可以改時段或移出
  if (sched.length) {
    html += `<div class="gh"><span>已排入時段</span><span style="font-weight:400">點名稱可編輯</span></div><div class="card">` + sched.map((t) => {
      const l = listOf(t.list);
      return `<div class="mini${S.pick === t.id ? ' picked' : ''}"><span class="tm">${t.time}</span>
        <div class="tt" data-act="open" data-id="${t.id}">${esc(t.title)}${l ? ` <span class="dotc" style="color:${l.color}">●</span>` : ''}</div>
        <button class="small" data-act="pick" data-id="${t.id}">${S.pick === t.id ? '取消' : '改時段'}</button>
        <button class="small ghost" data-act="unsched" data-id="${t.id}">移出</button></div>`;
    }).join('') + '</div>';
  }

  // 3. 時間軸
  const picked = S.pick && getTask(S.pick);
  if (picked) html += `<div class="banner"><span style="flex:1">點下方時段放入：<b>${esc(picked.title)}</b></span><button data-act="pick" data-id="${picked.id}">取消</button></div>`;
  const startH = 7, endH = 23, SL = 34;
  let slots = '';
  for (let m = startH * 60; m < endH * 60; m += 30) {
    const lab = m % 60 === 0 ? fromMin(m) : '';
    slots += `<button class="slot${m % 60 ? ' half' : ''}" data-act="slot" data-t="${fromMin(m)}" aria-label="${fromMin(m)}">${lab}</button>`;
  }
  let blocks = '', busy = 0;
  sched.forEach((t) => {
    const a = toMin(t.time);
    const b = t.endTime && toMin(t.endTime) > a ? toMin(t.endTime) : a + 30;
    busy += b - a;
    const top = ((a - startH * 60) / 30) * SL + 1;
    const h = Math.max(((b - a) / 30) * SL - 2, 30);
    if (a < startH * 60 || a >= endH * 60) return;
    const l = listOf(t.list);
    blocks += `<button class="blk${S.pick === t.id ? ' moving' : ''}" style="top:${top}px;height:${h}px" data-act="open" data-id="${t.id}"><i style="background:${l ? l.color : '#9AA0AA'}"></i><span><b>${t.time} ${esc(t.title)}</b></span></button>`;
  });
  // 9–18 點之間最長的空檔
  const ivs = sched.map((t) => [toMin(t.time), t.endTime && toMin(t.endTime) > toMin(t.time) ? toMin(t.endTime) : toMin(t.time) + 30]).sort((x, y) => x[0] - y[0]);
  let cur = 9 * 60, best = [0, 0];
  ivs.forEach(([a, b]) => { if (a > cur && a - cur > best[1] - best[0]) best = [cur, Math.min(a, 18 * 60)]; cur = Math.max(cur, b); });
  if (18 * 60 - cur > best[1] - best[0]) best = [cur, 18 * 60];
  const gap = best[1] - best[0] >= 60 ? `・空檔 ${fromMin(best[0])}–${fromMin(best[1])}` : '';
  html += `<div class="gh"><span>③ 時間軸</span><span style="font-weight:400">已排 ${(busy / 60).toFixed(1).replace('.0', '')} 小時${gap}</span></div>`;
  html += `<div class="tl${picked ? ' picking' : ''}">${slots}${blocks}</div>`;
  return html;
}

/* ----- 四象限 ----- */
function viewMatrix() {
  const t0 = todayS();
  let o = scopedOpen();
  if (S.mscope === 'today') o = o.filter((t) => t.date && t.date <= t0);
  if (S.mscope === 'week') o = o.filter((t) => t.date && t.date <= addDays(t0, 6));
  const Q = [
    [3, '立刻做', '緊急・重要'], [2, '排時間做', '重要'], [1, '快速處理', '緊急'], [0, '有空再做', '其他']
  ];
  const chip = (v, l) => `<button class="chip${S.mscope === v ? ' on' : ''}" data-act="mscope" data-v="${v}">${l}</button>`;
  let html = header('依「緊急 × 重要」排序', '四象限', whoChips()) + `<div class="chips">${chip('today', '今天')}${chip('week', '最近 7 天')}${chip('all', '全部')}</div><div class="mx">`;
  Q.forEach(([p, name, sub]) => {
    const items = o.filter((t) => t.priority === p).sort(sortByDate);
    html += `<section class="q" data-drop="${p}"><div class="qh"><span class="badge" style="color:${PRI[p].c};background:${PRI[p].b}">${name}</span>${sub}・${items.length}</div>`;
    html += items.map((t) => {
      const l = listOf(t.list);
      return `<div class="qi" draggable="true" data-drag="${t.id}" data-act="open" data-id="${t.id}">
        <button class="cb p${p}" data-act="toggle" data-id="${t.id}" aria-label="完成"></button>
        <div style="min-width:0"><div class="tt">${esc(t.title)}</div><div class="meta">${l ? `<span style="color:${l.color}">●</span> ${esc(l.name)}` : '未分類'}${t.date ? '　<span' + (isOverdue(t) ? ' style="color:var(--red)"' : '') + '>' + shortDate(t.date) + '</span>' : ''}</div></div></div>`;
    }).join('') || '<div class="meta" style="font-size:12px;color:var(--mut)">沒有待辦</div>';
    html += '</section>';
  });
  return html + '</div><p class="note" style="margin-top:12px">電腦版可以直接拖曳換格；手機點開待辦改「優先度」即可換格（高＝立刻做、中＝排時間、低＝快速處理）。</p>';
}

/* ----- 清單頁 ----- */
function viewLists() {
  const c = counts();
  const tile = (act, v, label, n, color, icon) => `<button class="tile" data-act="${act}" data-v="${v}"><div class="top"><span class="ic" style="background:${color}">${svg(icon, 16, 2.2)}</span><span class="num">${n}</span></div><span class="lb">${label}</span></button>`;
  let html = header('分類與智慧清單', '清單');
  html += '<div class="tiles">' +
    tile('goView', 'day', '今天', c.today, '#2453D6', IC.today) +
    tile('goView', 'plan', '明天', c.tomorrow, '#4F46B8', IC.plan) +
    tile('smart', 'inbox', '未分類', c.inbox, '#5A6070', IC.inbox) +
    tile('smart', 'open', '未完成', c.open, '#3E4350', IC.circle) +
    tile('smart', 'done', '已完成', c.done, '#1E8455', IC.check) +
    tile('smart', 'overdue', '逾期', c.overdue, '#C8352B', IC.warn) + '</div>';
  html += `<div class="gh"><span>我的清單</span></div><div class="card">`;
  html += S.lists.map((l) => {
    const n = openT().filter((t) => t.list === l.id).length;
    const own = l.owner && l.owner !== myId() ? `・${esc(whoName(l.owner))}的` : '';
    return `<button class="lrow" data-act="list" data-v="${l.id}"><span class="sq" style="background:${l.color}">${svg(IC.lists, 15, 2.4)}</span><span style="flex:1">${esc(l.name)}${l.shared === '1' && multi() ? `<span class="shr">共用${own}</span>` : ''}</span><span class="c">${n} ›</span></button>`;
  }).join('');
  html += `<button class="lrow add" data-act="newList">＋ 新增清單</button></div>`;
  const lineOn = S.me && S.me.line;
  html += `<div class="gh"><span>自動化</span></div><div class="card"><button class="lrow" data-act="openLine"><span class="sq" style="background:#06C755">${svg('<path d="M4 11.5C4 7.4 7.6 4 12 4s8 3.4 8 7.5S16.4 19 12 19c-.8 0-1.5-.1-2.2-.3L6 20.5l.9-3.1C5.1 16 4 13.9 4 11.5z"></path>', 15, 2.2)}</span><span style="flex:1">LINE 通知</span><span class="c">${lineOn ? '已綁定' : '未綁定'} ›</span></button><button class="lrow" data-act="goView" data-v="recur"><span class="sq" style="background:#8F5A00">${svg(IC.repeat, 15, 2.4)}</span><span style="flex:1">固定事項</span><span class="c">${S.recurring.filter((r) => r.active !== '0').length} ›</span></button></div>`;
  return html;
}

/* ----- 篩選結果（未分類、未完成、已完成、逾期、某個清單） ----- */
function viewFilter() {
  const f = S.filter || { type: 'smart', key: 'open' };
  const t0 = todayS(), t1 = addDays(t0, 1);
  let title = '', tasks = [], right = '', sub = '清單';
  if (f.type === 'list') {
    const l = listOf(f.id);
    if (!l) { S.view = 'lists'; return viewLists(); }
    title = esc(l.name);
    sub = `<span style="color:${l.color}">●</span> ${l.shared === '1' && multi() ? '共用清單' : '清單'}`;
    tasks = openT().filter((t) => t.list === l.id);
    right = `<button class="pillbtn" data-act="editList" data-v="${l.id}">編輯</button>`;
  } else {
    title = { inbox: '未分類', open: '未完成', done: '已完成', overdue: '逾期' }[f.key];
    if (f.key === 'inbox') tasks = openT().filter((t) => !t.list);
    if (f.key === 'open') tasks = openT();
    if (f.key === 'overdue') tasks = openT().filter(isOverdue);
    if (f.key === 'done') tasks = live().filter((t) => t.done);
  }
  let html = header(sub, title, right, 'goLists');
  if (f.key === 'inbox') html += '<p class="note">還沒分類的待辦先放這裡。晚上規劃明天時，可以一起排到明天。</p>';
  if (f.key === 'done') {
    const byDay = {};
    tasks.sort((a, b) => (a.doneAt < b.doneAt ? 1 : -1)).forEach((t) => { const k = (t.doneAt || '').slice(0, 10); (byDay[k] = byDay[k] || []).push(t); });
    Object.keys(byDay).forEach((k) => { html += group(k ? longDate(k) : '其他', byDay[k]); });
    html += '<p class="note">顯示最近 14 天完成的待辦，更早的保留在試算表。</p>';
  } else {
    const moveBtns = '<button data-act="moveOverdue" data-to="today">移到今天</button><button data-act="moveOverdue" data-to="tomorrow">移到明天</button>';
    html += group('逾期', tasks.filter(isOverdue).sort(sortByDate), { red: true, showDate: true, actions: moveBtns });
    html += group('今天', tasks.filter((t) => t.date === t0).sort(sortTasks));
    html += group('明天', tasks.filter((t) => t.date === t1).sort(sortTasks));
    html += group('之後', tasks.filter((t) => t.date > t1).sort(sortByDate), { showDate: true });
    html += group('沒有日期', tasks.filter((t) => !t.date).sort(sortTasks));
  }
  if (!tasks.length) html += '<div class="empty">這裡沒有待辦</div>';
  return html;
}

/* ----- 固定事項列表 ----- */
function viewRecur() {
  const t0 = todayS();
  let html = header('每天自動產生未來 7 天的待辦', '固定事項', `<button class="pillbtn pri" data-act="newRecur">＋ 新增</button>`, 'goLists');
  if (!S.recurring.length) return html + '<div class="empty">還沒有固定事項。像「每月 5 號發薪」「單月 15 號前報 401」都可以放這裡。</div>';
  html += '<div class="card">' + S.recurring.map((r) => {
    const l = listOf(r.list);
    const next = openT().filter((t) => t.recurId === r.id && t.date >= t0).map((t) => t.date).sort()[0];
    const tags = [ruleText(r.rule)];
    if (r.time) tags.push(r.time);
    if (r.lead) tags.push(`提前 ${r.lead} 天出現`);
    if (r.shift === 'prev') tags.push('遇週末提前');
    if (r.shift === 'next') tags.push('遇週末延後');
    return `<button class="lrow" data-act="editRecur" data-v="${r.id}" style="flex-direction:column;align-items:stretch;gap:4px;${r.active === '0' ? 'opacity:.5' : ''}">
      <span style="display:flex;gap:8px;align-items:center"><span style="flex:1">${esc(r.title)}</span>${badge(r.priority)}<span style="font-size:12px;color:var(--mut)">${l ? `<span style="color:${l.color}">●</span> ${esc(l.name)}` : ''}</span></span>
      <span style="font-size:12px;color:var(--mut)">${svg(IC.repeat, 11, 2.4)} ${tags.join('・')}${next ? '　下次 ' + shortDate(next) : ''}${r.active === '0' ? '　（已暫停）' : ''}</span></button>`;
  }).join('') + '</div>';
  return html;
}

/* ----- 側欄（iPad 橫向／Mac） ----- */
function renderSide() {
  const c = counts();
  const inF = (k) => S.view === 'filter' && S.filter && S.filter.type === 'smart' && S.filter.key === k;
  const nav = (act, v, label, n, on, color) => `<button class="${on ? 'on' : ''}" data-act="${act}" data-v="${v}">${color ? `<span class="sq" style="background:${color}"></span>` : ''}${label}${n !== '' ? `<span class="c">${n}</span>` : ''}</button>`;
  let h = whoChips() + '<div class="side-nav">' +
    nav('goView', 'day', '今天', c.today, S.view === 'day') +
    nav('goView', 'plan', '明天', c.tomorrow, S.view === 'plan') +
    nav('goView', 'matrix', '四象限', '', S.view === 'matrix') + '</div>';
  h += '<div class="side-nav">' +
    nav('smart', 'inbox', '未分類', c.inbox, inF('inbox')) +
    nav('smart', 'open', '未完成', c.open, inF('open')) +
    nav('smart', 'done', '已完成', c.done, inF('done')) +
    nav('smart', 'overdue', '逾期', c.overdue, inF('overdue')) + '</div>';
  h += '<div class="side-h">我的清單</div><div class="side-nav">' + S.lists.map((l) =>
    nav('list', l.id, esc(l.name) + (l.shared === '1' && multi() ? ' <span class="shr">共用</span>' : ''), openT().filter((t) => t.list === l.id).length, S.view === 'filter' && S.filter && S.filter.id === l.id, l.color)).join('') +
    nav('goView', 'recur', '固定事項', S.recurring.length, S.view === 'recur', '#8F5A00') +
    '<button data-act="newList" style="color:var(--acc)">＋ 新增清單</button></div>';
  $('#side').innerHTML = h;
}

function renderTabs() {
  const tab = (v, label, icon) => {
    const on = S.view === v || (v === 'lists' && ['lists', 'filter', 'recur'].includes(S.view));
    return `<button class="${on ? 'on' : ''}" data-act="goView" data-v="${v}">${svg(icon)}${label}</button>`;
  };
  $('#tabs').innerHTML = tab('day', '今天', IC.today) + tab('plan', '明天', IC.plan) + tab('matrix', '四象限', IC.matrix) + tab('lists', '清單', IC.lists);
}

function render() {
  if (!TOKEN || API_URL.startsWith('PASTE')) return showLocked();
  $('#tabs').hidden = false;
  const v = { day: viewDay, plan: viewPlan, matrix: viewMatrix, lists: viewLists, filter: viewFilter, recur: viewRecur }[S.view] || viewDay;
  $('#main').innerHTML = v() + `<button class="fab" data-act="newTask" aria-label="新增待辦">${svg(IC.plus, 24, 2.5)}</button>`;
  renderTabs();
  renderSide();
  if (S.edit || S.rdraft || S.ldraft || S.lineSheet) renderSheet();
}

function showLocked() {
  $('#tabs').hidden = true;
  $('#side').innerHTML = '';
  const msg = API_URL.startsWith('PASTE')
    ? '還沒設定後端網址：請打開 app.js，把第一行的 API_URL 換成 GAS 網頁應用程式網址。'
    : '請用你的專屬連結開啟（網址最後有 ?k=…）。如果連結換過，請用新連結重新開啟。';
  $('#main').innerHTML = `<div class="locked"><h1>待辦</h1><p>${msg}</p></div>`;
}

/* =========================================================
 * 底部表單：待辦
 * ========================================================= */
function openTask(id) {
  const t = getTask(id);
  if (!t) return;
  S.rdraft = null; S.ldraft = null;
  S.edit = JSON.parse(JSON.stringify(t));
  S.editNew = false;
  renderSheet();
}
function newTask(preset = {}) {
  S.rdraft = null; S.ldraft = null;
  const base = { id: uid(), assignee: '', title: '', list: '', priority: 0, date: '', time: '', endTime: '', alarm: '', start: '', notes: '', subtasks: [], tags: '', done: false, doneAt: '', recurId: '', deleted: '' };
  if (S.view === 'day') base.date = S.day;
  if (S.view === 'plan') base.date = tomorrowS();
  if (S.view === 'filter' && S.filter && S.filter.type === 'list') base.list = S.filter.id;
  S.edit = Object.assign(base, preset);
  S.edit.assignee = S.edit.assignee || (isShared(S.edit.list) ? myId() : '');
  S.editNew = true;
  renderSheet();
  setTimeout(() => { const el = $('#f-title'); if (el) el.focus(); }, 60);
}

function renderSheet() {
  $('#sheet-wrap').hidden = false;
  if (S.rdraft) return renderRecurSheet();
  if (S.ldraft) return renderListSheet();
  if (S.lineSheet) return renderLineSheet();
  const e = S.edit;
  const op = (act, v, label, on) => `<button class="op${on ? ' on' : ''}" data-act="${act}" data-v="${v}">${label}</button>`;
  const t0 = todayS(), t1 = addDays(t0, 1);
  const nextMon = addDays(t0, 8 - (parseD(t0).getDay() || 7));
  const rule = e.recurId && S.recurring.find((r) => r.id === e.recurId);
  let h = `<div class="grip"></div>
  <div class="sh-hd"><button data-act="closeSheet">取消</button><span class="ttl">${S.editNew ? '新增待辦' : '待辦詳情'}</span><button data-act="saveTask" style="font-weight:700">${S.editNew ? '加入' : '儲存'}</button></div>
  <input id="f-title" class="in" data-bind="title" value="${esc(e.title)}" placeholder="${S.editNew ? '例：明天 10點 叫貨 !高 #飪點' : '待辦名稱'}" aria-label="待辦名稱" autocomplete="off">
  ${S.editNew ? `<div class="preview" id="f-preview">${esc(previewText(parseQuick(e.title)))}</div>` : ''}
  <div class="fg">
    <div class="fl"><span>清單</span><div class="v">${op('fList', '', '未分類', !e.list)}${S.lists.map((l) => op('fList', l.id, esc(l.name), e.list === l.id)).join('')}</div></div>
    ${multi() && isShared(e.list) ? `<div class="fl"><span>負責人</span><div class="v">${op('fWho', '', '共同', !e.assignee)}${S.members.map((m) => op('fWho', m.id, m.id === myId() ? '我' : esc(m.name), e.assignee === m.id)).join('')}</div></div>` : ''}
    <div class="fl"><span>優先度</span><div class="v">${[3, 2, 1, 0].map((p) => `<button class="op${e.priority === p ? ' on' : ''}" data-act="fPri" data-v="${p}" style="${e.priority === p ? `background:${PRI[p].c}` : `color:${PRI[p].c}`}">${PRI[p].n}</button>`).join('')}</div></div>
    <div class="fl"><span>日期</span><div class="v">${op('fDate', '', '無', !e.date)}${op('fDate', t0, '今天', e.date === t0)}${op('fDate', t1, '明天', e.date === t1)}${op('fDate', nextMon, '下週一', e.date === nextMon)}<label class="datepick${e.date && ![t0, t1, nextMon].includes(e.date) ? ' on' : ''}">${e.date && ![t0, t1, nextMon].includes(e.date) ? longDate(e.date) : '選日期'}<input type="date" data-bind="date" value="${e.date}" aria-label="選日期"></label>${e.date ? `<span class="note" style="padding:0">${longDate(e.date)}</span>` : ''}</div></div>
    <div class="fl"><span>時間</span><div class="v"><input type="time" data-bind="time" value="${e.time}" aria-label="開始時間"> – <input type="time" data-bind="endTime" value="${e.endTime}" aria-label="結束時間">${e.time ? `<button class="op" data-act="fClearTime">清除</button>` : ''}</div></div>
    <div class="fl"><span>鬧鐘</span><div class="v">${e.time ? ALARMS.map(([v, l]) => op('fAlarm', v, l, String(e.alarm) === v)).join('') : '<span class="note" style="padding:0">先設定時間才能設鬧鐘</span>'}</div></div>
  </div>
  ${e.time && e.alarm !== '' && S.me && !S.me.line ? '<div class="note">鬧鐘會用 LINE 推播：<a href="#" data-act="openLine">先綁定 LINE</a></div>' : ''}
  ${rule ? `<div class="note">${svg(IC.repeat, 11, 2.4)} 來自固定事項「${esc(rule.title)}」（${ruleText(rule.rule)}）　<a href="#" data-act="editRecur" data-v="${rule.id}">編輯規則</a></div>` : ''}
  <div class="fg subs"><div class="fl"><span>子任務</span><div class="v"><span class="note" style="padding:0">${e.subtasks.length ? e.subtasks.filter((s) => s.done).length + '/' + e.subtasks.length : ''}</span></div></div>
    ${e.subtasks.map((s, i) => `<div class="s${s.done ? ' done' : ''}"><button class="cb${s.done ? ' on' : ''}" data-act="subToggle" data-v="${i}" aria-label="完成子任務">${s.done ? svg(IC.check, 12, 3) : ''}</button><span>${esc(s.t)}</span><button class="x" data-act="subDel" data-v="${i}" aria-label="刪除子任務">×</button></div>`).join('')}
    <input id="subIn" placeholder="＋ 新增子任務（按 Enter）" aria-label="新增子任務" autocomplete="off"></div>
  <textarea class="in" data-bind="notes" placeholder="備註（可貼連結）" aria-label="備註">${esc(e.notes)}</textarea>`;
  if (!S.editNew) {
    h += `<div class="acts"><button class="main" data-act="sheetDone">${e.done ? '標為未完成' : '完成'}</button><button data-act="sheetTomorrow">延到明天</button><button class="danger" data-act="sheetDelete">刪除</button></div>`;
    const by = (id) => (multi() && id ? esc(whoName(id)) + ' ' : '');
    let foot = e.created ? `${by(e.createdBy)}建立於 ${esc(stampText(e.created))}` : '';
    if (e.updated && e.updated !== e.created) foot += `　${by(e.updatedBy)}最後修改 ${esc(stampText(e.updated))}`;
    if (e.done && e.doneBy && multi()) foot += `　${esc(whoName(e.doneBy))}完成`;
    if (foot) h += `<div class="note">${foot}</div>`;
  }
  $('#sheet').innerHTML = h;
}

function closeSheet() {
  S.edit = null; S.rdraft = null; S.ldraft = null; S.lineSheet = null; S.editNew = false;
  $('#sheet-wrap').hidden = true;
  $('#sheet').innerHTML = '';
  render();
}

function saveTaskFromSheet() {
  const e = S.edit;
  if (S.editNew) {
    const q = parseQuick(e.title);
    e.title = q.title;
    if (q.date) e.date = q.date;
    if (q.time) e.time = q.time;
    if (q.priority != null) e.priority = q.priority;
    if (q.list) e.list = q.list;
    if (q.assignee) e.assignee = q.assignee;
  }
  if (!isShared(e.list)) e.assignee = '';
  e.title = (e.title || '').trim();
  if (!e.title) { toast('請輸入待辦名稱'); return; }
  if (!e.time) { e.endTime = ''; e.alarm = ''; }
  if (e.endTime && e.time && e.endTime <= e.time) e.endTime = '';
  if (e.start && e.date && e.start >= e.date) e.start = '';
  const wasNew = S.editNew;
  putTask(e);
  closeSheet();
  toast(wasNew ? (e.list || e.date ? '已加入' : '已放進未分類') : '已儲存');
}

/* =========================================================
 * 底部表單：固定事項
 * ========================================================= */
function openRecur(id) {
  const r = id && S.recurring.find((x) => x.id === id);
  S.edit = null; S.ldraft = null;
  S.rdraft = r ? JSON.parse(JSON.stringify(r))
    : { id: uid(), assignee: '', title: '', list: '', priority: 2, time: '', endTime: '', alarm: '', rule: { type: 'monthly', day: 5 }, lead: 0, shift: '', active: '1', notes: '', _new: true };
  renderSheet();
}
function renderRecurSheet() {
  const r = S.rdraft, ru = r.rule;
  const op = (act, v, label, on) => `<button class="op${on ? ' on' : ''}" data-act="${act}" data-v="${v}">${label}</button>`;
  const types = [['daily', '每天'], ['weekdays', '每個工作日'], ['weekly', '每週'], ['monthly', '每月 N 號'], ['monthLast', '每月最後一天'], ['monthNth', '每月第 N 個週 X'], ['bimonthly', '單月／雙月'], ['yearly', '每年']];
  let params = '';
  if (ru.type === 'weekly') params = `<div class="wds">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<button class="${(ru.days || []).includes(d) ? 'on' : ''}" data-act="rWd" data-v="${d}">${WD7[d]}</button>`).join('')}</div>`;
  if (ru.type === 'monthly') params = `<input type="number" min="1" max="31" data-rbind="rule.day" value="${ru.day}" aria-label="幾號"> 號<span class="note" style="padding:0">（31 遇小月會自動改月底）</span>`;
  if (ru.type === 'monthNth') params = `第 <select data-rbind="rule.n" aria-label="第幾個">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}"${Number(ru.n) === n ? ' selected' : ''}>${n === 5 ? '最後一' : n}</option>`).join('')}</select> 個 <select data-rbind="rule.wd" aria-label="星期">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<option value="${d}"${Number(ru.wd) === d ? ' selected' : ''}>週${WD7[d]}</option>`).join('')}</select>`;
  if (ru.type === 'bimonthly') params = `<select data-rbind="rule.parity" aria-label="單雙月"><option value="odd"${ru.parity === 'odd' ? ' selected' : ''}>單月（1、3、5…）</option><option value="even"${ru.parity === 'even' ? ' selected' : ''}>雙月（2、4、6…）</option></select><input type="number" min="1" max="31" data-rbind="rule.day" value="${ru.day}" aria-label="幾號"> 號`;
  if (ru.type === 'yearly') params = `<input type="number" min="1" max="12" data-rbind="rule.month" value="${ru.month}" aria-label="月"> 月 <input type="number" min="1" max="31" data-rbind="rule.day" value="${ru.day}" aria-label="日"> 日`;

  let h = `<div class="grip"></div>
  <div class="sh-hd"><button data-act="closeSheet">取消</button><span class="ttl">${r._new ? '新增固定事項' : '編輯固定事項'}</span><button data-act="saveRecur" style="font-weight:700">儲存</button></div>
  <input class="in" data-rbind="title" value="${esc(r.title)}" placeholder="例：401 營業稅資料給記帳士" aria-label="名稱" autocomplete="off">
  <div class="fg">
    <div class="fl"><span>重複</span><div class="v"><select data-rbind="rule.type" aria-label="重複規則">${types.map(([v, l]) => `<option value="${v}"${ru.type === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
    ${params ? `<div class="fl"><span></span><div class="v">${params}</div></div>` : ''}
    <div class="fl"><span>提前出現</span><div class="v"><input type="number" min="0" max="60" data-rbind="lead" value="${r.lead}" aria-label="提前幾天"> 天前就出現在清單</div></div>
    <div class="fl"><span>遇週末</span><div class="v">${op('rShift', '', '照原日', !r.shift)}${op('rShift', 'prev', '提前到週五', r.shift === 'prev')}${op('rShift', 'next', '延到週一', r.shift === 'next')}</div></div>
  </div>
  <div class="fg">
    <div class="fl"><span>清單</span><div class="v">${op('rList', '', '未分類', !r.list)}${S.lists.map((l) => op('rList', l.id, esc(l.name), r.list === l.id)).join('')}</div></div>
    ${multi() && isShared(r.list) ? `<div class="fl"><span>負責人</span><div class="v">${op('rWho', '', '共同', !r.assignee)}${S.members.map((m) => op('rWho', m.id, m.id === myId() ? '我' : esc(m.name), r.assignee === m.id)).join('')}</div></div>` : ''}
    <div class="fl"><span>優先度</span><div class="v">${[3, 2, 1, 0].map((p) => `<button class="op${r.priority === p ? ' on' : ''}" data-act="rPri" data-v="${p}" style="${r.priority === p ? `background:${PRI[p].c}` : `color:${PRI[p].c}`}">${PRI[p].n}</button>`).join('')}</div></div>
    <div class="fl"><span>時間</span><div class="v"><input type="time" data-rbind="time" value="${r.time}" aria-label="時間"> – <input type="time" data-rbind="endTime" value="${r.endTime}" aria-label="結束時間"></div></div>
    <div class="fl"><span>鬧鐘</span><div class="v">${r.time ? ALARMS.map(([v, l]) => op('rAlarm', v, l, String(r.alarm) === v)).join('') : '<span class="note" style="padding:0">先設定時間才能設鬧鐘</span>'}</div></div>
    <div class="fl"><span>狀態</span><div class="v">${op('rActive', '1', '啟用', r.active !== '0')}${op('rActive', '0', '暫停', r.active === '0')}</div></div>
  </div>
  <textarea class="in" data-rbind="notes" placeholder="備註（每次產生的待辦都會帶著）" aria-label="備註">${esc(r.notes)}</textarea>
  <div class="note">儲存後會立刻產生未來 7 天內的待辦；之後每天 00:10 自動補上。</div>`;
  if (!r._new) h += `<div class="acts"><button class="danger" data-act="deleteRecur">刪除這個固定事項</button></div>`;
  $('#sheet').innerHTML = h;
}
function saveRecurFromSheet() {
  const r = S.rdraft;
  r.title = (r.title || '').trim();
  if (!r.title) { toast('請輸入名稱'); return; }
  if (r.rule.type === 'weekly' && !(r.rule.days || []).length) { toast('請至少選一天'); return; }
  if (!r.time) { r.alarm = ''; r.endTime = ''; }
  if (!isShared(r.list)) r.assignee = '';
  const isNew = r._new;
  delete r._new;
  const i = S.recurring.findIndex((x) => x.id === r.id);
  if (i >= 0) S.recurring[i] = r; else S.recurring.push(r);
  // 規則改了：先把畫面上未來未完成的舊項目拿掉，等後端重新產生
  S.tasks = S.tasks.filter((t) => !(t.recurId === r.id && !t.done && t.date >= todayS()));
  saveCache();
  enqueue('saveRecurring', { rule: Object.assign({}, r, { rule: JSON.stringify(r.rule), priority: String(r.priority), lead: String(r.lead || 0) }) });
  closeSheet();
  toast(isNew ? '已新增，正在產生待辦…' : '已更新');
}

/* =========================================================
 * 底部表單：清單（名稱、顏色、共用）
 * ========================================================= */
const LIST_COLORS = ['#C05A12', '#1E8455', '#2453D6', '#7346C9', '#5A6070', '#B8336A', '#0E7C86', '#8F5A00'];
function openListSheet(id) {
  const l = id && listOf(id);
  S.edit = null; S.rdraft = null;
  S.ldraft = l ? JSON.parse(JSON.stringify(l))
    : { id: uid(), name: '', color: LIST_COLORS[S.lists.length % LIST_COLORS.length], order: '', deleted: '', shared: '', _new: true };
  renderSheet();
  if (!l) setTimeout(() => { const el = $('#l-name'); if (el) el.focus(); }, 60);
}
function renderListSheet() {
  const l = S.ldraft;
  const others = S.members.filter((m) => m.id !== myId()).map((m) => esc(m.name)).join('、') || '其他成員';
  const notMine = l.owner && l.owner !== myId();
  let h = `<div class="grip"></div>
  <div class="sh-hd"><button data-act="closeSheet">取消</button><span class="ttl">${l._new ? '新增清單' : '編輯清單'}</span><button data-act="saveList" style="font-weight:700">儲存</button></div>
  <input id="l-name" class="in" data-lbind="name" value="${esc(l.name)}" placeholder="清單名稱" aria-label="清單名稱" autocomplete="off">
  <div class="fg">
    <div class="fl"><span>顏色</span><div class="v">${LIST_COLORS.map((c) => `<button class="swatch${l.color === c ? ' on' : ''}" data-act="lColor" data-v="${c}" style="background:${c}" aria-label="顏色 ${c}"></button>`).join('')}</div></div>
    ${multi() ? `<div class="fl"><span>誰看得到</span><div class="v"><button class="op${l.shared === '1' ? ' on' : ''}" data-act="lShared" data-v="1">共用</button><button class="op${l.shared !== '1' ? ' on' : ''}" data-act="lShared" data-v="">${notMine ? '只有建立者' : '只有我'}</button></div></div>` : ''}
  </div>
  ${multi() ? `<div class="note">${l.shared === '1' ? `共用：${others}也看得到，也可以編輯這個清單裡的待辦。` : '私人：只有建立者看得到，連清單名稱都不會出現在別人的 App。'}</div>` : ''}
  ${notMine ? `<div class="note">這是 ${esc(whoName(l.owner))} 建立的清單。改成「只有建立者」後，你就看不到它了。</div>` : ''}`;
  if (!l._new) h += `<div class="acts"><button class="danger" data-act="deleteList">刪除這個清單</button></div>`;
  $('#sheet').innerHTML = h;
}

/* =========================================================
 * 底部表單：LINE 通知
 * ========================================================= */
function renderLineSheet() {
  const L = S.lineSheet, me = S.me || {};
  let h = `<div class="grip"></div>
  <div class="sh-hd"><span style="width:44px"></span><span class="ttl">LINE 通知</span><button data-act="closeSheet">完成</button></div>`;
  if (!me.lineReady) h += `<div class="fg" style="padding:14px"><div class="note" style="padding:0">後台還沒設定 LINE 機器人（GAS 的指令碼屬性 LINE_TOKEN）。設定好之後這裡就能綁定。</div></div>`;
  h += `<div class="fg"><div class="fl"><span>狀態</span><div class="v"><b style="color:${me.line ? 'var(--grn)' : 'var(--mut)'}">${me.line ? '✓ 已綁定' : '未綁定'}</b></div></div></div>`;
  if (me.lineReady) {
    h += '<div class="fg" style="padding:14px;display:flex;flex-direction:column;gap:12px">';
    h += `<div style="font-size:15px;font-weight:600">${me.line ? '換 LINE 帳號或重新綁定' : '綁定步驟'}</div>`;
    h += `<div class="note" style="padding:0">1. 先加機器人好友${me.lineAddUrl ? `：<a href="${esc(me.lineAddUrl)}" target="_blank" rel="noopener">點這裡加好友</a>` : ''}<br>2. 按下面的按鈕產生綁定碼<br>3. 把「綁定 123456」傳給機器人</div>`;
    if (L.code) {
      h += `<div style="text-align:center;background:#fff;border-radius:12px;padding:16px"><div class="note" style="padding:0">傳這段給機器人（10 分鐘內有效）</div><div style="font-size:32px;font-weight:700;letter-spacing:4px;margin:6px 0">綁定 ${L.code}</div></div>`;
      h += `<div class="acts"><button class="main" data-act="lineCopy">複製</button><button data-act="lineCheck">我傳好了</button></div>`;
    } else {
      h += `<div class="acts"><button class="main" data-act="lineCode"${L.busy ? ' disabled' : ''}>${L.busy ? '產生中…' : '產生綁定碼'}</button></div>`;
    }
    h += '</div>';
  }
  h += `<div class="fg" style="padding:14px"><div style="font-size:15px;font-weight:600;margin-bottom:8px">綁定後可以</div><div class="note" style="padding:0;line-height:1.8">・直接傳文字新增待辦，例如「明天 10點 叫貨 !高 #飪點」<br>・傳「今天」「明天」「未分類」查看並按完成<br>・有設鬧鐘的待辦，時間到會推播（完成／延後 30 分／改到明天）<br>・被指派待辦時會收到通知</div></div>`;
  if (me.line) h += `<div class="acts"><button class="danger" data-act="lineUnbind">解除綁定</button></div>`;
  $('#sheet').innerHTML = h;
}

/* =========================================================
 * 操作
 * ========================================================= */
function moveTasks(tasks, to) {
  const d = to === 'tomorrow' ? tomorrowS() : todayS();
  const changed = tasks.map((t) => Object.assign(t, { date: d, start: '' }));
  putTasks(changed);
  render();
  toast(`已把 ${changed.length} 件移到${to === 'tomorrow' ? '明天' : '今天'}`);
}

const ACT = {
  goView: (el) => { S.view = el.dataset.v; S.pick = null; if (S.view === 'day') { S.day = todayS(); S.seg = 'open'; } render(); window.scrollTo(0, 0); },
  goToday: () => { S.day = todayS(); render(); },
  goLists: () => { S.view = 'lists'; render(); },
  goOverdue: () => { S.view = 'day'; S.day = todayS(); S.seg = 'overdue'; render(); },
  setDay: (el) => { S.day = el.dataset.d; render(); },
  seg: (el) => { S.seg = el.dataset.v; render(); },
  mscope: (el) => { S.mscope = el.dataset.v; render(); },
  smart: (el) => { S.view = 'filter'; S.filter = { type: 'smart', key: el.dataset.v }; render(); window.scrollTo(0, 0); },
  list: (el) => { S.view = 'filter'; S.filter = { type: 'list', id: el.dataset.v }; render(); window.scrollTo(0, 0); },

  toggle: (el) => {
    const t = getTask(el.dataset.id);
    if (!t) return;
    t.done = !t.done;
    t.doneAt = t.done ? nowLocal() : '';
    putTask(t);
    render();
    if (t.done) toast('完成 ✓');
  },
  open: (el) => openTask(el.dataset.id),
  newTask: () => newTask(),
  moveOverdue: (el) => moveTasks(openT().filter(isOverdue), el.dataset.to),
  leftToTomorrow: () => moveTasks(openT().filter((t) => t.date && t.date <= todayS()), 'tomorrow'),
  toTomorrow: (el) => { const t = getTask(el.dataset.id); t.date = tomorrowS(); putTask(t); render(); },
  cyclePri: (el) => { const t = getTask(el.dataset.id); t.priority = t.priority === 0 ? 3 : t.priority - 1; putTask(t); render(); },
  pick: (el) => { S.pick = S.pick === el.dataset.id ? null : el.dataset.id; render(); },
  unsched: (el) => { const t = getTask(el.dataset.id); t.time = ''; t.endTime = ''; t.alarm = ''; putTask(t); render(); toast('已移回待排入'); },
  slot: (el) => {
    const tm = el.dataset.t;
    if (S.pick) {
      const t = getTask(S.pick);
      if (t) {
        const dur = t.time && t.endTime ? toMin(t.endTime) - toMin(t.time) : 0;
        t.time = tm; t.date = tomorrowS();
        t.endTime = dur > 0 && toMin(tm) + dur < 24 * 60 ? fromMin(toMin(tm) + dur) : '';
        putTask(t); toast(`已排到 ${tm}`);
      }
      S.pick = null;
      render();
    } else {
      newTask({ date: tomorrowS(), time: tm });
    }
  },
  planDone: () => {
    const left = openT().filter((t) => t.date === tomorrowS() && !t.time).length;
    S.view = 'day'; S.day = todayS(); S.pick = null; render();
    toast(left ? `規劃完成！還有 ${left} 件沒排時段，明天彈性處理` : '明天都排好了，晚安');
  },

  closeSheet: () => closeSheet(),
  saveTask: () => saveTaskFromSheet(),
  fList: (el) => {
    S.edit.list = el.dataset.v;
    if (isShared(S.edit.list)) { if (!S.edit.assignee) S.edit.assignee = myId(); } else S.edit.assignee = '';
    renderSheet();
  },
  fWho: (el) => { S.edit.assignee = el.dataset.v; renderSheet(); },
  rWho: (el) => { S.rdraft.assignee = el.dataset.v; renderSheet(); },
  who: (el) => { S.who = el.dataset.v; render(); },
  fPri: (el) => { S.edit.priority = Number(el.dataset.v); renderSheet(); },
  fDate: (el) => { S.edit.date = el.dataset.v; renderSheet(); },
  fAlarm: (el) => { S.edit.alarm = el.dataset.v; renderSheet(); },
  fClearTime: () => { S.edit.time = ''; S.edit.endTime = ''; S.edit.alarm = ''; renderSheet(); },
  subToggle: (el) => { const s = S.edit.subtasks[Number(el.dataset.v)]; s.done = !s.done; renderSheet(); },
  subDel: (el) => { S.edit.subtasks.splice(Number(el.dataset.v), 1); renderSheet(); },
  sheetDone: () => { const e = S.edit; e.done = !e.done; e.doneAt = e.done ? nowLocal() : ''; putTask(e); closeSheet(); toast(e.done ? '完成 ✓' : '已標為未完成'); },
  sheetTomorrow: () => {
    const e = S.edit, t1 = tomorrowS();
    e.date = !e.date || e.date < t1 ? t1 : addDays(e.date, 1);
    e.start = '';
    putTask(e); closeSheet(); toast('已延到 ' + shortDate(e.date));
  },
  sheetDelete: () => {
    if (!confirm('確定刪除這個待辦？')) return;
    const e = S.edit;
    e.deleted = '1';
    putTask(e);
    S.tasks = S.tasks.filter((t) => t.id !== e.id);
    saveCache();
    closeSheet();
    toast('已刪除');
  },

  newRecur: () => openRecur(null),
  editRecur: (el, ev) => { ev.preventDefault(); openRecur(el.dataset.v); },
  saveRecur: () => saveRecurFromSheet(),
  rList: (el) => { S.rdraft.list = el.dataset.v; renderSheet(); },
  rPri: (el) => { S.rdraft.priority = Number(el.dataset.v); renderSheet(); },
  rAlarm: (el) => { S.rdraft.alarm = el.dataset.v; renderSheet(); },
  rShift: (el) => { S.rdraft.shift = el.dataset.v; renderSheet(); },
  rActive: (el) => { S.rdraft.active = el.dataset.v; renderSheet(); },
  rWd: (el) => {
    const d = Number(el.dataset.v), days = S.rdraft.rule.days || (S.rdraft.rule.days = []);
    const i = days.indexOf(d);
    if (i >= 0) days.splice(i, 1); else days.push(d);
    renderSheet();
  },
  deleteRecur: () => {
    if (!confirm('刪除後，今天以後還沒做的項目也會一起移除，確定嗎？')) return;
    const id = S.rdraft.id;
    S.recurring = S.recurring.filter((r) => r.id !== id);
    S.tasks = S.tasks.filter((t) => !(t.recurId === id && !t.done && t.date >= todayS()));
    saveCache();
    enqueue('deleteRecurring', { id });
    closeSheet();
    toast('已刪除');
  },

  openLine: () => { S.edit = null; S.rdraft = null; S.ldraft = null; S.lineSheet = { code: '', busy: false }; renderSheet(); },
  lineCode: async () => {
    S.lineSheet.busy = true; renderSheet();
    try {
      const d = await api('lineCode');
      if (S.lineSheet) { S.lineSheet.code = d.code; S.lineSheet.busy = false; renderSheet(); }
    } catch (e) {
      if (S.lineSheet) { S.lineSheet.busy = false; renderSheet(); }
      toast(e instanceof TypeError ? '要連上網路才能產生綁定碼' : '產生失敗：' + e.message);
    }
  },
  lineCopy: () => {
    const t = '綁定 ' + S.lineSheet.code;
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => toast('已複製，貼到 LINE 傳給機器人'), () => toast(t));
    else toast(t);
  },
  lineCheck: () => { refresh().then(() => { if (S.lineSheet) renderSheet(); toast(S.me && S.me.line ? '已綁定 ✓' : '還沒收到綁定，傳完再按一次'); }); },
  lineUnbind: () => {
    if (!confirm('解除 LINE 綁定？之後就收不到提醒了。')) return;
    S.me.line = false; saveCache();
    enqueue('lineUnbind', {});
    renderSheet();
  },
  newList: () => openListSheet(null),
  editList: (el) => openListSheet(el.dataset.v),
  lColor: (el) => { S.ldraft.color = el.dataset.v; renderSheet(); },
  lShared: (el) => { S.ldraft.shared = el.dataset.v; renderSheet(); },
  saveList: () => {
    const l = S.ldraft;
    l.name = (l.name || '').trim();
    if (!l.name) { toast('請輸入清單名稱'); return; }
    const isNew = l._new;
    delete l._new;
    if (isNew) { l.owner = myId(); l.order = String(S.lists.length); }
    const i = S.lists.findIndex((x) => x.id === l.id);
    if (i >= 0) S.lists[i] = l; else S.lists.push(l);
    // 別人的清單改成私人後，自己就看不到了
    if (l.shared !== '1' && l.owner && l.owner !== myId()) {
      S.lists = S.lists.filter((x) => x.id !== l.id);
      S.tasks = S.tasks.filter((t) => t.list !== l.id);
      S.view = 'lists';
    }
    saveCache();
    enqueue('saveList', { list: l });
    closeSheet();
    toast(isNew ? '已新增清單' : '已更新');
  },
  deleteList: () => {
    const l = S.ldraft;
    if (!confirm(`刪除「${l.name}」？裡面的待辦會移到未分類。`)) return;
    l.deleted = '1';
    delete l._new;
    enqueue('saveList', { list: l });
    const moved = live().filter((t) => t.list === l.id).map((t) => Object.assign(t, { list: '', assignee: '' }));
    putTasks(moved);
    S.lists = S.lists.filter((x) => x.id !== l.id);
    saveCache();
    S.view = 'lists';
    closeSheet();
    toast('已刪除清單');
  }
};

/* ---------- 事件 ---------- */
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const fn = ACT[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'A' && el.getAttribute('href') === '#') ev.preventDefault();
  ev.stopPropagation();
  fn(el, ev);
});

document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.dataset.bind && S.edit) {
    S.edit[el.dataset.bind] = el.value;
    if (el.dataset.bind === 'title' && S.editNew) {
      const p = $('#f-preview');
      if (p) p.textContent = previewText(parseQuick(el.value));
    }
  }
  if (el.dataset.lbind && S.ldraft) S.ldraft[el.dataset.lbind] = el.value;
  if (el.dataset.rbind && S.rdraft) {
    const path = el.dataset.rbind;
    const num = el.type === 'number' || /rule\.(n|wd|day|month)$/.test(path);
    let v = num && el.value !== '' ? Number(el.value) : el.value;
    if (path === 'lead') v = Math.max(0, Number(el.value) || 0);
    if (path.startsWith('rule.')) S.rdraft.rule[path.slice(5)] = v; else S.rdraft[path] = v;
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.rbind === 'rule.type' && S.rdraft) {
    S.rdraft.rule = Object.assign({ type: el.value }, JSON.parse(JSON.stringify(RULE_DEFAULTS[el.value])));
    renderSheet();
  }
  if (el.dataset.bind === 'time' && S.edit) renderSheet();
  if (el.dataset.rbind === 'time' && S.rdraft) renderSheet();
  if (el.dataset.bind === 'date' && S.edit) renderSheet();
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && (S.edit || S.rdraft || S.ldraft || S.lineSheet)) closeSheet();
  if (ev.key === 'Enter' && ev.target.id === 'subIn' && !ev.isComposing) {
    ev.preventDefault();
    const v = ev.target.value.trim();
    if (!v) return;
    S.edit.subtasks.push({ t: v, done: false });
    renderSheet();
    const el = $('#subIn');
    if (el) el.focus();
  }
  if (ev.key === 'Enter' && ev.target.id === 'f-title' && !ev.isComposing) { ev.preventDefault(); saveTaskFromSheet(); }
});

/* 四象限拖曳（電腦版） */
document.addEventListener('dragstart', (ev) => {
  const el = ev.target.closest && ev.target.closest('[data-drag]');
  if (el) ev.dataTransfer.setData('text/plain', el.dataset.drag);
});
document.addEventListener('dragover', (ev) => {
  const q = ev.target.closest && ev.target.closest('[data-drop]');
  if (!q) return;
  ev.preventDefault();
  document.querySelectorAll('.q.over').forEach((x) => x !== q && x.classList.remove('over'));
  q.classList.add('over');
});
document.addEventListener('drop', (ev) => {
  const q = ev.target.closest && ev.target.closest('[data-drop]');
  if (!q) return;
  ev.preventDefault();
  const t = getTask(ev.dataTransfer.getData('text/plain'));
  if (t) { t.priority = Number(q.dataset.drop); putTask(t); }
  render();
});

/* ---------- 提示與同步狀態 ---------- */
let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}
function setSync(txt) {
  S.syncText = txt;
  const el = $('#sync');
  if (el) el.textContent = txt;
}

/* ---------- 啟動 ---------- */
(function init() {
  const c = LS.get('todo_cache', null);
  if (c) { S.lists = c.lists || []; S.tasks = (c.tasks || []).map(normTask); S.recurring = (c.recurring || []).map(normRule); S.me = c.me || null; S.members = c.members || []; }
  render();
  refresh();
  if (queue.length) flush();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { S.day = S.day < todayS() ? todayS() : S.day; refresh(); } });
  window.addEventListener('online', () => flush());
  setInterval(() => { if (!document.hidden && !S.edit && !S.rdraft && !S.ldraft && !S.lineSheet) refresh(); }, 60000);
})();
