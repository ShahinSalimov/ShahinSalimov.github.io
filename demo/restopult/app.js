/* RestoPult - veb panel (1-ci hissə: əsas funksiyalar və əməliyyat bölmələri) */
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const App = { user: null, boot: null, timers: [], page: null, lastEventId: 0 };
const ROLE = { owner: 'Sahib', manager: 'Menecer', cashier: 'Kassir', waiter: 'Ofisiant', chef: 'Aşpaz', storekeeper: 'Anbardar', accountant: 'Mühasib' };
const cur = () => App.boot?.currency || 'AZN';
const money = (x) => `${(Math.round((Number(x) || 0) * 100) / 100).toLocaleString('az-AZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur()}`;
const num = (x, d = 2) => (Math.round((Number(x) || 0) * 10 ** d) / 10 ** d).toLocaleString('az-AZ', { maximumFractionDigits: d });
const pad = (n) => String(n).padStart(2, '0');
const dstr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const srvNow = () => new Date(Date.now() + (App.skew || 0));
const today = () => dstr(srvNow());
const daysAgo = (n) => { const d = srvNow(); d.setDate(d.getDate() - n); return dstr(d); };
const hm = (s) => (s || '').slice(11, 16);
const minsSince = (s) => Math.max(0, Math.round((srvNow() - new Date(String(s).replace(' ', 'T'))) / 60000));

