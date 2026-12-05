/* RestoPult - veb panel (2-ci hissə: idarəetmə bölmələri, giriş, naviqasiya) */
'use strict';

/* ===== Anbar ===== */
page('stock', 'Anbar', ['owner', 'manager', 'storekeeper', 'chef'], async (main) => {
  const canW = ['owner', 'manager', 'storekeeper'].includes(App.user.role);
  main.innerHTML = `<div class="topbar"><h1>Anbar</h1><div class="row">${canW ? '<button class="btn" id="b-ing">+ Yeni məhsul</button><button class="btn primary" id="b-in">Mal qəbulu</button>' : ''}<button class="btn" id="b-waste">Silinmə (zay)</button></div></div>
    <div class="tabs" id="tb"></div><div id="body"></div>`;
  const T = [['stock', 'Qalıqlar'], ['count', 'İnventarizasiya'], ['purchases', 'Alışlar'], ['suppliers', 'Təchizatçılar'], ['moves', 'Hərəkətlər'], ['forecast', 'Alış siyahısı (AI proqnoz)']].filter(([k]) => canW || ['stock', 'moves', 'forecast'].includes(k));
  let ings = [];
  const loadIngs = async () => { ings = await GET('/stock'); };
  const views = {
    async stock(b) {
      await loadIngs();
      const total = ings.reduce((x, i) => x + i.value, 0);
      b.innerHTML = `<div class="card"><div class="spread mb"><b>Anbarın ümumi dəyəri: ${money(total)}</b><input id="flt" placeholder="Axtar..." style="max-width:220px"></div><div class="table-wrap"><table id="tbl"></table></div></div>`;
      const draw = () => {
        const f = $('#flt').value.toLowerCase();
        $('#tbl').innerHTML = `<tr><th>Məhsul</th><th class="num">Qalıq</th><th class="num">Minimum</th><th class="num">Maya dəyəri</th><th class="num">Dəyər</th><th>Status</th>${canW ? '<th></th>' : ''}</tr>` + ings.filter((i) => i.name.toLowerCase().includes(f)).map((i) => `<tr><td>${esc(i.name)}</td><td class="num"><b>${num(i.stock, 3)}</b> ${esc(i.unit)}</td><td class="num">${num(i.min_stock)}</td><td class="num">${money(i.cost)}/${esc(i.unit)}</td><td class="num">${money(i.value)}</td>
          <td>${i.stock <= 0 ? '<span class="pill bad">Bitib</span>' : i.stock <= i.min_stock ? '<span class="pill warn">Az qalıb</span>' : '<span class="pill good">Normal</span>'}</td>${canW ? `<td><button class="btn sm" data-e="${i.id}">Düzəlt</button></td>` : ''}</tr>`).join('');
        $$('[data-e]').forEach((x) => x.onclick = () => ingModal(ings.find((i) => i.id == x.dataset.e)));
      };
      $('#flt').oninput = draw; draw();
    },
    async count(b) {
      await loadIngs();
      b.innerHTML = `<div class="card"><p class="muted">Anbarı faktiki sayın və rəqəmləri daxil edin. Sistem gözlənilən qalıqla müqayisə edib fərqi (itkini) hesablayacaq və rəhbərə Telegram-da göndərəcək. Boş buraxılan sətirlər dəyişmir.</p>
        <div class="table-wrap"><table><tr><th>Məhsul</th><th class="num">Sistemdə</th><th>Faktiki</th><th class="num">Fərq</th></tr>${ings.map((i) => `<tr><td>${esc(i.name)}</td><td class="num">${num(i.stock, 3)} ${esc(i.unit)}</td><td style="max-width:140px"><input type="number" step="0.001" data-c="${i.id}" data-s="${i.stock}" data-cost="${i.cost}"></td><td class="num" id="d${i.id}"></td></tr>`).join('')}</table></div>
        <div class="spread mt"><b id="cnt-sum"></b><button class="btn primary lg" id="b-cnt">İnventarizasiyanı təsdiqlə</button></div></div>`;
      const upd = () => { let loss = 0; $$('[data-c]').forEach((x) => { const el = $('#d' + x.dataset.c); if (x.value === '') { el.textContent = ''; return; } const d = Number(x.value) - Number(x.dataset.s); if (d < 0) loss += -d * x.dataset.cost; el.innerHTML = `<span class="${d < 0 ? 'bad' : d > 0 ? 'warn' : 'good'}">${d > 0 ? '+' : ''}${num(d, 3)}</span>`; }); $('#cnt-sum').textContent = loss ? `Təxmini itki: ${money(loss)}` : ''; };
      $$('[data-c]').forEach((x) => x.oninput = upd);
      $('#b-cnt').onclick = async () => {
        const counts = $$('[data-c]').filter((x) => x.value !== '').map((x) => ({ ingredient_id: Number(x.dataset.c), actual: Number(x.value) }));
        if (!counts.length) return toast('Heç bir rəqəm daxil edilməyib', 'err');
        const r = await run(() => POST('/stock/count', { counts }));
        toast(`İnventarizasiya tamamlandı. İtki: ${money(r.loss_value)}`, 'ok'); views.count(b);
      };
    },
    async purchases(b) {
      const rows = await GET('/purchases');
      b.innerHTML = `<div class="card table-wrap"><table><tr><th>#</th><th>Tarix</th><th>Təchizatçı</th><th>Məhsullar</th><th class="num">Cəmi</th><th class="num">Ödənilib</th><th>Qəbul edən</th></tr>${rows.map((p) => `<tr><td>${p.id}</td><td class="nowrap">${esc(p.created_at.slice(0, 16))}</td><td>${esc(p.supplier_name || '—')}</td><td class="small">${esc(p.items || '')}</td><td class="num">${money(p.total)}</td><td class="num ${p.paid < p.total ? 'warn' : ''}">${money(p.paid)}</td><td>${esc(p.user_name || '')}</td></tr>`).join('')}</table></div>`;
    },
    async suppliers(b) {
      const rows = await GET('/suppliers');
      b.innerHTML = `<div class="card"><div class="spread mb"><b>Ümumi borc: ${money(rows.reduce((x, s) => x + s.debt, 0))}</b><button class="btn" id="b-sup">+ Təchizatçı</button></div><div class="table-wrap"><table><tr><th>Ad</th><th>Telefon</th><th>Məhsullar</th><th class="num">Borc</th><th></th></tr>${rows.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.phone)}</td><td class="small">${esc(s.products)}</td><td class="num ${s.debt > 0 ? 'bad' : ''}">${money(s.debt)}</td><td class="nowrap"><button class="btn sm" data-ed="${s.id}">Düzəlt</button> ${s.debt > 0 && ['owner', 'manager', 'accountant'].includes(App.user.role) ? `<button class="btn sm primary" data-pay="${s.id}">Borcu ödə</button>` : ''}</td></tr>`).join('')}</table></div></div>`;
      const sm = (s = {}) => prompt2(s.id ? 'Təchizatçı' : 'Yeni təchizatçı', [{ name: 'name', label: 'Ad', value: s.name, required: true }, { name: 'phone', label: 'Telefon', value: s.phone }, { name: 'products', label: 'Məhsullar', value: s.products }], async (f) => { await POST('/suppliers', { ...f, id: s.id }); views.suppliers(b); });
      $('#b-sup').onclick = () => sm();
      $$('[data-ed]').forEach((x) => x.onclick = () => sm(rows.find((s) => s.id == x.dataset.ed)));
      $$('[data-pay]').forEach((x) => x.onclick = () => { const s = rows.find((r) => r.id == x.dataset.pay); prompt2(`Ödəniş: ${s.name}`, [{ name: 'amount', label: `Məbləğ (borc ${money(s.debt)})`, type: 'number', step: '0.01', value: s.debt, required: true }, { name: 'paid_from', label: 'Haradan', type: 'select', options: [{ value: 'bank', label: 'Bank' }, { value: 'cash', label: 'Kassa' }] }], async (f) => { await POST(`/suppliers/${s.id}/pay`, { amount: Number(f.amount), paid_from: f.paid_from }); toast('Ödəniş yazıldı', 'ok'); views.suppliers(b); }); });
    },
    async moves(b) {
      const rows = await GET('/stock/moves');
      const TY = { sale: ['Satış', ''], purchase: ['Alış', 'good'], count: ['İnventarizasiya', 'warn'], waste: ['Silinmə', 'bad'], adjust: ['Düzəliş', 'info'] };
      b.innerHTML = `<div class="card table-wrap"><table><tr><th>Tarix</th><th>Məhsul</th><th>Növ</th><th class="num">Miqdar</th><th>Qeyd</th><th>İstifadəçi</th></tr>${rows.map((m) => `<tr><td class="nowrap">${esc(m.created_at.slice(5, 16))}</td><td>${esc(m.name)}</td><td><span class="pill ${TY[m.type]?.[1] || ''}">${TY[m.type]?.[0] || m.type}</span></td><td class="num ${m.qty < 0 ? 'bad' : 'good'}">${m.qty > 0 ? '+' : ''}${num(m.qty, 3)} ${esc(m.unit)}</td><td class="small">${esc(m.ref || '')}</td><td>${esc(m.user_name || '')}</td></tr>`).join('')}</table></div>`;
    },
    async forecast(b) {
      const f = await GET('/analytics/forecast');
      b.innerHTML = `<div class="grid g2"><div class="card"><h2>Sabah: ${esc(f.weekday)} (${f.date})</h2><p>Gözlənilən satış: <b>${money(f.expected_revenue)}</b></p><p class="small muted">Proqnoz son 4 həftənin eyni günlərinin satışına əsaslanır.</p>${hbars(f.items.slice(0, 12).map((i) => ({ label: i.name, value: i.expected })), (v) => `~${v} əd.`)}</div>
        <div class="card"><h2>Alış siyahısı</h2><p class="small muted">Sabahkı ehtiyac + 15% ehtiyat + minimum qalıq − hazırkı qalıq</p><div class="table-wrap"><table><tr><th>Məhsul</th><th class="num">Qalıq</th><th class="num">Lazım</th><th class="num">Alınmalı</th><th class="num">Təxmini</th></tr>${f.shopping.map((s) => `<tr><td>${esc(s.name)}</td><td class="num">${num(s.stock)}</td><td class="num">${num(s.need)}</td><td class="num"><b>${num(s.buy, 1)} ${esc(s.unit)}</b></td><td class="num">${money(s.est_cost)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Anbar kifayətdir</td></tr>'}</table></div>
        <b class="mt" style="display:block">Cəmi: ${money(f.shopping.reduce((x, s) => x + s.est_cost, 0))}</b></div></div>`;
    },
  };
  let cur = 'stock';
  const show = (k) => { cur = k; views[k]($('#body')).catch((e) => toast(e.message, 'err')); };
  tabs($('#tb'), T, cur, show);
  const ingModal = (i = {}) => prompt2(i.id ? `Məhsul: ${i.name}` : 'Yeni anbar məhsulu', [
    { name: 'name', label: 'Ad', value: i.name, required: true },
    { name: 'unit', label: 'Vahid', type: 'select', value: i.unit || 'kq', options: ['kq', 'l', 'ədəd', 'qr', 'paket'].map((u) => ({ value: u, label: u })) },
    { name: 'cost', label: 'Vahidin maya dəyəri', type: 'number', step: '0.01', value: i.cost },
    { name: 'min_stock', label: 'Minimum qalıq (bundan aşağı düşəndə xəbərdarlıq)', type: 'number', step: '0.01', value: i.min_stock },
    ...(i.id ? [] : [{ name: 'stock', label: 'Açılış qalığı', type: 'number', step: '0.001', value: 0 }]),
  ], async (f) => { await POST('/stock/ingredients', { ...f, id: i.id }); toast('Yadda saxlanıldı', 'ok'); show(cur); });
  $('#b-ing') && ($('#b-ing').onclick = () => ingModal());
  $('#b-in') && ($('#b-in').onclick = () => purchaseModal(() => show(cur)));
  $('#b-waste').onclick = async () => { await loadIngs(); prompt2('Silinmə (xarab / zay məhsul)', [{ name: 'ingredient_id', label: 'Məhsul', type: 'select', options: ings.map((i) => ({ value: i.id, label: `${i.name} (${num(i.stock)} ${i.unit})` })) }, { name: 'qty', label: 'Miqdar', type: 'number', step: '0.001', required: true }, { name: 'reason', label: 'Səbəb', required: true, placeholder: 'məs. xarab olub' }], async (f) => { await POST('/stock/writeoff', { ...f, qty: Number(f.qty) }); toast('Silindi', 'ok'); show(cur); }); };
  show(cur);
});

