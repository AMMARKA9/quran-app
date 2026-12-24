'use strict';
const $ = s => document.querySelector(s);
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const KEY = 'quran.v1';
const DEFAULTS = {page:1, night:false, mode:'mushaf', fs:28, lh:2.2, r:14, tashkeel:true, zoom:1,
  stop:null, marks:[], pmarks:[], memo:{}, log:{}, range:null, wird:null, tafsir:0, tab:'mushaf'};
let S = {...DEFAULTS};
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('تعذّر الحفظ على الجهاز'); } };
let PAGES, AYAHS, TAFSIR, META, IDX = {}, PAGE_AYAHS = [], JUZ_PAGE = [], selected = null;

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const sname = s => META.surahs[s-1][0];
const ref = i => `${sname(AYAHS[i][0])} : ${AR(AYAHS[i][1])}`;
const norm = t => t.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D0-\u08FF\u0640]/g,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ؤ/g,'و').replace(/[ئى]/g,'ي').replace(/ء/g,'').replace(/ة/g,'ه').replace(/\s+/g,' ').trim();
const isAllah = w => /^(ءا|ا)?[وف]?(ا|با|تا|ل|ابا|ها)?لله(م)?$/.test(
  w.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D0-\u08FF\u0640]/g,'').replace(/[ٱأآ]/g,'ا'));
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2200); }

function applyLook() {
  document.body.classList.toggle('night', S.night);
  const st = document.documentElement.style;
  st.setProperty('--fs', S.fs+'px'); st.setProperty('--lh', S.lh); st.setProperty('--r', S.r+'px');
  if (window.Android) Android.theme(S.night);
}

