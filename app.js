/* =====================================================================
   app.js · NJIT Housing Portal · Maple Hall Study Lounges · v4
   ONE shared script for every page. It reads the page's file name
   (lounges.html, reserve.html …) and builds that page.
   ===================================================================== */
(function () {
"use strict";

/* ============================ 1. CONFIG (edit these) ============================ */
const NOW = { date: "2027-02-18", min: 14 * 60 };          // demo clock: Thu Feb 18, 2027 · 2:00 PM
const OPEN_MIN = 8 * 60, CLOSE_MIN = 23 * 60, STEP = 30;   // lounges open 8 AM – 11 PM, 30-minute blocks
const TERM_END = "2027-05-14";                             // last day that can be booked
const MAX_LEN = 180;                                       // longest reservation in minutes (3 hours)
const LOUNGES = {
  "3": { name: "3rd Floor Study Lounge", short: "3rd Floor", word: "third-floor",   img: "lounge-3.jpg", seats: 12 },
  "5": { name: "5th Floor Study Lounge", short: "5th Floor", word: "fifth-floor",   img: "lounge-5.jpg", seats: 10 },
  "7": { name: "7th Floor Study Lounge", short: "7th Floor", word: "seventh-floor", img: "lounge-7.jpg", seats: 8  }
};
const ORDER = ["3", "5", "7"];
const SEED = [                                             // other residents' bookings today (matches the prototype)
  { lounge: "3", date: NOW.date, start: 18 * 60, end: 20 * 60, kind: "booked" },
  { lounge: "5", date: NOW.date, start: 13 * 60, end: 15 * 60, kind: "inuse"  },
  { lounge: "7", date: NOW.date, start: 14 * 60, end: 16 * 60, kind: "booked" }
];
const SAMPLE_PAST = { id: "sample-past", code: "MPL-7Q4KD", lounge: "5", date: "2027-02-11",
                      start: 16 * 60, end: 18 * 60, size: 3, status: "active" };   // fills the "Past" tab
const LABEL = { open: "Open Now", inuse: "In Use Now", booked: "Booked", mine: "Your Reservation" };
const SHORT = { open: "Open", inuse: "In Use", booked: "Booked", mine: "Yours" };
const SLOT_LABEL = { open: "Open", booked: "Booked", inuse: "In Use", mine: "Your Reservation", past: "Past" };
const KEY = "maple-portal-v4";

/* Which page is this? It comes from the file name, so all 8 HTML files can be identical. */
const FILES = { "": "dashboard", index: "dashboard", overview: "overview", lounges: "lounges", lounge: "lounge",
                reserve: "reserve", reservations: "reservations", cancelled: "cancelled", page: "page" };
const FILE = (location.pathname.split("/").pop() || "").replace(/\.html?$/i, "").toLowerCase();
const PAGE = (own(FILES, FILE) && FILES[FILE]) || document.body.dataset.page || "dashboard";
const Q = new URLSearchParams(location.search);

/* ============================ 2. SAVED DATA (this browser only) ============================ */
let state = load(), pendingCancel = null, formApi = null, firstRender = true;
function fresh(){ return { res: [Object.assign({}, SAMPLE_PAST)], notify: [] }; }
function validRes(r){
  return !!r && typeof r.id === "string" && ORDER.includes(r.lounge) && /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
    Number.isFinite(r.start) && Number.isFinite(r.end) && r.start < r.end && (r.status === "active" || r.status === "cancelled");
}
function readStore(){
  try { const v = localStorage.getItem(KEY); if (v) return v; } catch (e) {}
  return window.name.indexOf(KEY + "=") === 0 ? window.name.slice(KEY.length + 1) : null;
}
function load(){
  try {
    const s = JSON.parse(readStore());
    if (s && Array.isArray(s.res)) return {
      res: s.res.filter(validRes).map(r => Object.assign({ size: 1, code: "MPL-DEMO1" }, r)),
      notify: Array.isArray(s.notify) ? s.notify.filter(id => ORDER.includes(id)) : []
    };
  } catch (e) { /* unreadable data → start fresh */ }
  return fresh();
}
function save(){
  const v = JSON.stringify(state);
  try { localStorage.setItem(KEY, v); return; } catch (e) {}
  window.name = KEY + "=" + v;   // backup if the browser blocks storage (keeps data while this tab is open)
}

/* ============================ 3. HELPERS ============================ */
function own(o, k){ return Object.prototype.hasOwnProperty.call(o, k); }
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad2 = n => String(n).padStart(2, "0");
function fmt(min){ const h = Math.floor(min / 60), m = min % 60; return (h % 12 || 12) + ":" + pad2(m) + " " + (h >= 12 ? "PM" : "AM"); }
function fmtShort(min){ const h = Math.floor(min / 60), m = min % 60; return (h % 12 || 12) + (m ? ":" + pad2(m) : "") + " " + (h >= 12 ? "PM" : "AM"); }
function toDate(d){ const p = d.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
function iso(x){ return x.getFullYear() + "-" + pad2(x.getMonth() + 1) + "-" + pad2(x.getDate()); }
function addDays(d, n){ const x = toDate(d); x.setDate(x.getDate() + n); return iso(x); }
function inRange(d){ return /^\d{4}-\d{2}-\d{2}$/.test(d || "") && d >= NOW.date && d <= TERM_END && iso(toDate(d)) === d; }
const validDate = d => inRange(d) ? d : NOW.date;
const fmtDate     = d => toDate(d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
const fmtDateLong = d => toDate(d).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const fmtDateTiny = d => toDate(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const NOW_TEXT = fmtDateLong(NOW.date) + " · " + fmt(NOW.min);
const HOURS_TEXT = fmt(OPEN_MIN) + " – " + fmt(CLOSE_MIN);
const people = n => n + (n === 1 ? " Person" : " People");
const fmtHrs = h => (Number.isInteger(h) ? h : h.toFixed(1)) + (h === 1 ? " hr" : " hrs");
const uid = () => "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function makeCode(){ const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = "MPL-"; for (let i = 0; i < 5; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }
const img = (src, alt, lazy) => `<img src="${src}" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ""} onerror="imgFail(this)">`;
window.imgFail = function (el){ const ph = document.createElement("div"); ph.className = "img-ph"; ph.textContent = "Add photo: " + el.getAttribute("src"); el.replaceWith(ph); };
function toast(msg){ const t = $("#toast"); if (!t) return; t.textContent = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 2800); }

/* ============================ 4. BOOKING LOGIC ============================ */
const mine = () => state.res.filter(r => r.status === "active");
const isPast = r => r.date < NOW.date || (r.date === NOW.date && r.end <= NOW.min);
const byTime = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start;
const upcoming  = () => mine().filter(r => !isPast(r)).sort(byTime);
const past      = () => mine().filter(isPast).sort(byTime).reverse();
const cancelled = () => state.res.filter(r => r.status === "cancelled").sort(byTime);
const findRes = id => state.res.find(r => r.id === id);

/* Other days get realistic sample bookings (always the same for the same date) */
function seedFor(lounge, date){
  if (date === NOW.date) return SEED.filter(b => b.lounge === lounge);
  let h = 7;
  for (const ch of lounge + date) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => (h = (Math.imul(h, 1103515245) + 12345) >>> 0) >>> 16;
  const out = [], n = 1 + rnd() % 3;
  for (let i = 0; i < n; i++){
    const start = OPEN_MIN + (rnd() % 26) * STEP;
    const end = Math.min(start + 60 + (rnd() % 3) * STEP, CLOSE_MIN);
    if (!out.some(b => start < b.end && b.start < end)) out.push({ lounge, date, start, end, kind: "booked" });
  }
  return out;
}
function bookings(lounge, date, excludeId){
  const yours = mine().filter(r => r.lounge === lounge && r.date === date && r.id !== excludeId)
                      .map(r => Object.assign({}, r, { mine: true, kind: "mine" }));
  return seedFor(lounge, date).concat(yours).sort((a, b) => a.start - b.start);
}
function freeFrom(lounge, date, t){
  const list = bookings(lounge, date); let moved = true;
  while (moved){ moved = false; list.forEach(b => { if (b.start <= t && t < b.end){ t = b.end; moved = true; } }); }
  return t;
}
function status(lounge){
  const list = bookings(lounge, NOW.date);
  const cur = list.find(b => b.start <= NOW.min && NOW.min < b.end);
  let st;
  if (cur) st = { key: cur.mine ? "mine-now" : cur.kind, cur, nextFree: freeFrom(lounge, NOW.date, cur.end) };
  else { const nxt = list.find(b => b.start > NOW.min); st = { key: "open", freeUntil: nxt ? nxt.start : CLOSE_MIN }; }
  st.myNext = upcoming().find(r => r.lounge === lounge);
  st.display = (st.myNext || st.key === "mine-now") ? "mine" : st.key;
  return st;
}
function badge(st){
  if (st.display === "mine"){
    const r = st.myNext || st.cur;
    const when = r.date === NOW.date ? fmt(r.start) : fmtDateTiny(r.date) + ", " + fmt(r.start);
    return `<span class="badge mine">Your Reservation · ${when}</span>`;
  }
  return `<span class="badge ${st.display}">${LABEL[st.display]}</span>`;
}
function describe(st){
  if (st.key === "open") return ["This lounge is available now.",
    st.freeUntil >= CLOSE_MIN ? "It is free until closing at " + fmt(CLOSE_MIN) + "." : "It is free until " + fmt(st.freeUntil) + "."];
  if (st.key === "mine-now") return ["You have this lounge reserved right now.", "Your time ends at " + fmt(st.cur.end) + "."];
  const next = st.nextFree >= CLOSE_MIN ? "It is fully booked for the rest of today." : "The next available reservation begins at " + fmt(st.nextFree) + ".";
  return st.key === "inuse" ? ["This lounge is currently occupied.", next]
    : ["This lounge has an existing reservation from " + fmt(st.cur.start) + " to " + fmt(st.cur.end) + ".", next];
}
function statusLine(st){
  if (st.key === "open") return st.freeUntil >= CLOSE_MIN ? "Free until <b>closing</b>" : "Free until <b>" + fmtShort(st.freeUntil) + "</b>";
  if (st.key === "mine-now") return "Yours until <b>" + fmtShort(st.cur.end) + "</b>";
  return st.nextFree >= CLOSE_MIN ? "<b>Full for today</b>" : "Opens at <b>" + fmtShort(st.nextFree) + "</b>";
}
function slotState(list, date, t){
  if (date < NOW.date || (date === NOW.date && t < NOW.min)) return "past";
  const b = list.find(b => b.start <= t && t < b.end);
  if (!b) return "open";
  if (b.mine) return "mine";
  return b.kind === "inuse" && date === NOW.date ? "inuse" : "booked";
}
function slots(lounge, date, excludeId){
  const list = bookings(lounge, date, excludeId), out = [];
  for (let t = OPEN_MIN; t < CLOSE_MIN; t += STEP) out.push({ t, s: slotState(list, date, t) });
  return out;
}
function openBlocks(lounge, date, excludeId){
  const blocks = []; let cur = null;
  slots(lounge, date, excludeId).forEach(({ t, s }) => {
    if (s === "open"){ if (cur) cur.end = t + STEP; else cur = { start: t, end: t + STEP }; }
    else if (cur){ blocks.push(cur); cur = null; }
  });
  if (cur) blocks.push(cur);
  return blocks;
}
const openHours = (lounge, date) => openBlocks(lounge, date).reduce((s, b) => s + (b.end - b.start) / 60, 0);
function suggestedStart(lounge, date){
  const b = openBlocks(lounge, date)[0];
  return Math.min(b ? b.start : (date === NOW.date ? NOW.min : OPEN_MIN), CLOSE_MIN - STEP);
}
function defaultEnd(lounge, date, start, excludeId){
  const b = openBlocks(lounge, date, excludeId).find(b => b.start <= start && start < b.end);
  return Math.min(b ? Math.min(start + 60, b.end) : start + 60, CLOSE_MIN);
}

/* ============================ 5. AVAILABILITY TIMELINE ============================ */
function hoursRow(){
  let h = "";
  for (let t = OPEN_MIN; t < CLOSE_MIN; t += 60){ const hr = t / 60; h += `<span>${hr % 12 || 12}${hr >= 12 ? "p" : "a"}</span>`; }
  return `<div class="tl-hours" aria-hidden="true">${h}</div>`;
}
function nowLine(date){
  if (date !== NOW.date || NOW.min <= OPEN_MIN || NOW.min >= CLOSE_MIN) return "";
  return `<i class="tl-now" style="left:${((NOW.min - OPEN_MIN) / (CLOSE_MIN - OPEN_MIN) * 100).toFixed(2)}%" aria-hidden="true"></i>`;
}
function cells(lounge, date, opt = {}){
  const html = slots(lounge, date, opt.excludeId).map(({ t, s }) => {
    const tip = `${fmt(t)} – ${fmt(t + STEP)} · ${SLOT_LABEL[s]}`;
    const sel = opt.sel && t >= opt.sel[0] && t < opt.sel[1] ? " sel" : "";
    if (s !== "open") return `<span class="slot ${s}${sel}" title="${tip}"></span>`;
    return opt.pick
      ? `<button type="button" class="slot open${sel}" data-action="pick" data-start="${t}" title="${tip} · click to pick" aria-label="Start at ${fmt(t)}"></button>`
      : `<a class="slot open${sel}" href="reserve.html?lounge=${lounge}&date=${date}&start=${t}" title="${tip} · click to reserve" aria-label="Reserve ${LOUNGES[lounge].short}, ${fmt(t)}"></a>`;
  }).join("");
  return `<div class="tl-track"><div class="tl-cells">${html}</div>${nowLine(date)}</div>`;
}
function legend(compact, date){
  return `<div class="tl-legend${compact ? " compact" : ""}">
    <span><i class="slot open"></i>Open${compact ? "" : " · click to book"}</span><span><i class="slot booked"></i>Booked</span>
    <span><i class="slot inuse"></i>In Use</span><span><i class="slot mine"></i>Yours</span><span><i class="slot past"></i>Past</span>
    ${date === NOW.date ? `<span><i class="now-key"></i>Now · ${fmtShort(NOW.min)}</span>` : ""}</div>`;
}
function board(date){
  const rows = ORDER.map(id => {
    const hrs = openHours(id, date);
    return `<a class="tl-name" href="lounge.html?id=${id}&date=${date}">${LOUNGES[id].short}<small>${LOUNGES[id].seats} seats · View →</small></a>
      ${cells(id, date)}<div class="tl-free${hrs ? "" : " full"}">${hrs ? fmtHrs(hrs) + " open" : "Full"}</div>`;
  }).join("");
  return `<div class="tl-scroll"><div class="tl"><span></span>${hoursRow()}<span></span>${rows}</div></div>`;
}
function dateNav(base, date, hash){
  const prev = addDays(date, -1), next = addDays(date, 1);
  const link = (d, ok, label, txt) => ok
    ? `<a class="icon-btn" href="${base}${d}${hash}" aria-label="${label}">${txt}</a>`
    : `<span class="icon-btn" aria-disabled="true">${txt}</span>`;
  return `<div class="date-nav">${link(prev, prev >= NOW.date, "Previous day", "‹")}
    <input type="date" value="${date}" min="${NOW.date}" max="${TERM_END}" data-date-base="${base}" data-date-hash="${hash}" data-date-now="${date}" aria-label="Choose a date">
    ${link(next, next <= TERM_END, "Next day", "›")}
    ${date !== NOW.date ? `<a class="btn ghost sm" href="${base}${NOW.date}${hash}">Today</a>` : ""}</div>`;
}

/* ============================ 6. LAYOUT (header, breadcrumbs, sidebar, footer) ============================ */
const TOP = [["index.html", "dashboard", "Dashboard"], ["page.html?p=apps", "apps", "Apps &amp; <br>Forms"],
  ["overview.html", "residency", "Residency"], ["page.html?p=visitors", "visitors", "Visitors"], ["page.html?p=waitlists", "waitlists", "Waitlists"]];
const SIDE = [["overview.html", "overview", "Overview"], ["page.html?p=forms", "forms", "Forms and docs"], ["page.html?p=movein", "movein", "Move in"],
  ["page.html?p=moveout", "moveout", "Move out"], ["page.html?p=swap", "swap", "Room swap"], ["lounges.html", "lounges", "Study Lounges"],
  ["reservations.html", "reservations", "My Reservations"]];
const RES = ["Residency", "overview.html"], MAPLE = ["Maple Hall", "overview.html"],
      SL = ["Study Lounges", "lounges.html"], MR = ["My Reservations", "reservations.html"];
const LOGO = `<svg width="56" height="40" viewBox="0 0 56 40" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#FF9A3C"/><stop offset=".55" stop-color="#F0534F"/><stop offset="1" stop-color="#7B3FE4"/></linearGradient></defs>
  <path d="M14 38a12 12 0 0 1-1.5-23.9A15 15 0 0 1 41 12a11 11 0 0 1 1 26z" fill="url(#lg)"/>
  <g fill="#fff"><rect x="20" y="17" width="18" height="2.6" rx="1"/><rect x="21.5" y="21.5" width="2.4" height="11"/>
  <rect x="26" y="21.5" width="2.4" height="11"/><rect x="30.5" y="21.5" width="2.4" height="11"/><rect x="35" y="21.5" width="2.4" height="11"/></g></svg>`;
const CHAT = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>`;
const CHEV = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
function layout(tab, crumbs, side){
  const act = (k, cur) => k === cur ? ' class="active" aria-current="page"' : "";
  const top = TOP.map(([h, k, l]) => `<a href="${h}"${act(k, tab)}>${l}</a>`).join("");
  const cr = crumbs.map((c, i) => (i ? '<span class="sep" aria-hidden="true">›</span>' : "") +
    (i === crumbs.length - 1 || !c[1] ? `<span aria-current="page">${c[0]}</span>` : `<a href="${c[1]}">${c[0]}</a>`)).join("");
  const sb = side ? SIDE.map(([h, k, l]) => `<a href="${h}"${act(k, side)}>${l}</a>`).join("") : "";
  const count = upcoming().length;
  document.title = crumbs[crumbs.length - 1][0] + " · NJIT Housing Portal";
  $("#app").innerHTML = `
  <a class="skip" href="#view">Skip to content</a>
  <header class="topbar">
    <a class="logo" href="index.html" aria-label="NJIT Housing Portal home">${LOGO}<span>new jersey institute of technology</span></a>
    <nav class="topnav" aria-label="Main">${top}</nav>
    <a class="req-btn${tab === "requests" ? " active" : ""}" href="page.html?p=requests" aria-label="Requests">${CHAT}<span>Requests</span></a>
    <div class="avatar-wrap">
      <button class="avatar" id="avatarBtn" data-action="menu" aria-expanded="false" aria-label="Account menu">OA</button>
      <button class="chev" data-action="menu" aria-label="Open account menu">${CHEV}</button>
      <div class="menu" id="menu">
        <div class="menu-head"><div class="avatar sm">OA</div><div><b>Maple Hall Resident</b><span>Demo account</span></div></div>
        <a href="reservations.html">My Reservations <span class="count">${count}</span></a>
        <a href="lounges.html">Study Lounges</a>
        <a href="page.html?p=requests">Requests</a>
        <hr><button class="danger-link" data-action="ask-reset">Reset demo data</button>
      </div>
    </div>
  </header>
  <nav class="crumbs" aria-label="Breadcrumb">${cr}</nav>
  <div class="shell${side ? "" : " no-side"}">
    ${side ? `<aside class="sidebar"><nav class="side-nav" aria-label="Residency">${sb}</nav></aside>` : ""}
    <main class="content" id="view" tabindex="-1"></main>
  </div>
  <footer class="foot">
    <div><b>Maple Hall Study Lounges</b> · Student demo · Clock set to ${NOW_TEXT}</div>
    <div class="foot-links"><a href="lounges.html">Study Lounges</a><a href="reservations.html">My Reservations</a>
      <button data-action="ask-reset">Reset demo</button></div>
  </footer>
  <div class="overlay" id="overlay"></div>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}
function view(html){
  const v = $("#view");
  v.classList.toggle("enter", firstRender);
  v.innerHTML = html;
}

/* ============================ 7. SHARED PIECES ============================ */
const validLounge = id => ORDER.includes(id) ? id : "3";
const title = (t, sub) => `<h1 class="page-title">${t}</h1>${sub ? `<p class="page-sub">${sub}</p>` : ""}`;
const reserveUrl = (id, date) => `reserve.html?lounge=${id}&date=${date}&start=${suggestedStart(id, date)}`;
const timeRange = r => fmt(r.start) + " – " + fmt(r.end);

function notifyBtn(id){
  const on = state.notify.includes(id);
  return `<button class="btn ghost full" data-action="notify" data-id="${id}" aria-pressed="${on}">${on ? "✓ Alert saved" : "Notify me when it opens"}</button>`;
}
function statusList(){
  return `<div class="status-list">${ORDER.map(id => {
    const st = status(id);
    return `<a class="status-row" href="lounge.html?id=${id}"><span class="dot ${st.display}"></span>
      <span class="sr-name">${LOUNGES[id].short}<span class="sr-sub">${statusLine(st)}</span></span>
      <span class="pill ${st.display}">${SHORT[st.display]}</span></a>`;
  }).join("")}</div>`;
}
function availability(date, base){
  return `<section class="card avail" id="availability"><div class="avail-head"><h2>Availability · ${fmtDate(date)}</h2>
    ${dateNav(base, date, "#availability")}</div>${legend(false, date)}${board(date)}</section>`;
}
function empty(text, href, label){
  return `<div class="empty"><p>${text}</p><div class="res-actions"><a class="btn primary" href="${href}">${label}</a></div></div>`;
}
function details(r){
  return `<div class="kv-table"><div><span>Lounge</span><b>${LOUNGES[r.lounge].name}</b></div>
    <div><span>Date</span><b>${fmtDate(r.date)}</b></div><div><span>Time</span><b>${timeRange(r)}</b></div>
    <div><span>Group size</span><b>${people(Number(r.size) || 1)}</b></div>
    <div><span>Code</span><b class="code">${esc(r.code)}</b></div></div>`;
}

/* ============================ 8. PAGES ============================ */
function pageDashboard(){
  layout("dashboard", [["Dashboard"]], "");
  const sts = ORDER.map(status), open = sts.filter(s => s.key === "open").length;
  const up = upcoming(), next = up[0];
  const hrs = ORDER.reduce((s, id) => s + openHours(id, NOW.date), 0);
  view(`
  <section class="card dash-hero"><div><div class="eyebrow">${NOW_TEXT}</div><h1>Welcome back</h1>
    <p class="muted">Find a quiet place to study in Maple Hall.</p></div>
    <a class="btn primary" href="lounges.html">Find a study lounge</a></section>
  <div class="stats">
    <a class="card stat green" href="lounges.html"><div class="num">${open} of ${ORDER.length}</div><div class="lbl">Lounges open now</div></a>
    <a class="card stat" href="reservations.html"><div class="num">${up.length}</div><div class="lbl">Upcoming reservations</div></a>
    <a class="card stat orange" href="lounges.html#availability"><div class="num">${fmtHrs(hrs)}</div><div class="lbl">Open time left today</div></a>
    <a class="card stat red" href="lounges.html"><div class="num">${ORDER.length - open}</div><div class="lbl">Lounges occupied now</div></a>
  </div>
  ${availability(validDate(Q.get("date")), "index.html?date=")}
  <div class="dash-grid">
    <section class="card pad"><h2 class="card-title">Next reservation</h2>
      ${next ? `<div class="next-res"><h4>${LOUNGES[next.lounge].name}</h4><p>${fmtDateLong(next.date)}<br>${timeRange(next)}</p></div>
        <a class="btn ghost full" href="reservations.html">Manage reservation</a>`
      : `<div class="next-res"><h4>Nothing booked yet</h4><p>Choose any green time block to reserve a lounge.</p></div>
        <a class="btn primary full" href="reserve.html">Reserve a lounge</a>`}
      <div class="tiles"><a class="tile" href="overview.html"><b>Residency</b><span>Maple Hall overview</span></a>
        <a class="tile" href="page.html?p=requests"><b>Requests</b><span>Get help with your room</span></a></div></section>
    <section class="card pad"><h2 class="card-title">Good to know</h2><ul class="news">
      <li><span class="tag">Hours</span><div>Lounges are open ${HOURS_TEXT}.</div></li>
      <li><span class="tag">Limit</span><div>Each reservation can last up to ${MAX_LEN / 60} hours.</div></li>
      <li><span class="tag">Term</span><div>You can book through ${fmtDate(TERM_END)}.</div></li>
    </ul></section>
  </div>`);
}

function pageOverview(){
  layout("residency", [["Residency"], ["Maple Hall"]], "overview");
  view(`${title("Maple Hall", "Your residence and its study lounges")}<hr class="rule">
  <div class="overview-grid"><div class="stack">
    <section class="card"><div class="media xl">${img("maple-hall.jpg", "Maple Hall")}</div>
      <div class="hero-foot"><h2>Maple Hall</h2><span class="pill green">Active</span></div></section>
    <section class="card pad"><h2 class="card-title">Lounge details</h2><dl class="kv">
      <dt>Lounge floors</dt><dd>3, 5 and 7</dd><dt>Hours</dt><dd>${HOURS_TEXT}</dd>
      <dt>Longest booking</dt><dd>${MAX_LEN / 60} hours</dd><dt>Booking ends</dt><dd>${fmtDate(TERM_END)}</dd>
      <dt>Residency status</dt><dd class="ok">Active</dd></dl></section></div>
    <section class="card pad"><h2 class="card-title">Study Lounges</h2><p class="muted small">${NOW_TEXT}</p>
      ${statusList()}<div class="card-actions"><a class="btn primary full" href="lounges.html">View Study Lounges</a>
      <a class="btn ghost full" href="reservations.html">My Reservations</a></div></section>
  </div>`);
}

function pageLounges(){
  layout("residency", [RES, MAPLE, ["Study Lounges"]], "lounges");
  view(`${title("Study Lounges", NOW_TEXT)}
  <div class="legend">${["open", "inuse", "booked", "mine"].map(k => `<span><i class="dot ${k}"></i>${LABEL[k]}</span>`).join("")}</div>
  <hr class="rule"><div class="lounge-grid">${ORDER.map(id => {
    const L = LOUNGES[id], st = status(id), busy = st.key === "inuse" || st.key === "booked";
    return `<article class="card lounge-card${st.display === "mine" ? " is-mine" : ""}">
      <a class="media" href="lounge.html?id=${id}" aria-label="View ${L.name}">${img(L.img, L.name)}<span class="seat-tag">${L.seats} seats</span></a>
      <div class="pad"><h3><a href="lounge.html?id=${id}">${L.name}</a></h3><div>${badge(st)}</div>
      <div class="meta">Maple Hall, Floor ${id}<br>${statusLine(st)}</div>
      <div><div class="mini-label">Today</div><div class="tl single mini">${cells(id, NOW.date)}</div>${legend(true, NOW.date)}</div>
      <div class="card-actions"><a class="btn primary full" href="${reserveUrl(id, NOW.date)}">${busy ? "Reserve a later time" : "Reserve"}</a>
        ${busy ? notifyBtn(id) : ""}<a class="text-link" href="lounge.html?id=${id}">View details</a></div></div></article>`;
  }).join("")}</div><div style="height:24px"></div>${availability(validDate(Q.get("date")), "lounges.html?date=")}`);
}

function pageLounge(){
  const id = validLounge(Q.get("id")), date = validDate(Q.get("date")), L = LOUNGES[id], st = status(id);
  const blocks = openBlocks(id, date), busy = st.key === "inuse" || st.key === "booked";
  layout("residency", [RES, MAPLE, SL, [L.short]], "lounges");
  view(`<a class="back-link" href="lounges.html">‹ All study lounges</a>${title(L.name, "Maple Hall, Floor " + id)}
  <nav class="switch" aria-label="Choose a lounge">${ORDER.map(k => `<a class="sw${k === id ? " active" : ""}" href="lounge.html?id=${k}&date=${date}">
    <i class="dot ${status(k).display}"></i>${LOUNGES[k].short}</a>`).join("")}</nav>
  <div class="detail-grid"><div class="card"><div class="media" style="height:100%;min-height:300px">${img(L.img, L.name)}<span class="seat-tag">${L.seats} seats</span></div></div>
    <section class="card pad"><h2 class="card-title">Right now</h2><p style="margin:14px 0">${badge(st)}</p>
      <p>${describe(st).join("<br>")}</p><dl class="kv"><dt>Seats</dt><dd>${L.seats}</dd><dt>Hours</dt><dd>${HOURS_TEXT}</dd></dl>
      <div class="card-actions"><a class="btn primary full" href="${reserveUrl(id, date)}">Reserve this lounge</a>${busy ? notifyBtn(id) : ""}</div></section></div>
  <section class="card avail" id="availability"><div class="avail-head"><h2>${fmtDate(date)}</h2>${dateNav(`lounge.html?id=${id}&date=`, date, "#availability")}</div>
    ${legend(false, date)}<div class="tl-scroll"><div class="tl single wide">${hoursRow()}${cells(id, date)}</div></div></section>
  <div class="two-col"><section class="card pad"><h2 class="card-title">Open times</h2><div class="blocks" style="margin-top:14px">
    ${blocks.length ? blocks.map(b => `<a class="block" href="reserve.html?lounge=${id}&date=${date}&start=${b.start}">${fmtShort(b.start)} – ${fmtShort(b.end)}<small>${fmtHrs((b.end - b.start) / 60)}</small></a>`).join("")
      : `<p class="muted">Fully booked. Try another day.</p>`}</div></section>
    <section class="card pad"><h2 class="card-title">Lounge rules</h2><ul class="news">
      <li><span class="tag">Time</span><div>Book up to ${MAX_LEN / 60} hours at once.</div></li>
      <li><span class="tag">Group</span><div>Bring no more than ${L.seats} people.</div></li>
      <li><span class="tag">Courtesy</span><div>Cancel if your plans change.</div></li></ul></section></div>`);
}

function pageReserve(){
  const found = findRes(Q.get("edit"));
  const old = found && found.status === "active" && !isPast(found) ? found : null;
  let ex = old ? old.id : null, done = false;
  const f = old ? { lounge: old.lounge, date: old.date, start: old.start, end: old.end, size: Number(old.size) || 1 }
                : { lounge: validLounge(Q.get("lounge")), date: validDate(Q.get("date")), size: 1 };
  if (!old){
    const s = Number(Q.get("start"));
    f.start = s >= OPEN_MIN && s < CLOSE_MIN && s % STEP === 0 ? s : suggestedStart(f.lounge, f.date);
    f.end = defaultEnd(f.lounge, f.date, f.start);
  }
  layout("residency", [RES, MAPLE, SL, [old ? "Change Reservation" : "Reserve"]], "lounges");
  view(`<a class="back-link" href="${old ? "reservations.html" : "lounges.html"}">‹ Back</a>${title(old ? "Change Reservation" : "Reserve a Study Lounge")}
  <div class="reserve-grid"><section class="card preview" id="preview"></section><section class="card"><div class="panel" id="panel">
    <h3>Reservation details</h3><p class="form-tip">Use the fields or click a green block on the schedule.</p>
    <form id="resForm" novalidate style="display:flex;flex-direction:column;flex:1">
      <div class="field"><label for="fLounge">Study lounge</label><select id="fLounge">${ORDER.map(id => `<option value="${id}">${LOUNGES[id].name}</option>`).join("")}</select></div>
      <div class="field"><label for="fDate">Date</label><input type="date" id="fDate" min="${NOW.date}" max="${TERM_END}"></div>
      <div class="row2"><div class="field"><label for="fStart">Start time</label><select id="fStart"></select></div>
        <div class="field"><label for="fEnd">End time</label><select id="fEnd"></select></div></div>
      <div class="field"><label for="fSize">Group size</label><select id="fSize"></select></div>
      <div class="form-error" id="formError" role="alert"></div>
      <div class="panel-actions"><a class="btn ghost" href="${old ? "reservations.html" : "lounges.html"}">Go back</a>
        <button class="btn primary" type="submit">${old ? "Save changes" : "Confirm reservation"}</button></div>
    </form></div></section></div>`);

  const isOpen = t => slots(f.lounge, f.date, ex).some(x => x.t === t && x.s === "open");
  function check(){
    if (!inRange(f.date)) return "Choose a date from today through " + fmtDate(TERM_END) + ".";
    if (f.end <= f.start || f.end > CLOSE_MIN) return "The end time must be after the start time.";
    if (f.end - f.start > MAX_LEN) return "Reservations can last up to " + MAX_LEN / 60 + " hours.";
    const clash = mine().find(r => r.id !== ex && r.date === f.date && r.start < f.end && f.start < r.end);
    if (clash) return "You already have the " + LOUNGES[clash.lounge].short + " lounge from " + timeRange(clash) + ".";
    const hit = slots(f.lounge, f.date, ex).find(x => x.t >= f.start && x.t < f.end && x.s !== "open");
    if (hit) return hit.s === "past" ? "That time has passed. Choose a later time." : "This lounge is taken at " + fmt(hit.t) + ". Choose a green block.";
    return f.size > LOUNGES[f.lounge].seats ? "That group is too large for this lounge." : "";
  }
  function drawPreview(){
    const L = LOUNGES[f.lounge], blocks = openBlocks(f.lounge, f.date, ex);
    $("#preview").innerHTML = `<div class="media">${img(L.img, L.name)}<span class="seat-tag">${L.seats} seats</span></div>
      <div class="pad"><h2><a href="lounge.html?id=${f.lounge}">${L.name}</a></h2><div>${badge(status(f.lounge))}</div>
      <p class="desc">A shared ${L.word} space for studying alone or with a group.</p>
      <div class="sched"><div class="sched-title">${fmtDateLong(f.date)}</div>
        <div class="tl-scroll"><div class="tl single">${hoursRow()}${cells(f.lounge, f.date, { pick: !done, sel: [f.start, f.end], excludeId: ex })}</div></div>${legend(true, f.date)}</div>
      <div class="mini-label">Open times</div><div class="chips">${blocks.map(b => `<span class="chip">${fmtShort(b.start)} – ${fmtShort(b.end)}</span>`).join("") || '<span class="muted">Fully booked</span>'}</div>
      <div class="meta-foot"><b>Maple Hall, Floor ${f.lounge}</b>Open ${HOURS_TEXT}</div></div>`;
  }
  function draw(){
    const list = slots(f.lounge, f.date, ex), seats = LOUNGES[f.lounge].seats;
    f.size = Math.min(f.size, seats);
    $("#fLounge").value = f.lounge;
    $("#fDate").value = f.date;
    $("#fStart").innerHTML = list.map(({ t, s }) => `<option value="${t}"${s === "open" ? "" : " disabled"}${t === f.start ? " selected" : ""}>${fmt(t)}${s === "open" ? "" : " · " + SLOT_LABEL[s]}</option>`).join("");
    let ends = "", blocked = false;
    for (let t = f.start + STEP; t <= Math.min(f.start + MAX_LEN, CLOSE_MIN); t += STEP){
      if (!isOpen(t - STEP)) blocked = true;
      ends += `<option value="${t}"${blocked ? " disabled" : ""}${t === f.end ? " selected" : ""}>${fmt(t)}</option>`;
    }
    $("#fEnd").innerHTML = ends;
    $("#fSize").innerHTML = Array.from({ length: seats }, (_, i) => `<option value="${i + 1}"${i + 1 === f.size ? " selected" : ""}>${people(i + 1)}</option>`).join("");
    $("#formError").textContent = check();
    drawPreview();
  }
  function setStart(t){
    const len = f.end - f.start;
    f.start = t; f.end = t + len;
    if (check()) f.end = defaultEnd(f.lounge, f.date, t, ex);
  }
  function fail(msg){
    const e = $("#formError");
    e.textContent = msg; e.classList.remove("shake"); void e.offsetWidth; e.classList.add("shake");
  }
  formApi = {
    pick(t){ setStart(t); draw(); const b = $(`#preview [data-start="${t}"]`); if (b) b.focus({ preventScroll: true }); },
    change(el){
      if (el.id === "fDate" && !inRange(el.value)) return;
      if (el.id === "fStart") setStart(Number(el.value));
      if (el.id === "fEnd") f.end = Number(el.value);
      if (el.id === "fSize") f.size = Number(el.value);
      if (el.id === "fLounge" || el.id === "fDate"){
        if (el.id === "fLounge") f.lounge = el.value; else f.date = el.value;
        setStart(isOpen(f.start) ? f.start : suggestedStart(f.lounge, f.date));
      }
      draw();
    },
    restoreDate(){ if (!done) $("#fDate").value = f.date; },
    submit(){
      if (done) return;
      state = load();
      const err = check();
      if (err) return fail(err);
      let r = ex ? findRes(ex) : null;
      if (ex && (!r || r.status !== "active")) return fail("This reservation is no longer active.");
      if (r) Object.assign(r, f);
      else { r = Object.assign({ id: uid(), code: makeCode(), status: "active" }, f); state.res.push(r); }
      save(); done = true; ex = null;
      $("#panel").innerHTML = `<div class="ok-icon">✓</div><h3>${old ? "Changes saved" : "Reservation confirmed"}</h3>${details(r)}
        <div class="panel-actions"><a class="btn ghost" href="lounges.html">All lounges</a><a class="btn primary" href="reservations.html">My Reservations</a></div>`;
      drawPreview();
      openModal(`<div class="m-icon ok"><span>✓</span></div><h2 id="mTitle">${old ? "Reservation updated" : "You're booked!"}</h2>
        <div class="m-box"><b>${LOUNGES[r.lounge].name}</b>${fmtDateLong(r.date)}<br>${timeRange(r)}<br><span class="code">${esc(r.code)}</span></div>
        <div class="m-stack"><a class="btn primary full" href="reservations.html">View My Reservations</a><button class="btn ghost full" data-action="close">Close</button></div>`);
    }
  };
  draw();
}

function resCard(r, tab){
  const L = LOUNGES[r.lounge], live = r.date === NOW.date && r.start <= NOW.min && NOW.min < r.end;
  const tag = tab === "upcoming" ? `<span class="badge mine">${live ? "Happening now" : "Confirmed"}</span>`
    : tab === "past" ? '<span class="badge gray">Completed</span>' : '<span class="badge cancelled">Cancelled</span>';
  return `<article class="res-card${tab === "upcoming" ? " active" : ""}"><a class="media" href="lounge.html?id=${r.lounge}" aria-label="View ${L.name}">${img(L.img, L.name)}</a>
    <div><div class="res-top"><h3><a href="lounge.html?id=${r.lounge}">${L.name}</a></h3>${tag}</div>
    <div class="res-info"><div><span>Date</span><b>${fmtDate(r.date)}</b></div><div><span>Time</span><b>${timeRange(r)}</b></div>
      <div><span>Group size</span><b>${people(Number(r.size) || 1)}</b></div><div><span>Code</span><b class="code">${esc(r.code)}</b></div></div>
    <div class="res-actions">${tab === "upcoming"
      ? `<a class="btn primary" href="reserve.html?edit=${encodeURIComponent(r.id)}">Change</a><button class="btn ghost red" data-action="cancel" data-id="${esc(r.id)}">Cancel</button>`
      : `<a class="btn primary" href="reserve.html?lounge=${r.lounge}">Book again</a>`}</div></div></article>`;
}
function pageReservations(){
  const lists = { upcoming: upcoming(), past: past(), cancelled: cancelled() };
  const tab = own(lists, Q.get("tab")) ? Q.get("tab") : "upcoming";
  layout("residency", [RES, MAPLE, ["My Reservations"]], "reservations");
  view(`${title("My Reservations", "View, change or cancel your lounge bookings")}
  <nav class="tabs" aria-label="Reservation type">${[["upcoming", "Upcoming"], ["past", "Past"], ["cancelled", "Cancelled"]].map(([k, l]) =>
    `<a href="reservations.html?tab=${k}"${k === tab ? ' class="active" aria-current="page"' : ""}>${l}<span class="n">${lists[k].length}</span></a>`).join("")}</nav>
  ${lists[tab].length ? `<div class="res-list">${lists[tab].map(r => resCard(r, tab)).join("")}</div>` : empty("You have no " + tab + " reservations.", "lounges.html", "Find a lounge")}
  ${tab === "upcoming" && lists[tab].length ? '<a class="btn primary" href="lounges.html">Reserve another lounge</a>' : ""}`);
}

function pageCancelled(){
  layout("residency", [RES, MAPLE, MR, ["Cancelled"]], "reservations");
  const r = cancelled().find(x => x.id === Q.get("id"));
  view(r ? `<div class="center-card"><div class="x-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></div>
    <h2>Reservation Cancelled</h2><p>The time is open for other residents again.</p>
    <div class="info-box">${LOUNGES[r.lounge].name}<br>${fmtDate(r.date)}<br>${timeRange(r)}</div>
    <div class="m-stack"><a class="btn primary full" href="lounges.html">Reserve another lounge</a><a class="btn ghost full" href="reservations.html">My Reservations</a></div></div>`
  : empty("There is no cancellation to show.", "reservations.html", "My Reservations"));
}

/* [title, subtitle, top tab, sidebar item, tiles: [name, text, link]]. No link = demo button. */
const INFO = {
  apps: ["Apps & Forms", "Housing applications and forms", "apps", "", [["Housing application", "Start a sample application"], ["Forms and docs", "See residency documents", "page.html?p=forms"], ["Room swap", "Ask to change rooms", "page.html?p=swap"]]],
  visitors: ["Visitors", "Plan for guests in Maple Hall", "visitors", "", [["Register a visitor", "Try the sample guest request"], ["Study with guests", "Check lounge seats and times", "lounges.html"]]],
  waitlists: ["Waitlists", "Save an alert for a busy lounge", "waitlists", "", []],
  requests: ["Requests", "Get help with your residence", "requests", "", [["Maintenance", "Report a sample room problem"], ["Lounge problem", "Report a sample lounge problem"], ["Residence Life", "Visit the official NJIT site", "https://www.njit.edu/reslife/"]]],
  forms: ["Forms and docs", "Residency documents", "residency", "forms", [["Housing agreement", "Sample document"], ["Room condition form", "Sample document"], ["Lounge rules", "Read the rules", "lounge.html?id=3"]]],
  movein: ["Move in", "Get ready for arrival", "residency", "movein", [["Arrival time", "Choose a sample time"], ["Explore Maple Hall", "See your building", "overview.html"]]],
  moveout: ["Move out", "Plan your departure", "residency", "moveout", [["Departure time", "Choose a sample time"], ["Open reservations", "Cancel lounges you won't use", "reservations.html"]]],
  swap: ["Room swap", "Ask to change rooms", "residency", "swap", [["Start a swap request", "Try the sample request"], ["Ask a question", "Go to Requests", "page.html?p=requests"]]]
};
function pageInfo(){
  const key = own(INFO, Q.get("p")) ? Q.get("p") : "apps", [name, sub, tab, side, tiles] = INFO[key];
  layout(tab, side ? [RES, MAPLE, [name]] : [["Dashboard", "index.html"], [name]], side);
  const body = key === "waitlists"
    ? `<div class="lounge-grid">${ORDER.map(id => `<section class="card pad"><h2 class="sub-h">${LOUNGES[id].name}</h2><p>${badge(status(id))}</p><div class="card-actions">${notifyBtn(id)}</div></section>`).join("")}</div>`
    : `<section class="card pad"><h2 class="card-title">Choose an option</h2><div class="tiles">${tiles.map(([b, s, h]) => h
      ? `<a class="tile" href="${h}"${h.startsWith("https") ? ' target="_blank" rel="noopener"' : ""}><b>${b}</b><span>${s}</span></a>`
      : `<button class="tile" data-action="demo" data-name="${esc(b)}"><b>${b}</b><span>${s}</span></button>`).join("")}</div></section>`;
  view(`${title(name, sub)}<hr class="rule">${body}`);
}

/* ============================ 9. MODAL & MENU ============================ */
let lastFocus = null;
function openModal(html){
  const o = $("#overlay");
  lastFocus = document.activeElement;
  o.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle">${html}</div>`;
  o.classList.add("open");
  const b = o.querySelector("a,button"); if (b) b.focus();
}
function closeModal(){
  const o = $("#overlay");
  if (!o || !o.classList.contains("open")) return;
  o.classList.remove("open"); o.innerHTML = ""; pendingCancel = null;
  if (lastFocus && lastFocus.isConnected) lastFocus.focus();
}
function setMenu(open){
  const m = $("#menu"); if (!m) return;
  m.classList.toggle("open", open);
  $("#avatarBtn").setAttribute("aria-expanded", String(open));
}
const WARN = '<div class="m-icon warn"><span style="font-size:40px;font-weight:800;color:#E08A00">!</span></div>';

/* ============================ 10. CLICKS & INPUT ============================ */
const ACTIONS = {
  menu(){ setMenu(!$("#menu").classList.contains("open")); },
  close: closeModal,
  pick(b){ if (formApi) formApi.pick(Number(b.dataset.start)); },
  demo(b){ toast(b.dataset.name + " is a sample. Nothing was sent."); },
  notify(b){
    const id = b.dataset.id, on = !state.notify.includes(id);
    state.notify = on ? state.notify.concat(id) : state.notify.filter(x => x !== id);
    save();
    b.textContent = on ? "✓ Alert saved" : "Notify me when it opens";
    b.setAttribute("aria-pressed", String(on));
    toast(on ? "Alert saved. This demo does not send real messages." : "Alert removed.");
  },
  cancel(b){
    const r = findRes(b.dataset.id); if (!r) return;
    openModal(`${WARN}<h2 id="mTitle">Cancel reservation?</h2><p>This opens the time to other residents.</p>
      <div class="m-box"><b>${LOUNGES[r.lounge].name}</b>${fmtDate(r.date)}<br>${timeRange(r)}</div>
      <div class="m-actions"><button class="btn ghost" data-action="close">Keep it</button><button class="btn danger" data-action="confirm-cancel">Yes, cancel</button></div>`);
    pendingCancel = r.id;
  },
  "confirm-cancel"(){
    const id = pendingCancel;
    state = load();
    const r = findRes(id); if (!r) return closeModal();
    r.status = "cancelled"; save();
    location.href = "cancelled.html?id=" + encodeURIComponent(id);
  },
  "ask-reset"(){
    setMenu(false);
    openModal(`${WARN}<h2 id="mTitle">Reset demo data?</h2><p>This removes all bookings and alerts saved in this browser.</p>
      <div class="m-actions"><button class="btn ghost" data-action="close">Go back</button><button class="btn danger" data-action="reset">Reset</button></div>`);
  },
  reset(){
    try { localStorage.removeItem(KEY); } catch (e) {}
    window.name = "";
    location.href = "index.html";
  }
};
document.addEventListener("click", e => {
  if (!e.target.closest(".avatar-wrap")) setMenu(false);
  if (e.target.id === "overlay") return closeModal();
  const b = e.target.closest("[data-action]");
  if (b && own(ACTIONS, b.dataset.action)) ACTIONS[b.dataset.action](b);
});
document.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.dateBase){ if (inRange(el.value)) location.href = el.dataset.dateBase + el.value + el.dataset.dateHash; }
  else if (formApi && el.closest("#resForm")) formApi.change(el);
});
document.addEventListener("focusout", e => {
  const el = e.target;
  if (el.type !== "date" || inRange(el.value)) return;
  if (el.dataset.dateNow) el.value = el.dataset.dateNow;
  else if (formApi) formApi.restoreDate();
});
document.addEventListener("submit", e => { if (e.target.id === "resForm"){ e.preventDefault(); formApi.submit(); } });
document.addEventListener("keydown", e => {
  if (e.key === "Escape"){ closeModal(); setMenu(false); }
  const m = $("#overlay.open");
  if (e.key !== "Tab" || !m) return;
  const items = m.querySelectorAll("a,button"), first = items[0], last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
});

/* ============================ 11. START ============================ */
const PAGES = { dashboard: pageDashboard, overview: pageOverview, lounges: pageLounges, lounge: pageLounge,
                reserve: pageReserve, reservations: pageReservations, cancelled: pageCancelled, page: pageInfo };
function render(){
  try { (PAGES[PAGE] || pageDashboard)(); }
  catch (err){
    console.error(err);
    $("#app").innerHTML = `<div class="crash"><h1>This page could not load</h1><p>Resetting the saved demo data may fix it.</p><button class="btn primary" data-action="reset">Reset demo data</button></div>`;
  }
  firstRender = false;
  window.mapleReady = true;
}
render();
if (location.hash.length > 1){ const el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }
window.addEventListener("pageshow", e => { if (e.persisted){ state = load(); render(); } });
window.addEventListener("storage", e => { if (e.key === KEY && PAGE !== "reserve"){ state = load(); render(); } });
})();