async function purchaseModal(onDone) {
  const [ings, sups] = await Promise.all([GET('/stock'), GET('/suppliers')]);
  const m = modal(`<h2>Mal qəbulu</h2>
    ${App.boot.ai ? '<div class="card mb" style="background:var(--surface-2)"><b>AI ilə doldur:</b> qaimənin şəklini seçin, sistem məhsulları özü tanıyacaq.<input type="file" accept="image/*" id="pi-file" class="mt"><div id="pi-st" class="small muted"></div></div>' : '<p class="small muted">AI aktiv olsa, qaimənin şəklindən avtomatik doldurmaq mümkündür (Ayarlar → AI).</p>'}
    <div class="grid g2"><label class="f"><span>Təchizatçı</span><select id="pi-sup"><option value="">—</option>${sups.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label><label class="f"><span>Qeyd</span><input id="pi-note"></label></div>
    <div class="table-wrap"><table id="pi-lines"><tr><th>Məhsul</th><th>Miqdar</th><th>Vahid qiyməti</th><th class="num">Cəm</th><th></th></tr></table></div>
    <button class="btn sm mt" id="pi-add">+ Sətir</button>
    <div class="grid g2 mt"><label class="f"><span>Ödənilən məbləğ (boş = tam ödənilib, 0 = borc)</span><input id="pi-paid" type="number" step="0.01"></label><label class="f"><span>Haradan ödənilib</span><select id="pi-from"><option value="bank">Bank</option><option value="cash">Kassa</option></select></label></div>
    <div class="spread"><b id="pi-total"></b></div>
    <div class="modal-foot"><button class="btn" data-close>Bağla</button><button class="btn primary" id="pi-ok">Anbara qəbul et</button></div>`, { wide: true });
  const opts = (sel) => `<option value="">— seçin —</option>` + ings.map((i) => `<option value="${i.id}" data-cost="${i.cost}" ${i.id == sel ? 'selected' : ''}>${esc(i.name)} (${esc(i.unit)})</option>`).join('');
  const addLine = (l = {}) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td style="min-width:180px"><select class="l-i">${opts(l.ingredient_id)}</select>${l.raw_name ? `<div class="small muted">Qaimədə: ${esc(l.raw_name)}</div>` : ''}</td><td><input class="l-q" type="number" step="0.001" value="${l.qty ?? ''}"></td><td><input class="l-p" type="number" step="0.01" value="${l.price ?? ''}"></td><td class="num l-s"></td><td><button class="btn sm danger l-x">✕</button></td>`;
    $('#pi-lines', m).appendChild(tr);
    $('.l-i', tr).onchange = (e) => { const c = e.target.selectedOptions[0]?.dataset.cost; if (c && !$('.l-p', tr).value) $('.l-p', tr).value = c; calc(); };
    $('.l-q', tr).oninput = calc; $('.l-p', tr).oninput = calc; $('.l-x', tr).onclick = () => { tr.remove(); calc(); };
    calc();
  };
  const calc = () => { let t = 0; $$('#pi-lines tr', m).slice(1).forEach((tr) => { const s = Number($('.l-q', tr).value) * Number($('.l-p', tr).value); t += s || 0; $('.l-s', tr).textContent = s ? money(s) : ''; }); $('#pi-total', m).textContent = `Cəmi: ${money(t)}`; };
  $('#pi-add', m).onclick = () => addLine();
  addLine();
  const file = $('#pi-file', m);
  if (file) file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    $('#pi-st', m).textContent = 'AI qaiməni oxuyur...';
    const b64 = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(f); });
    try {
      const inv = await POST('/ai/invoice', { image: b64, media_type: f.type || 'image/jpeg' });
      $$('#pi-lines tr', m).slice(1).forEach((tr) => tr.remove());
      inv.lines.forEach(addLine);
      if (inv.supplier_id) $('#pi-sup', m).value = inv.supplier_id;
      $('#pi-st', m).innerHTML = `<span class="good">Oxundu: ${inv.lines.length} sətir (${esc(inv.supplier_name)}). Yoxlayın və təsdiqləyin.</span>`;
    } catch (e) { $('#pi-st', m).innerHTML = `<span class="bad">${esc(e.message)}</span>`; }
  };
  $('#pi-ok', m).onclick = async () => {
    const lines = $$('#pi-lines tr', m).slice(1).map((tr) => ({ ingredient_id: Number($('.l-i', tr).value), qty: Number($('.l-q', tr).value), price: Number($('.l-p', tr).value) })).filter((l) => l.ingredient_id && l.qty > 0);
    if (!lines.length) return toast('Ən azı bir sətir doldurun', 'err');
    const paid = $('#pi-paid', m).value;
    await run(() => POST('/purchases', { supplier_id: Number($('#pi-sup', m).value) || null, lines, paid: paid === '' ? undefined : Number(paid), note: $('#pi-note', m).value, paid_from: $('#pi-from', m).value }), 'Mal anbara qəbul edildi');
    closeModal(); onDone && onDone();
  };
}

/* ===== Menyu və reseptlər ===== */
const SECTION_LIST = [['kitchen', 'Mətbəx', 'Yeməklər, salatlar, şorbalar'], ['bar', 'Bar', 'İsti və soyuq içkilər, kofe, çay'], ['dessert', 'Desert', 'Desertlər, tortlar, şirniyyat']];
const SECTION_NAME = Object.fromEntries(SECTION_LIST.map(([k, n]) => [k, n]));
const TEMPLATE_LIST = [['restaurant', 'Restoran', 'Salatlar, şorbalar, isti yeməklər, kabablar, desertlər, isti və soyuq içkilər'], ['cafe', 'Kafe', 'Səhər yeməyi, sendviç, pasta, desertlər, tortlar, kofe, çay, limonadlar'], ['coffee', 'Kofe şop', 'Espresso əsaslı kofe, alternativ kofe, soyuq kofe, çay, desertlər, kruassan']];
page('menu', 'Menyu və reseptlər', ['owner', 'manager', 'chef', 'accountant'], async (main) => {
  const canW = ['owner', 'manager'].includes(App.user.role);
  main.innerHTML = `<div class="topbar"><h1>Menyu və reseptlər</h1><div class="row">${canW ? '<button class="btn" id="b-tpl">Hazır şablon</button><button class="btn" id="b-cat">+ Kateqoriya</button><button class="btn primary" id="b-item">+ Yeni məhsul</button>' : ''}</div></div><div class="tabs" id="tb"></div><div id="body"></div>`;
  let data, sec = localStorage.rpMenuSec || '', flt = '';
  const reload = async () => { data = await GET('/menu'); App.boot = await GET('/bootstrap'); };
  const needCat = () => { if (data.categories.length) return false; toast('Əvvəlcə kateqoriya yaradın və ya hazır şablon seçin', 'err'); return true; };
  const views = {
    async items(b) {
      await reload();
      if (!data.categories.length) {
        b.innerHTML = `<div class="card"><h2>Menyu hələ boşdur</h2><p class="muted">Başlamaq üçün müəssisənizin növünə uyğun hazır kateqoriyaları seçin. Sonra hər kateqoriyaya məhsul və qiymət əlavə edəcəksiniz. Şablonu sonradan dəyişmək, kateqoriya əlavə etmək və silmək olar.</p>
          <div class="grid g3 mt">${TEMPLATE_LIST.map(([k, n, d]) => `<div class="card"><h3>${n}</h3><p class="small muted">${d}</p>${canW ? `<button class="btn primary block" data-tpl="${k}">Bu şablonu seç</button>` : ''}</div>`).join('')}</div>
          ${canW ? '<p class="mt"><button class="btn" id="b-own">Kateqoriyaları özüm yaradacam</button></p>' : ''}</div>`;
        $$('[data-tpl]', b).forEach((x) => x.onclick = () => applyTemplate(x.dataset.tpl, true));
        $('#b-own', b) && ($('#b-own', b).onclick = () => catModal());
        return;
      }
      const counts = Object.fromEntries(SECTION_LIST.map(([k]) => [k, data.items.filter((i) => (catOf(i)?.section || 'kitchen') === k).length]));
      b.innerHTML = `<div class="card mb"><div class="spread"><div class="row" id="secs"></div><input id="m-flt" placeholder="Məhsul axtar..." style="max-width:240px" value="${esc(flt)}"></div></div><div id="m-list"></div>`;
      $('#secs').innerHTML = [['', 'Hamısı', data.items.length], ...SECTION_LIST.map(([k, n]) => [k, n, counts[k]])].map(([k, n, c]) => `<button class="btn sm ${sec === k ? 'active' : ''}" data-sec="${k}">${n} <span class="muted">${c}</span></button>`).join('');
      $$('[data-sec]').forEach((x) => x.onclick = () => { sec = x.dataset.sec; localStorage.rpMenuSec = sec; views.items(b); });
      $('#m-flt').oninput = (e) => { flt = e.target.value; drawList(); };
      drawList();
    },
    async cats(b) {
      await reload();
      b.innerHTML = `<div class="card"><div class="spread mb"><p class="muted" style="margin:0">Kateqoriyanın bölməsi sifarişin hara getdiyini müəyyən edir: Mətbəx, Bar və ya Desert ekranı. QR menyuda da bu qaydada görünür.</p>${canW ? '<button class="btn" id="b-cat2">+ Kateqoriya</button>' : ''}</div>
        <div class="table-wrap"><table><tr><th>Sıra</th><th>Kateqoriya</th><th>Bölmə</th><th class="num">Məhsul</th>${canW ? '<th></th>' : ''}</tr>${data.categories.map((c) => `<tr><td>${c.sort}</td><td>${esc(c.name)}</td><td><span class="pill ${secCls(c.section)}">${SECTION_NAME[c.section] || 'Mətbəx'}</span></td><td class="num">${data.items.filter((i) => i.category_id === c.id).length}</td>${canW ? `<td class="nowrap"><button class="btn sm" data-ce="${c.id}">Düzəlt</button> <button class="btn sm danger" data-cd="${c.id}">Sil</button></td>` : ''}</tr>`).join('') || '<tr><td colspan="5" class="empty">Kateqoriya yoxdur</td></tr>'}</table></div></div>`;
      $('#b-cat2') && ($('#b-cat2').onclick = () => catModal());
      $$('[data-ce]').forEach((x) => x.onclick = () => catModal(data.categories.find((c) => c.id == x.dataset.ce)));
      $$('[data-cd]').forEach((x) => x.onclick = () => confirm2('Kateqoriya silinsin?', async () => { await run(() => api('DELETE', `/menu/categories/${x.dataset.cd}`), 'Silindi'); show('cats'); }, 'Sil'));
    },
    async tables(b) {
      const t = App.boot.tables;
      b.innerHTML = `<div class="card"><div class="spread mb"><p class="muted" style="margin:0">Masalar və zonalar. Kofe şop və ya paket satış üçün "Kassa" zonasında "Özü ilə" masası yaradın.</p>${canW ? '<button class="btn" id="b-tbl">+ Masa</button>' : ''}</div><div class="table-wrap"><table><tr><th>Masa</th><th>Zona</th><th>Yer sayı</th>${canW ? '<th></th>' : ''}</tr>${t.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.zone)}</td><td>${x.seats}</td>${canW ? `<td class="nowrap"><button class="btn sm" data-t="${x.id}">Düzəlt</button> <button class="btn sm danger" data-d="${x.id}">Sil</button></td>` : ''}</tr>`).join('')}</table></div></div>`;
      const tm = (x = {}) => prompt2(x.id ? 'Masa' : 'Yeni masa', [{ name: 'name', label: 'Ad (məs. M-11 və ya Özü ilə-1)', value: x.name, required: true }, { name: 'zone', label: 'Zona', value: x.zone || 'Zal' }, { name: 'seats', label: 'Yer sayı', type: 'number', value: x.seats || 4 }], async (f) => { await POST('/tables', { ...f, id: x.id, seats: Number(f.seats) }); App.boot = await GET('/bootstrap'); views.tables(b); });
      $('#b-tbl') && ($('#b-tbl').onclick = () => tm());
      $$('[data-t]').forEach((x) => x.onclick = () => tm(t.find((y) => y.id == x.dataset.t)));
      $$('[data-d]').forEach((x) => x.onclick = () => confirm2('Masa silinsin?', async () => { await api('DELETE', `/tables/${x.dataset.d}`); App.boot = await GET('/bootstrap'); views.tables(b); }));
    },
    async qr(b) {
      const base = 'menu.html#';
      b.innerHTML = `<div class="card"><div class="spread mb"><p class="muted" style="margin:0">Hər masa üçün QR kod. Müştəri skan edib menyunu görür, ofisiantı çağırır və rəy yazır. Rəylər birbaşa rəhbərin Telegram-ına gedir.</p><button class="btn" onclick="window.print()">Çap et</button></div><div class="qr-grid" id="qrs"></div></div>`;
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js').catch(() => {});
      $('#qrs').innerHTML = App.boot.tables.map((t) => `<div class="qr-card"><b>${esc(App.boot.restaurant)}</b><div id="qr${t.id}" style="margin:8px auto;width:128px;height:128px"></div><div>Masa <b>${esc(t.name)}</b></div><div class="small"><a href="${base}${t.id}" target="_blank">${base}${t.id}</a></div></div>`).join('');
      if (window.QRCode) App.boot.tables.forEach((t) => new QRCode($(`#qr${t.id}`), { text: `${base}${t.id}`, width: 128, height: 128 }));
      else toast('QR kitabxanası yüklənmədi (internet yoxdur?). Linklərdən istifadə edin.', 'err');
    },
  };
  const catOf = (i) => data.categories.find((c) => c.id === i.category_id);
  const secCls = (s) => (s === 'bar' ? 'info' : s === 'dessert' ? 'warn' : '');
  function drawList() {
    const f = flt.trim().toLowerCase();
    const cats = data.categories.filter((c) => !sec || (c.section || 'kitchen') === sec);
    const orphans = data.items.filter((i) => !catOf(i));
    const groups = cats.map((c) => [c, data.items.filter((i) => i.category_id === c.id)]);
    if (orphans.length && !sec) groups.push([{ id: 0, name: 'Kateqoriyasız', section: '' }, orphans]);
    let lastSec = null;
    $('#m-list').innerHTML = groups.map(([c, items]) => {
      const shown = items.filter((i) => !f || i.name.toLowerCase().includes(f));
      if (f && !shown.length) return '';
      const head = !sec && c.section && c.section !== lastSec ? `<h2 class="mt">${SECTION_NAME[c.section]}</h2>` : '';
      lastSec = c.section || lastSec;
      return `${head}<div class="card mb"><div class="spread"><h3 style="margin:0">${esc(c.name)} <span class="pill ${secCls(c.section)}">${SECTION_NAME[c.section] || '—'}</span></h3>${canW && c.id ? `<button class="btn sm" data-add="${c.id}">+ Bu kateqoriyaya əlavə et</button>` : ''}</div>
        ${shown.length ? `<div class="table-wrap mt"><table class="menu-tbl"><tr><th>Ad</th><th class="num">Satış qiyməti</th><th class="num hide-m">Maya dəyəri</th><th class="num hide-m">Marja</th><th class="hide-m">Resept</th><th class="hide-m">Hazırlanır</th>${canW ? '<th></th>' : ''}</tr>
        ${shown.map((i) => { const mp = i.price ? (i.price - i.cost) / i.price * 100 : 0; return `<tr style="${i.active ? '' : 'opacity:.5'}"><td><div class="row" style="gap:8px;flex-wrap:nowrap">${canW ? `<button class="thumb" data-ph="${i.id}" title="Foto">${i.photo ? `<img src="/media/${esc(i.photo)}" alt="" loading="lazy">` : '<span>+ foto</span>'}</button>` : ''}<div>${esc(i.name)}${i.active ? '' : ' <span class="pill">deaktiv</span>'}${i.description ? `<div class="small muted">${esc(i.description)}</div>` : ''}</div></div></td>
          <td class="num">${canW ? `<input class="price-in" type="number" step="0.01" min="0" data-pr="${i.id}" value="${i.price}" title="Qiyməti dəyişib Enter basın">` : money(i.price)}</td>
          <td class="num hide-m">${i.cost ? money(i.cost) : '<span class="muted">—</span>'}</td><td class="num hide-m">${i.cost ? `<span class="${mp < 60 ? 'warn' : 'good'}">${num(mp, 0)}%</span>` : '<span class="muted">—</span>'}</td>
          <td class="small muted hide-m">${i.recipe.map((r) => `${esc(r.name)} ${num(r.qty, 3)}${esc(r.unit)}`).join(', ') || 'resept yoxdur'}</td><td class="hide-m">${SECTION_NAME[i.station] || 'Mətbəx'}</td>
          ${canW ? `<td class="nowrap"><button class="btn sm" data-e="${i.id}">Düzəlt</button> <button class="btn sm danger" data-x="${i.id}" title="Sil">✕</button></td>` : ''}</tr>`; }).join('')}</table></div>` : '<div class="empty small">Bu kateqoriyada hələ məhsul yoxdur</div>'}</div>`;
    }).join('') || '<div class="card empty">Heç nə tapılmadı</div>';
    $$('[data-add]').forEach((x) => x.onclick = () => itemModal({ category_id: Number(x.dataset.add) }));
    $$('[data-e]').forEach((x) => x.onclick = () => itemModal(data.items.find((i) => i.id == x.dataset.e)));
    $$('[data-ph]').forEach((x) => x.onclick = () => { const it = data.items.find((i) => i.id == x.dataset.ph); photoModal({ ...it, photo: it.photo ? `/media/${it.photo}` : null }, () => show('items')); });
    $$('[data-x]').forEach((x) => x.onclick = () => { const it = data.items.find((i) => i.id == x.dataset.x); confirm2(`"${it.name}" menyudan silinsin? (Satılıbsa, tarixçə üçün deaktiv ediləcək)`, async () => { const r = await run(() => api('DELETE', `/menu/items/${it.id}`)); toast(r.archived ? 'Deaktiv edildi (satış tarixçəsi qorunur)' : 'Silindi', 'ok'); show('items'); }, 'Sil'); });
    $$('[data-pr]').forEach((x) => {
      const save = async () => { const it = data.items.find((i) => i.id == x.dataset.pr); if (x.value === '' || Number(x.value) === it.price) { x.value = it.price; return; }
        try { const r = await api('PATCH', `/menu/items/${it.id}`, { price: Number(x.value) }); it.price = r.price; x.value = r.price; x.classList.add('saved'); setTimeout(() => x.classList.remove('saved'), 1200); toast(`${it.name}: ${money(r.price)}`, 'ok'); App.boot = await GET('/bootstrap'); } catch (e) { toast(e.message, 'err'); x.value = it.price; } };
      x.onchange = save; x.onkeydown = (e) => { if (e.key === 'Enter') x.blur(); };
    });
  }
  const applyTemplate = async (type, setType) => {
    const r = await run(() => POST('/menu/template', { type, set_type: setType }));
    toast(r.added ? `${r.added} kateqoriya əlavə edildi. İndi məhsul və qiymətləri daxil edin.` : 'Bu kateqoriyalar artıq var', 'ok'); closeModal(); show('items');
  };
  const catModal = (c = {}) => {
    const m = modal(`<h2>${c.id ? 'Kateqoriya' : 'Yeni kateqoriya'}</h2>
      <label class="f"><span>Ad</span><input id="c-n" value="${esc(c.name || '')}" placeholder="məs. Soyuq içkilər"></label>
      <label class="f"><span>Bölmə (sifariş hara gedir)</span><select id="c-s">${SECTION_LIST.map(([k, n, d]) => `<option value="${k}" ${(c.section || 'kitchen') === k ? 'selected' : ''}>${n}: ${d}</option>`).join('')}</select></label>
      <label class="f"><span>Sıra (menyuda yeri)</span><input id="c-o" type="number" value="${c.sort ?? ''}" placeholder="boş qalsa, sona əlavə olunur"></label>
      ${c.id ? '<label class="row mb" style="flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="c-a" style="width:auto" checked> Bu kateqoriyadakı bütün məhsulların hazırlanma yerini də dəyiş</label>' : ''}
      <div class="modal-foot"><button class="btn" data-close>Bağla</button><button class="btn primary" id="c-ok">Yadda saxla</button></div>`);
    $('#c-n', m).focus();
    $('#c-ok', m).onclick = async () => {
      await run(() => POST('/menu/categories', { id: c.id, name: $('#c-n', m).value, section: $('#c-s', m).value, sort: $('#c-o', m).value, apply_station: c.id ? $('#c-a', m).checked : false }), 'Yadda saxlanıldı');
      closeModal(); show(curTab === 'cats' ? 'cats' : 'items');
    };
  };
  const tplModal = () => {
    const m = modal(`<h2>Hazır şablon</h2><p class="muted">Seçilən şablonun kateqoriyaları menyuya əlavə olunur. Artıq olan kateqoriyalar təkrar yaradılmır, mövcud məhsullara toxunulmur.</p>
      ${TEMPLATE_LIST.map(([k, n, d]) => `<div class="card mb"><div class="spread"><div><b>${n}</b><div class="small muted">${d}</div></div><button class="btn primary" data-tpl="${k}">Əlavə et</button></div></div>`).join('')}
      <div class="modal-foot"><button class="btn" data-close>Bağla</button></div>`);
    $$('[data-tpl]', m).forEach((x) => x.onclick = () => applyTemplate(x.dataset.tpl, false));
  };
  let curTab = 'items';
  const show = (k) => { curTab = k; views[k]($('#body')).catch((e) => toast(e.message, 'err')); };
  tabs($('#tb'), [['items', 'Məhsullar və qiymətlər'], ['cats', 'Kateqoriyalar'], ['tables', 'Masalar'], ['qr', 'QR menyu']], curTab, show);
  const itemModal = (it = {}) => {
    if (needCat()) return;
    it = { recipe: [], active: 1, ...it };
    const isNew = !it.id;
    const catSec = (id) => data.categories.find((c) => c.id === Number(id))?.section || 'kitchen';
    const station = it.station || catSec(it.category_id || data.categories[0].id);
    const m = modal(`<h2>${isNew ? 'Yeni məhsul' : esc(it.name)}</h2><div class="grid g2">
      <label class="f"><span>Ad</span><input id="mi-n" value="${esc(it.name || '')}" placeholder="məs. Latte, Şah plov, Cheesecake"></label>
      <label class="f"><span>Kateqoriya</span><select id="mi-c">${data.categories.map((c) => `<option value="${c.id}" ${c.id === it.category_id ? 'selected' : ''}>${esc(c.name)} (${SECTION_NAME[c.section] || 'Mətbəx'})</option>`).join('')}</select></label>
      <label class="f" id="mi-pw"><span>Satış qiyməti (${esc(cur())})</span><input id="mi-p" type="number" step="0.01" min="0" value="${it.price ?? ''}" placeholder="0.00"></label>
      <label class="f"><span>Hazırlanma yeri</span><select id="mi-s">${SECTION_LIST.map(([k, n]) => `<option value="${k}" ${station === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      ${isNew ? `<label class="row mb" style="flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="mi-v" style="width:auto"> Bir neçə ölçü / porsiya var (məs. kofe: kiçik, orta, böyük)</label>
      <div id="mi-vs" style="display:none" class="mb"><p class="small muted">Hər ölçü menyuda ayrıca məhsul kimi yaranacaq: "Latte (Kiçik)", "Latte (Orta)"... Resept hər birinə kopyalanır, sonra ayrıca düzəldə bilərsiniz.</p><table id="mi-vt"><tr><th>Ölçü</th><th>Qiymət</th><th></th></tr></table><button class="btn sm mt" id="mi-va">+ Ölçü</button></div>` : ''}
      <label class="f"><span>Təsvir (QR menyuda görünür)</span><input id="mi-d" value="${esc(it.description || '')}" placeholder="məs. 350 ml, oat süd ilə də olur"></label>
      <label class="row mb"><input type="checkbox" id="mi-a" style="width:auto" ${it.active ? 'checked' : ''}> Menyuda aktivdir</label>
      <h3>Resept (1 porsiya üçün, məcburi deyil)</h3><p class="small muted">Resept yazsanız, satış zamanı bu miqdarlar anbardan avtomatik silinir və maya dəyəri hesablanır. Hazır alınan məhsullar (məs. Coca-Cola) üçün anbardakı məhsulu 1 ədəd yazın.</p>
      <table id="mi-r"><tr><th>Anbar məhsulu</th><th>Miqdar</th><th class="num">Dəyər</th><th></th></tr></table><button class="btn sm mt" id="mi-add">+ Tərkib</button>
      <div class="spread mt"><b id="mi-cost"></b></div>
      <div class="modal-foot"><button class="btn" data-close>Bağla</button>${isNew ? '<button class="btn" id="mi-ok2">Saxla və yenisini əlavə et</button>' : ''}<button class="btn primary" id="mi-ok">Yadda saxla</button></div>`, { wide: true });
    $('#mi-c', m).onchange = () => { $('#mi-s', m).value = catSec($('#mi-c', m).value); };
    const addR = (r = {}) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td><select class="r-i"><option value="">—</option>${data.ingredients.map((i) => `<option value="${i.id}" data-c="${i.cost}" ${i.id === r.ingredient_id ? 'selected' : ''}>${esc(i.name)} (${esc(i.unit)})</option>`).join('')}</select></td><td><input class="r-q" type="number" step="0.001" value="${r.qty ?? ''}"></td><td class="num r-v"></td><td><button class="btn sm danger r-x">✕</button></td>`;
      $('#mi-r', m).appendChild(tr);
      $('.r-i', tr).onchange = calc; $('.r-q', tr).oninput = calc; $('.r-x', tr).onclick = () => { tr.remove(); calc(); }; calc();
    };
    const calc = () => { let t = 0; $$('#mi-r tr', m).slice(1).forEach((tr) => { const c = Number($('.r-i', tr).selectedOptions[0]?.dataset.c || 0) * Number($('.r-q', tr).value || 0); t += c; $('.r-v', tr).textContent = c ? money(c) : ''; }); const p = Number($('#mi-p', m).value); $('#mi-cost', m).textContent = t ? `Maya dəyəri: ${money(t)}${p ? ` · Marja: ${num((p - t) / p * 100, 0)}%` : ''}` : ''; };
    $('#mi-p', m).oninput = calc;
    $('#mi-add', m).onclick = () => addR();
    (it.recipe.length ? it.recipe : data.ingredients.length ? [{}] : []).forEach(addR);
    if (!data.ingredients.length) $('#mi-add', m).insertAdjacentHTML('afterend', '<span class="small muted"> Anbarda hələ məhsul yoxdur. Reseptsiz də satmaq olar.</span>');
    if (isNew) {
      const addV = (label = '', price = '') => { const tr = document.createElement('tr'); tr.innerHTML = `<td><input class="v-l" value="${esc(label)}" placeholder="məs. Kiçik (250 ml)"></td><td><input class="v-p" type="number" step="0.01" min="0" value="${price}"></td><td><button class="btn sm danger v-x">✕</button></td>`; $('#mi-vt', m).appendChild(tr); $('.v-x', tr).onclick = () => tr.remove(); };
      $('#mi-v', m).onchange = (e) => { const on = e.target.checked; $('#mi-vs', m).style.display = on ? '' : 'none'; $('#mi-pw', m).style.display = on ? 'none' : ''; if (on && $$('#mi-vt tr', m).length === 1) ['Kiçik', 'Orta', 'Böyük'].forEach((l) => addV(l)); };
      $('#mi-va', m).onclick = () => addV();
    }
    const save = async (again) => {
      const base = { id: it.id, name: $('#mi-n', m).value.trim(), category_id: Number($('#mi-c', m).value), station: $('#mi-s', m).value, description: $('#mi-d', m).value, active: $('#mi-a', m).checked,
        recipe: $$('#mi-r tr', m).slice(1).map((tr) => ({ ingredient_id: Number($('.r-i', tr).value), qty: Number($('.r-q', tr).value) })).filter((r) => r.ingredient_id && r.qty > 0) };
      if (!base.name) return toast('Məhsulun adını yazın', 'err');
      const variants = isNew && $('#mi-v', m).checked ? $$('#mi-vt tr', m).slice(1).map((tr) => ({ label: $('.v-l', tr).value.trim(), price: $('.v-p', tr).value })).filter((v) => v.label || v.price !== '') : null;
      if (variants) {
        if (!variants.length) return toast('Ən azı bir ölçü yazın', 'err');
        const bad = variants.find((v) => !v.label || v.price === '' || Number(v.price) < 0);
        if (bad) return toast('Hər ölçünün adını və qiymətini yazın', 'err');
        for (const v of variants) await run(() => POST('/menu/items', { ...base, name: `${base.name} (${v.label})`, price: Number(v.price) }));
        toast(`${variants.length} ölçü əlavə edildi`, 'ok');
      } else {
        if ($('#mi-p', m).value === '') return toast('Satış qiymətini yazın', 'err');
        await run(() => POST('/menu/items', { ...base, price: Number($('#mi-p', m).value) }), 'Yadda saxlanıldı');
      }
      closeModal(); $$('#tb button').forEach((x) => x.classList.toggle('active', x.dataset.k === 'items')); curTab = 'items'; await views.items($('#body'));
      if (again) itemModal({ category_id: base.category_id });
    };
    $('#mi-ok', m).onclick = () => save(false);
    $('#mi-ok2', m) && ($('#mi-ok2', m).onclick = () => save(true));
    $('#mi-n', m).focus();
  };
  $('#b-item') && ($('#b-item').onclick = async () => { if (!data) data = await GET('/menu'); itemModal(); });
  $('#b-cat') && ($('#b-cat').onclick = async () => { if (!data) data = await GET('/menu'); catModal(); });
  $('#b-tpl') && ($('#b-tpl').onclick = () => tplModal());
  show(curTab);
});
const loadScript = (src) => new Promise((res, rej) => { if ($(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });

/* ===== İşçilər ===== */
page('staff', 'İşçilər', ['owner', 'manager', 'accountant'], async (main) => {
  const canW = ['owner', 'manager'].includes(App.user.role);
  main.innerHTML = `<div class="topbar"><h1>İşçilər</h1><div class="row">${canW ? '<button class="btn primary" id="b-new">+ Yeni işçi</button>' : ''}<button class="btn" id="b-pay">Maaş / avans / bonus / cərimə</button></div></div><div class="tabs" id="tb"></div><div id="body"></div>`;
  let users = [];
  const views = {
    async list(b) {
      users = await GET('/staff');
      b.innerHTML = `<div class="card table-wrap"><p class="small muted">Göstəricilər son 30 gün üzrədir.</p><table><tr><th>Ad</th><th>Vəzifə</th><th>Növbə</th><th class="num">Maaş</th><th class="num">Satış</th><th class="num">Ləğv</th><th class="num">Endirim</th><th class="num">Gecikmə</th><th class="num">Reytinq</th>${canW ? '<th></th>' : ''}</tr>
        ${users.map((u) => { const s = u.stats || {}; return `<tr style="${u.active ? '' : 'opacity:.5'}"><td>${esc(u.name)}</td><td>${ROLE[u.role]}</td><td>${esc(u.shift_start)}</td><td class="num">${money(u.salary_amount)}</td><td class="num">${s.orders ? money(s.revenue) : '—'}</td><td class="num ${s.voids > 10 ? 'bad' : ''}">${s.voids || 0}</td><td class="num">${s.discounts || 0}</td><td class="num ${s.lates >= 4 ? 'bad' : ''}">${s.lates || 0}/${s.shifts || 0}</td><td class="num">${s.rating ? num(s.rating, 1) : '—'}</td>${canW ? `<td><button class="btn sm" data-e="${u.id}">Düzəlt</button></td>` : ''}</tr>`; }).join('')}</table></div>`;
      $$('[data-e]').forEach((x) => x.onclick = () => userModal(users.find((u) => u.id == x.dataset.e)));
    },
    async shifts(b) {
      const rows = await GET(`/staff/shifts?from=${daysAgo(6)}&to=${today()}`);
      b.innerHTML = `<div class="card table-wrap"><p class="small muted">İşçilər giriş ekranında öz PIN-ləri ilə "Gəldim / Getdim" basaraq qeydiyyatdan keçirlər. Gecikmələr rəhbərə Telegram-da bildirilir.</p><table><tr><th>İşçi</th><th>Tarix</th><th>Gəliş</th><th>Gediş</th><th class="num">Saat</th><th class="num">Gecikmə</th></tr>${rows.map((s) => { const h = ((s.clock_out ? new Date(s.clock_out.replace(' ', 'T')) : new Date()) - new Date(s.clock_in.replace(' ', 'T'))) / 3600000; return `<tr><td>${esc(s.name)}</td><td>${s.clock_in.slice(0, 10)}</td><td>${hm(s.clock_in)}</td><td>${s.clock_out ? hm(s.clock_out) : '<span class="pill good">növbədə</span>'}</td><td class="num">${num(h, 1)}</td><td class="num ${s.late_minutes > 10 ? 'bad' : ''}">${s.late_minutes ? s.late_minutes + ' dəq' : '—'}</td></tr>`; }).join('')}</table></div>`;
    },
    async salary(b) {
      const month = $('#sal-m')?.value || today().slice(0, 7);
      const d = await GET(`/staff/salary?month=${month}`);
      b.innerHTML = `<div class="card"><div class="spread mb"><input type="month" id="sal-m" value="${month}" style="width:auto"><b>Ödəniləcək cəmi: ${money(d.sheet.reduce((x, r) => x + Math.max(0, r.to_pay), 0))}</b></div><div class="table-wrap"><table><tr><th>İşçi</th><th class="num">Gün</th><th class="num">Saat</th><th class="num">Gecikmə</th><th class="num">Maaş</th><th class="num">Bonus</th><th class="num">Cərimə</th><th class="num">Avans</th><th class="num">Ödənilib</th><th class="num">Qalıq</th></tr>
        ${d.sheet.filter((r) => r.salary_amount > 0 || r.paid_salary > 0).map((r) => `<tr><td>${esc(r.name)}</td><td class="num">${r.days}</td><td class="num">${num(r.hours, 0)}</td><td class="num">${r.late_min} dəq</td><td class="num">${money(r.salary_amount)}</td><td class="num">${money(r.bonuses)}</td><td class="num">${money(r.fines)}</td><td class="num">${money(r.advances)}</td><td class="num">${money(r.paid_salary)}</td><td class="num"><b>${money(r.to_pay)}</b></td></tr>`).join('')}</table></div>
        <h3 class="mt">Bu ayın ödənişləri</h3><div class="table-wrap"><table><tr><th>Tarix</th><th>İşçi</th><th>Növ</th><th class="num">Məbləğ</th><th>Qeyd</th></tr>${d.payments.map((p) => `<tr><td>${p.created_at.slice(0, 16)}</td><td>${esc(p.name)}</td><td>${{ salary: 'Maaş', advance: 'Avans', bonus: 'Bonus', fine: 'Cərimə' }[p.type]}</td><td class="num">${money(p.amount)}</td><td>${esc(p.note)}</td></tr>`).join('')}</table></div></div>`;
      $('#sal-m').onchange = () => views.salary(b);
    },
  };
  let cur = 'list';
  const show = (k) => { cur = k; views[k]($('#body')).catch((e) => toast(e.message, 'err')); };
  tabs($('#tb'), [['list', 'Siyahı və göstəricilər'], ['shifts', 'Növbələr'], ['salary', 'Maaş cədvəli']], cur, show);
  const userModal = (u = {}) => prompt2(u.id ? u.name : 'Yeni işçi', [
    { name: 'name', label: 'Ad soyad', value: u.name, required: true },
    { name: 'role', label: 'Vəzifə', type: 'select', value: u.role || 'waiter', options: Object.entries(ROLE).filter(([k]) => k !== 'owner' || App.user.role === 'owner').map(([value, label]) => ({ value, label })) },
    { name: 'pin', label: u.id ? 'Yeni PIN (dəyişmək istəmirsinizsə boş saxlayın)' : 'PIN (4-6 rəqəm)', placeholder: '****' },
    { name: 'phone', label: 'Telefon', value: u.phone },
    { name: 'salary_amount', label: 'Aylıq maaş', type: 'number', step: '0.01', value: u.salary_amount || 0 },
    { name: 'shift_start', label: 'Növbənin başlama saatı', type: 'time', value: u.shift_start || '10:00' },
    ...(u.id ? [{ name: 'active', label: 'Status', type: 'select', value: u.active ? '1' : '0', options: [{ value: '1', label: 'Aktiv' }, { value: '0', label: 'İşdən çıxıb (giriş bağlanır)' }] }] : []),
  ], async (f) => { await POST('/staff', { ...f, id: u.id, active: f.active === undefined ? 1 : Number(f.active), salary_amount: Number(f.salary_amount) }); toast('Yadda saxlanıldı', 'ok'); show(cur); });
  $('#b-new') && ($('#b-new').onclick = () => userModal());
  $('#b-pay').onclick = async () => {
    if (!users.length) users = await GET('/staff');
    prompt2('Ödəniş / cərimə', [
      { name: 'user_id', label: 'İşçi', type: 'select', options: users.filter((u) => u.active).map((u) => ({ value: u.id, label: `${u.name} (${ROLE[u.role]})` })) },
      { name: 'type', label: 'Növ', type: 'select', options: [{ value: 'salary', label: 'Maaş' }, { value: 'advance', label: 'Avans' }, { value: 'bonus', label: 'Bonus' }, { value: 'fine', label: 'Cərimə' }] },
      { name: 'amount', label: 'Məbləğ', type: 'number', step: '0.01', required: true }, { name: 'note', label: 'Qeyd' },
    ], async (f) => { await POST('/staff/salary', { ...f, user_id: Number(f.user_id), amount: Number(f.amount) }); toast('Yazıldı', 'ok'); show(cur); });
  };
  show(cur);
});

/* ===== Maliyyə ===== */
page('finance', 'Maliyyə', ['owner', 'accountant'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>Maliyyə və mühasibat</h1><div class="row"><button class="btn" id="b-inc">+ Digər gəlir</button><button class="btn primary" id="b-exp">+ Xərc</button></div></div>
    <div id="pp" class="mb"></div><div class="grid g4" id="kpi"></div>
    <div class="grid g2 mt"><div class="card"><h2>Mənfəət və zərər hesabatı</h2><div id="pnl"></div></div><div class="card"><h2>Xərclər kateqoriyalar üzrə</h2><div id="cats"></div></div></div>
    <div class="card mt"><h2>Gündəlik xərc</h2><div id="ch"></div></div>
    <div class="card mt"><div class="spread"><h2>Xərclər siyahısı</h2><button class="btn sm" id="b-csv">Excel (CSV) yüklə</button></div><div class="table-wrap" id="list"></div></div>`;
  let range, exps = [];
  const load = async () => {
    const [p, e] = await Promise.all([GET(`/finance/pnl?from=${range[0]}&to=${range[1]}`), GET(`/expenses?from=${range[0]}&to=${range[1]}`)]);
    exps = e;
    $('#kpi').innerHTML = [statCard('Satış gəliri', money(p.revenue), `${p.orders} çek`), statCard('Xərclər', money(p.expenses)), statCard('Xalis nəticə', money(p.profit), `marja ${num(p.margin_pct, 1)}%`, p.profit >= 0 ? 'good' : 'bad'), statCard('Təchizatçılara borc', money(p.supplier_debt), '', p.supplier_debt > 0 ? 'warn' : '')].join('');
    $('#pnl').innerHTML = `<div class="totals"><div><span>Satış (nağd)</span><span>${money(p.cash)}</span></div><div><span>Satış (kart)</span><span>${money(p.card)}</span></div><div><span>Digər gəlirlər</span><span>${money(p.other_income)}</span></div><div><b>Ümumi gəlir</b><b>${money(p.revenue + p.other_income)}</b></div>
      ${p.expenses_by_category.map((c) => `<div class="muted"><span>− ${esc(c.category)}</span><span>${money(c.amount)}</span></div>`).join('')}
      <div class="grand"><span>Xalis nəticə</span><span class="${p.profit >= 0 ? 'good' : 'bad'}">${money(p.profit)}</span></div></div>
      <div class="small muted mt">Verilən endirimlər: ${money(p.discounts)} · Resept üzrə maya dəyəri: ${money(p.food_cost)} (${num(p.food_cost_pct, 1)}%)<br>Hesabat kassa prinsipi ilə: faktiki ödənilən xərclər nəzərə alınır.</div>`;
    $('#cats').innerHTML = hbars(p.expenses_by_category.map((c) => ({ label: c.category, value: c.amount })));
    barChart($('#ch'), p.series.map((x) => ({ label: x.d.slice(8), title: x.d, value: x.expenses })), { labelEvery: Math.ceil(p.series.length / 15) });
    $('#list').innerHTML = `<table><tr><th>Tarix</th><th>Kateqoriya</th><th>Qeyd</th><th>Mənbə</th><th>Yazan</th><th class="num">Məbləğ</th></tr>${e.map((x) => `<tr><td class="nowrap">${x.created_at.slice(0, 16)}</td><td>${esc(x.category)}</td><td>${esc(x.note)}${x.supplier_name ? ` <span class="muted">(${esc(x.supplier_name)})</span>` : ''}</td><td>${x.paid_from === 'cash' ? 'Kassa' : 'Bank'}</td><td>${esc(x.created_name || '')}</td><td class="num">${money(x.amount)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Xərc yoxdur</td></tr>'}</table>`;
  };
  periodPicker($('#pp'), (a, b) => { range = [a, b]; load().catch((e) => toast(e.message, 'err')); }, 'month');
  $('#b-exp').onclick = () => expenseModal(load, 'bank');
  $('#b-inc').onclick = () => prompt2('Digər gəlir', [{ name: 'category', label: 'Növ', value: 'Digər' }, { name: 'amount', label: 'Məbləğ', type: 'number', step: '0.01', required: true }, { name: 'note', label: 'Qeyd' }], async (f) => { await POST('/incomes', { ...f, amount: Number(f.amount) }); toast('Yazıldı', 'ok'); load(); });
  $('#b-csv').onclick = () => {
    const rows = [['Tarix', 'Kateqoriya', 'Qeyd', 'Mənbə', 'Məbləğ'], ...exps.map((x) => [x.created_at, x.category, x.note, x.paid_from, x.amount])];
    const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `xercler_${range[0]}_${range[1]}.csv`; a.click();
  };
});

/* ===== AI analitika ===== */
page('ai', 'AI analitika', ['owner', 'manager', 'accountant'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>AI analitika</h1></div>
    <div class="card mb"><h2>AI-dən soruşun</h2>${App.boot.ai ? '' : '<p class="warn small">AI aktiv deyil. Ayarlar bölməsində Anthropic API açarını daxil edin. Aşağıdakı analizlər AI olmadan da işləyir.</p>'}
      <div class="row"><input id="q" placeholder="məs. Bu həftə keçən həftədən niyə az qazanmışıq?" style="flex:1"><button class="btn primary" id="ask" ${App.boot.ai ? '' : 'disabled'}>Soruş</button></div>
      <div class="row mt small">${['Bu ay mənfəətimizi necə artıra bilərik?', 'Hansı işçiyə diqqət etməliyəm?', 'Anbarda itki haradadır?', 'Sabah üçün nə hazırlamalıyıq?'].map((s) => `<button class="btn sm" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div><div id="ans"></div></div>
    <div class="tabs" id="tb"></div><div id="body"></div>`;
  const ask = async (qq) => {
    if (!qq) return; $('#q').value = qq; $('#ans').innerHTML = '<div class="ai-answer muted">AI məlumatları təhlil edir...</div>';
    try { const r = await POST('/ai/ask', { question: qq }); $('#ans').innerHTML = `<div class="ai-answer">${esc(r.answer)}</div>`; } catch (e) { $('#ans').innerHTML = `<div class="ai-answer bad">${esc(e.message)}</div>`; }
  };
  $('#ask').onclick = () => ask($('#q').value.trim());
  $('#q').onkeydown = (e) => { if (e.key === 'Enter' && App.boot.ai) ask($('#q').value.trim()); };
  $$('[data-s]').forEach((b) => b.onclick = () => App.boot.ai ? ask(b.dataset.s) : toast('AI aktiv deyil', 'err'));
  const views = {
    async radar(b) {
      const f = await GET('/analytics/radar');
      b.innerHTML = `<div class="card"><p class="muted">Oğurluq radarı son 30 gündə işçilərin ləğv, endirim, kassa və anbar göstəricilərini müqayisə edir və orta göstəricidən kəskin fərqlənənləri göstərir. Bu, ittiham deyil: yoxlama üçün siqnaldır.</p>
        ${f.map((x) => `<div class="finding ${x.severity}"><div class="spread"><b>${esc(x.category)}${x.who ? ' · ' + esc(x.who) : ''}</b>${sevPill(x.severity)}</div><div>${esc(x.text)}</div></div>`).join('') || '<div class="empty">Şübhəli hal aşkarlanmadı</div>'}</div>`;
    },
    async losses(b) {
      const l = await GET('/analytics/losses');
      b.innerHTML = `<div class="grid g3 mb">${statCard('İnventarizasiya + silinmə itkisi', money(l.total_count_loss), '30 gün', 'bad')}${statCard('Hazırlanıb ləğv edilənlər', money(l.voided_cooked_cost), 'maya dəyəri ilə', 'warn')}${statCard('Ümumi itki', money(l.total_count_loss + l.voided_cooked_cost))}</div>
        <div class="card table-wrap"><p class="muted">Resept üzrə gözlənilən sərfiyyatla faktiki anbar qalığı arasındakı fərq. Sərfiyyatın 3%-dən çoxu adətən diqqət tələb edir.</p><table><tr><th>Məhsul</th><th class="num">Çatışmayan</th><th class="num">Dəyər</th><th class="num">Satışa sərf</th><th class="num">İtki faizi</th></tr>${l.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="num">${num(-i.qty, 3)} ${esc(i.unit)}</td><td class="num bad">${money(i.value)}</td><td class="num">${num(i.used, 1)} ${esc(i.unit)}</td><td class="num ${i.pct > 5 ? 'bad' : i.pct > 3 ? 'warn' : ''}">${i.pct === null ? '—' : num(i.pct, 1) + '%'}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">İtki qeydə alınmayıb</td></tr>'}</table></div>`;
    },
    async menu(b) {
      const rows = await GET('/analytics/menu');
      const cls = { star: 'good', plow: 'info', puzzle: 'warn', dog: 'bad' };
      b.innerHTML = `<div class="card table-wrap"><p class="muted">Menu engineering: hər yemək satış sayına və porsiyadan qazanca görə 4 qrupa bölünür.</p><table><tr><th>Yemək</th><th class="num">Satılıb</th><th class="num">Qiymət</th><th class="num">Maya</th><th class="num">Marja</th><th class="num">Qazanc</th><th>Qrup</th><th>Tövsiyə</th></tr>${rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="num">${num(r.sold, 0)}</td><td class="num">${money(r.price)}</td><td class="num">${money(r.cost)}</td><td class="num">${num(r.margin_pct, 0)}%</td><td class="num">${money(r.profit)}</td><td><span class="pill ${cls[r.class]}">${esc(r.label)}</span></td><td class="small">${esc(r.advice)}</td></tr>`).join('')}</table></div>`;
    },
    async forecast(b) {
      const f = await GET('/analytics/forecast');
      b.innerHTML = `<div class="grid g2"><div class="card"><h2>${esc(f.weekday)}, ${f.date}</h2><p>Gözlənilən satış: <b>${money(f.expected_revenue)}</b></p>${hbars(f.items.slice(0, 12).map((i) => ({ label: i.name, value: i.expected })), (v) => `~${v} porsiya`)}</div>
        <div class="card"><h2>Alış siyahısı</h2>${f.shopping.map((s) => `<div class="spread" style="padding:5px 0;border-bottom:1px solid var(--border)"><span>${esc(s.name)}</span><b>${num(s.buy, 1)} ${esc(s.unit)} · ~${money(s.est_cost)}</b></div>`).join('') || '<div class="empty">Anbar kifayətdir</div>'}</div></div>`;
    },
  };
  const show = (k) => views[k]($('#body')).catch((e) => toast(e.message, 'err'));
  tabs($('#tb'), [['radar', 'Oğurluq radarı'], ['losses', 'İtki detektoru'], ['menu', 'Menyu analizi'], ['forecast', 'Proqnoz']], 'radar', show);
  show('radar');
});

/* ===== Rezervlər ===== */
page('reservations', 'Rezervlər', ['owner', 'manager', 'cashier', 'waiter'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>Rezervlər</h1><button class="btn primary" id="b-new">+ Yeni rezerv</button></div><div class="card table-wrap" id="list"></div>`;
  const load = async () => {
    const rows = await GET('/reservations');
    const st = { confirmed: ['Təsdiqli', 'info'], arrived: ['Gəldi', 'good'], cancelled: ['Ləğv', 'bad'], noshow: ['Gəlmədi', 'warn'] };
    $('#list').innerHTML = `<table><tr><th>Vaxt</th><th>Ad</th><th>Telefon</th><th class="num">Nəfər</th><th>Masa</th><th>Qeyd</th><th>Status</th><th></th></tr>${rows.map((r) => `<tr><td class="nowrap"><b>${r.at.slice(5, 16)}</b></td><td>${esc(r.name)}</td><td>${esc(r.phone)}</td><td class="num">${r.guests}</td><td>${esc(r.table_name || '—')}</td><td class="small">${esc(r.note)}</td><td><span class="pill ${st[r.status]?.[1]}">${st[r.status]?.[0]}</span></td>
      <td class="nowrap">${r.status === 'confirmed' ? `<button class="btn sm" data-r="${r.id}" data-s="arrived">Gəldi</button> <button class="btn sm" data-r="${r.id}" data-s="noshow">Gəlmədi</button> <button class="btn sm danger" data-r="${r.id}" data-s="cancelled">Ləğv</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Yaxın 2 həftədə rezerv yoxdur</td></tr>'}</table>`;
    $$('[data-r]').forEach((b) => b.onclick = async () => { await api('PATCH', `/reservations/${b.dataset.r}`, { status: b.dataset.s }); load(); });
  };
  $('#b-new').onclick = () => prompt2('Yeni rezerv', [
    { name: 'name', label: 'Ad', required: true }, { name: 'phone', label: 'Telefon' }, { name: 'guests', label: 'Nəfər', type: 'number', value: 2 },
    { name: 'at', label: 'Tarix və saat', type: 'datetime-local', required: true, value: `${today()}T19:00` },
    { name: 'table_id', label: 'Masa', type: 'select', options: [{ value: '', label: '—' }, ...App.boot.tables.map((t) => ({ value: t.id, label: `${t.name} (${t.zone}, ${t.seats} yer)` }))] },
    { name: 'note', label: 'Qeyd', placeholder: 'məs. ad günü, tort gətirəcəklər' },
  ], async (f) => { await POST('/reservations', { ...f, table_id: Number(f.table_id) || null }); toast('Rezerv yazıldı', 'ok'); load(); });
  await load();
});

/* ===== Müştərilər və rəylər ===== */
page('customers', 'Müştərilər və rəylər', ['owner', 'manager', 'cashier', 'accountant'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>Müştərilər və rəylər</h1></div><div class="tabs" id="tb"></div><div id="body"></div>`;
  const views = {
    async cust(b) {
      const rows = await GET('/customers');
      b.innerHTML = `<div class="card table-wrap"><p class="small muted">Müştəri ödəniş zamanı telefon nömrəsini desə, avtomatik qeydə alınır və hər alışdan bonus toplayır.</p><table><tr><th>Ad</th><th>Telefon</th><th class="num">Ziyarət</th><th class="num">Ümumi xərc</th><th class="num">Bonus</th></tr>${rows.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.phone)}</td><td class="num">${c.visits}</td><td class="num">${money(c.total_spent)}</td><td class="num">${money(c.bonus)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Müştəri yoxdur</td></tr>'}</table></div>`;
    },
    async fb(b) {
      const rows = ['owner', 'manager', 'accountant'].includes(App.user.role) ? await GET('/feedback') : [];
      const avg = rows.length ? rows.reduce((x, r) => x + r.rating, 0) / rows.length : 0;
      b.innerHTML = `<div class="grid g3 mb">${statCard('Orta reytinq', rows.length ? num(avg, 1) + ' / 5' : '—')}${statCard('Rəy sayı', rows.length)}${statCard('Mənfi rəylər (≤3)', rows.filter((r) => r.rating <= 3).length, '', 'warn')}</div>
        <div class="card table-wrap"><table><tr><th>Tarix</th><th>Masa</th><th>Ofisiant</th><th class="num">Reytinq</th><th>Rəy</th></tr>${rows.map((r) => `<tr><td class="nowrap">${r.created_at.slice(0, 16)}</td><td>${esc(r.table_name || '—')}</td><td>${esc(r.waiter_name || '—')}</td><td class="num ${r.rating <= 3 ? 'bad' : 'good'}">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</td><td>${esc(r.text)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Rəy yoxdur</td></tr>'}</table></div>`;
    },
  };
  const show = (k) => views[k]($('#body')).catch((e) => toast(e.message, 'err'));
  tabs($('#tb'), [['cust', 'Müştərilər (loyallıq)'], ['fb', 'Müştəri rəyləri']], 'cust', show);
  show('cust');
});

/* ===== Jurnal ===== */
page('audit', 'Əməliyyat jurnalı', ['owner'], async (main) => {
  const rows = await GET('/audit');
  const A = { login: 'Sistemə giriş', 'order.open': 'Masa açdı', 'order.send': 'Mətbəxə göndərdi', 'order.pay': 'Hesab bağladı', 'order.discount': 'Endirim', 'item.void': 'Məhsul ləğvi', 'order.void': 'Sifariş ləğvi', 'order.move': 'Masa köçürdü', 'cash.open': 'Kassa açdı', 'cash.close': 'Kassa bağladı', 'expense.add': 'Xərc', 'purchase.add': 'Mal qəbulu', 'stock.count': 'İnventarizasiya', 'settings.save': 'Ayarlar', 'staff.save': 'İşçi məlumatı', 'menu.save': 'Menyu', 'menu.delete': 'Menyudan sildi', 'menu.template': 'Menyu şablonu', 'approval.approved': 'Təsdiqlədi', 'approval.rejected': 'Rədd etdi' };
  main.innerHTML = `<div class="topbar"><h1>Əməliyyat jurnalı</h1><span class="muted small">Hər əməliyyat izlənir, heç nə izsiz silinmir</span></div><div class="card table-wrap"><table><tr><th>Vaxt</th><th>İstifadəçi</th><th>Əməliyyat</th><th>Təfərrüat</th></tr>${rows.map((r) => `<tr><td class="nowrap">${r.created_at.slice(5, 19)}</td><td>${esc(r.user_name || 'Telegram / sistem')}</td><td>${esc(A[r.action] || r.action)}</td><td class="small muted" style="max-width:420px;overflow-wrap:anywhere">${esc(r.details)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Boşdur</td></tr>'}</table></div>`;
});

/* ===== Ayarlar ===== */
page('settings', 'Ayarlar', ['owner'], async (main) => {
  const d = await GET('/settings');
  const s = d.settings, tg = d.telegram;
  main.innerHTML = `<div class="topbar"><h1>Ayarlar</h1></div>
    <div class="card mb"><h2>Telefon və planşetlərdən qoşulmaq</h2><p class="small muted">Cihaz bu kompüterlə eyni Wi-Fi şəbəkəsində olmalıdır. Brauzerdə bu ünvanlardan birini açın:</p>
      <div class="row">${(d.lan || []).map((u) => `<code style="font-size:15px">${esc(u)}</code>`).join(' ') || '<span class="muted">Şəbəkə tapılmadı</span>'}</div></div>
    <div class="grid g2">
    <div class="card"><h2>Ümumi</h2><form id="f-gen">
      <label class="f"><span>Müəssisənin adı</span><input name="restaurant_name" value="${esc(s.restaurant_name)}"></label>
      <label class="f"><span>Müəssisənin növü</span><select name="business_type">${[['restaurant', 'Restoran'], ['cafe', 'Kafe'], ['coffee', 'Kofe şop']].map(([k, n]) => `<option value="${k}" ${s.business_type === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="grid g2"><label class="f"><span>Valyuta</span><input name="currency" value="${esc(s.currency)}"></label><label class="f"><span>Xidmət haqqı (%)</span><input name="service_pct" type="number" step="0.1" value="${esc(s.service_pct)}"></label>
      <label class="f"><span>Müştəri bonusu (%)</span><input name="bonus_pct" type="number" step="0.1" value="${esc(s.bonus_pct)}"></label><label class="f"><span>Təsdiq tələb edən endirim (%)-dən çox</span><input name="discount_approval_pct" type="number" value="${esc(s.discount_approval_pct)}"></label>
      <label class="f"><span>Gecikməyə dözümlülük (dəq)</span><input name="late_tolerance_min" type="number" value="${esc(s.late_tolerance_min)}"></label><label class="f"><span>Mətbəx gecikmə həddi (dəq)</span><input name="kitchen_delay_min" type="number" value="${esc(s.kitchen_delay_min)}"></label>
      <label class="f"><span>"Böyük hesab" bildirişi (${esc(s.currency)}-dən çox)</span><input name="big_order_amount" type="number" value="${esc(s.big_order_amount)}"></label><label class="f"><span>Gündəlik hesabat saatı</span><input name="daily_report_time" type="time" value="${esc(s.daily_report_time)}"></label></div>
      <label class="f"><span>Ləğv üçün rəhbər təsdiqi</span><select name="void_needs_approval"><option value="1">Bəli, mətbəxə gedən məhsulun ləğvi təsdiq tələb edir</option><option value="0" ${s.void_needs_approval === '0' ? 'selected' : ''}>Xeyr</option></select></label>
      <label class="f"><span>Hər bağlanan hesab Telegram-a gəlsin</span><select name="notify_every_order"><option value="0">Xeyr, yalnız böyük hesablar</option><option value="1" ${s.notify_every_order === '1' ? 'selected' : ''}>Bəli, hamısı (masa çağırışları da)</option></select></label>
      <button class="btn primary">Yadda saxla</button></form></div>
    <div><div class="card"><div class="spread"><h2>Telegram</h2><span class="pill ${tg.connected ? 'good' : 'bad'}">${tg.connected ? `qoşulub: @${esc(tg.bot)}` : 'qoşulmayıb'}</span></div>
      ${tg.connected ? `<div class="card mb" style="background:var(--surface-2);text-align:center"><b>Rəhbəri qoşmaq üçün:</b> telefonda bu QR kodu skan edin və ya linkə basın, sonra Telegram-da <b>Start</b> düyməsini basın.
        <div id="tg-qr" style="width:180px;height:180px;margin:12px auto;background:#fff;padding:8px;border-radius:8px"></div>
        <div class="row" style="justify-content:center"><a class="btn primary" href="https://t.me/${esc(tg.bot)}?start=${esc(tg.link_code)}" target="_blank">Telegram-da aç</a><button type="button" class="btn" id="tg-copy">Linki kopyala</button></div>
        <div class="small muted mt">Link: https://t.me/${esc(tg.bot)}?start=${esc(tg.link_code)}<br>Bu linki sahibə, menecerə və ortaqlara WhatsApp ilə göndərə bilərsiniz. Hər biri bir dəfə Start basır.</div></div>` : ''}
      <ol class="steps">${tg.connected ? '' : '<li>Telegram-da <b>@BotFather</b> botunu açın, <code>/newbot</code> yazın, ad verin (bu, hər restoran üçün <b>bir dəfə</b> edilir).</li><li>BotFather-in verdiyi <b>token</b>-i aşağıya yapışdırın və yadda saxlayın.</li><li>Sonra burada QR kod görünəcək: rəhbər onu skan edib Start basır.</li>'}<li>Qoşulandan sonra bütün bildirişlər avtomatik gəlir, başqa heç nə etmək lazım deyil.</li></ol>
      <form id="f-tg"><label class="f"><span>Bot token</span><input name="telegram_token" value="${esc(s.telegram_token)}" placeholder="123456789:AA..."></label>
      <div class="small muted mb">Qoşulmuş çatlar: <b>${tg.chats}</b></div><div class="row"><button class="btn primary">Yadda saxla</button><button type="button" class="btn" id="tg-test">Test bildirişi</button><button type="button" class="btn" id="tg-code">Yeni qoşulma kodu</button><button type="button" class="btn danger" id="tg-clear">Çatları sıfırla</button></div></form></div>
    <div class="card mt"><div class="spread"><h2>AI (Claude)</h2><span class="pill ${d.ai ? 'good' : 'warn'}">${d.ai ? 'aktiv' : 'aktiv deyil'}</span></div>
      <p class="small muted">AI sual-cavab, qaimə şəklini oxuma və gündəlik şərh üçün lazımdır. Açarı <a href="https://console.anthropic.com" target="_blank">console.anthropic.com</a> saytından alın. Oğurluq radarı, itki detektoru, proqnoz və menyu analizi AI açarı olmadan da işləyir.</p>
      <form id="f-ai"><label class="f"><span>Anthropic API açarı</span><input name="anthropic_api_key" value="${esc(s.anthropic_api_key)}" placeholder="sk-ant-..."></label>
      <label class="f"><span>Model</span><input name="ai_model" value="${esc(s.ai_model)}"></label><button class="btn primary">Yadda saxla</button></form></div></div></div>`;
  const save = (id) => $(id).addEventListener('submit', async (e) => { e.preventDefault(); await run(() => POST('/settings', Object.fromEntries(new FormData(e.target))), 'Yadda saxlanıldı'); App.boot = await GET('/bootstrap'); PAGES.find((p) => p.id === 'settings').render(main); });
  save('#f-gen'); save('#f-tg'); save('#f-ai');
  $('#tg-test').onclick = () => run(() => POST('/settings/telegram-test'), 'Göndərildi');
  if (tg.connected) {
    const link = `https://t.me/${tg.bot}?start=${tg.link_code}`;
    $('#tg-copy').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link kopyalandı', 'ok'); } catch { prompt2('Linki kopyalayın', [{ name: 'l', label: 'Link', value: link }], async () => {}); } };
    loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js').then(() => new QRCode($('#tg-qr'), { text: link, width: 164, height: 164 })).catch(() => { $('#tg-qr').outerHTML = '<p class="small muted">QR kod yüklənmədi (internet?). Linkdən istifadə edin.</p>'; });
  }
  $('#tg-code').onclick = async () => { await POST('/settings/new-link-code'); PAGES.find((p) => p.id === 'settings').render(main); };
  $('#tg-clear').onclick = () => confirm2('Bütün qoşulmuş Telegram çatları silinsin? Bildirişlər dayanacaq.', async () => { await POST('/settings', { telegram_chats: '' }); PAGES.find((p) => p.id === 'settings').render(main); });
});

/* ---------- Giriş ekranı ---------- */
function renderLogin() {
  App.timers.forEach(clearInterval); App.timers = [];
  let pin = '';
  $('#app').innerHTML = `<div class="login"><div class="box"><div style="text-align:center"><img src="icon.svg" alt="" class="login-mark"><div class="login-word">Resto<span class="pult">Pult</span></div><div class="muted small">Restoran və kafe idarəetmə sistemi</div></div>
    <div class="pin-dots">${'<span></span>'.repeat(4)}</div><div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '←'].map((k) => `<button data-k="${k}">${k}</button>`).join('')}</div>
    <button class="btn primary block lg mt" id="go">Daxil ol</button>
    <div class="grid g2 mt"><button class="btn" id="cin">Gəldim (növbə)</button><button class="btn" id="cout">Getdim (növbə)</button></div>
    <p class="small muted" style="text-align:center;margin-bottom:0">Demo: Sahib 1111 · Menecer 2222 · Kassir 3333 · Ofisiant 4444 · Aşpaz 6666 · Anbardar 7777 · Mühasib 8888</p></div></div>`;
  const draw = () => $$('.pin-dots span').forEach((s, i) => s.classList.toggle('on', i < pin.length));
  const press = (k) => { if (k === 'C') pin = ''; else if (k === '←') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k; draw(); };
  $$('.pinpad button').forEach((b) => b.onclick = () => press(b.dataset.k));
  const keyh = (e) => { if (!$('.pinpad')) return document.removeEventListener('keydown', keyh); if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('←'); else if (e.key === 'Enter') login(); };
  document.addEventListener('keydown', keyh);
  const login = async () => { try { const r = await POST('/login', { pin }); localStorage.rpToken = r.token; document.removeEventListener('keydown', keyh); history.replaceState(null, '', location.pathname); await start(); } catch (e) { pin = ''; draw(); toast(e.message, 'err'); } };
  $('#go').onclick = login;
  const clock = async (action) => { if (!pin) return toast('Əvvəlcə PIN daxil edin', 'err'); try { const r = await POST('/clock', { pin, action }); toast(r.message, 'ok'); } catch (e) { toast(e.message, 'err'); } pin = ''; draw(); };
  $('#cin').onclick = () => clock('in'); $('#cout').onclick = () => clock('out');
}
function logoutLocal() { delete localStorage.rpToken; App.user = null; renderLogin(); }

/* ---------- Naviqasiya ---------- */
const DEFAULT_PAGE = { owner: 'dashboard', manager: 'dashboard', accountant: 'finance', cashier: 'floor', waiter: 'floor', chef: 'kitchen', storekeeper: 'stock' };
function renderShell() {
  const pages = PAGES.filter((p) => p.roles.includes(App.user.role));
  $('#app').innerHTML = `<div class="layout"><header class="appbar" id="appbar">
      <div class="top-row"><button class="btn sm burger" id="burger" aria-label="Menyu" aria-expanded="false">☰ Menyu</button><div class="brand"><img src="icon.svg" alt="" class="brand-mark"><span>Resto<span class="pult">Pult</span></span><small>${esc(App.boot.restaurant)}</small></div>
        <div class="top-user"><span><b>${esc(App.user.name)}</b> <span class="role">· ${ROLE[App.user.role]}</span></span><button class="btn sm" id="logout">Çıxış</button></div></div>
      <nav class="nav" id="nav">${pages.map((p) => `<a href="#${p.id}" data-p="${p.id}"><span>${esc(p.title)}</span>${p.badge ? `<span class="badge" id="badge-${p.badge}" style="display:none"></span>` : ''}</a>`).join('')}</nav></header>
    <main class="main" id="main"></main></div>`;
  $('#logout').onclick = async () => { try { await POST('/logout'); } catch {} logoutLocal(); };
  const setOpen = (on) => { $('#appbar').classList.toggle('open', on); $('#burger').setAttribute('aria-expanded', String(on)); };
  $('#burger').onclick = () => setOpen(!$('#appbar').classList.contains('open'));
  $('#nav').addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  $('#main').addEventListener('click', () => setOpen(false));
}
async function route() {
  if (!App.user) return;
  App.timers.forEach(clearInterval); App.timers = []; closeModal();
  const [id, arg] = (location.hash.slice(1) || DEFAULT_PAGE[App.user.role]).split('/');
  const main = $('#main');
  $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.p === (id === 'order' ? 'floor' : id)));
  try {
    if (id === 'order' && ['owner', 'manager', 'cashier', 'waiter'].includes(App.user.role)) return await renderOrder(main, arg);
    const p = PAGES.find((x) => x.id === id && x.roles.includes(App.user.role)) || PAGES.find((x) => x.id === DEFAULT_PAGE[App.user.role]);
    main.innerHTML = '<div class="empty">Yüklənir...</div>';
    await p.render(main);
  } catch (e) { main.innerHTML = `<div class="card bad">${esc(e.message)}</div>`; }
}
async function refreshBadges() {
  if (!['owner', 'manager'].includes(App.user?.role)) return;
  try { const a = await GET('/approvals'); const n = a.filter((x) => x.status === 'pending').length; const b = $('#badge-approvals'); if (b) { b.textContent = n; b.style.display = n ? '' : 'none'; } } catch {}
}
async function start() {
  try { App.user = await GET('/me'); App.boot = await GET('/bootstrap'); App.skew = new Date(App.boot.server_now.replace(' ', 'T')) - Date.now(); } catch { return renderLogin(); }
  renderShell(); route(); refreshBadges();
  if (!App.badgeTimer) App.badgeTimer = setInterval(refreshBadges, 15000);
}
// Başlanğıc app3.js-in sonundadır