/* ---------- mushaf ---------- */
const fonts = {};
function loadFont(p) {
  const n = String(p).padStart(3,'0');
  if (!fonts[p]) fonts[p] = new FontFace('P'+n, `url(fonts/qcf/p${n}.woff2)`).load()
    .then(f => (document.fonts.add(f), 'P'+n)).catch(e => { delete fonts[p]; throw e; });
  return fonts[p];
}
let renderId = 0;
async function renderPage() {
  const id = ++renderId, p = S.page, box = $('#page');
  const first = AYAHS[PAGE_AYAHS[p][0]];
  $('#title').textContent = `سورة ${sname(first[0])} · الجزء ${AR(first[3])} · صفحة ${AR(p)}`;
  if (S.mode === 'read') return renderFlow();
  let family;
  try { [family] = await Promise.all([loadFont(p), document.fonts.load('40px Bsml'), document.fonts.load('40px Hafs')]); }
  catch (e) { if (id === renderId) box.innerHTML = '<p style="padding:80px 10px;text-align:center">تعذّر تحميل خط الصفحة. تحقق من الاتصال ثم أعد المحاولة.</p>'; return; }
  if (id !== renderId) return;
  const wrap = el('div','pagebox'), lines = el('div','lines'), rows = [];
  wrap.append(el('div','meta',`<span>سورة ${sname(first[0])}</span><span>الجزء ${AR(first[3])}</span>`), lines,
    el('div','meta',`<span></span><span>${AR(p)}</span><span></span>`));
  for (const l of PAGES[p-1]) {
    const row = el('div','ln'); lines.append(row);
    if (l[0] === 'h') { row.append(el('div','sname','سُورَةُ '+sname(l[1]))); continue; }
    if (l[0] === 'b') { row.append(el('span','bsml',l[1])); continue; }
    row.style.fontFamily = family;
    for (const [s,a,glyph,mark,red] of l[1]) {
      const i = IDX[s+':'+a];
      if (glyph) {
        const w = el('span','w'); w.dataset.i = i;
        if (red) { // a pause sign attached to the word keeps the normal colour
          const ch = [...glyph]; w.append(el('span','allah',ch[0]), ch.slice(1).join(''));
        } else w.textContent = glyph;
        row.append(w);
      }
      if (mark) { const m = el('span','m',mark); m.dataset.i = i; row.append(m); }
    }
    rows.push(row);
  }
  if (S.stop && S.stop.page === p) wrap.append(el('div','ribbon'));
  box.innerHTML = ''; box.append(wrap); box.scrollTop = 0;
  // Fit: widest line fills the width, and all lines fit the height.
  const width = box.clientWidth - 24, height = box.clientHeight - 52;
  rows.forEach(r => { r.style.fontSize = '100px'; r.style.width = 'max-content'; });
  const widths = rows.map(r => r.getBoundingClientRect().width), max = Math.max(...widths);
  const short = p <= 2, count = PAGES[p-1].length;
  let size = 100 * width / max;
  size = Math.min(size, height / (count * (short ? 2 : 1.62)));
  size = Math.max(size, 100 * width / max * .86) * S.zoom; // on short screens the page scrolls
  const lineH = Math.max(size * 1.62, Math.min(height * S.zoom / 15, size * 2.15));
  wrap.style.width = Math.max(width, max * size / 100) + 'px';
  [...lines.children].forEach(r => { r.style.height = lineH+'px'; r.style.width = ''; r.style.fontSize = size+'px'; });
  lines.querySelectorAll('.sname').forEach(n => n.style.fontSize = size*.72+'px');
  rows.forEach((r,k) => { if (!short && widths[k] > max*.9) r.classList.add('full'); });
  highlight();
  if (p < 604) loadFont(p+1).catch(()=>{});
  if (p > 1) loadFont(p-1).catch(()=>{});
}
function renderFlow() {
  const box = $('#page'), d = el('div','flow' + (S.tashkeel ? '' : ' plain'));
  for (const i of PAGE_AYAHS[S.page]) {
    const [s,a,,,uth,plain] = AYAHS[i];
    if (a === 1) d.append(el('h3','sname','سُورَةُ '+sname(s)));
    if (a === 1 && s !== 1 && s !== 9) d.append(el('h3','', S.tashkeel ? AYAHS[0][4].replace(/\s*[٠-٩]+$/,'') : AYAHS[0][5]));
    const sp = el('span','a'); sp.dataset.i = i;
    if (S.tashkeel) sp.innerHTML = uth.split(' ').map(w => /^[٠-٩]+$/.test(w) ? `<span class="m">${w}</span>` : isAllah(w) ? `<span class="allah">${w}</span>` : w).join(' ') + ' ';
    else sp.innerHTML = plain.split(' ').map(w => isAllah(w) ? `<span class="allah">${w}</span>` : w).join(' ') + ` <span class="m">﴿${AR(a)}﴾</span> `;
    d.append(sp);
  }
  if (S.stop && S.stop.page === S.page) box.dataset.stop = '1'; else delete box.dataset.stop;
  box.innerHTML = ''; box.append(d); if (box.dataset.stop) box.append(el('div','ribbon')); box.scrollTop = 0; highlight();
}
function highlight() {
  $('#page').querySelectorAll('.sel').forEach(e => e.classList.remove('sel'));
  if (selected != null) $('#page').querySelectorAll(`[data-i="${selected}"]`).forEach(e => e.classList.add('sel'));
}
function go(page, ayah = null) {
  S.page = Math.min(604, Math.max(1, page|0)); selected = ayah; save(); closeSheet(); tab('mushaf');
}
const goAyah = i => go(AYAHS[i][2], i);
function closeSheet() { $('#sheet').hidden = true; }
function ayahSheet(i) {
  selected = i; highlight();
  const sh = $('#sheet'), memo = S.memo[i];
  sh.innerHTML = `<b>${ref(i)}</b><div class="row">
    <button data-a="tafsir" class="primary">التفسير</button>
    <button data-a="memo">${memo ? 'إلغاء الحفظ' : 'حفظتها ✓'}</button>
    <button data-a="close">إغلاق</button></div>`;
  sh.hidden = false;
  sh.onclick = e => {
    const a = e.target.dataset.a; if (!a) return;
    if (a === 'tafsir') { S.tafsir = i; save(); closeSheet(); tab('tafsir'); return; }
    if (a === 'memo') { if (memo) delete S.memo[i]; else S.memo[i] = today(); }
    save(); selected = null; highlight(); closeSheet();
  };
}

