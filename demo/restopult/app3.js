/* RestoPult - veb panel (3-cü hissə: böyümə paketi — satış artımı, filiallar, marketinq, aksiyalar, idxal, foto, ayarlar) */
'use strict';

// Səhifəni naviqasiyada müəyyən yerə qoymaq
function pageAt(afterId, id, title, roles, render, badge) {
  page(id, title, roles, render, badge);
  const p = PAGES.pop();
  const i = PAGES.findIndex((x) => x.id === afterId);
  PAGES.splice(i < 0 ? PAGES.length : i + 1, 0, p);
}
const DAYS_AZ = [['1', 'B.e.'], ['2', 'Ç.a.'], ['3', 'Çər.'], ['4', 'C.a.'], ['5', 'Cümə'], ['6', 'Şən.'], ['0', 'Bazar']];
const daysLabel = (s) => { const d = String(s || '').split(','); return d.length === 7 ? 'Hər gün' : DAYS_AZ.filter(([k]) => d.includes(k)).map(([, n]) => n).join(', '); };
async function copyText(text) { try { await navigator.clipboard.writeText(text); toast('Kopyalandı', 'ok'); } catch { prompt2('Kopyalayın', [{ name: 'x', label: 'Mətn', type: 'textarea', value: text }], async () => {}); } }
const fileToB64 = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
// Böyük şəkli göndərməzdən əvvəl kiçildir (JPEG, ən çox 1600px)
async function shrinkImage(file, max = 1600) {
  if (!/^image\//.test(file.type)) throw new Error('Şəkil faylı seçin');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { image: c.toDataURL('image/jpeg', 0.86).split(',')[1], media_type: 'image/jpeg' };
  } finally { URL.revokeObjectURL(url); }
}