async function api(method, path, body) {
  const res = await fetch('/api' + path, {
    method, headers: { 'Content-Type': 'application/json', ...(localStorage.rpToken ? { Authorization: 'Bearer ' + localStorage.rpToken } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/login') && !path.startsWith('/clock')) { logoutLocal(); throw new Error(data.error || 'Daxil olun'); }
  if (!res.ok) throw new Error(data.error || 'Xəta');
  return data;
}
const GET = (p) => api('GET', p);
const POST = (p, b) => api('POST', p, b || {});

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type; el.textContent = msg;
  $('#toast-root').appendChild(el);
  setTimeout(() => el.remove(), type === 'err' ? 5000 : 3000);
}
async function run(fn, okMsg) {
  try { const r = await fn(); if (r && r.pending) toast(r.message || 'Rəhbərin təsdiqi gözlənilir'); else if (okMsg) toast(okMsg, 'ok'); return r; }
  catch (e) { toast(e.message, 'err'); throw e; }
}

function modal(html, { wide } = {}) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><div class="modal ${wide ? 'wide' : ''}">${html}</div></div>`;
  const bg = root.firstChild;
  bg.addEventListener('mousedown', (e) => { if (e.target === bg) closeModal(); });
  $$('[data-close]', bg).forEach((b) => b.addEventListener('click', closeModal));
  const first = $('input,select,textarea', bg); if (first) setTimeout(() => first.focus(), 30);
  return bg;
}
const closeModal = () => { $('#modal-root').innerHTML = ''; };
function prompt2(title, fields, onOk, okText = 'Təsdiq') {
  const m = modal(`<h2>${esc(title)}</h2><form>${fields.map((f) => `<label class="f"><span>${esc(f.label)}</span>${f.type === 'select'
    ? `<select name="${f.name}">${f.options.map((o) => `<option value="${esc(o.value)}" ${o.value == f.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`
    : f.type === 'textarea' ? `<textarea name="${f.name}" rows="3">${esc(f.value || '')}</textarea>`
    : `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" ${f.step ? `step="${f.step}"` : ''} ${f.required ? 'required' : ''} placeholder="${esc(f.placeholder || '')}">`}</label>`).join('')}
    <div class="modal-foot"><button type="button" class="btn" data-close>Bağla</button><button class="btn primary">${esc(okText)}</button></div></form>`);
  $('form', m).addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    try { await onOk(data); closeModal(); } catch (err) { toast(err.message, 'err'); }
  });
}
function confirm2(text, onOk, okText = 'Bəli') {
  const m = modal(`<p style="font-size:15px">${text}</p><div class="modal-foot"><button class="btn" data-close>Xeyr</button><button class="btn primary" id="cf-ok">${esc(okText)}</button></div>`);
  $('#cf-ok', m).onclick = async () => { try { await onOk(); closeModal(); } catch (e) { toast(e.message, 'err'); } };
}
function every(ms, fn) { App.timers.push(setInterval(fn, ms)); }
function tabs(el, list, active, onChange) {
  el.innerHTML = list.map(([k, l]) => `<button data-k="${k}" class="${k === active ? 'active' : ''}">${esc(l)}</button>`).join('');
  $$('button', el).forEach((b) => b.onclick = () => { $$('button', el).forEach((x) => x.classList.toggle('active', x === b)); onChange(b.dataset.k); });
}
function periodPicker(el, onChange, initial = 'today') {
  const opts = [['today', 'Bu gün'], ['yesterday', 'Dünən'], ['7', '7 gün'], ['30', '30 gün'], ['month', 'Bu ay']];
  el.innerHTML = `<div class="row">${opts.map(([k, l]) => `<button class="btn sm ${k === initial ? 'primary' : ''}" data-p="${k}">${l}</button>`).join('')}
    <input type="date" class="pf" style="width:auto"> <input type="date" class="pt" style="width:auto"></div>`;
  const calc = (k) => k === 'today' ? [today(), today()] : k === 'yesterday' ? [daysAgo(1), daysAgo(1)] : k === 'month' ? [today().slice(0, 8) + '01', today()] : [daysAgo(Number(k) - 1), today()];
  const set = (a, b) => { $('.pf', el).value = a; $('.pt', el).value = b; onChange(a, b); };
  $$('[data-p]', el).forEach((b) => b.onclick = () => { $$('[data-p]', el).forEach((x) => x.classList.toggle('primary', x === b)); set(...calc(b.dataset.p)); });
  const manual = () => { $$('[data-p]', el).forEach((x) => x.classList.remove('primary')); onChange($('.pf', el).value, $('.pt', el).value || $('.pf', el).value); };
  $('.pf', el).onchange = manual; $('.pt', el).onchange = manual;
  set(...calc(initial));
}

/* ---------- Qrafiklər (tək seriya, hover tooltip) ---------- */
function barChart(el, data, { height = 200, fmt = money, labelEvery = 1, highlightLast = false } = {}) {
  if (!data.length) { el.innerHTML = '<div class="empty">Məlumat yoxdur</div>'; return; }
  const W = Math.max(320, el.clientWidth || 600), H = height, padL = 52, padB = 24, padT = 8;
  const max = Math.max(...data.map((d) => d.value), 1);
  const nice = (() => { const p = 10 ** Math.floor(Math.log10(max)); const n = Math.ceil(max / p); return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; })();
  const bw = (W - padL) / data.length, gap = Math.min(6, bw * 0.25);
  const y = (v) => padT + (H - padT - padB) * (1 - v / nice);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * nice);
  const short = (v) => v >= 1000 ? `${num(v / 1000, 1)}k` : num(v, 0);
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img"><g class="grid">${ticks.map((t) => `<line x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/>`).join('')}</g>
    <g class="axis">${ticks.map((t) => `<text x="${padL - 8}" y="${y(t) + 4}" text-anchor="end">${short(t)}</text>`).join('')}</g>`;
  data.forEach((d, i) => {
    const x = padL + i * bw + gap / 2, w = Math.max(1, bw - gap), top = y(d.value), h = Math.max(0, H - padB - top);
    const r = Math.min(4, w / 2, h);
    const path = h > 0 ? `M${x},${H - padB} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${H - padB} Z` : '';
    svg += `<g class="b" data-i="${i}"><rect class="hit" x="${padL + i * bw}" y="${padT}" width="${bw}" height="${H - padT - padB}"/><path class="bar ${highlightLast && i < data.length - 1 ? 'dim' : ''}" d="${path}"/></g>`;
    if (i % labelEvery === 0) svg += `<g class="axis"><text x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${esc(d.label)}</text></g>`;
  });
  svg += '</svg>';
  el.classList.add('chart');
  el.innerHTML = svg + '<div class="tip"></div>';
  const tip = $('.tip', el);
  $$('g.b', el).forEach((g) => {
    g.addEventListener('mouseenter', () => {
      const d = data[g.dataset.i]; const rect = el.getBoundingClientRect(); const bar = $('.hit', g).getBoundingClientRect();
      tip.innerHTML = `<b>${esc(d.title || d.label)}</b><br>${fmt(d.value)}${d.extra ? `<br>${esc(d.extra)}` : ''}`;
      tip.style.left = `${bar.left - rect.left + bar.width / 2}px`; tip.style.top = `${y(d.value) * (rect.width / W)}px`; tip.style.display = 'block';
    });
    g.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
  });
}
function hbars(rows, fmt = money) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return rows.map((r) => `<div class="hbar" title="${esc(r.label)}: ${esc(fmt(r.value))}"><div class="nowrap" style="overflow:hidden;text-overflow:ellipsis">${esc(r.label)}</div><div class="track"><div class="fill" style="width:${(r.value / max) * 100}%"></div></div><div class="num small">${fmt(r.value)}</div></div>`).join('') || '<div class="empty">Məlumat yoxdur</div>';
}
const statCard = (label, value, sub = '', cls = '') => `<div class="card stat"><div class="label">${esc(label)}</div><div class="value ${cls}">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
const sevPill = (s) => `<span class="pill ${s === 'high' ? 'bad' : s === 'medium' ? 'warn' : 'info'}">${s === 'high' ? 'Yüksək risk' : s === 'medium' ? 'Orta risk' : 'Aşağı'}</span>`;

/* ---------- Səhifələr ---------- */
const PAGES = [];
const page = (id, title, roles, render, badge) => PAGES.push({ id, title, roles, render, badge });

/* ===== Rəhbər paneli ===== */
page('dashboard', 'Rəhbər paneli', ['owner', 'manager', 'accountant'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>Rəhbər paneli</h1><div id="pp"></div></div>
    <div class="grid g6" id="kpi"></div>
    <div class="grid g3 mt"><div class="card" style="grid-column:span 2"><div class="spread"><h2>Gündəlik satış (30 gün)</h2><span class="muted small">Son sütun: bu gün</span></div><div id="ch-days"></div></div>
      <div class="card"><h2>Canlı vəziyyət</h2><div id="live"></div></div></div>
    <div class="grid g3 mt"><div class="card"><h2>Saatlara görə satış</h2><div id="ch-hours"></div></div>
      <div class="card"><h2>Top məhsullar</h2><div id="top"></div></div>
      <div class="card"><div class="spread"><h2>Risk radarı (30 gün)</h2><a href="#ai">Hamısı</a></div><div id="radar"></div></div></div>
    <div class="grid g3 mt"><div class="card" style="grid-column:span 2"><h2>Ofisiantlar</h2><div class="table-wrap" id="staff"></div></div>
      <div class="card"><h2>Son hadisələr</h2><div class="feed" id="feed"></div></div></div>`;
  let range = [today(), today()];
  const load = async () => {
    const d = await GET(`/dashboard?from=${range[0]}&to=${range[1]}`);
    const s = d.summary, l = d.live;
    $('#kpi').innerHTML = [
      statCard('Satış', money(s.revenue), `${s.orders} çek | ${s.guests} qonaq`),
      statCard('Orta çek', money(s.avg_check), `Nağd ${money(s.cash)}`),
      statCard('Xərclər', money(s.expenses), `Maya dəyəri ${num(s.food_cost_pct, 1)}%`),
      statCard('Nəticə', money(s.profit), 'satış - xərc', s.profit >= 0 ? 'good' : 'bad'),
      statCard('Endirim / ləğv', money(s.discounts + s.void_amount), `${s.voids} ləğv edilmiş məhsul`, s.void_amount > 0 ? 'warn' : ''),
      statCard('Açıq masalar', `${l.open_orders}/${l.tables_total}`, `${l.guests_now} qonaq | ${money(l.open_amount)}`),
    ].join('');
    barChart($('#ch-days'), d.series.map((x) => ({ label: x.d.slice(8), title: x.d, value: x.revenue, extra: `${x.orders} çek` })), { labelEvery: 3, highlightLast: true });
    const hours = Array.from({ length: 13 }, (_, i) => i + 11).map((h) => { const r = d.hourly.find((x) => x.h === h); return { label: String(h), title: `${h}:00 - ${h + 1}:00`, value: r ? r.revenue : 0, extra: `${r ? r.orders : 0} çek` }; });
    barChart($('#ch-hours'), hours, { height: 180 });
    $('#top').innerHTML = hbars(d.top.map((t) => ({ label: `${t.name} (${t.qty})`, value: t.amount })));
    $('#live').innerHTML = `
      <div class="spread"><span>Kassa</span><b>${l.cash ? `açıq — ${money(l.cash.expected)}` : '<span class="bad">bağlı</span>'}</b></div>
      <div class="spread mt"><span>Növbədə işçi</span><b>${l.staff_on.length}</b></div>
      <div class="small muted">${l.staff_on.map((x) => esc(x.name.split(' ')[0])).join(', ') || '—'}</div>
      <div class="spread mt"><span>Mətbəxdə gecikən</span><b class="${l.kitchen_late ? 'bad' : ''}">${l.kitchen_late}</b></div>
      <div class="spread mt"><span>Gözləyən təsdiq</span><b class="${l.pending_approvals ? 'warn' : ''}">${l.pending_approvals ? `<a href="#approvals">${l.pending_approvals}</a>` : 0}</b></div>
      <div class="spread mt"><span>Anbar xəbərdarlığı</span><b class="${l.low_stock.length ? 'warn' : ''}">${l.low_stock.length}</b></div>
      <div class="small muted">${l.low_stock.slice(0, 5).map((x) => `${esc(x.name)}: ${num(x.stock)} ${esc(x.unit)}`).join(' | ')}</div>`;
    $('#radar').innerHTML = d.radar.length ? d.radar.map((f) => `<div class="finding ${f.severity}"><div class="spread"><b>${esc(f.category)}</b>${sevPill(f.severity)}</div><div class="small">${esc(f.text)}</div></div>`).join('') : '<div class="empty">Şübhəli hal yoxdur</div>';
    $('#staff').innerHTML = `<table><tr><th>Ad</th><th class="num">Satış</th><th class="num">Çek</th><th class="num">Orta çek</th><th class="num">Ləğv</th><th class="num">Endirim</th><th class="num">Reytinq</th></tr>
      ${d.staff.map((x) => `<tr><td>${esc(x.name)}</td><td class="num">${money(x.revenue)}</td><td class="num">${x.orders}</td><td class="num">${money(x.avg_check)}</td><td class="num ${x.voids > 3 ? 'bad' : ''}">${x.voids} (${money(x.void_amount)})</td><td class="num">${x.discounts} (${money(x.discount_amount)})</td><td class="num">${x.rating ? num(x.rating, 1) + '/5' : '—'}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Bu dövrdə satış yoxdur</td></tr>'}</table>`;
    $('#feed').innerHTML = d.events.map((e) => `<div class="ev ${e.level}"><div class="t">${esc(e.created_at.slice(5, 16))}</div>${esc(e.text)}</div>`).join('') || '<div class="empty">Hadisə yoxdur</div>';
  };
  periodPicker($('#pp'), (a, b) => { range = [a, b]; load().catch((e) => toast(e.message, 'err')); });
  every(20000, () => load().catch(() => {}));
});

/* ===== Zal və sifarişlər ===== */
page('floor', 'Zal və sifarişlər', ['owner', 'manager', 'cashier', 'waiter'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>Zal</h1><div class="row"><span class="pill">Boş</span><span class="pill info">Məşğul</span><span class="pill good">Yemək hazırdır</span><span class="pill warn">2 saatdan çox</span></div></div><div id="qr-reqs"></div><div id="zones"></div>`;
  const load = async () => {
    const rows = await GET('/tables/status');
    if (App.boot.qr_ordering) drawQrRequests($('#qr-reqs'), load).catch(() => {});
    const zones = [...new Set(rows.map((r) => r.zone))];
    $('#zones').innerHTML = zones.map((z) => `<div class="zone-title">${esc(z)}</div><div class="tables">${rows.filter((r) => r.zone === z).map((t) => {
      const busy = !!t.order_id, mins = busy ? minsSince(t.opened_at) : 0;
      const cls = !busy ? '' : t.ready_count ? 'busy ready' : mins > 120 ? 'busy long' : 'busy';
      const mine = App.user.role !== 'waiter' || !busy || t.waiter_id === App.user.id;
      return `<div class="tbl ${cls}" data-t="${t.id}" data-o="${t.order_id || ''}" style="${mine ? '' : 'opacity:.55'}"><div class="spread"><span class="n">${esc(t.name)}</span><span class="small muted">${t.seats} yer</span></div>
        ${busy ? `<div class="meta"><b>${money(t.subtotal)}</b><br>${esc((t.waiter_name || '').split(' ')[0])} · ${t.guests} qonaq · ${mins} dəq${t.ready_count ? `<br><b class="good">${t.ready_count} hazırdır</b>` : ''}</div>` : '<div class="meta">Boş</div>'}</div>`;
    }).join('')}</div>`).join('');
    $$('.tbl').forEach((el) => el.onclick = () => {
      if (el.dataset.o) location.hash = `order/${el.dataset.o}`;
      else prompt2(`Masa açılır`, [{ name: 'guests', label: 'Qonaq sayı', type: 'number', value: 2, required: true }], async (f) => {
        const o = await POST('/orders', { table_id: Number(el.dataset.t), guests: Number(f.guests) });
        location.hash = `order/${o.id}`;
      }, 'Masanı aç');
    });
  };
  await load();
  every(8000, () => load().catch(() => {}));
});

const ITEM_ST = { new: ['Yeni', ''], sent: ['Mətbəxdə', 'info'], cooking: ['Hazırlanır', 'warn'], ready: ['Hazırdır', 'good'], served: ['Verilib', ''], void: ['Ləğv', 'bad'] };
async function renderOrder(main, orderId) {
  let order = await GET(`/orders/${orderId}`);
  if (order.status !== 'open') { location.hash = 'floor'; return toast('Bu hesab artıq bağlanıb'); }
  const posCats = () => App.boot.categories.filter((c) => App.boot.menu.some((m) => m.category_id === c.id));
  let cat = posCats()[0]?.id;
  const canPay = ['owner', 'manager', 'cashier'].includes(App.user.role);
  main.innerHTML = `<div class="topbar"><div class="row"><a href="#floor" class="btn sm">← Zal</a><h1 id="o-title"></h1></div><div class="row no-print">
      <button class="btn sm" id="b-move">Masanı köçür</button><button class="btn sm" id="b-guests">Qonaq sayı</button><button class="btn sm" id="b-print">Çek çap et</button><button class="btn sm danger" id="b-void">Hesabı ləğv et</button></div></div>
    <div class="order-layout"><div class="card"><input id="m-search" placeholder="Menyuda axtar..." class="mb"><div class="cat-bar" id="cats"></div><div class="menu-grid" id="mitems"></div></div>
      <div class="card"><h2>Sifariş</h2><div id="oitems"></div><div id="upsell"></div><div class="totals mt" id="totals"></div>
        <div class="grid g2 mt"><button class="btn lg primary" id="b-send">Hazırlanmağa göndər</button><button class="btn lg" id="b-disc">Endirim</button></div>
        ${canPay ? '<button class="btn lg success block mt" id="b-pay">Ödəniş qəbul et</button>' : '<p class="small muted mt">Ödənişi kassir qəbul edir.</p>'}</div></div>`;
  const drawMenu = () => {
    const s = $('#m-search').value.trim().toLowerCase();
    $('#cats').innerHTML = posCats().map((c) => `<button class="btn sm ${c.id === cat && !s ? 'active' : ''}" data-c="${c.id}">${esc(c.name)}</button>`).join('');
    $$('#cats button').forEach((b) => b.onclick = () => { cat = Number(b.dataset.c); $('#m-search').value = ''; drawMenu(); });
    const items = App.boot.menu.filter((m) => s ? m.name.toLowerCase().includes(s) : m.category_id === cat);
    $('#mitems').innerHTML = items.map((m) => `<button class="menu-item" data-m="${m.id}"><span>${esc(m.name)}</span><span class="p">${m.promo_price != null ? `<s class="muted small">${money(m.price)}</s> ${money(m.promo_price)}` : money(m.price)}</span></button>`).join('') || `<div class="empty">${App.boot.menu.length ? 'Tapılmadı' : 'Menyu boşdur. Menyu bölməsindən məhsul və qiymət əlavə edin.'}</div>`;
    $$('#mitems .menu-item').forEach((b) => b.onclick = async () => { order = await run(() => POST(`/orders/${orderId}/items`, { menu_item_id: Number(b.dataset.m), qty: 1 })); draw(); });
  };
  const draw = () => {
    $('#o-title').textContent = `Masa ${order.table_name} · #${order.id}`;
    $('#oitems').innerHTML = order.items.map((it) => {
      let [stl, stc] = ITEM_ST[it.status] || [it.status, ''];
      if (it.status === 'sent') stl = { bar: 'Barda', dessert: 'Desertdə' }[it.station] || stl;
      return `<div class="oi ${it.status === 'void' ? 'void' : ''}"><div class="nm">${esc(it.name)}${it.source === 'qr' ? '<span class="tag-src qr">QR</span>' : it.source === 'upsell' ? '<span class="tag-src upsell">tövsiyə</span>' : ''}${it.promo_id && it.base_price > it.price ? `<span class="tag-src promo">-${Math.round((1 - it.price / it.base_price) * 100)}%</span>` : ''}<small class="muted">${money(it.price)} ${it.note ? '· ' + esc(it.note) : ''} ${it.status === 'void' && it.void_reason ? '· ' + esc(it.void_reason) : ''}</small></div>
        ${it.status === 'new' ? `<div class="qty"><button class="btn sm" data-q="${it.id}" data-v="${it.qty - 1}">−</button><b>${num(it.qty)}</b><button class="btn sm" data-q="${it.id}" data-v="${it.qty + 1}">+</button></div>` : `<b>x${num(it.qty)}</b>`}
        <span class="pill ${stc}">${stl}</span>
        ${it.status === 'ready' ? `<button class="btn sm" data-served="${it.id}">Verildi</button>` : ''}
        ${it.status !== 'void' && it.status !== 'new' ? `<button class="btn sm danger" data-void="${it.id}" title="Ləğv et">✕</button>` : ''}</div>`;
    }).join('') || '<div class="empty">Menyudan məhsul seçin</div>';
    $('#totals').innerHTML = `<div><span>Ara cəm</span><span>${money(order.subtotal)}</span></div>
      ${order.discount_pct ? `<div class="warn"><span>Endirim ${num(order.discount_pct)}%</span><span>−${money(order.discount_amount)}</span></div>` : ''}
      ${order.service_amount ? `<div><span>Xidmət haqqı</span><span>${money(order.service_amount)}</span></div>` : ''}
      <div class="grand"><span>Cəmi</span><span>${money(order.total)}</span></div><div class="small muted"><span>${esc(order.waiter_name)} · ${order.guests} qonaq · açılıb ${hm(order.opened_at)}</span></div>`;
    $$('[data-q]').forEach((b) => b.onclick = async () => { order = await run(() => api('PATCH', `/items/${b.dataset.q}`, { qty: Number(b.dataset.v) })); draw(); });
    $$('[data-served]').forEach((b) => b.onclick = async () => { await run(() => POST(`/kitchen/${b.dataset.served}`, { status: 'served' })); order = await GET(`/orders/${orderId}`); draw(); });
    $$('[data-void]').forEach((b) => b.onclick = () => prompt2('Məhsulun ləğvi', [{ name: 'reason', label: 'Səbəb (məcburi)', required: true, placeholder: 'məs. müştəri imtina etdi' }], async (f) => {
      const photo = await snapVoidPhoto();
      const r = await run(() => POST(`/items/${b.dataset.void}/void`, { reason: f.reason, photo }));
      if (!r.pending) order = r; draw();
    }, 'Ləğv et'));
    $('#b-send').disabled = !order.items.some((i) => i.status === 'new');
    drawUpsell($('#upsell'), order, async (id) => { order = await run(() => POST(`/orders/${orderId}/items`, { menu_item_id: id, qty: 1, source: 'upsell' }), 'Əlavə edildi'); draw(); });
  };
  $('#m-search').oninput = drawMenu;
  $('#b-send').onclick = async () => { order = await run(() => POST(`/orders/${orderId}/send`), 'Göndərildi (mətbəx / bar)'); draw(); };
  $('#b-disc').onclick = () => prompt2('Endirim', [{ name: 'pct', label: `Endirim faizi (%${App.boot.discount_approval_pct}-dən çox olarsa rəhbər təsdiqləyir)`, type: 'number', value: order.discount_pct || 10, required: true }], async (f) => {
    const r = await run(() => POST(`/orders/${orderId}/discount`, { pct: Number(f.pct) }));
    if (!r.pending) { order = r; draw(); }
  });
  $('#b-void').onclick = () => prompt2('Bütün hesabın ləğvi', [{ name: 'reason', label: 'Səbəb (məcburi)', required: true }], async (f) => {
    const photo = await snapVoidPhoto();
    const r = await run(() => POST(`/orders/${orderId}/void`, { reason: f.reason, photo }));
    if (!r.pending) location.hash = 'floor';
  }, 'Ləğv et');
  $('#b-guests').onclick = () => prompt2('Qonaq sayı', [{ name: 'g', label: 'Say', type: 'number', value: order.guests }], async (f) => { order = await POST(`/orders/${orderId}/guests`, { guests: Number(f.g) }); draw(); });
  $('#b-move').onclick = async () => {
    const st = await GET('/tables/status');
    prompt2('Masanı köçür', [{ name: 't', label: 'Yeni masa', type: 'select', options: st.filter((t) => !t.order_id).map((t) => ({ value: t.id, label: `${t.name} (${t.zone})` })) }], async (f) => { order = await POST(`/orders/${orderId}/move`, { table_id: Number(f.t) }); draw(); toast('Köçürüldü', 'ok'); });
  };
  $('#b-print').onclick = () => printReceipt(order);
  if (canPay) $('#b-pay').onclick = () => payModal(order);
  drawMenu(); draw();
  every(10000, async () => { try { const o = await GET(`/orders/${orderId}`); if (o.status !== 'open') { location.hash = 'floor'; return; } order = o; draw(); } catch {} });
}
function payModal(order) {
  const m = modal(`<h2>Ödəniş · Masa ${esc(order.table_name)}</h2>
    <div class="totals"><div class="grand"><span>Ödəniləcək</span><span id="pm-total">${money(order.total)}</span></div></div>
    <div class="row mt"><button class="btn sm" id="pm-eq">Bərabər böl</button><button class="btn sm" id="pm-split">Məhsullara görə ayrıca ödə</button><span class="small" id="pm-eq-out"></span></div>
    <label class="f mt"><span>Ödəniş üsulu</span><div class="grid g3" id="pm-m"><button class="btn lg primary" data-m="cash">Nağd</button><button class="btn lg" data-m="card">Kart</button><button class="btn lg" data-m="mixed">Qarışıq</button></div></label>
    <label class="f"><span>Müştərinin telefonu (bonus kartı, istəyə görə)</span><input id="pm-phone" placeholder="+99450..." inputmode="tel"></label>
    <div id="pm-cust" class="small muted"></div>
    <label class="f" id="pm-cash-wrap"><span>Müştəri verdi (qalığı hesablamaq üçün)</span><input id="pm-given" type="number" step="0.01"><div class="small" id="pm-change"></div></label>
    <label class="row"><input type="checkbox" id="pm-print" style="width:auto"> Çek çap et</label>
    <div class="modal-foot"><button class="btn" data-close>Bağla</button><button class="btn success lg" id="pm-ok">Ödənişi təsdiqlə</button></div>`);
  let method = 'cash', useBonus = false;
  $('#pm-eq', m).onclick = () => prompt2('Bərabər bölmək', [{ name: 'n', label: 'Neçə nəfərə', type: 'number', value: Math.max(2, order.guests || 2), required: true }], async (f) => {
    payModal(order); const n = Math.max(1, Math.floor(Number(f.n)));
    $('#pm-eq-out').innerHTML = `${n} nəfər: hərəsi <b>${money(Math.ceil(order.total / n * 100) / 100)}</b>`;
  }, 'Hesabla');
  $('#pm-split', m).onclick = () => splitPayModal(order);
  $$('#pm-m button', m).forEach((b) => b.onclick = () => { method = b.dataset.m; $$('#pm-m button', m).forEach((x) => x.classList.toggle('primary', x === b)); $('#pm-cash-wrap', m).style.display = method === 'cash' ? '' : 'none'; });
  $('#pm-given', m).oninput = (e) => { const ch = Number(e.target.value) - order.total; $('#pm-change', m).innerHTML = e.target.value ? `Qalıq: <b>${money(ch)}</b>` : ''; };
  let t;
  $('#pm-phone', m).oninput = (e) => { clearTimeout(t); t = setTimeout(async () => {
    const c = e.target.value.length >= 9 ? await GET(`/customers/find?phone=${encodeURIComponent(e.target.value)}`) : null;
    $('#pm-cust', m).innerHTML = c ? `${esc(c.name)} · ${c.visits} ziyarət · bonus: <b>${money(c.bonus)}</b> ${c.bonus > 0 ? '<label class="row" style="margin-top:6px"><input type="checkbox" id="pm-bonus" style="width:auto"> Bonusdan istifadə et</label>' : ''}` : e.target.value ? 'Yeni müştəri kimi qeydə alınacaq' : '';
    const cb = $('#pm-bonus', m); if (cb) cb.onchange = () => { useBonus = cb.checked; };
  }, 300); };
  $('#pm-ok', m).onclick = async () => {
    const r = await run(() => POST(`/orders/${order.id}/pay`, { method, customer_phone: $('#pm-phone', m).value, use_bonus: useBonus }), 'Hesab bağlandı');
    closeModal(); if ($('#pm-print', m)?.checked) printReceipt(r); location.hash = 'floor';
  };
}
function printReceipt(o) {
  const w = window.open('', '_blank', 'width=380,height=640');
  if (!w) return toast('Brauzer pop-up pəncərəni bloklayıb', 'err');
  const items = o.items.filter((i) => i.status !== 'void');
  w.document.write(`<html><head><title>Çek #${o.id}</title><style>body{font:13px monospace;width:280px;margin:10px auto;color:#000}h3{text-align:center;margin:4px}td{padding:2px 0}.r{text-align:right}hr{border:none;border-top:1px dashed #000}</style></head><body>
    <h3>${esc(App.boot.restaurant)}</h3><div style="text-align:center">Masa ${esc(o.table_name)} · #${o.id}<br>${new Date().toLocaleString('az-AZ')}<br>Ofisiant: ${esc(o.waiter_name)}</div><hr>
    <table width="100%">${items.map((i) => `<tr><td>${esc(i.name)} x${i.qty}</td><td class="r">${(i.price * i.qty).toFixed(2)}</td></tr>`).join('')}</table><hr>
    <table width="100%"><tr><td>Ara cəm</td><td class="r">${o.subtotal.toFixed(2)}</td></tr>${o.discount_amount ? `<tr><td>Endirim ${o.discount_pct}%</td><td class="r">-${o.discount_amount.toFixed(2)}</td></tr>` : ''}${o.service_amount ? `<tr><td>Xidmət</td><td class="r">${o.service_amount.toFixed(2)}</td></tr>` : ''}${o.bonus_used ? `<tr><td>Bonus</td><td class="r">-${o.bonus_used.toFixed(2)}</td></tr>` : ''}
    <tr><td><b>CƏMİ</b></td><td class="r"><b>${o.total.toFixed(2)} ${esc(cur())}</b></td></tr></table><hr>
    <div style="text-align:center">Bu, fiskal çek deyil.<br>Təşəkkür edirik!<div style="margin-top:8px;font-size:11px">RestoPult · restoran idarəetmə sistemi</div></div><script>window.print()<\/script></body></html>`);
  w.document.close();
}

/* ===== Mətbəx ekranı ===== */
const STATION_NAME = { kitchen: 'Mətbəx', bar: 'Bar', dessert: 'Desert' };
page('kitchen', 'Mətbəx / Bar ekranı', ['owner', 'manager', 'chef', 'waiter', 'cashier'], async (main) => {
  let station = localStorage.rpStation || '';
  main.innerHTML = `<div class="topbar"><h1>Mətbəx / Bar ekranı</h1><div class="row"><div class="tabs" id="st" style="margin:0;border:none"></div><label class="row small"><input type="checkbox" id="snd" style="width:auto" checked> Səs</label></div></div><div class="kds" id="kds"></div>`;
  let known = new Set(), first = true;
  const beep = () => { if (!$('#snd')?.checked) return; try { const c = new AudioContext(); const o = c.createOscillator(); o.frequency.value = 880; o.connect(c.destination); o.start(); setTimeout(() => { o.stop(); c.close(); }, 250); } catch {} };
  const load = async () => {
    const items = await GET(`/kitchen${station ? `?station=${station}` : ''}`);
    const fresh = items.filter((i) => !known.has(i.id)); if (!first && fresh.length) beep(); first = false;
    known = new Set(items.map((i) => i.id));
    const byOrder = {};
    for (const i of items) (byOrder[i.order_id] ||= { table: i.table_name, waiter: i.waiter_name, sent: i.sent_at, items: [] }).items.push(i);
    const delay = 20;
    $('#kds').innerHTML = Object.entries(byOrder).map(([oid, o]) => {
      const mins = minsSince(o.sent);
      return `<div class="ticket ${mins >= delay && o.items.some((i) => i.status !== 'ready') ? 'late' : ''}"><div class="hd"><span>Masa ${esc(o.table)} · #${oid}</span><span>${mins} dəq</span></div>
        ${o.items.map((i) => `<div class="it ${i.status === 'ready' ? 'ready' : ''}"><div><b>${num(i.qty)} x ${esc(i.name)}</b>${i.note ? `<div class="small warn">${esc(i.note)}</div>` : ''}<div class="small muted">${esc((i.waiter_name || '').split(' ')[0])} · ${STATION_NAME[i.station] || 'Mətbəx'}</div></div>
          ${i.status === 'sent' ? `<button class="btn sm" data-s="cooking" data-i="${i.id}">Başla</button>` : i.status === 'cooking' ? `<button class="btn sm primary" data-s="ready" data-i="${i.id}">Hazırdır</button>` : `<button class="btn sm" data-s="served" data-i="${i.id}">Verildi</button>`}</div>`).join('')}</div>`;
    }).join('') || '<div class="empty card">Hazırda sifariş yoxdur</div>';
    $$('#kds [data-s]').forEach((b) => b.onclick = async () => { await run(() => POST(`/kitchen/${b.dataset.i}`, { status: b.dataset.s })); load(); });
  };
  tabs($('#st'), [['', 'Hamısı'], ['kitchen', 'Mətbəx'], ['bar', 'Bar'], ['dessert', 'Desert']], station, (k) => { station = k; localStorage.rpStation = k; load(); });
  await load();
  every(5000, () => load().catch(() => {}));
});

/* ===== Kassa ===== */
page('cash', 'Kassa', ['owner', 'manager', 'cashier', 'accountant'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>Kassa</h1></div><div class="grid g2"><div class="card" id="cur"></div><div class="card"><h2>Bugünkü bağlanmış hesablar</h2><div class="table-wrap feed" id="orders"></div></div></div>
    <div class="card mt"><h2>Kassa növbələrinin tarixçəsi</h2><div class="table-wrap" id="hist"></div></div>`;
  const canAct = App.user.role !== 'accountant';
  const load = async () => {
    const [c, orders] = await Promise.all([GET('/cash'), GET(`/orders?from=${today()}`)]);
    const s = c.current;
    $('#cur').innerHTML = s ? `<div class="spread"><h2>Kassa açıqdır</h2><span class="pill good">${hm(s.opened_at)} · ${esc(s.opened_name)}</span></div>
      <div class="totals"><div><span>Açılış qalığı</span><span>${money(s.opening_cash)}</span></div><div><span>Nağd satış</span><span>${money(s.cash_sales)}</span></div><div><span>Kart satış</span><span>${money(s.card_sales)}</span></div><div><span>Kassadan xərc</span><span>−${money(s.cash_expenses)}</span></div><div class="grand"><span>Kassada olmalıdır</span><span>${money(s.expected)}</span></div></div>
      ${canAct ? '<div class="grid g2 mt"><button class="btn lg" id="b-exp">Kassadan xərc</button><button class="btn lg primary" id="b-close">Kassanı bağla</button></div>' : ''}`
      : `<h2>Kassa bağlıdır</h2><p class="muted">Ödəniş qəbul etmək üçün növbəni açın.</p>${canAct ? '<button class="btn lg primary" id="b-open">Kassanı aç</button>' : ''}`;
    $('#orders').innerHTML = `<table><tr><th>Saat</th><th>Masa</th><th>Ofisiant</th><th>Üsul</th><th class="num">Məbləğ</th></tr>${orders.map((o) => `<tr><td>${hm(o.closed_at)}</td><td>${esc(o.table_name)}</td><td>${esc((o.waiter_name || '').split(' ')[0])}</td><td>${o.status === 'void' ? '<span class="pill bad">Ləğv</span>' : o.payment_method === 'cash' ? 'Nağd' : o.payment_method === 'card' ? 'Kart' : 'Qarışıq'}</td><td class="num">${money(o.total)}${o.discount_pct ? ` <span class="pill warn">-${o.discount_pct}%</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Yoxdur</td></tr>'}</table>`;
    $('#hist').innerHTML = `<table><tr><th>Açılış</th><th>Bağlanış</th><th>Kassir</th><th class="num">Gözlənilən</th><th class="num">Sayılan</th><th class="num">Fərq</th></tr>${c.history.map((h) => `<tr><td>${esc(h.opened_at.slice(0, 16))}</td><td>${esc(h.closed_at.slice(0, 16))}</td><td>${esc(h.closed_name)}</td><td class="num">${money(h.expected_cash)}</td><td class="num">${money(h.counted_cash)}</td><td class="num ${h.difference < 0 ? 'bad' : h.difference > 0 ? 'warn' : 'good'}">${h.difference > 0 ? '+' : ''}${money(h.difference)}</td></tr>`).join('')}</table>`;
    $('#b-open') && ($('#b-open').onclick = () => prompt2('Kassanı aç', [{ name: 'o', label: 'Kassadakı açılış məbləği', type: 'number', step: '0.01', value: 100, required: true }], async (f) => { await POST('/cash/open', { opening: Number(f.o) }); toast('Kassa açıldı', 'ok'); load(); }));
    $('#b-close') && ($('#b-close').onclick = () => prompt2('Kassanı bağla', [{ name: 'c', label: 'Kassada faktiki sayılan nağd pul', type: 'number', step: '0.01', required: true }], async (f) => {
      const r = await POST('/cash/close', { counted: Number(f.c) }); toast(`Kassa bağlandı. Fərq: ${money(r.difference)}`, r.difference < 0 ? 'err' : 'ok'); load();
    }, 'Bağla'));
    $('#b-exp') && ($('#b-exp').onclick = () => expenseModal(load, 'cash'));
  };
  await load();
});
const EXP_CATS = ['Ərzaq alışı', 'Təsərrüfat', 'Nəqliyyat', 'Kommunal', 'İcarə', 'Maaş', 'Reklam', 'Təmir', 'Vergi', 'İnternet/Telefon', 'Digər'];
function expenseModal(onDone, paidFrom = 'cash') {
  prompt2('Xərc əlavə et', [
    { name: 'category', label: 'Kateqoriya', type: 'select', options: EXP_CATS.map((c) => ({ value: c, label: c })) },
    { name: 'amount', label: 'Məbləğ', type: 'number', step: '0.01', required: true },
    { name: 'note', label: 'Qeyd' },
    { name: 'paid_from', label: 'Haradan ödənilib', type: 'select', value: paidFrom, options: [{ value: 'cash', label: 'Kassadan (nağd)' }, { value: 'bank', label: 'Bank / kart' }] },
  ], async (f) => { await POST('/expenses', { ...f, amount: Number(f.amount) }); toast('Xərc yazıldı', 'ok'); onDone && onDone(); });
}

/* ===== Təsdiqlər ===== */
page('approvals', 'Təsdiqlər', ['owner', 'manager'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>Təsdiqlər</h1><span class="muted small">Bu sorğular eyni anda Telegram-a da göndərilir</span></div><div id="list"></div>`;
  const load = async () => {
    const rows = await GET('/approvals');
    const st = { pending: ['Gözləyir', 'warn'], approved: ['Təsdiqləndi', 'good'], rejected: ['Rədd edildi', 'bad'], failed: ['Xəta', 'bad'] };
    $('#list').innerHTML = rows.map((a) => `<div class="card mb"><div class="spread"><b>#${a.id} · ${esc(a.requested_name)} · ${esc(a.created_at.slice(5, 16))}</b><span class="pill ${st[a.status][1]}">${st[a.status][0]}</span></div>
      <div class="mt" style="white-space:pre-line">${a.summary.replace(/<(?!\/?b>)[^>]+>/g, '')}</div>
      ${a.status === 'pending' ? `<div class="row mt"><button class="btn success" data-a="${a.id}" data-v="1">Təsdiq et</button><button class="btn danger" data-a="${a.id}" data-v="0">Rədd et</button></div>` : `<div class="small muted mt">${esc(a.decided_by || '')} · ${esc((a.decided_at || '').slice(5, 16))}</div>`}</div>`).join('') || '<div class="empty card">Təsdiq sorğusu yoxdur</div>';
    $$('[data-a]').forEach((b) => b.onclick = async () => { await run(() => POST(`/approvals/${b.dataset.a}`, { approve: b.dataset.v === '1' }), 'Qərar qeydə alındı'); load(); refreshBadges(); });
  };
  await load();
  every(8000, () => load().catch(() => {}));
}, 'approvals');