/* ---------- stop mark: one fixed reading position that browsing never moves ---------- */
const pageLabel = p => `صفحة ${AR(p)} · سورة ${sname(AYAHS[PAGE_AYAHS[p][0]][0])}`;
const stopLabel = m => pageLabel(m.page);
function setStop(page) {
  S.stop = {page}; save(); closeSheet(); toast('وُضعت علامة التوقف');
  if (S.tab === 'mushaf') renderPage();
}
function choices(html, actions) {
  const sh = $('#sheet'); sh.innerHTML = html; sh.hidden = false;
  sh.onclick = e => { const a = e.target.dataset.a; if (!a) return; closeSheet(); if (actions[a]) actions[a](); };
}
function stopSheet() {
  const m = S.stop, p = S.page, saved = S.pmarks.includes(p);
  choices(`<b>علامة التوقف</b><div class="mut">${m ? stopLabel(m) : 'لا توجد علامة بعد'}</div><div class="row">
    ${m ? '<button data-a="back" class="primary">ارجع إليها</button>' : ''}
    <button data-a="here">ضعها في صفحة ${AR(p)}</button>
    <button data-a="mark">${saved ? 'إزالة الصفحة من الإشارات' : 'أضف الصفحة إلى الإشارات'}</button>
    ${m ? '<button data-a="del">حذف العلامة</button>' : ''}<button data-a="close">إغلاق</button></div>`,
    {back: () => go(S.stop.page), here: () => setStop(p), del: () => { S.stop = null; save(); current(); },
     mark: () => { S.pmarks = saved ? S.pmarks.filter(x => x !== p) : [...S.pmarks, p].sort((a,b) => a-b); save(); toast(saved ? 'أُزيلت الإشارة' : 'أضيفت الإشارة'); }});
}
function exitSheet() {
  choices(`<b>قبل الإغلاق</b><div class="mut">أنت في صفحة ${AR(S.page)}${S.stop ? ' · علامتك: ' + stopLabel(S.stop) : ''}</div><div class="row">
    <button data-a="save" class="primary">ضع العلامة هنا واخرج</button><button data-a="keep">اخرج دون تغييرها</button><button data-a="close">إلغاء</button></div>`,
    {save: () => { setStop(S.page); Android.exit(); }, keep: () => Android.exit()});
}

/* ---------- tafsir tab ---------- */
function renderTafsir() {
  const i = S.tafsir, [s,a,page,,uth] = AYAHS[i];
  let text = TAFSIR[i], intro = '';
  const k = text.indexOf('[التفسير]');
  if (k >= 0) { intro = text.slice(0,k).trim(); text = text.slice(k+9).trim(); }
  const esc = t => t.replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const v = $('#v-tafsir');
  v.innerHTML = `<div class="row" style="margin:0 0 10px">
      <select id="ts">${META.surahs.map((x,n) => `<option value="${n+1}" ${n+1===s?'selected':''}>${AR(n+1)}. ${x[0]}</option>`).join('')}</select>
      <select id="ta">${Array.from({length:META.surahs[s-1][1]},(_,n) => `<option value="${n+1}" ${n+1===a?'selected':''}>آية ${AR(n+1)}</option>`).join('')}</select></div>
    <div class="card"><div class="ayah">${uth}</div></div>
    ${intro ? `<details class="card"><summary>تعريف ومقاصد</summary><div class="tf">${esc(intro)}</div></details>` : ''}
    <div class="card"><h3>التفسير الميسر</h3><div class="tf">${esc(text)}</div></div>
    <div class="row"><button id="tp" ${i===0?'disabled':''}>السابقة</button><button id="tm" class="primary">في المصحف</button><button id="tn" ${i===6235?'disabled':''}>التالية</button></div>
    <p class="mut" style="margin-top:12px">المصدر: التفسير الميسر، مجمع الملك فهد لطباعة المصحف الشريف (نسخة مكتبة QUL).</p>`;
  const show = n => { S.tafsir = n; save(); renderTafsir(); v.scrollTop = 0; };
  $('#ts').onchange = e => show(IDX[e.target.value+':1']);
  $('#ta').onchange = e => show(IDX[s+':'+e.target.value]);
  $('#tp').onclick = () => show(i-1); $('#tn').onclick = () => show(i+1);
  $('#tm').onclick = () => go(page, i);
}