/* ===== Satış artımı: sistemin restorana qazandırdığı ===== */
pageAt('dashboard', 'growth', 'Satış artımı', ['owner', 'manager', 'accountant'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>Satış artımı</h1><div id="pp"></div></div><div id="g-body"><div class="empty">Yüklənir...</div></div>`;
  const load = async (a, b) => {
    const g = await GET(`/growth?from=${a}&to=${b}`);
    const card = (title, value, sub, hint) => `<div class="card"><div class="label small muted" style="text-transform:uppercase;letter-spacing:.04em">${esc(title)}</div><div style="font-size:24px;font-weight:700;margin:4px 0">${value}</div><div class="small">${sub}</div>${hint ? `<div class="small muted mt">${hint}</div>` : ''}</div>`;
    $('#g-body').innerHTML = `
      <div class="card mb growth-hero"><div class="small" style="opacity:.85">Bu dövrdə RestoPult funksiyalarının gətirdiyi əlavə gəlir</div><div class="big">${money(g.extra_revenue)}</div>
        <div class="small" style="opacity:.85">Tövsiyələr (upsell) + QR menyudan sifarişlər + kampaniyadan qayıdan müştərilərin xərcləri</div></div>
      <div class="grid g3">
        ${card('Tövsiyədən əlavə satış', money(g.upsell.amount), `${num(g.upsell.qty, 0)} məhsul, ${g.upsell.orders} çekdə`, 'Ofisiant sifariş ekranında "Tez-tez birlikdə alınır" tövsiyəsini basanda yazılır.')}
        ${card('QR menyudan sifariş', money(g.qr.amount), `${g.qr.accepted} qəbul, ${g.qr.rejected} rədd, cəmi ${g.qr.requests} sorğu`, App.boot.qr_ordering ? 'Müştəri masadakı QR ilə özü sifariş verir.' : 'QR sifariş söndürülüb: Ayarlar → Zal funksiyaları.')}
        ${card('Kampaniyadan qayıdanlar', money(g.campaigns.amount), `${g.campaigns.sent} mesaj göndərilib, ${g.campaigns.returned} müştəri 14 gün ərzində qayıdıb`, 'Marketinq bölməsindən WhatsApp ilə göndərilən mesajlar.')}
        ${card('Aksiyalarla satış', money(g.promo.amount), `${num(g.promo.qty, 0)} məhsul, verilən endirim ${money(g.promo.discount_given)}`, 'Happy hour və boş saat aksiyaları.')}
        ${card('Google rəyləri', `${g.reviews.google_clicks}`, `Google-a yönləndirilən razı müştəri · orta reytinq ${g.reviews.total ? num(g.reviews.avg, 1) + '/5' : '—'}`, g.reviews.enabled ? `${g.reviews.bad} mənfi rəy Google-a yox, yalnız rəhbərə getdi.` : 'Ayarlar → Rəy filtri bölməsində Google rəy linkini yazın.')}
        ${card('Bonus kartlı satış', money(g.loyalty.amount), `${g.loyalty.orders} çek müştəri kartı ilə`, 'Telefon nömrəsi ilə tanınan, bonus toplayan müştərilər.')}
      </div>`;
  };
  periodPicker($('#pp'), (a, b) => load(a, b).catch((e) => toast(e.message, 'err')), '30');
});

/* ===== Filiallar (mərkəz paneli) ===== */
pageAt('growth', 'branches', 'Filiallar', ['owner', 'manager', 'accountant'], async (main) => {
  const isOwner = App.user.role === 'owner';
  main.innerHTML = `<div class="topbar"><h1>Filiallar</h1><div class="row"><div id="pp"></div>${isOwner ? '<button class="btn primary" id="b-add">+ Filial qoş</button>' : ''}</div></div><div id="b-body"><div class="empty">Yüklənir...</div></div>`;
  let range = [today(), today()];
  const load = async () => {
    const d = await GET(`/branches?from=${range[0]}&to=${range[1]}`);
    const t = d.total;
    const rows = d.branches.map((b) => b.ok ? `<tr><td><b>${esc(b.name)}</b>${b.self ? ' <span class="pill info">bu filial</span>' : ''}</td><td class="num">${money(b.data.revenue)}</td><td class="num">${b.data.orders}</td><td class="num">${money(b.data.avg_check)}</td><td class="num">${money(b.data.expenses)}</td><td class="num ${b.data.profit >= 0 ? 'good' : 'bad'}">${money(b.data.profit)}</td>
        <td class="num">${b.data.open_orders}/${b.data.tables_total}</td><td>${b.data.cash_open ? '<span class="pill good">açıq</span>' : '<span class="pill">bağlı</span>'}</td><td class="num ${b.data.risks_high ? 'bad' : ''}">${b.data.risks_high || 0}</td>
        <td class="nowrap">${!b.self && isOwner ? `<button class="btn sm danger" data-del="${b.id}">Sil</button>` : ''}</td></tr>`
      : `<tr><td><b>${esc(b.name)}</b></td><td colspan="8"><span class="pill bad">əlaqə yoxdur</span> <span class="small muted">${esc(b.error)}</span></td><td>${isOwner ? `<button class="btn sm danger" data-del="${b.id}">Sil</button>` : ''}</td></tr>`).join('');
    $('#b-body').innerHTML = `
      <div class="grid g4 mb">${statCard('Bütün filiallar: satış', money(t.revenue), `${t.orders} çek`)}${statCard('Orta çek', money(t.avg_check))}${statCard('Nəticə (satış - xərc)', money(t.profit), '', t.profit >= 0 ? 'good' : 'bad')}${statCard('Yüksək risk siqnalı', t.risks_high, d.offline ? `${d.offline} filialla əlaqə yoxdur` : 'bütün filiallar onlayndır', t.risks_high ? 'bad' : '')}</div>
      <div class="card table-wrap mb"><table><tr><th>Filial</th><th class="num">Satış</th><th class="num">Çek</th><th class="num">Orta çek</th><th class="num">Xərc</th><th class="num">Nəticə</th><th class="num">Açıq masa</th><th>Kassa</th><th class="num">Risk</th><th></th></tr>${rows}</table></div>
      <div class="grid g2">
        <div class="card">${d.branches.filter((b) => b.ok).length > 1 ? `<h2>Satış müqayisəsi</h2>${hbars(d.branches.filter((b) => b.ok).map((b) => ({ label: b.name, value: b.data.revenue })))}` : '<h2>Necə işləyir</h2>'}
          <p class="small muted">Hər filialda RestoPult ayrıca işləyir. Mərkəz (bu panel) filiallardan yalnız hesabat rəqəmlərini oxuyur: satış, çek, kassa, risk siqnalları. Telegram-da <code>/filiallar</code> əmri ilə də baxmaq olar.</p></div>
        ${isOwner ? `<div class="card"><h2>Bu filialın açarı</h2><p class="small muted">Bu restoranı başqa (mərkəz) paneldən izləmək üçün orada "Filial qoş" basın, bu serverin ünvanını və aşağıdakı açarı yazın. Açarı yalnız etibar etdiyiniz şəxsə verin.</p>
          <div class="row"><code id="my-key" style="font-size:13px;overflow-wrap:anywhere">${esc(d.my_key || '')}</code></div>
          <div class="row mt"><button class="btn sm" id="b-copy">Kopyala</button><button class="btn sm danger" id="b-newkey">Yeni açar yarat</button></div>
          <p class="small muted mt">Bu serverin ünvanı: <code>${esc(location.origin)}</code></p></div>` : ''}
      </div>`;
    $$('[data-del]').forEach((x) => x.onclick = () => confirm2('Filial mərkəz panelindən silinsin? (Filialın özündə heç nə dəyişmir)', async () => { await api('DELETE', `/branches/${x.dataset.del}`); load(); }, 'Sil'));
    if (isOwner) {
      $('#b-copy').onclick = () => copyText(d.my_key);
      $('#b-newkey').onclick = () => confirm2('Yeni açar yaradılsın? Köhnə açarla qoşulmuş mərkəz paneli bu filialı görməyəcək.', async () => { await POST('/branches/new-key'); load(); }, 'Yarat');
    }
  };
  periodPicker($('#pp'), (a, b) => { range = [a, b]; load().catch((e) => toast(e.message, 'err')); });
  if (isOwner) $('#b-add').onclick = () => prompt2('Filial qoş', [
    { name: 'name', label: 'Filialın adı', required: true, placeholder: 'məs. Nərimanov filialı' },
    { name: 'url', label: 'Filialın ünvanı', required: true, placeholder: 'https://filial2.restopult.az' },
    { name: 'api_key', label: 'Filialın açarı (filialda: Filiallar → Bu filialın açarı)', required: true },
  ], async (f) => { const r = await POST('/branches', f); toast(r.connected ? 'Filial qoşuldu' : 'Yadda saxlanıldı', 'ok'); load(); }, 'Qoş');
});

/* ===== Marketinq ===== */
pageAt('customers', 'marketing', 'Marketinq', ['owner', 'manager'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>Marketinq</h1><span class="small muted">Müştəri bazanızla işləyin: ad günləri, geri qaytarma, VIP, reels</span></div><div class="tabs" id="tb"></div><div id="body"></div>`;
  const ov = await GET('/marketing');
  const TABS = [...ov.overview.map((o) => [o.kind, `${o.title.split(' (')[0]} (${o.count})`]), ['reels', 'Reels ssenarisi (AI)'], ['settings', 'Ayarlar']];
  const segView = async (b, kind) => {
    const s = await GET(`/marketing/${kind}`);
    b.innerHTML = `<div class="grid g3 mb"><div class="card" style="grid-column:span 2"><h2>${esc(s.title)}</h2>
        <p class="small muted">"WhatsApp" düyməsi telefonunuzda və ya kompüterinizdə WhatsApp-ı hazır mesajla açır, siz yalnız "Göndər" basırsınız. Göndərilənlər işarələnir ki, eyni müştəriyə 30 gün ərzində təkrar yazmayasınız.</p>
        <div class="table-wrap"><table><tr><th>Müştəri</th><th>Telefon</th><th>${kind === 'birthday' ? 'Ad günü' : 'Son gəliş'}</th><th class="num">Xərcləyib</th><th class="num">Bonus</th><th></th></tr>
        ${s.rows.map((r) => `<tr><td><b>${esc(r.name)}</b><div class="small muted">${r.visits} ziyarət</div></td><td class="nowrap">${esc(r.phone)}</td>
          <td class="nowrap">${kind === 'birthday' ? `${esc(String(r.birthday).slice(5))} ${r.days_to_birthday === 0 ? '<span class="pill good">bu gün</span>' : `<span class="small muted">${r.days_to_birthday} gün sonra</span>`}` : r.last_visit ? `${esc(r.last_visit.slice(0, 10))} <span class="small muted">(${r.days_since} gün)</span>` : '—'}</td>
          <td class="num">${money(r.total_spent)}</td><td class="num">${money(r.bonus)}</td>
          <td class="nowrap">${r.wa_link ? `<button class="btn sm ${r.sent_at ? '' : 'success'}" data-wa="${r.id}">${r.sent_at ? 'Yenə göndər' : 'WhatsApp'}</button>` : '<span class="small muted">telefon yoxdur</span>'}${r.sent_at ? `<div class="small muted">göndərilib ${esc(r.sent_at.slice(5, 16))}</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Bu seqmentdə hazırda müştəri yoxdur</td></tr>'}</table></div></div>
      <div class="card"><h2>Mesaj şablonu</h2><textarea id="tpl" rows="7">${esc(s.template)}</textarea>
        <p class="small muted">Dəyişənlər: <code>{ad}</code> müştərinin adı, <code>{restoran}</code>, <code>{bonus}</code> bonus balansı, <code>{gun}</code> neçə gündür gəlmir.</p><button class="btn primary" id="tpl-save">Şablonu saxla</button></div></div>`;
    $('#tpl-save').onclick = async () => { await run(() => POST('/marketing/template', { kind, template: $('#tpl').value }), 'Saxlanıldı'); segView(b, kind); };
    $$('[data-wa]').forEach((x) => x.onclick = async () => {
      const r = s.rows.find((y) => y.id == x.dataset.wa);
      window.open(r.wa_link, '_blank', 'noopener');
      await POST('/marketing/log', { kind, customer_id: r.id, message: r.message }).catch(() => {});
      x.classList.remove('success'); x.textContent = 'Göndərildi';
    });
  };
  const views = {
    async reels(b) {
      const menu = await GET('/menu');
      b.innerHTML = `<div class="grid g3"><div class="card"><h2>Reels / TikTok ssenarisi</h2>
        <p class="small muted">AI satış məlumatlarına baxıb yeməyiniz üçün saniyə-saniyə ssenari, hər səhnəyə ingiliscə video prompt, caption və hashtag hazırlayır. Məhsul seçməsəniz, son 2 həftənin "ulduz" yeməyi götürülür. Hər bazar ertəsi avtomatik ideya Telegram-a da gəlir.</p>
        <label class="f"><span>Məhsul</span><select id="r-item"><option value="">Avtomatik (ən yaxşı satılan)</option>${menu.items.filter((i) => i.active).map((i) => `<option value="${i.id}">${esc(i.name)}</option>`).join('')}</select></label>
        <label class="f"><span>Müddət</span><select id="r-dur"><option value="15">15 saniyə</option><option value="20">20 saniyə</option><option value="30">30 saniyə</option></select></label>
        <label class="f"><span>İdeya (istəyə görə)</span><textarea id="r-idea" rows="3" placeholder="məs. axşam ailə şam yeməyi, sıcaq atmosfer"></textarea></label>
        <button class="btn primary block" id="r-go" ${App.boot.ai ? '' : 'disabled'}>Ssenari hazırla</button>${App.boot.ai ? '' : '<p class="small warn">AI aktiv deyil (Ayarlar → AI).</p>'}</div>
        <div class="card" style="grid-column:span 2"><div class="spread"><h2 id="r-title">Nəticə</h2><button class="btn sm" id="r-copy" style="display:none">Kopyala</button></div><div id="r-out" class="ai-answer muted">Ssenari burada görünəcək.</div></div></div>`;
      $('#r-go').onclick = async () => {
        $('#r-out').textContent = 'AI ssenari yazır (20-40 saniyə)...'; $('#r-go').disabled = true;
        try {
          const r = await POST('/marketing/reels', { menu_item_id: $('#r-item').value || null, duration: Number($('#r-dur').value), idea: $('#r-idea').value });
          $('#r-title').textContent = `${r.item.name} · ${r.duration} san.`; $('#r-out').classList.remove('muted'); $('#r-out').textContent = r.script;
          $('#r-copy').style.display = ''; $('#r-copy').onclick = () => copyText(r.script);
        } catch (e) { $('#r-out').textContent = e.message; } finally { $('#r-go').disabled = false; }
      };
    },
    async settings(b) {
      const can = App.user.role === 'owner';
      b.innerHTML = `<div class="card" style="max-width:560px"><h2>Avtomatlaşdırma</h2>
        <label class="f"><span>Ad günü bonusu (${esc(cur())}) — ad günü səhəri müştərinin bonus balansına avtomatik yazılır (0 = söndürülüb)</span><input id="m-bb" type="number" step="0.5" min="0" value="${ov.birthday_bonus}" ${can ? '' : 'disabled'}></label>
        <label class="f"><span>"Çoxdandır gəlməyən" sayılması üçün gün sayı</span><input id="m-wd" type="number" min="7" value="${ov.winback_days}" ${can ? '' : 'disabled'}></label>
        <p class="small muted">Hər səhər (Ayarlar → Rəy filtri və marketinq bölməsindəki saatda) Telegram-a gəlir: bu günün ad günləri (WhatsApp linkləri ilə) və geri qaytarılacaq müştərilərin sayı.</p>
        ${can ? '<button class="btn primary" id="m-save">Yadda saxla</button>' : ''}</div>`;
      if (can) $('#m-save').onclick = async () => { await run(() => POST('/marketing/settings', { birthday_bonus: Number($('#m-bb').value), winback_days: Number($('#m-wd').value) }), 'Saxlanıldı'); };
    },
  };
  const show = (k) => (views[k] ? views[k]($('#body')) : segView($('#body'), k)).catch((e) => toast(e.message, 'err'));
  tabs($('#tb'), TABS, TABS[0][0], show);
  show(TABS[0][0]);
});

/* ===== Aksiyalar (happy hour) ===== */
pageAt('menu', 'promotions', 'Aksiyalar', ['owner', 'manager'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>Aksiyalar və happy hour</h1><button class="btn primary" id="b-new">+ Yeni aksiya</button></div><div id="p-body"><div class="empty">Yüklənir...</div></div>`;
  const menu = await GET('/menu');
  const targetName = (p) => p.scope === 'all' ? 'Bütün menyu' : p.scope === 'category' ? `Kateqoriya: ${menu.categories.find((c) => c.id === p.target_id)?.name || '?'}` : `Məhsul: ${menu.items.find((i) => i.id === p.target_id)?.name || '?'}`;
  const promoModal = (p = {}) => {
    const days = String(p.days || '1,2,3,4,5').split(',');
    const m = modal(`<h2>${p.id ? 'Aksiya' : 'Yeni aksiya'}</h2>
      <label class="f"><span>Ad (QR menyuda görünür)</span><input id="p-n" value="${esc(p.name || '')}" placeholder="məs. Happy hour: içkilər -20%"></label>
      <div class="grid g3"><label class="f"><span>Endirim (%)</span><input id="p-pct" type="number" min="1" max="90" value="${p.pct || 15}"></label>
        <label class="f"><span>Başlanğıc</span><input id="p-s" type="time" value="${esc(p.start_time || '15:00')}"></label><label class="f"><span>Son</span><input id="p-e" type="time" value="${esc(p.end_time || '17:00')}"></label></div>
      <div class="f"><span class="small muted">Günlər</span><div class="row">${DAYS_AZ.map(([k, n]) => `<label class="row small" style="gap:4px"><input type="checkbox" data-day="${k}" style="width:auto" ${days.includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div></div>
      <label class="f"><span>Nəyə aiddir</span><select id="p-sc"><option value="all">Bütün menyu</option><option value="category" ${p.scope === 'category' ? 'selected' : ''}>Kateqoriya</option><option value="item" ${p.scope === 'item' ? 'selected' : ''}>Bir məhsul</option></select></label>
      <label class="f" id="p-tw"><span>Seçin</span><select id="p-t"></select></label>
      <label class="row mb"><input type="checkbox" id="p-a" style="width:auto" ${p.active === 0 ? '' : 'checked'}> Aktivdir</label>
      <p class="small muted">Aksiya vaxtında ofisiant məhsulu sifarişə əlavə edəndə qiymət avtomatik endirimli yazılır. QR menyuda da endirimli qiymət görünür.</p>
      <div class="modal-foot"><button class="btn" data-close>Bağla</button><button class="btn primary" id="p-ok">Yadda saxla</button></div>`);
    const fill = () => {
      const sc = $('#p-sc', m).value; $('#p-tw', m).style.display = sc === 'all' ? 'none' : '';
      $('#p-t', m).innerHTML = sc === 'category' ? menu.categories.map((c) => `<option value="${c.id}" ${c.id === p.target_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('') : sc === 'item' ? menu.items.filter((i) => i.active).map((i) => `<option value="${i.id}" ${i.id === p.target_id ? 'selected' : ''}>${esc(i.name)} (${money(i.price)})</option>`).join('') : '';
    };
    $('#p-sc', m).onchange = fill; fill();
    $('#p-ok', m).onclick = async () => {
      await run(() => POST('/promotions', { id: p.id, name: $('#p-n', m).value, pct: Number($('#p-pct', m).value), start_time: $('#p-s', m).value, end_time: $('#p-e', m).value,
        days: $$('[data-day]', m).filter((x) => x.checked).map((x) => x.dataset.day), scope: $('#p-sc', m).value, target_id: Number($('#p-t', m).value) || null, active: $('#p-a', m).checked }), 'Yadda saxlanıldı');
      closeModal(); App.boot = await GET('/bootstrap'); load();
    };
  };
  const load = async () => {
    const [d, sug] = await Promise.all([GET('/promotions'), GET('/promotions/suggest')]);
    $('#p-body').innerHTML = `<div class="card table-wrap mb"><table><tr><th>Aksiya</th><th>Aid olduğu</th><th>Günlər</th><th>Saat</th><th class="num">Endirim</th><th>Status</th><th></th></tr>
      ${d.list.map((p) => `<tr style="${p.active ? '' : 'opacity:.55'}"><td><b>${esc(p.name)}</b></td><td class="small">${esc(targetName(p))}</td><td class="small">${daysLabel(p.days)}</td><td class="nowrap">${p.start_time ? `${esc(p.start_time)}–${esc(p.end_time)}` : 'bütün gün'}</td><td class="num"><b>${num(p.pct)}%</b></td>
        <td>${d.active.includes(p.id) ? '<span class="pill good">indi aktivdir</span>' : p.active ? '<span class="pill">gözləyir</span>' : '<span class="pill">söndürülüb</span>'}</td>
        <td class="nowrap"><button class="btn sm" data-e="${p.id}">Düzəlt</button> <button class="btn sm danger" data-d="${p.id}">Sil</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Aksiya yoxdur</td></tr>'}</table></div>
      <div class="card"><h2>Boş saatlar (AI təhlili, son 4 həftə)</h2>
        ${sug.suggestions.length ? sug.suggestions.map((s, i) => `<div class="finding medium"><div class="spread"><b>${esc(s.days_label)} · ${s.start_time}–${s.end_time}</b><button class="btn sm primary" data-sug="${i}">Aksiya yarat</button></div><div class="small">${esc(s.text)}</div></div>`).join('') : `<div class="empty">${esc(sug.note || 'Satış saatlar üzrə bərabər paylanıb, kəskin boş saat tapılmadı.')}</div>`}</div>`;
    $$('[data-e]').forEach((x) => x.onclick = () => promoModal(d.list.find((p) => p.id == x.dataset.e)));
    $$('[data-d]').forEach((x) => x.onclick = () => confirm2('Aksiya silinsin?', async () => { await api('DELETE', `/promotions/${x.dataset.d}`); load(); }, 'Sil'));
    $$('[data-sug]').forEach((x) => x.onclick = () => { const s = sug.suggestions[x.dataset.sug]; promoModal({ name: `Boş saat aksiyası ${s.start_time}–${s.end_time}`, pct: 15, start_time: s.start_time, end_time: s.end_time, days: s.days.join(','), scope: 'all' }); });
  };
  $('#b-new').onclick = () => promoModal();
  await load();
});

/* ===== İdxal (Excel / CSV) ===== */
const IMPORT_KINDS = {
  menu: { title: 'Menyu', cols: [['name', 'Ad'], ['price', 'Qiymət'], ['category', 'Kateqoriya'], ['section', 'Bölmə'], ['description', 'Təsvir']],
    alias: { name: ['ad', 'adı', 'mehsul', 'məhsul', 'name', 'название', 'ürün', 'urun', 'nombre', 'yemək', 'yemek'], price: ['qiymət', 'qiymet', 'price', 'цена', 'fiyat', 'precio', 'satış'], category: ['kateqoriya', 'category', 'категория', 'kategori', 'categoría', 'categoria', 'qrup'], section: ['bölmə', 'bolme', 'section', 'раздел', 'bölüm', 'sección', 'hazırlanır', 'station'], description: ['təsvir', 'tesvir', 'description', 'описание', 'açıklama', 'descripción', 'tərkib'] },
    sample: [['Şah plov', 18, 'İsti yeməklər', 'Mətbəx', '2 nəfərlik'], ['Latte', 4.5, 'Kofe', 'Bar', '350 ml'], ['Cheesecake', 6, 'Desertlər', 'Desert', '']] },
  stock: { title: 'Anbar', cols: [['name', 'Ad'], ['unit', 'Vahid'], ['stock', 'Qalıq'], ['min_stock', 'Minimum'], ['cost', 'Maya dəyəri']],
    alias: { name: ['ad', 'adı', 'mehsul', 'məhsul', 'name', 'название', 'ürün', 'nombre'], unit: ['vahid', 'unit', 'ед', 'birim', 'unidad'], stock: ['qalıq', 'qaliq', 'stock', 'остаток', 'miktar', 'cantidad', 'say'], min_stock: ['minimum', 'min'], cost: ['maya', 'cost', 'себестоимость', 'maliyet', 'costo', 'alış'] },
    sample: [['Düyü', 'kq', 25, 10, 4.5], ['Süd', 'l', 12, 5, 2.4]] },
  customers: { title: 'Müştərilər', cols: [['name', 'Ad'], ['phone', 'Telefon'], ['birthday', 'Ad günü'], ['bonus', 'Bonus']],
    alias: { name: ['ad', 'adı', 'name', 'имя', 'isim', 'nombre', 'müştəri'], phone: ['telefon', 'phone', 'телефон', 'teléfono', 'mobil', 'nömrə'], birthday: ['ad günü', 'ad gunu', 'doğum', 'dogum', 'birthday', 'день рождения', 'cumpleaños'], bonus: ['bonus', 'бонус', 'puan', 'puntos'] },
    sample: [['Kamran', '+994501234567', '1990-05-14', 0], ['Səbinə', '+994551112233', '25.12.1992', 5]] },
};
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
pageAt('audit', 'import', 'İdxal (Excel)', ['owner', 'manager'], async (main) => {
  main.innerHTML = `<div class="topbar"><h1>Excel / CSV idxalı</h1><span class="small muted">Başqa sistemdən və ya Excel-dən 1 dəqiqəyə keçid</span></div><div class="tabs" id="tb"></div><div id="body"></div>`;
  const view = (kind) => {
    const K = IMPORT_KINDS[kind];
    $('#body').innerHTML = `<div class="grid g3"><div class="card"><h2>${K.title}</h2><ol class="steps small"><li>Nümunə faylı yükləyin və ya öz Excel faylınızı istifadə edin. Birinci sətir sütun adları olmalıdır.</li><li>Sütunlar: ${K.cols.map(([, n]) => `<b>${n}</b>`).join(', ')}. Sıra vacib deyil, rus, türk və ingilis adları da tanınır.</li><li>Faylı seçin, önizləməni yoxlayın və "İdxal et" basın. Eyni adlı məhsul (müştəridə: eyni telefon) varsa, yenilənir.</li></ol>
        <button class="btn" id="i-sample">Nümunə faylı yüklə (.xlsx)</button><input type="file" id="i-file" class="mt" accept=".xlsx,.xls,.csv"></div>
      <div class="card" style="grid-column:span 2"><div class="spread"><h2 id="i-title">Önizləmə</h2><button class="btn primary" id="i-go" disabled>İdxal et</button></div><div id="i-prev" class="table-wrap"><div class="empty">Fayl seçilməyib</div></div><div id="i-res"></div></div></div>`;
    let rows = [];
    const lib = () => loadScript(XLSX_URL).then(() => { if (!window.XLSX) throw new Error(); }).catch(() => { throw new Error('Excel kitabxanası yüklənmədi (internet yoxdur?). Faylı CSV kimi saxlayıb yenidən cəhd edin.'); });
    $('#i-sample').onclick = async () => {
      try { await lib(); const ws = XLSX.utils.aoa_to_sheet([K.cols.map(([, n]) => n), ...K.sample]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, K.title); XLSX.writeFile(wb, `restopult-${kind}-numune.xlsx`); }
      catch (e) { toast(e.message, 'err'); }
    };
    const normH = (h) => String(h || '').toLowerCase().replace(/[_*:.()]/g, ' ').replace(/\s+/g, ' ').trim();
    const mapHeader = (h) => { const n = normH(h); for (const [key, words] of Object.entries(K.alias)) if (words.some((w) => n === w || n.startsWith(w))) return key; return null; };
    $('#i-file').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        await lib();
        const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
        const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { raw: false, dateNF: 'yyyy-mm-dd', defval: '' });
        if (!raw.length) throw new Error('Faylda məlumat yoxdur');
        const hmap = Object.fromEntries(Object.keys(raw[0]).map((h) => [h, mapHeader(h)]));
        const found = new Set(Object.values(hmap).filter(Boolean));
        if (!found.has('name') && !found.has('phone')) throw new Error(`Sütun adları tanınmadı. Birinci sətirdə bunlar olmalıdır: ${K.cols.map(([, n]) => n).join(', ')}`);
        rows = raw.map((r) => { const o = {}; for (const [h, k] of Object.entries(hmap)) if (k) o[k] = r[h]; return o; }).filter((o) => Object.values(o).some((v) => String(v).trim() !== ''));
        $('#i-title').textContent = `Önizləmə: ${rows.length} sətir`;
        $('#i-prev').innerHTML = `<p class="small muted">Tanınan sütunlar: ${K.cols.filter(([k]) => found.has(k)).map(([, n]) => n).join(', ')}${K.cols.some(([k]) => !found.has(k)) ? ` · tapılmayan: ${K.cols.filter(([k]) => !found.has(k)).map(([, n]) => n).join(', ')}` : ''}</p>
          <table><tr>${K.cols.map(([, n]) => `<th>${n}</th>`).join('')}</tr>${rows.slice(0, 12).map((r) => `<tr>${K.cols.map(([k]) => `<td>${esc(r[k] ?? '')}</td>`).join('')}</tr>`).join('')}</table>${rows.length > 12 ? `<p class="small muted">... və daha ${rows.length - 12} sətir</p>` : ''}`;
        $('#i-go').disabled = false; $('#i-res').innerHTML = '';
      } catch (err) { $('#i-prev').innerHTML = `<div class="bad">${esc(err.message)}</div>`; $('#i-go').disabled = true; }
    };
    $('#i-go').onclick = async () => {
      $('#i-go').disabled = true;
      try {
        const r = await POST(`/import/${kind}`, { rows });
        $('#i-res').innerHTML = `<div class="finding low mt"><b>Hazırdır:</b> ${r.added} yeni, ${r.updated} yeniləndi, ${r.skipped} ötürüldü.${r.errors.length ? `<div class="small muted mt">${r.errors.map(esc).join('<br>')}</div>` : ''}</div>`;
        App.boot = await GET('/bootstrap');
      } catch (e) { toast(e.message, 'err'); $('#i-go').disabled = false; }
    };
  };
  tabs($('#tb'), Object.entries(IMPORT_KINDS).map(([k, v]) => [k, v.title]), 'menu', view);
  view('menu');
});

/* ===== Menyu fotosu (yükləmə və AI ilə yaratma) ===== */
function photoModal(item, onDone) {
  const m = modal(`<h2>Foto: ${esc(item.name)}</h2>
    <div class="grid g2"><div><div class="photo-box" id="ph-box">${item.photo ? `<img src="${esc(item.photo)}" alt="">` : '<span class="muted small">Foto yoxdur</span>'}</div>
      <div class="row mt"><label class="btn">Öz fotonu yüklə<input type="file" id="ph-up" accept="image/*" hidden></label>${item.photo ? '<button class="btn danger" id="ph-del">Sil</button>' : ''}</div></div>
    <div><h3>AI ilə peşəkar foto</h3>
      ${App.boot.openai ? '' : '<p class="small warn">Bunun üçün Ayarlar → AI bölməsində OpenAI açarı lazımdır.</p>'}
      <label class="f"><span>Üslub</span><select id="ph-st"><option value="restaurant">Restoran (isti, taxta masa)</option><option value="bright">İşıqlı (ağ, gün işığı)</option><option value="dark">Tünd (dramatik)</option><option value="cafe">Kafe (lifestyle)</option></select></label>
      <label class="f"><span>Əlavə istək (ingilis dilində yazmaq daha yaxşıdır)</span><input id="ph-x" placeholder="məs. with fresh herbs on top"></label>
      <label class="f"><span>Telefonla çəkilmiş real foto (istəyə görə): AI yeməyi dəyişmədən işığı və fonu peşəkar edir</span><input type="file" id="ph-ref" accept="image/*"></label>
      <button class="btn primary block" id="ph-ai" ${App.boot.openai ? '' : 'disabled'}>AI ilə yarat</button><div class="small muted mt" id="ph-st2"></div></div></div>
    <div class="modal-foot"><button class="btn" data-close>Bağla</button></div>`, { wide: true });
  const done = (r) => { item.photo = r.photo; $('#ph-box', m).innerHTML = `<img src="${esc(r.photo)}" alt="">`; onDone && onDone(); };
  $('#ph-up', m).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const img = await shrinkImage(f); done(await run(() => POST(`/menu/items/${item.id}/photo`, img), 'Foto yükləndi')); } catch (err) { toast(err.message, 'err'); }
  };
  $('#ph-del', m) && ($('#ph-del', m).onclick = async () => { await api('DELETE', `/menu/items/${item.id}/photo`); item.photo = null; closeModal(); onDone && onDone(); });
  $('#ph-ai', m).onclick = async () => {
    const btn = $('#ph-ai', m); btn.disabled = true; $('#ph-st2', m).textContent = 'AI foto yaradır (30-90 saniyə)...';
    try {
      const ref = $('#ph-ref', m).files[0];
      const body = { style: $('#ph-st', m).value, extra: $('#ph-x', m).value, ...(ref ? await shrinkImage(ref, 1536) : {}) };
      done(await POST(`/menu/items/${item.id}/photo/ai`, body));
      $('#ph-st2', m).innerHTML = '<span class="good">Hazırdır. Bəyənməsəniz, yenidən yaradın.</span>';
    } catch (e) { $('#ph-st2', m).innerHTML = `<span class="bad">${esc(e.message)}</span>`; } finally { btn.disabled = false; }
  };
}

/* ===== Ayarlar: yeni bölmələr ===== */
{
  const sp = PAGES.find((p) => p.id === 'settings');
  const base = sp.render;
  sp.render = async (main) => {
    await base(main);
    const [d, bk] = await Promise.all([GET('/settings'), GET('/backups')]);
    const s = d.settings, lic = d.license;
    const sel = (name, opts) => `<select name="${name}">${opts.map(([v, l]) => `<option value="${v}" ${String(s[name]) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const licText = { ok: ['good', `aktivdir: ${esc(lic.customer || '')}, ${esc(lic.expires || '')} tarixinədək (${lic.days_left} gün)`], expiring: ['warn', `bitir: ${esc(lic.expires || '')} (${lic.days_left} gün qalıb)`], grace: ['bad', `müddəti bitib, ${lic.grace_left} günlük güzəşt`], expired: ['bad', `müddəti bitib (${esc(lic.expires || '')})`], invalid: ['bad', `yanlışdır: ${esc(lic.error || '')}`], missing: ['', 'daxil edilməyib'] }[lic.state] || ['', lic.state];
    const box = document.createElement('div');
    box.className = 'grid g2 mt';
    box.innerHTML = `
      <div class="card"><h2>Zal funksiyaları</h2><form id="f-floor">
        <label class="f"><span>QR menyudan sifariş (müştəri masadan özü sifariş verir, ofisiant təsdiqləyir)</span>${sel('qr_ordering', [['0', 'Söndürülüb: QR yalnız menyu göstərir'], ['1', 'Aktivdir']])}</label>
        <label class="f"><span>Ofisianta tövsiyə (upsell): "bu məhsulla tez-tez alınır"</span>${sel('upsell_enabled', [['1', 'Aktivdir'], ['0', 'Söndürülüb']])}</label>
        <label class="f"><span>Ləğv zamanı foto sübut (cihazın ön kamerası ilə çəkilib Telegram-a göndərilir)</span>${sel('void_photo', [['0', 'Söndürülüb'], ['1', 'Aktivdir']])}</label>
        <p class="small muted">Kamera yalnız HTTPS ünvanında (VPS + domen) və ya kompüterin özündə (localhost) işləyir. Yerli Wi-Fi ünvanında (http://192.168...) brauzer kameranı bloklayır, onda Telegram-a "foto çəkilmədi" qeydi gedir.</p>
        <button class="btn primary">Yadda saxla</button></form></div>
      <div class="card"><h2>Rəy filtri və marketinq</h2><form id="f-rev">
        <label class="f"><span>Google rəy linki (Google Maps → Biznes profili → "Rəy istə" linki)</span><input name="google_review_url" value="${esc(s.google_review_url)}" placeholder="https://g.page/r/.../review"></label>
        <label class="f"><span>Neçə ulduzdan Google-a yönləndirilsin</span>${sel('review_min_rating', [['5', 'Yalnız 5 ulduz'], ['4', '4 və 5 ulduz']])}</label>
        <p class="small muted">QR menyuda razı qalan müştəriyə "Google-da da paylaşın" düyməsi göstərilir. Narazı müştərinin rəyi Google-a yox, yalnız rəhbərin Telegram-ına gedir.</p>
        <label class="f"><span>Səhər marketinq xatırlatması (ad günləri, geri qaytarma)</span><input name="marketing_report_time" type="time" value="${esc(s.marketing_report_time)}"></label>
        <button class="btn primary">Yadda saxla</button></form></div>
      <div class="card"><div class="spread"><h2>Ehtiyat nüsxə</h2><button class="btn sm primary" id="bk-now">İndi nüsxə al</button></div><form id="f-bk">
        <div class="grid g3"><label class="f"><span>Hər gün saat</span><input name="backup_time" type="time" value="${esc(s.backup_time)}"></label><label class="f"><span>Neçə nüsxə saxlansın</span><input name="backup_keep" type="number" min="1" max="90" value="${esc(s.backup_keep)}"></label>
        <label class="f"><span>Telegram-a göndər</span>${sel('backup_telegram', [['1', 'Bəli'], ['0', 'Xeyr']])}</label></div>
        <button class="btn primary">Yadda saxla</button></form>
        <p class="small muted mt">Son nüsxə: <b>${esc(bk.last || '—')}</b>. Nüsxələr serverdə <code>data/backups</code> qovluğunda saxlanılır. Telegram aktivdirsə, hər gün fayl rəhbərin Telegram-ına da gəlir: server sıradan çıxsa belə məlumat itmir.</p>
        <div class="table-wrap"><table><tr><th>Fayl</th><th class="num">Ölçü</th><th></th></tr>${bk.list.slice(0, 7).map((b) => `<tr><td class="small">${esc(b.name)}</td><td class="num small">${(b.size / 1048576).toFixed(2)} MB</td><td><button class="btn sm" data-bk="${esc(b.name)}">Yüklə</button></td></tr>`).join('') || '<tr><td colspan="3" class="empty">Hələ nüsxə yoxdur</td></tr>'}</table></div></div>
      <div class="card"><div class="spread"><h2>OpenAI (səs və foto)</h2><span class="pill ${d.openai ? 'good' : 'warn'}">${d.openai ? 'aktiv' : 'aktiv deyil'}</span></div>
        <p class="small muted">Telegram-da səsli suallar (Whisper) və menyu üçün AI foto bu açarla işləyir. Açarı <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener">platform.openai.com</a> saytından alın.</p>
        <form id="f-oai"><label class="f"><span>OpenAI API açarı</span><input name="openai_api_key" value="${esc(s.openai_api_key)}" placeholder="sk-..."></label>
        <div class="grid g2"><label class="f"><span>Şəkil modeli</span><input name="image_model" value="${esc(s.image_model)}"></label><label class="f"><span>Səs tanıma modeli</span><input name="transcribe_model" value="${esc(s.transcribe_model)}"></label></div>
        <button class="btn primary">Yadda saxla</button></form></div>
      <div class="card"><div class="spread"><h2>Lisenziya</h2><span class="pill ${licText[0]}">${licText[1]}</span></div>
        <p class="small muted">${lic.enforced ? 'Bu serverdə lisenziya məcburidir: müddət bitəndən 5 gün sonra yeni sifariş açmaq bağlanır (köhnə məlumatlara baxmaq açıq qalır).' : 'Bu serverdə lisenziya yoxlaması söndürülüb.'}</p>
        <div class="row"><input id="lic-key" placeholder="Lisenziya açarı" style="flex:1"><button class="btn primary" id="lic-save">Daxil et</button></div></div>`;
    main.appendChild(box);
    const save = (id) => $(id, box).addEventListener('submit', async (e) => { e.preventDefault(); await run(() => POST('/settings', Object.fromEntries(new FormData(e.target))), 'Yadda saxlanıldı'); App.boot = await GET('/bootstrap'); sp.render(main); });
    ['#f-floor', '#f-rev', '#f-bk', '#f-oai'].forEach(save);
    $('#bk-now', box).onclick = async () => { const r = await run(() => POST('/backups'), 'Nüsxə alındı'); if (r) sp.render(main); };
    $$('[data-bk]', box).forEach((x) => x.onclick = async () => {
      try {
        const res = await fetch(`/api/backups/${encodeURIComponent(x.dataset.bk)}`, { headers: { Authorization: 'Bearer ' + localStorage.rpToken } });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Yüklənmədi');
        const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = x.dataset.bk; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      } catch (e) { toast(e.message, 'err'); }
    });
    $('#lic-save', box).onclick = async () => { await run(() => POST('/license', { key: $('#lic-key', box).value }), 'Lisenziya qəbul edildi'); App.boot = await GET('/bootstrap'); sp.render(main); };
  };
}

/* ===== Zal: QR menyudan gələn sifariş sorğuları ===== */
async function drawQrRequests(el, reload) {
  const list = await GET('/qr-requests');
  el.innerHTML = list.length ? `<div class="card mb qr-banner"><h2>QR menyudan sifariş (${list.length})</h2>${list.map((r) => `<div class="finding"><div class="spread"><b>Masa ${esc(r.table_name || '?')} · ${money(r.total)}</b><span class="small muted">${esc(String(r.created_at).slice(11, 16))}</span></div>
      <div class="small">${r.items.map((l) => `${esc(l.name)} x${l.qty}`).join(', ')}${r.note ? `<br><i>Qeyd: ${esc(r.note)}</i>` : ''}</div>
      <div class="row mt"><button class="btn sm success" data-qa="${r.id}">Qəbul et (sifarişə əlavə et)</button><button class="btn sm danger" data-qr="${r.id}">Rədd et</button></div></div>`).join('')}</div>` : '';
  const act = async (id, action) => {
    const r = await run(() => POST(`/qr-requests/${id}`, { action }), action === 'accept' ? 'Sifarişə əlavə edildi. Mətbəxə göndərməyi unutmayın.' : 'Rədd edildi');
    if (r.order_id) location.hash = `order/${r.order_id}`; else reload();
  };
  $$('[data-qa]', el).forEach((b) => b.onclick = () => act(b.dataset.qa, 'accept').catch(() => {}));
  $$('[data-qr]', el).forEach((b) => b.onclick = () => confirm2('QR sorğu rədd edilsin?', () => act(b.dataset.qr, 'reject'), 'Rədd et'));
}

/* ===== Sifariş: "bununla tez-tez alınır" ===== */
const _upsell = { key: '', list: [] };
async function drawUpsell(el, order, onAdd) {
  if (!el || App.boot.upsell === false) return;
  const ids = [...new Set(order.items.filter((i) => i.status !== 'void').map((i) => i.menu_item_id))].sort();
  const key = ids.join(',');
  if (!ids.length) { el.innerHTML = ''; return; }
  if (key !== _upsell.key) {
    _upsell.key = key;
    try { _upsell.list = await GET(`/upsell?items=${key}`); } catch { _upsell.list = []; }
  }
  el.innerHTML = _upsell.list.length ? `<div class="mt"><div class="small muted mb">Təklif edin (bu sifarişlə tez-tez alınır):</div><div class="chips">${_upsell.list.map((u) => `<button class="chip" data-up="${u.id}" title="${esc(u.reason)}">+ ${esc(u.name)} · ${money(u.price)}</button>`).join('')}</div></div>` : '';
  $$('[data-up]', el).forEach((b) => b.onclick = () => { _upsell.key = ''; onAdd(Number(b.dataset.up)).catch(() => {}); });
}

/* ===== Ləğvdə foto sübut: cihazın ön kamerasından bir kadr ===== */
async function snapVoidPhoto() {
  if (!App.boot.void_photo || !navigator.mediaDevices?.getUserMedia || !window.isSecureContext) return null;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 } }, audio: false });
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = stream;
    await v.play();
    await new Promise((r) => setTimeout(r, 700)); // kamera işığı tənzimləsin
    const c = document.createElement('canvas'); const k = Math.min(1, 960 / (v.videoWidth || 960));
    c.width = Math.round((v.videoWidth || 640) * k); c.height = Math.round((v.videoHeight || 480) * k);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8).split(',')[1];
  } catch { return null; } finally { stream?.getTracks().forEach((t) => t.stop()); }
}