/* ---------- search ---------- */
let INDEX, lastQuery = '';
function renderSearch() {
  const v = $('#v-search');
  v.innerHTML = `<input id="q" type="search" placeholder="ابحث في الآيات أو أسماء السور"><p class="mut" id="count" style="margin:8px 0"></p><div id="res"></div>`;
  const q = $('#q'); q.value = lastQuery;
  let t;
  q.oninput = () => { clearTimeout(t); t = setTimeout(run, 180); };
  function run() {
    lastQuery = q.value; const n = norm(q.value), res = $('#res'); res.innerHTML = ''; $('#count').textContent = '';
    if (n.length < 2) return;
    INDEX = INDEX || AYAHS.map(a => norm(a[5]) + ' | ' + norm(a[4]));
    META.surahs.forEach((x,k) => { if (norm(x[0]).includes(n.replace(/^سوره /,''))) {
      const b = el('button','item',`سورة ${x[0]}<small>${AR(x[1])} آية</small>`); b.onclick = () => goAyah(IDX[(k+1)+':1']); res.append(b); } });
    const hits = []; INDEX.forEach((t,i) => { if (t.includes(n)) hits.push(i); });
    $('#count').textContent = `عدد الآيات المطابقة: ${AR(hits.length)}` + (hits.length > 100 ? ' (تظهر أول ١٠٠)' : '');
    for (const i of hits.slice(0,100)) {
      const words = AYAHS[i][5].split(' ').map(w => n.split(' ').some(p => norm(w).includes(p)) ? `<mark>${w}</mark>` : w).join(' ');
      const b = el('button','item',`${words}<small>${ref(i)} · صفحة ${AR(AYAHS[i][2])}</small>`); b.onclick = () => goAyah(i); res.append(b);
    }
  }
  run();
}