/* ===== Hesabı məhsullara görə ayrıca ödəmək ===== */
function splitPayModal(order) {
  const items = order.items.filter((i) => i.status !== 'void');
  const k = order.subtotal ? order.total / order.subtotal : 1; // endirim və xidmət haqqı nisbəti
  const sel = Object.fromEntries(items.map((i) => [i.id, 0]));
  const m = modal(`<h2>Ayrıca ödəniş · Masa ${esc(order.table_name)}</h2>
    <p class="small muted">Bu qonağın ödədiyi məhsulları seçin. Ödənilən hissə ayrıca çek kimi bağlanır, qalanı masada açıq qalır.</p>
    <div id="sp-list"></div>
    <div class="totals mt"><div class="grand"><span>Bu qonaq ödəyir</span><span id="sp-sum">${money(0)}</span></div></div>
    <label class="f mt"><span>Ödəniş üsulu</span><div class="grid g3" id="sp-m"><button class="btn primary" data-m="cash">Nağd</button><button class="btn" data-m="card">Kart</button><button class="btn" data-m="mixed">Qarışıq</button></div></label>
    <label class="f"><span>Müştərinin telefonu (bonus kartı, istəyə görə)</span><input id="sp-phone" inputmode="tel" placeholder="+99450..."></label>
    <div class="modal-foot"><button class="btn" data-close>Bağla</button><button class="btn success lg" id="sp-ok">Seçilənləri ödə</button></div>`, { wide: true });
  let method = 'cash';
  const drawList = () => {
    $('#sp-list', m).innerHTML = `<div class="table-wrap"><table><tr><th>Məhsul</th><th class="num">Qiymət</th><th class="num">Sifarişdə</th><th class="num">Ödəyir</th></tr>${items.map((i) => `<tr><td>${esc(i.name)}</td><td class="num">${money(i.price)}</td><td class="num">${num(i.qty)}</td>
      <td class="num nowrap"><button class="btn sm" data-sm="${i.id}">−</button> <b style="display:inline-block;min-width:26px;text-align:center">${num(sel[i.id])}</b> <button class="btn sm" data-sp="${i.id}">+</button> <button class="btn sm" data-sa="${i.id}">hamısı</button></td></tr>`).join('')}</table></div>`;
    const sum = items.reduce((a, i) => a + i.price * sel[i.id], 0) * k;
    $('#sp-sum', m).textContent = money(sum);
    const step = (id, d) => { const it = items.find((x) => x.id == id); sel[id] = Math.max(0, Math.min(it.qty, sel[id] + d)); drawList(); };
    $$('[data-sm]', m).forEach((b) => b.onclick = () => step(b.dataset.sm, -1));
    $$('[data-sp]', m).forEach((b) => b.onclick = () => step(b.dataset.sp, 1));
    $$('[data-sa]', m).forEach((b) => b.onclick = () => { const it = items.find((x) => x.id == b.dataset.sa); sel[it.id] = sel[it.id] === it.qty ? 0 : it.qty; drawList(); });
  };
  drawList();
  $$('#sp-m button', m).forEach((b) => b.onclick = () => { method = b.dataset.m; $$('#sp-m button', m).forEach((x) => x.classList.toggle('primary', x === b)); });
  $('#sp-ok', m).onclick = async () => {
    const lines = Object.entries(sel).filter(([, q]) => q > 0).map(([item_id, qty]) => ({ item_id: Number(item_id), qty }));
    if (!lines.length) return toast('Ödəniləcək məhsulları seçin', 'err');
    const r = await run(() => POST(`/orders/${order.id}/pay-part`, { lines, method, customer_phone: $('#sp-phone', m).value }));
    closeModal();
    if (r.remaining && r.remaining.status === 'open') { toast(`Ödənildi: ${money(r.total)}. Masada qalıb: ${money(r.remaining.total)}`, 'ok'); route(); }
    else { toast('Hesab tam bağlandı', 'ok'); location.hash = 'floor'; }
  };
}