/* ---------- memorisation ---------- */
const hidden = new Set(); let testing = false;
function renderHifz() {
  const v = $('#v-hifz'), R = S.range || {s:114, from:1, to:6}, total = Object.keys(S.memo).length, max = META.surahs[R.s-1][1];
  const list = []; for (let a = R.from; a <= R.to; a++) list.push(IDX[R.s+':'+a]);
  const done = list.filter(i => S.memo[i]).length;
  v.innerHTML = `<div class="card"><h3>التقدم العام</h3><div class="mut">${AR(total)} من ٦٢٣٦ آية</div><div class="bar"><i style="width:${total/62.36}%"></i></div></div>
  <div class="card"><h3>نطاق الحفظ</h3><select id="hs">${META.surahs.map((x,n) => `<option value="${n+1}" ${n+1===R.s?'selected':''}>${AR(n+1)}. ${x[0]}</option>`).join('')}</select>
    <div class="row"><label>من آية<input id="hf" type="number" min="1" max="${max}" value="${R.from}"></label><label>إلى آية<input id="ht" type="number" min="1" max="${max}" value="${R.to}"></label></div>
    <div class="bar"><i style="width:${done/list.length*100}%"></i></div>
    <div class="row"><button id="test" class="${testing?'on':''}">اختبار الحفظ</button><button id="rev" class="primary">سجّل مراجعة اليوم</button></div>
    <div class="row"><button id="all">حفظتُ النطاق كله</button></div></div>
  <div class="card" id="vs"></div>
  <div class="card"><h3>سجل المراجعة</h3>${Object.keys(S.log).sort().reverse().slice(0,30).map(d => `<div class="mut">${d} — ${S.log[d].join('، ')}</div>`).join('') || '<div class="mut">لا توجد مراجعات بعد.</div>'}</div>`;
  v.append(el('div','row','<button id="hclr" class="danger">مسح بيانات الحفظ</button>'));
  $('#hclr').onclick = () => { if (!confirm('مسح كل الآيات المحفوظة ونطاق الحفظ وسجل المراجعة؟')) return; S.memo = {}; S.log = {}; S.range = null; testing = false; hidden.clear(); save(); renderHifz(); toast('مُسحت بيانات الحفظ'); };
  const box = $('#vs');
  if (testing) box.append(el('p','mut','انقر على الآية لإظهارها أو إخفائها'));
  for (const i of list) {
    const d = el('div','ayah', testing && !hidden.has(i) ? `<span class="mut">• • • ﴿${AR(AYAHS[i][1])}﴾</span>` : AYAHS[i][4]);
    if (S.memo[i]) d.style.borderRight = '3px solid var(--mark)', d.style.paddingRight = '8px';
    d.onclick = () => { if (testing) { hidden.has(i) ? hidden.delete(i) : hidden.add(i); keep(); } else ayahSheet(i); };
    box.append(d);
  }
  function keep() { const y = v.scrollTop; renderHifz(); v.scrollTop = y; }
  const setRange = () => {
    const s = +$('#hs').value, m = META.surahs[s-1][1];
    let from = Math.min(m, Math.max(1, +$('#hf').value || 1)), to = Math.min(m, Math.max(from, +$('#ht').value || m));
    if (s !== R.s) { from = 1; to = Math.min(m,10); }
    S.range = {s, from, to}; hidden.clear(); save(); keep();
  };
  $('#hs').onchange = $('#hf').onchange = $('#ht').onchange = setRange;
  $('#test').onclick = () => { testing = !testing; hidden.clear(); keep(); };
  $('#rev').onclick = () => { const t = `${sname(R.s)} (${AR(R.from)}–${AR(R.to)})`; S.log[today()] = [...new Set([...(S.log[today()]||[]), t])]; save(); toast('سُجّلت المراجعة'); keep(); };
  $('#all').onclick = () => { list.forEach(i => S.memo[i] = S.memo[i] || today()); save(); keep(); };
}

/* ---------- daily wird ---------- */
// wird = {per: pages per day, next: next unread page, khatmas, days: {date: [from, to]}}
const juzOfPage = p => AYAHS[PAGE_AYAHS[p][0]][3];
function streak(days) {
  let n = 0; const d = new Date();
  const k = () => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  if (!days[k()]) d.setDate(d.getDate()-1);
  while (days[k()]) { n++; d.setDate(d.getDate()-1); }
  return n;
}
function renderWird() {
  const v = $('#v-wird'), W = S.wird;
  if (!W) {
    v.innerHTML = `<div class="card"><h3>أنشئ ورداً يومياً</h3>
      <label class="mut">مقدار الورد</label><select id="wp">
        <option value="2">صفحتان</option><option value="4">٤ صفحات</option><option value="5">٥ صفحات</option><option value="10">نصف جزء (١٠ صفحات)</option>
        <option value="21" selected>ختمة في ٢٩ يوماً (٢١ صفحة)</option><option value="c">عدد صفحات آخر</option></select>
      <input id="wc" type="number" min="1" max="604" placeholder="عدد الصفحات يومياً" style="margin-top:8px" hidden>
      <label class="mut">البدء من صفحة</label><input id="ws" type="number" min="1" max="604" value="1">
      <div class="row"><button id="wgo" class="primary">ابدأ</button></div></div>`;
    $('#wp').onchange = e => $('#wc').hidden = e.target.value !== 'c';
    $('#wgo').onclick = () => {
      const per = Math.round(+($('#wp').value === 'c' ? $('#wc').value : $('#wp').value)), next = Math.round(+$('#ws').value);
      if (!(per >= 1 && per <= 604 && next >= 1 && next <= 604)) return toast('أدخل أرقاماً بين ١ و٦٠٤');
      S.wird = {per, next, khatmas:0, days:{}}; save(); renderWird();
    };
    return;
  }
  const done = W.days[today()];
  const from = done ? done[0] : W.next, to = done ? done[1] : Math.min(604, W.next + W.per - 1);
  const read = W.next - 1, left = Math.ceil((604 - read) / W.per);
  v.innerHTML = `<div class="card"><h3>${done ? 'أتممت ورد اليوم ✓' : 'ورد اليوم'}</h3>
      <div>من صفحة ${AR(from)} إلى صفحة ${AR(to)}</div>
      <div class="mut">سورة ${sname(AYAHS[PAGE_AYAHS[from][0]][0])} · الجزء ${AR(juzOfPage(from))}</div>
      <div class="row"><button id="wr">اقرأ</button>${done ? '<button id="wm">ورد إضافي</button>' : '<button id="wd" class="primary">أتممت الورد</button>'}</div>
      ${done ? '<div class="row"><button id="wu">تراجع</button></div>' : ''}</div>
    <div class="card"><h3>الختمة</h3><div class="bar"><i style="width:${read/6.04}%"></i></div>
      <div class="mut">${AR(read)} من ٦٠٤ صفحات · المتبقي ${AR(left)} يوماً تقريباً</div>
      <div class="mut">أيام متتالية: ${AR(streak(W.days))} · ختمات مكتملة: ${AR(W.khatmas)}</div></div>
    <div class="row"><button id="wx" class="danger">مسح بيانات الورد</button></div>`;
  const complete = (a, b) => {
    W.prev = {next:W.next, khatmas:W.khatmas, day:W.days[today()] || null};
    W.days[today()] = [a, b];
    if (b >= 604) { W.next = 1; W.khatmas++; toast('تمت الختمة، تقبل الله منك'); } else W.next = b + 1;
    save(); renderWird();
  };
  $('#wr').onclick = () => go(from);
  if ($('#wd')) $('#wd').onclick = () => complete(from, to);
  if ($('#wm')) $('#wm').onclick = () => { const a = W.next, b = Math.min(604, a + W.per - 1); W.prev = {next:W.next, khatmas:W.khatmas, day:done}; W.days[today()] = [a,b]; if (b >= 604) { W.next = 1; W.khatmas++; } else W.next = b+1; save(); renderWird(); go(a); };
  if ($('#wu')) $('#wu').onclick = () => { if (!W.prev) return; W.next = W.prev.next; W.khatmas = W.prev.khatmas; if (W.prev.day) W.days[today()] = W.prev.day; else delete W.days[today()]; W.prev = null; save(); renderWird(); };
  $('#wx').onclick = () => { if (confirm('مسح خطة الورد وسجلها وعدد الختمات؟')) { S.wird = null; save(); renderWird(); toast('مُسحت بيانات الورد'); } };
}