/* ===== Lisenziya xəbərdarlığı və bağlantı göstəricisi ===== */
function licenseBanner() {
  const l = App.boot?.license;
  $('#lic-banner')?.remove();
  if (!l || !l.enforced || !['expiring', 'grace', 'expired', 'missing', 'invalid'].includes(l.state)) return;
  const txt = l.state === 'expiring' ? `Lisenziyanın bitməsinə ${l.days_left} gün qalıb (${l.expires}).` : l.state === 'grace' ? 'Lisenziyanın müddəti bitib. Bir neçə gün sonra yeni sifariş açmaq bağlanacaq.' : 'Lisenziya aktiv deyil: yeni sifariş açmaq bağlıdır.';
  const el = document.createElement('div'); el.id = 'lic-banner'; el.className = `sys-banner ${l.state === 'expiring' ? 'warn' : 'bad'}`;
  el.innerHTML = `${esc(txt)} ${App.user?.role === 'owner' ? '<a href="#settings">Ayarlar → Lisenziya</a>' : 'Rəhbərə xəbər verin.'}`;
  const m = document.getElementById('main'); if (m) m.before(el);
}
{
  const net = document.createElement('div'); net.id = 'net-banner'; net.className = 'sys-banner bad net'; net.textContent = 'Serverlə əlaqə yoxdur. Əlaqə bərpa olunanda səhifə özü yenilənəcək; bu müddətdə sifarişlər yadda saxlanmır.';
  document.body.appendChild(net);
  let down = false;
  const set = (v) => { down = v; net.classList.toggle('show', v); };
  window.addEventListener('offline', () => set(true));
  // Əlaqə kəsiləndə açılış alınmayıbsa (token qalır), bərpa olunanda özü daxil olur
  const resume = () => { if (!App.user && localStorage.rpToken && !$('.login input:focus')) start(); };
  window.addEventListener('online', () => { set(false); resume(); });
  setInterval(async () => {
    if (!App.user) { if (localStorage.rpToken && navigator.onLine && down) { set(false); resume(); } return; }
    try { const r = await fetch('/api/bootstrap', { headers: { Authorization: 'Bearer ' + localStorage.rpToken }, cache: 'no-store' }); if (down && r.ok) { set(false); route(); } else set(!r.ok && r.status >= 500); } catch { set(true); }
  }, 15000);
}
if (false) navigator.serviceWorker.register('/sw.js').catch(() => {});

// Tətbiqi başlat (app2.js-dən buraya köçürülüb ki, bütün səhifələr qeydiyyatdan keçsin)
window.addEventListener('hashchange', route);
const _start = start;
start = async function () { await _start(); licenseBanner(); if (!App.user && localStorage.rpToken && !navigator.onLine) window.dispatchEvent(new Event('offline')); };
localStorage.rpToken ? start() : renderLogin();