/* ---------- index tab ---------- */
let indexTab = 'surah';
function renderIndex() {
  const D = $('#v-index');
  D.innerHTML = `<div class="subtabs">${[['surah','السور'],['juz','الأجزاء'],['hizb','الأحزاب'],['page','الصفحات'],['marks','الإشارات'],['set','الإعدادات']]
    .map(([k,t]) => `<button data-k="${k}" class="${k===indexTab?'on':''}">${t}</button>`).join('')}</div><div class="body"></div>`;
  D.querySelector('.subtabs').onclick = e => { if (e.target.dataset.k) { indexTab = e.target.dataset.k; renderIndex(); D.scrollTop = 0; } };
  const B = D.querySelector('.body');
  const item = (t, sub, fn) => { const b = el('button','item', `${t}<small>${sub}</small>`); b.onclick = fn; B.append(b); };
  if (indexTab === 'surah') META.surahs.forEach((x,n) => { const i = IDX[(n+1)+':1']; item(`${AR(n+1)}. ${x[0]}`, `${x[2]?'مكية':'مدنية'} · ${AR(x[1])} آية · صفحة ${AR(AYAHS[i][2])}`, () => goAyah(i)); });
  if (indexTab === 'juz') JUZ_PAGE.forEach((i,n) => item(`الجزء ${AR(n+1)}`, `${ref(i)} · صفحة ${AR(AYAHS[i][2])}`, () => goAyah(i)));
  if (indexTab === 'hizb') META.hizb.forEach(([s,a],n) => { const i = IDX[s+':'+a]; item(`الحزب ${AR(n+1)}`, `${ref(i)} · صفحة ${AR(AYAHS[i][2])}`, () => goAyah(i)); });
  if (indexTab === 'page') {
    B.innerHTML = `<label>رقم الصفحة (١ – ٦٠٤)</label><input id="pn" type="number" min="1" max="604" value="${S.page}"><div class="row"><button id="pg" class="primary">انتقال</button></div>`;
    $('#pg').onclick = () => go(+$('#pn').value);
  }
  if (indexTab === 'marks') {
    if (S.stop) item('🔖 علامة التوقف', stopLabel(S.stop), () => go(S.stop.page));
    if (!S.pmarks.length) B.append(el('p','mut','لإضافة صفحة: من المصحف اضغط 🔖 ثم «أضف الصفحة إلى الإشارات».'));
    S.pmarks.forEach(p => item(`صفحة ${AR(p)}`, `سورة ${sname(AYAHS[PAGE_AYAHS[p][0]][0])} · الجزء ${AR(juzOfPage(p))}`, () => go(p)));
  }
  if (indexTab === 'set') settings(B);
}
function settings(B) {
  B.innerHTML = `<label>طريقة العرض</label><select id="md"><option value="mushaf">المصحف (١٥ سطراً)</option><option value="read">قراءة حرة</option></select>
    <label>تكبير صفحة المصحف</label><input id="zm" type="range" min="1" max="2" step="0.1" value="${S.zoom}">
    <label>حجم الخط (القراءة والتفسير)</label><input id="fs" type="range" min="20" max="48" value="${S.fs}">
    <label>تباعد الأسطر (القراءة)</label><input id="lh" type="range" min="1.8" max="3" step="0.1" value="${S.lh}">
    <label>استدارة البطاقات</label><input id="rd" type="range" min="0" max="24" value="${S.r}">
    <label><input id="tk" type="checkbox" style="width:auto" ${S.tashkeel?'checked':''}> إظهار التشكيل (القراءة الحرة)</label>
    <label>النسخة الاحتياطية</label><textarea id="bk" rows="4" placeholder="الصق النسخة هنا لاستعادتها" dir="ltr"></textarea>
    <div class="row"><button id="ex">تصدير</button><button id="im">استعادة</button></div>
    ${'serviceWorker' in navigator && !window.Android ? '<div class="row"><button id="dl">تنزيل المصحف كاملاً</button></div>' : ''}`;
  $('#md').value = S.mode;
  const set = (id, key, conv) => $('#'+id).onchange = e => { S[key] = conv(e.target); save(); applyLook(); current(); };
  set('md','mode', t => t.value); set('zm','zoom', t => +t.value); set('fs','fs', t => +t.value);
  set('lh','lh', t => +t.value); set('rd','r', t => +t.value); set('tk','tashkeel', t => t.checked);
  $('#ex').onclick = () => { const t = $('#bk'); t.value = JSON.stringify(S); t.select(); try { document.execCommand('copy'); toast('نُسخت، احفظها في ملاحظة'); } catch (e) {} };
  $('#im').onclick = () => {
    try {
      const o = JSON.parse($('#bk').value), okA = i => Number.isInteger(+i) && +i >= 0 && +i < 6236;
      const okP = p => Number.isInteger(p) && p >= 1 && p <= 604;
      if (!(okP(o.page) && (o.marks || []).every(okA) && (o.pmarks || []).every(okP))) throw 0;
      if (o.stop && !okP(o.stop.page)) throw 0;
      S = {...DEFAULTS, ...o}; migrate(); save(); applyLook(); tab('mushaf'); toast('تمت الاستعادة');
    } catch (e) { toast('النسخة غير صالحة'); }
  };
  if ($('#dl')) $('#dl').onclick = async () => {
    for (let p = 1; p <= 604; p++) { try { await fetch(`fonts/qcf/p${String(p).padStart(3,'0')}.woff2`); } catch (e) { return toast('توقف التنزيل، تحقق من الاتصال'); } if (p % 20 === 0) toast(`${AR(p)} / ٦٠٤`); }
    toast('اكتمل التنزيل');
  };
}

/* ---------- navigation and gestures ---------- */
function current() {
  ({mushaf:renderPage, index:renderIndex, tafsir:renderTafsir, search:renderSearch, hifz:renderHifz, wird:renderWird})[S.tab]();
}
function tab(name) {
  S.tab = name; save(); closeSheet();
  document.querySelectorAll('.view').forEach(v => v.hidden = v.id !== 'v-'+name);
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  document.body.classList.toggle('immersive', name === 'mushaf');
  if (name !== 'mushaf') $('#title').textContent = document.querySelector(`[data-tab=${name}]`).textContent;
  current();
}
window.appBack = () => {
  if (!$('#sheet').hidden) { closeSheet(); return true; }
  if (S.tab !== 'mushaf') { tab('mushaf'); return true; }
  if (window.Android && Android.exit && !(S.stop && S.stop.page === S.page)) { exitSheet(); return true; }
  return false;
};
function gestures() {
  let x, y, multi = false;
  const box = $('#page');
  box.addEventListener('touchstart', e => { multi = e.touches.length > 1; x = e.touches[0].clientX; y = e.touches[0].clientY; }, {passive:true});
  box.addEventListener('touchend', e => {
    if (multi || S.zoom > 1 || (window.visualViewport && visualViewport.scale > 1.05)) return;
    const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
    // Arabic book: dragging to the right turns to the next page.
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)*1.6) go(S.page + (dx > 0 ? 1 : -1));
  }, {passive:true});
  box.onclick = e => {
    const t = e.target.closest('[data-i]');
    if (!$('#sheet').hidden) { closeSheet(); selected = null; highlight(); return; }
    // With the bars hidden, a tap shows them. With the bars shown, a tap on an ayah opens its menu.
    if (document.body.classList.contains('immersive')) { document.body.classList.remove('immersive'); return; }
    if (t) ayahSheet(+t.dataset.i); else document.body.classList.add('immersive');
  };
  addEventListener('keydown', e => { if (S.tab !== 'mushaf' || e.target.matches('input,textarea,select')) return; if (e.key === 'ArrowLeft') go(S.page+1); if (e.key === 'ArrowRight') go(S.page-1); });
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (S.tab === 'mushaf') renderPage(); }, 150); });
}
// Older versions bookmarked single ayahs; turn those into page bookmarks.
function migrate() {
  S.pmarks = [...new Set([...(S.pmarks || []), ...(S.marks || []).map(i => AYAHS[i][2])])].sort((a,b) => a-b);
  S.marks = [];
  if (S.stop) S.stop = {page: S.stop.page};
}
(async function init() {
  applyLook();
  try {
    [PAGES, AYAHS, TAFSIR, META] = await Promise.all(['pages','ayahs','tafsir','meta'].map(n =>
      fetch(`data/${n}.json`).then(r => { if (!r.ok) throw new Error(n); return r.json(); })));
  } catch (e) { $('#page').textContent = 'تعذّر تحميل البيانات. أعد فتح التطبيق.'; return; }
  AYAHS.forEach((a,i) => { IDX[a[0]+':'+a[1]] = i; (PAGE_AYAHS[a[2]] ||= []).push(i); if (!i || AYAHS[i-1][3] !== a[3]) JUZ_PAGE.push(i); });
  $('#stopBtn').onclick = stopSheet;
  migrate(); save();
  $('#nightBtn').onclick = () => { S.night = !S.night; save(); applyLook(); };
  $('#tabs').onclick = e => { if (e.target.dataset.tab) { selected = null; tab(e.target.dataset.tab); } };
  gestures();
  tab(S.tab);
  if ('serviceWorker' in navigator && !window.Android && location.protocol.startsWith('http') && location.hostname !== 'app.local') navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
