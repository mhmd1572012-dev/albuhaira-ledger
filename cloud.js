/* ===== البحيرة السحابي: مزامنة بيانات الدفتر مع قاعدة بيانات Supabase =====
   يعمل قبل أي سكربت آخر في الصفحة. يلتقط كل كتابة يقوم بها البرنامج في مخزن المتصفح
   (المفاتيح التي تبدأ بـ clean1:) ويرفعها إلى السحابة، ويُنزل البيانات عند الدخول. */
(function () {
  'use strict';
  var CFG = {
    url: 'https://plrnaipluwlmtiodqetu.supabase.co',
    key: 'sb_publishable_cATO5M_vTe8lCY_h_nMqwg_Fzli1OOR',
    table: 'buhaira_kv',
    prefix: 'clean1:'
  };
  var LS = window.localStorage, SP = Storage.prototype;
  var N = { get: SP.getItem, set: SP.setItem, rem: SP.removeItem, key: SP.key, clear: SP.clear };
  var nget = function (k) { return N.get.call(LS, k); };
  var nset = function (k, v) { return N.set.call(LS, k, v); };
  var nrem = function (k) { return N.rem.call(LS, k); };
  var jget = function (k, d) { try { var v = nget(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  var jset = function (k, v) { try { nset(k, JSON.stringify(v)); } catch (e) {} };
  var K = { session: 'cloud:session', owner: 'cloud:owner', pending: 'cloud:pending', last: 'cloud:last', device: 'cloud:device', st: 'cloud:stsync', keep: 'cloud:keep', rev: 'cloud:rev' };
  var device = nget(K.device);
  if (!device) { device = Math.random().toString(36).slice(2) + Date.now().toString(36); try { nset(K.device, device); } catch (e) {} }
  var synced = function (k) { return typeof k === 'string' && k.indexOf(CFG.prefix) === 0; };

  /* ---------- المنشآت ----------
     المنشأة الأساسية (المعرّف '') تبقى مفاتيحها كما كانت: clean1:…
     ولكل منشأة أخرى مفاتيح مستقلة: clean1@المعرّف:…  والبرنامج لا يرى إلا مفاتيح المنشأة المفتوحة.
     بطاقة كل منشأة (اسمها وحالتها) في cloud-ent:المعرّف */
  var REG = 'cloud-ent:', E = { cur: 'cloud:ent', has: 'cloud:has:' }, ROWS = 1000;
  var sget = function (k) { try { return N.get.call(sessionStorage, k); } catch (e) { return null; } };
  var sset = function (k, v) { try { N.set.call(sessionStorage, k, v); } catch (e) {} };
  var srem = function (k) { try { N.rem.call(sessionStorage, k); } catch (e) {} };
  /* نافذة داخل البرنامج: الصفحة الأصلية وحدها ترفع إلى السحابة */
  var host = null; try { if (window.parent !== window && window.parent.BuhairaCloud && window.parent.BuhairaCloud.mark) host = window.parent.BuhairaCloud; } catch (e) {}
  var ENT = host ? host.ent() : (sget(E.cur) == null ? (nget(E.cur) || '') : sget(E.cur));
  var pfx = function (id) { return id ? 'clean1@' + id + ':' : CFG.prefix; };
  var phys = function (k) { return ENT && synced(k) ? pfx(ENT) + k.slice(CFG.prefix.length) : k; };
  /* المفتاح كما يعرفه البرنامج، أو '' إن كان لمنشأة غير المفتوحة */
  var logical = function (k) { k = String(k || ''); if (k.indexOf('clean1') !== 0) return k; var p = pfx(ENT); return k.indexOf(p) === 0 ? CFG.prefix + k.slice(p.length) : ''; };
  var entOf = function (k) { var m = /^clean1@([a-z0-9]+):/.exec(k); return m ? m[1] : synced(k) ? '' : null; };
  var lastKey = function (id) { return K.last + (id ? ':' + id : ''); };
  var allKeys = function (f) { var a = []; for (var i = 0; i < LS.length; i++) { var k = N.key.call(LS, i); if (f(k)) a.push(k); } return a; };
  var localKeys = function (id) { return allKeys(function (k) { return entOf(k) === (id === undefined ? ENT : id); }); };
  /* عند تغيّر صاحب الحساب أو الخروج: لا يبقى على الجهاز شيء من أي منشأة */
  function wipe() { allKeys(function (k) { return entOf(k) !== null || k.indexOf(REG) === 0 || k.indexOf(E.has) === 0 || k.indexOf(K.last) === 0 || k === E.cur || k === K.pending || k === K.rev; }).forEach(nrem); baseClear(); pending = {}; held = {}; lastSync = EPOCH; ENT = ''; srem(E.cur); }
  var EPOCH = '1970-01-01T00:00:00Z';

  /* ---------- الجلسة ---------- */
  function getSession() { return jget(K.session, null); }
  function setSession(s) {
    if (!s) { nrem(K.session); return null; }
    var o = { access_token: s.access_token, refresh_token: s.refresh_token,
      expires_at: s.expires_at || (Math.floor(Date.now() / 1000) + (s.expires_in || 3600)),
      user: s.user ? { id: s.user.id, email: s.user.email } : (getSession() || {}).user };
    jset(K.session, o); return o;
  }
  function authFetch(path, body, method) {
    return fetch(CFG.url + '/auth/v1/' + path, {
      method: method || 'POST',
      headers: { apikey: CFG.key, 'Content-Type': 'application/json', Authorization: 'Bearer ' + ((method === 'PUT' && getSession()) ? getSession().access_token : CFG.key) },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.msg || j.error_description || j.message || j.error || ('HTTP ' + r.status)); e.status = r.status; e.code = j.error_code || j.code; throw e; } return j; }); });
  }
  /* رابط استعادة كلمة المرور يصل إلى البريد ويعود إلى صفحة الدخول */
  function homeUrl() { return location.origin + location.pathname.replace(/[^/]*$/, ''); }
  function recover(email) { return authFetch('recover?redirect_to=' + encodeURIComponent(homeUrl()), { email: String(email || '').trim() }); }
  var AR = [
    [/Invalid login credentials/i, 'البريد أو كلمة المرور غير صحيحة'],
    [/Email not confirmed/i, 'لم يتم تأكيد البريد بعد — افتح رسالة التأكيد في بريدك'],
    [/already registered/i, 'هذا البريد مسجّل مسبقاً'],
    [/Signups not allowed/i, 'إنشاء الحسابات الجديدة مغلق — تواصل مع مدير النظام'],
    [/Failed to fetch|Load failed|NetworkError/i, 'تعذّر الاتصال بالخادم — تحقق من الإنترنت'],
    [/rate limit|security purposes/i, 'طلبات كثيرة. انتظر قليلاً ثم أعد المحاولة'],
    [/different from the old/i, 'هذه هي كلمة المرور الحالية نفسها — اختر كلمة أخرى'],
    [/Password should|weak/i, 'كلمة المرور ضعيفة — استخدم 8 أحرف على الأقل'],
    [/link is invalid|expired/i, 'الرابط منتهي أو استُخدم من قبل — اطلب رابطاً جديداً'],
    [/not authorized|sending .*email/i, 'تعذّر إرسال الرسالة من الخادم — راجع إعدادات البريد في Supabase']
  ];
  function errText(e) { var m = (e && e.message) || String(e); for (var i = 0; i < AR.length; i++) if (AR[i][0].test(m)) return AR[i][1]; return m; }
  var refreshing = null;
  function token() {
    var s = getSession();
    if (!s) return Promise.reject(Object.assign(new Error('no session'), { auth: true }));
    if (s.expires_at - 90 > Date.now() / 1000) return Promise.resolve(s.access_token);
    if (!refreshing) refreshing = authFetch('token?grant_type=refresh_token', { refresh_token: s.refresh_token })
      .then(function (j) { return setSession(j).access_token; })
      .catch(function (e) { if (e.status === 400 || e.status === 401) { setSession(null); e.auth = true; } throw e; })
      .then(function (t) { refreshing = null; return t; }, function (e) { refreshing = null; throw e; });
    return refreshing;
  }
  function rest(query, opt) {
    opt = opt || {};
    return token().then(function (t) {
      return fetch(CFG.url + '/rest/v1/' + query, {
        method: opt.method || 'GET', keepalive: !!opt.keepalive,
        headers: Object.assign({ apikey: CFG.key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, opt.headers || {}),
        body: opt.body
      });
    }).then(function (r) {
      if (r.status === 401) { var e = new Error('401'); e.auth = true; throw e; }
      if (!r.ok) return r.text().then(function (t) { throw new Error('HTTP ' + r.status + ' ' + t.slice(0, 200)); });
      return r.status === 204 ? null : r.json().catch(function () { return null; });
    });
  }

  /* ---------- حماية من الكتابة فوق عمل جهاز آخر ----------
     الدفتر وبيانات المحطات لا يُرفعان إلا فوق النسخة التي بُني عليها العمل. إن سبق جهازٌ آخر يُعلَّق الرفع
     (held) حتى تُدمج النسختان عند الدخول، اعتماداً على آخر نسخة مشتركة محفوظة في IndexedDB. */
  var LEDGER = 'bahira-ledger-v1', STATIONS = 'buhaira_stations_v1', held = {};
  var tail = function (k) { return String(k).slice(String(k).indexOf(':') + 1); };
  var crit = function (k) { return entOf(k) !== null && (tail(k) === LEDGER || tail(k) === STATIONS); };
  var setRev = function (k, t) { var r = jget(K.rev, {}) || {}; if (t) r[k] = t; else delete r[k]; jset(K.rev, r); };
  var idbOpen = window.IDBFactory && window.IDBFactory.prototype.open, baseDb = null;
  function bases() { if (!baseDb) baseDb = new Promise(function (res, rej) { var q = idbOpen.call(window.indexedDB, 'cloud-base', 1); q.onupgradeneeded = function () { q.result.createObjectStore('b', { keyPath: 'k' }); }; q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); }; }); return baseDb; }
  function baseTx(mode, fn) { return Promise.resolve().then(bases).then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('b', mode), q = fn(t.objectStore('b')); t.oncomplete = function () { res(q && q.result); }; t.onerror = t.onabort = function () { rej(t.error); }; }); }).catch(function () { baseDb = null; return null; }); }
  function baseSet(k, rev, v) { return baseTx('readwrite', function (o) { return o.put({ k: k, rev: rev, v: v }); }); }
  function baseGet(k) { return baseTx('readonly', function (o) { return o.get(k); }).then(function (x) { return x && x.rev === (jget(K.rev, {}) || {})[k] ? x.v : null; }); }
  function baseClear() { baseTx('readwrite', function (o) { return o.clear(); }); }
  var one = function (k) { return CFG.table + '?key=eq.' + encodeURIComponent(k); };
  /* true = رُفع، false = سبق جهاز آخر */
  function putSafe(u, n) {
    var k = u.key, known = (jget(K.rev, {}) || {})[k];
    var saved = function (r) { if (!r || !r[0]) return null; setRev(k, r[0].updated_at); return baseSet(k, r[0].updated_at, u.value).then(function () { return true; }); };
    var look = function () {
      return rest(one(k) + '&select=updated_at,device').then(function (r) {
        var x = r && r[0]; if (n > 2) throw new Error('تعذّر تأكيد الحفظ في السحابة');
        if (!x) { setRev(k, null); return ins(); }
        if (x.device === device || (!known && x.updated_at <= (nget(lastKey(entOf(k))) || EPOCH))) { setRev(k, x.updated_at); return putSafe(u, n + 1); }
        /* جهاز آخر أعاد رفع المحتوى نفسه دون تغيير: ليس تعارضاً */
        return !known ? false : baseGet(k).then(function (b) { if (b == null) return false; return rest(one(k) + '&select=value,updated_at').then(function (q) { if (!q || !q[0] || q[0].value !== b) return false; setRev(k, q[0].updated_at); return baseSet(k, q[0].updated_at, b).then(function () { return putSafe(u, n + 1); }); }); });
      });
    };
    var ins = function () { return rest(CFG.table + '?on_conflict=owner,key&select=key,updated_at', { method: 'POST', body: JSON.stringify([u]), headers: { Prefer: 'resolution=ignore-duplicates,return=representation' } }).then(saved).then(function (y) { return y || putSafe(u, n + 1); }); };
    if (!known) return look();
    return baseGet(k).then(function (b) { return b === u.value ? true : send(); });
    function send() { return rest(one(k) + '&updated_at=eq.' + encodeURIComponent(known) + '&select=key,updated_at', { method: 'PATCH', body: JSON.stringify({ value: u.value, device: device }), headers: { Prefer: 'return=representation' } }).then(saved).then(function (y) { return y || look(); }); }
  }

  /* ---------- دمج نسختين ---------- */
  var isO = function (x) { return !!x && typeof x === 'object' && !Array.isArray(x); };
  var canon = function (x) { return x === undefined ? '' : JSON.stringify(x, function (k, v) { if (!isO(v)) return v; var o = {}; Object.keys(v).sort().forEach(function (q) { o[q] = v[q]; }); return o; }); };
  var eq = function (a, b) { return canon(a) === canon(b); };
  var union = function () { var o = {}; [].forEach.call(arguments, function (x) { Object.keys(x || {}).forEach(function (k) { o[k] = 1; }); }); return Object.keys(o); };
  var own = function (o, k) { return o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined; };
  /* b الأصل المشترك، l هذا الجهاز، r السحابة. pick(path,l,r) يحسم ما تغيّر في الجهتين */
  function m3(b, l, r, path, pick, whole) {
    if (eq(l, r)) return r; if (eq(l, b)) return r; if (eq(r, b)) return l;
    if (isO(l) && isO(r) && !(whole && path.length >= whole)) { var o = {}; union(r, l).forEach(function (k) { var v = m3(isO(b) ? own(b, k) : undefined, own(l, k), own(r, k), path.concat(k), pick, whole); if (v !== undefined) o[k] = v; }); return o; }
    return pick(path, l, r);
  }
  function tally(a) { var m = new Map(); a.forEach(function (x) { var c = canon(x); m.set(c, (m.get(c) || 0) + 1); }); return m; }
  function minus(a, b) { var B = tally(b); return a.filter(function (x) { var c = canon(x), n = B.get(c) || 0; if (n) { B.set(c, n - 1); return false; } return true; }); }
  /* أسطر اليوم: تُجمع بحسب المرجع، فإضافتان مختلفتان في اليوم نفسه تبقيان معاً */
  function mLines(b, l, r, clash) {
    if (eq(l, r) || eq(l, b)) return r; if (eq(r, b)) return l;
    var g = function (a, f) { return a.filter(function (x) { return String(x.ref || '') === f; }); }, refs = {}, out = r.slice();
    b.concat(l, r).forEach(function (x) { refs[String(x.ref || '')] = 1; });
    Object.keys(refs).forEach(function (f) {
      var B = g(b, f), L = g(l, f), X = g(r, f), dl = minus(B, L), al = minus(L, B), dr = minus(B, X), ar = minus(X, B);
      if (!dl.length && !al.length) return; if (!dr.length && !ar.length) { out = minus(out, dl).concat(al); return; }
      if (!minus(L, X).length && !minus(X, L).length) return;
      if (f || minus(dl, minus(dl, dr)).length) { clash(); return; }
      out = minus(out, dl).concat(al);
    });
    return out;
  }
  var DOCS = { sales: 'فاتورة مبيعات', purch: 'فاتورة مشتريات', crs: 'إشعار دائن', drs: 'إشعار مدين', crp: 'إشعار دائن مشتريات', drp: 'إشعار مدين مشتريات', rcpt: 'سند قبض', pay: 'سند صرف' };
  var nm = function (s) { return String(s || '').trim().replace(/\s+/g, ' ').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي'); };
  function mergeLedger(b, l, r) {
    var clash = {}, notes = [], sec = function (x, k) { return (x && x[k]) || {}; };
    var hit = function (t) { clash[t] = 1; };
    /* حساب أُنشئ بالاسم نفسه على الجهازين: يصبح حساباً واحداً */
    var txt = null, bA = sec(b, 'accounts'), rA = sec(r, 'accounts');
    Object.keys(sec(l, 'accounts')).forEach(function (id) { if (bA[id] || rA[id]) return; var a = l.accounts[id], t = Object.keys(rA).filter(function (q) { return !sec(l, 'accounts')[q] && nm(rA[q].name) === nm(a.name) && rA[q].type === a.type; })[0]; if (t) txt = (txt || JSON.stringify(l)).split('"' + id + '"').join('"' + t + '"'); });
    l = JSON.parse(txt || JSON.stringify(l));
    var it = function (x, k) { return sec(sec(x, 'settings')['d_' + k], 'items'); };
    /* مستندان مختلفان أخذا الرقم نفسه: مستند هذا الجهاز يأخذ الرقم التالي */
    Object.keys(DOCS).forEach(function (k) {
      var L = it(l, k), X = it(r, k), Bk = it(b, k);
      Object.keys(L).sort().forEach(function (no) {
        if (Bk[no] || !X[no] || eq(L[no], X[no])) return;
        var m = /^(.*?)(\d+)$/.exec(no); if (!m) return hit(DOCS[k] + ' ' + no);
        var mx = 0; union(L, X).forEach(function (q) { if (q.indexOf(m[1]) === 0 && /^\d+$/.test(q.slice(m[1].length))) mx = Math.max(mx, +q.slice(m[1].length)); });
        var nw = m[1] + String(mx + 1).padStart(m[2].length, '0'), rec = L[no]; delete L[no]; rec.no = nw; L[nw] = rec;
        Object.keys(sec(l, 'days')).forEach(function (d) { (l.days[d].lines || []).forEach(function (x) { if (String(x.ref) === no) { x.ref = nw; x.desc = String(x.desc || '').split(no).join(nw); } }); });
        ['rcpt', 'pay'].forEach(function (q) { var P = it(l, q); Object.keys(P).forEach(function (n) { var al = P[n].alloc; if (al && al[no] !== undefined) { al[nw] = al[no]; delete al[no]; } }); });
        ['crs', 'drs', 'crp', 'drp'].forEach(function (q) { var P = it(l, q); Object.keys(P).forEach(function (n) { if (P[n].origNo === no) P[n].origNo = nw; }); });
        notes.push(DOCS[k] + ' رقم ' + no + ' صدرت على جهازين، فأصبح رقم مستند هذا الجهاز ' + nw);
      });
    });
    var out = { accounts: m3(bA, sec(l, 'accounts'), rA, [], function (p, x, y) { return y === undefined ? x : y; }), days: {}, pages: {}, settings: {} };
    var lines = function (x) { return (x && x.lines) || []; };
    union(sec(b, 'days'), sec(l, 'days'), sec(r, 'days')).forEach(function (d) {
      var B = own(b.days, d), L = own(l.days, d), X = own(r.days, d); if (eq(L, X) || eq(L, B)) { if (X) out.days[d] = X; return; } if (eq(X, B)) { if (L) out.days[d] = L; return; }
      var ls = mLines(lines(B), lines(L), lines(X), function () { hit('قيود يوم ' + d); }); if (ls.length) out.days[d] = Object.assign({}, X, L, { lines: ls });
    });
    union(sec(b, 'pages'), sec(l, 'pages'), sec(r, 'pages')).forEach(function (id) {
      var B = own(b.pages, id), L = own(l.pages, id), X = own(r.pages, id), t = 'صفحة ' + ((L || X || B).name || ''), v;
      if (L && X && (L.lines || X.lines) && !eq(L, X)) { v = m3(Object.assign({}, B, { lines: 0 }), Object.assign({}, L, { lines: 0 }), Object.assign({}, X, { lines: 0 }), [], function (p, x, y) { return y; }); v.lines = mLines(lines(B), lines(L), lines(X), function () { hit(t); }); }
      else v = m3(B, L, X, [], function (p, x, y) { if (p[0] !== 'updatedAt') hit(t); return y; });
      if (v !== undefined) out.pages[id] = v;
    });
    union(sec(b, 'settings'), sec(l, 'settings'), sec(r, 'settings')).forEach(function (id) {
      var B = own(b.settings, id), L = own(l.settings, id), X = own(r.settings, id), v;
      if (id === 'lock' && L && X && !eq(L, B) && !eq(X, B)) v = (L.until || '') > (X.until || '') ? L : X;
      else if (id === 'seq' && L && X) v = m3(B, L, X, [], function (p, x, y) { return p[p.length - 1] === 'next' ? Math.max(+x || 1, +y || 1) : y === undefined ? x : y; });
      else if (id.indexOf('d_') === 0 || id === 'stockadj') v = m3(B, L, X, [], function (p, x, y) { if (p[0] !== 'items' || !p[1]) return y; hit(id === 'stockadj' ? 'تسوية مخزون' : (DOCS[id.slice(2)] || 'مستند') + ' ' + p[1]); return y; }, 2);
      else if (id === 'users' || id === 'erp') v = m3(B, L, X, [], function (p, x, y) { return y; });
      else v = m3(B, L, X, [], function (p, x) { return x; });
      if (v !== undefined) out.settings[id] = v;
    });
    /* حساب حُذف في جهاز وقُيّد عليه في الآخر يبقى */
    var used = function (x) { if (x.acc && !out.accounts[x.acc]) { var a = own(rA, x.acc) || own(l.accounts, x.acc) || own(bA, x.acc); if (a) out.accounts[x.acc] = a; } };
    ['days', 'pages'].forEach(function (c) { Object.keys(out[c]).forEach(function (k) { lines(out[c][k]).forEach(used); }); });
    ['rcpt', 'pay', 'sales', 'purch', 'crs', 'drs', 'crp', 'drp'].forEach(function (k) { var P = it(out, k); Object.keys(P).forEach(function (n) { used({ acc: P[n].party }); used({ acc: P[n].cash }); }); });
    return { v: out, clash: Object.keys(clash), notes: notes };
  }
  function mergeStations(b, l, r) {
    var clash = {}, T = { days: 'يوميات المحطات', payments: 'السداد والقيود', purchases: 'فواتير الشراء', supPays: 'سداد الموردين', bankTx: 'حركات البنك', customers: 'العملاء', prices: 'الأسعار' }, out = {}, id = function (x) { return isO(x) ? x.id || x.name : undefined; };
    var keyed = function (a) { var s = {}; return a.every(function (x) { var i = id(x); if (i === undefined || i === '' || own(s, i)) return false; s[i] = 1; return true; }); };
    var mp = function (a) { var m = {}; a.forEach(function (x) { m[' ' + id(x)] = x; }); return m; };
    union(b, l, r).forEach(function (c) {
      var B = own(b, c), L = own(l, c), X = own(r, c), v, hit = function () { clash[T[c] || c] = 1; };
      if (Array.isArray(L) && Array.isArray(X)) {
        B = Array.isArray(B) ? B : [];
        if (keyed(B) && keyed(L) && keyed(X)) { v = m3(mp(B), mp(L), mp(X), [], function (p, x, y) { hit(); return y; }, 1); v = Object.keys(v).map(function (k) { return v[k]; }); }
        else v = eq(L, B) ? X : eq(X, B) ? L : minus(X, minus(B, L)).concat(minus(minus(L, B), minus(X, B)));
      } else v = m3(B, L, X, [], function (p, x, y) { if (c !== 'settings') hit(); return y; });
      if (v !== undefined) out[c] = v;
    });
    /* يوم المحطة الواحد لا يُسجَّل مرتين */
    var dup = function (d) { var s = {}, n = 0; (d || []).forEach(function (x) { var k = x.stationId + '|' + x.date; if (own(s, k)) n++; s[k] = 1; }); return n; };
    if (dup(out.days) > Math.max(dup(l.days), dup(r.days))) clash[T.days] = 1;
    return { v: out, clash: Object.keys(clash), notes: [] };
  }
  function merge(k, b, l, r) { try { var B = JSON.parse(b), L = JSON.parse(l), X = JSON.parse(r); if (!isO(B) || !isO(L) || !isO(X)) return null; return tail(k) === LEDGER ? mergeLedger(B, L, X) : mergeStations(B, L, X); } catch (e) { return null; } }
  function vault(k, v, name) { var o = {}; o[tail(k)] = v; var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: 'buhaira-vault', v: 1, ts: new Date().toISOString(), title: name, keys: o })], { type: 'application/json' })); a.download = name.replace(/\s+/g, '-') + '-' + new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.json'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  /* تعديلان مختلفان على الشيء نفسه: القرار للمستخدم، والنسخة الأخرى تُنزَّل ملفاً أولاً */
  function ask(k, list, loc, rem) {
    return new Promise(function (res) {
      var d = document.createElement('div'); d.id = 'cloud-ask'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'cloud-ask-t');
      d.style.cssText = 'position:fixed;inset:0;z-index:2147483003;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font:15px/1.8 system-ui,Tahoma,sans-serif';
      d.innerHTML = '<div style="background:#fff;color:#1c1c1e;border-radius:18px;padding:22px;max-width:520px;max-height:90vh;overflow:auto"><h2 id="cloud-ask-t" style="margin:0 0 8px;font-size:19px">عدّل جهازان الشيء نفسه</h2><p style="margin:0">في ' + (tail(k) === LEDGER ? 'الدفتر' : 'حسابات المحطات') + ' تعديلان مختلفان لا يمكن دمجهما:</p><ul></ul><p style="margin:0 0 14px">اختر النسخة التي تعتمدها. تُنزَّل النسخة الأخرى ملفاً على جهازك قبل المتابعة، فلا يضيع منها شيء.</p><button type="button" data-a="r"></button><button type="button" data-a="l"></button></div>';
      var ul = d.querySelector('ul'); (list.length ? list : ['لا تتوفر آخر نسخة مشتركة للمقارنة']).slice(0, 12).forEach(function (t) { var i = document.createElement('li'); i.textContent = t; ul.appendChild(i); });
      var bs = d.querySelectorAll('button'); bs[0].textContent = 'اعتماد نسخة السحابة'; bs[1].textContent = 'اعتماد نسخة هذا الجهاز';
      bs.forEach(function (x) { x.style.cssText = 'display:block;width:100%;min-height:46px;margin-top:8px;border-radius:12px;border:1px solid #0f5c4a;background:#fff;color:#0f5c4a;font:inherit;font-weight:600;cursor:pointer'; x.onclick = function () { var keep = x.dataset.a; vault(k, keep === 'r' ? loc : rem, keep === 'r' ? 'نسخة هذا الجهاز' : 'نسخة السحابة'); d.remove(); res(keep); }; });
      document.body.appendChild(d); bs[0].focus();
    });
  }
  function resolveKey(k) {
    return Promise.all([rest(one(k) + '&select=value,updated_at,device'), baseGet(k)]).then(function (a) {
      var x = a[0] && a[0][0], loc = nget(k), b = a[1]; if (!x || loc == null) { setRev(k, null); return; }
      var use = function (v, up) { nset(k, v); setRev(k, x.updated_at); bumpLast(x.updated_at); if (up) { pending[k] = 1; savePending(); } else { delete pending[k]; savePending([k]); } return baseSet(k, x.updated_at, x.value); };
      if (x.value === loc || b === loc) return use(x.value, false);
      if (b === x.value) return use(loc, true);
      var m = b == null ? null : merge(k, b, loc, x.value);
      if (m && !m.clash.length) { var n = jget('cloud:merged', []) || []; jset('cloud:merged', n.concat(['دُمج عملك مع تغييرات جهاز آخر في ' + (tail(k) === LEDGER ? 'الدفتر' : 'حسابات المحطات')], m.notes)); return use(JSON.stringify(m.v), true); }
      return ask(k, m ? m.clash : [], loc, x.value).then(function (c) { return c === 'r' ? use(x.value, false) : use(loc, true); });
    });
  }
  function settle(n) { var h = Object.keys(held); if (!h.length || n > 3) return Promise.resolve(); return h.reduce(function (p, k) { return p.then(function () { return resolveKey(k); }); }, Promise.resolve()).then(function () { held = {}; return flush(); }).then(function () { return settle(n + 1); }); }

  /* ---------- الرفع ---------- */
  var pending = jget(K.pending, {}) || {};
  /* قائمة الانتظار مشتركة بين كل التبويبات: ندمجها عند الكتابة ولا نحذف منها إلا ما رُفع فعلاً */
  var savePending = function (done) { var a = jget(K.pending, {}) || {}; Object.keys(pending).forEach(function (k) { a[k] = pending[k]; }); (done || []).forEach(function (k) { delete a[k]; }); jset(K.pending, a); };
  var lastSync = nget(lastKey(ENT)) || EPOCH;
  var bumpLast = function (t) { if (t && t > lastSync) { lastSync = t; try { nset(lastKey(ENT), t); } catch (e) {} } };
  var flushT = null, flushing = null, backoff = 2000, status = 'ok', statusMsg = '';
  /* 1 = كُتب، 'd' = حُذف. لا يُحذف من السحابة إلا ما حذفه البرنامج صراحة، فقد يغيب المفتاح لأن نسخته المحلية أُزيلت */
  function mark(k, del) { if (host) return host.mark(k, del); pending[k] = del ? 'd' : 1; savePending(); schedule(1200); setStatus('dirty'); }
  function schedule(ms) { clearTimeout(flushT); flushT = setTimeout(flush, ms); }
  function flush() {
    if (flushing) return flushing;
    pending = Object.assign(jget(K.pending, {}) || {}, pending);
    var keys = Object.keys(pending);
    if (!keys.length) { setStatus('ok'); return Promise.resolve(); }
    var s = getSession(); if (!s) { setStatus('auth'); return Promise.resolve(); }
    setStatus('saving');
    var ups = [], dels = [], safe = [], okd = {};
    keys.forEach(function (k) { var v = nget(k); if (v == null) { if (pending[k] === 'd' && (!entOf(k) || nget(E.has + entOf(k)))) dels.push(k); } else if (crit(k)) { if (!held[k]) safe.push({ owner: s.user.id, key: k, value: v, device: device }); } else ups.push({ owner: s.user.id, key: k, value: v, device: device }); });
    var jobs = safe.map(function (u) { return putSafe(u, 0).then(function (y) { if (y) okd[u.key] = u.value; else held[u.key] = 1; }); });
    if (ups.length) jobs.push(rest(CFG.table + '?on_conflict=owner,key', { method: 'POST', body: JSON.stringify(ups),
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } })
      .then(function () {}));
    if (dels.length) jobs.push(rest(CFG.table + '?key=in.' + encodeURIComponent('(' + dels.map(function (k) { return '"' + k.replace(/"/g, '\\"') + '"'; }).join(',') + ')'), { method: 'DELETE' }).then(function () { dels.forEach(function (k) { setRev(k, null); }); }));
    flushing = Promise.all(jobs).then(function () {
      var done = keys.filter(function (k) { if (held[k]) return false; if (crit(k) && nget(k) != null) return okd[k] !== undefined && nget(k) === okd[k]; return nget(k) === (ups.filter(function (u) { return u.key === k; })[0] || { value: null }).value; });
      done.forEach(function (k) { delete pending[k]; });
      savePending(done); backoff = 2000; flushing = null;
      if (Object.keys(held).length) { setStatus('hold'); showBanner(); } if (Object.keys(pending).some(function (k) { return !held[k]; })) schedule(300); else if (!Object.keys(held).length) setStatus('ok');
    }, function (e) {
      flushing = null;
      if (e && e.auth) { setStatus('auth'); return; }
      setStatus('offline', e && e.message); schedule(backoff); backoff = Math.min(backoff * 2, 60000);
    });
    return flushing;
  }

  /* ---------- بيانات المحطات القديمة ----------
     كان برنامج المحطات يكتب من إطاره دون أن تلتقطه المزامنة، فتبقى بياناته على الجهاز وحده.
     عند أول دخول بهذه النسخة: ما لم يُرفع قط يُرفع، وما خالف السحابة تُحفظ منه نسخة ولا يُحذف. */
  var ST = ['buhaira_stations_v1', 'buhaira_stations_prefs'].map(function (k) { return CFG.prefix + k; });
  function stHas(v) { try { var d = JSON.parse(v); return ['days', 'payments', 'customers'].some(function (k) { return Array.isArray(d[k]) && d[k].length; }); } catch (e) { return false; } }
  function stFile(v) { var k = {}; k[ST[0].slice(CFG.prefix.length)] = v; var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: 'buhaira-vault', v: 1, ts: new Date().toISOString(), title: 'نسخة المحطات المحفوظة على الجهاز', keys: k })], { type: 'application/json' })); a.download = 'محطات-نسخة-الجهاز-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  function stKeep(owner, v) { var a = jget(K.keep, []); if (a.some(function (x) { return x.owner === owner && x.v === v; })) return; a.push({ owner: owner, at: new Date().toISOString(), v: v }); try { nset(K.keep, JSON.stringify(a)); } catch (e) { stFile(v); } }
  function stLegacy(have) {
    if (nget(K.st)) return;
    ST.forEach(function (k, i) {
      var v = nget(k); if (v == null || pending[k]) return;
      if (have[k] === undefined || (i === 0 && have[k] !== v && stHas(v) && !stHas(have[k]))) { pending[k] = 1; savePending(); }
      else if (i === 0 && have[k] !== v && stHas(v)) stKeep((getSession() || { user: {} }).user.id, v);
    });
  }

  /* ---------- التنزيل ---------- */
  function rows(q) { var out = []; var next = function (o) { return rest(CFG.table + '?' + q + '&order=key.asc&limit=' + ROWS + '&offset=' + o).then(function (r) { r = r || []; out = out.concat(r); return r.length === ROWS ? next(o + ROWS) : out; }); }; return next(0); }
  var like = function (p) { return 'select=key,value,updated_at&key=like.' + encodeURIComponent(p + '*'); };
  var starts = function (p) { return function (r) { return r.key.indexOf(p) === 0; }; };
  /* القائمة كاملة أولاً ثم قيم المنشأة المفتوحة وحدها، ولا يُحذف شيء محلياً إلا بعد التأكد من وصول كل ما في القائمة */
  function pullAll(again) {
    return rows('select=key,updated_at').then(function (list) {
      if (ENT && !list.some(starts(REG + ENT)) && !pending[REG + ENT] && !list.some(starts(pfx(ENT)))) { ENT = ''; lastSync = nget(lastKey('')) || EPOCH; }
      var P = pfx(ENT);
      return Promise.all([rows(like(P)), rows(like(REG))]).then(function (a) {
        var vals = a[0].filter(starts(P)), reg = a[1].filter(starts(REG)), have = {}, rg = {};
        vals.forEach(function (r) { have[r.key] = r.value; }); reg.forEach(function (r) { rg[r.key] = r.value; });
        if (list.some(function (r) { return (r.key.indexOf(P) === 0 && have[r.key] === undefined) || (r.key.indexOf(REG) === 0 && rg[r.key] === undefined); })) { if (!again) return pullAll(true); throw new Error('لم تصل كل البيانات من السحابة. أعد المحاولة'); }
        if (!ENT) stLegacy(have);
        var bs = []; vals.forEach(function (r) { if (!pending[r.key]) { nset(r.key, r.value); if (crit(r.key)) { setRev(r.key, r.updated_at); bs.push(baseSet(r.key, r.updated_at, r.value)); } } bumpLast(r.updated_at); });
        localKeys().forEach(function (k) { if (have[k] === undefined && !pending[k]) nrem(k); });
        saveReg(rg); if (ENT) nset(E.has + ENT, String(Date.now()));
        return Promise.all(bs).then(function () { return vals.length; });
      });
    });
  }
  function saveReg(rg) { Object.keys(rg).forEach(function (k) { if (!pending[k]) nset(k, rg[k]); }); allKeys(function (k) { return k.indexOf(REG) === 0; }).forEach(function (k) { if (rg[k] === undefined && !pending[k]) nrem(k); }); }
  /* تفريغ مساحة المتصفح من المنشآت غير المفتوحة في أي تبويب، بعد التأكد من رفع كل ما فيها */
  function evict() {
    if (!navigator.locks || !navigator.locks.query) return Promise.resolve();
    return navigator.locks.query().then(function (q) {
      var open = {}; (q.held || []).concat(q.pending || []).forEach(function (l) { open[l.name] = 1; });
      var wait = Object.assign({}, jget(K.pending, {}), pending);
      allKeys(function (k) { return k.indexOf(E.has) === 0; }).forEach(function (h) {
        var id = h.slice(E.has.length); if (id === ENT || open['bh-ent:' + id] || Date.now() - (+nget(h) || 0) < 120000 || Object.keys(wait).some(function (k) { return entOf(k) === id; })) return;
        nrem(h); localKeys(id).forEach(nrem); nrem(lastKey(id));
      });
    }).catch(function () {});
  }
  /* يُستدعى من صفحة الدخول: يجهّز مخزن المتصفح ببيانات المستخدم ثم يفتح البرنامج */
  function prepare() {
    var s = getSession(); if (!s) return Promise.reject(new Error('no session'));
    if (nget(K.owner) !== s.user.id) {
      var o = nget(K.owner), sv = nget(ST[0]); if (o && !nget(K.st) && stHas(sv)) stKeep(o, sv);
      wipe();
      nset(K.owner, s.user.id);
    }
    return flush().then(function () { return settle(0); }).then(function () {
      if (Object.keys(pending).length) throw new Error('تعذّر رفع تغييرات محفوظة على هذا الجهاز، تحقق من الاتصال');
      return evict().then(function () { return pullAll(); });
    }).then(function (n) { return flush().then(function () { if (ST.some(function (k) { return pending[k]; })) throw new Error('تعذّر رفع بيانات المحطات، تحقق من الاتصال'); if (!ENT) nset(K.st, '1'); return n; });
    }).then(function (n) { try { sset('cloud:ready', s.user.id + (ENT ? '|' + ENT : '')); sset(E.cur, ENT); nset(E.cur, ENT); } catch (e) {} return n; });
  }

  /* ---------- مراقبة التغييرات من أجهزة أخرى ---------- */
  var remoteChanged = false, leaving = false, HOLD = 'سبقك جهاز آخر بالحفظ. عملك محفوظ على هذا الجهاز وسيُدمج مع عمله. ';
  function poll() {
    if (!getSession() || remoteChanged || document.hidden) return;
    rest(CFG.table + '?select=key,device,updated_at&updated_at=gt.' + encodeURIComponent(lastSync) + '&device=neq.' + device)
      .then(function (rows) { if ((rows || []).some(starts(pfx(ENT)))) { remoteChanged = true; showBanner(); } }).catch(function () {});
  }

  /* ---------- واجهة: شارة الحالة وشريط التحديث ---------- */
  var pill = null, banner = null;
  var LABEL = { ok: '☁ محفوظ في السحابة', dirty: '☁ تغييرات بانتظار الرفع', saving: '☁ جارٍ الحفظ…', offline: '⚠ غير متصل — سيُعاد المحاولة', auth: '⚠ انتهت الجلسة — سجّل الدخول', hold: '⚠ بانتظار الدمج مع جهاز آخر' };
  function setStatus(s, m) { status = s; statusMsg = m || ''; paint(); }
  function paint() {
    if (!pill) return;
    pill.textContent = LABEL[status] || status;
    pill.dataset.s = status;
    pill.title = (getSession() ? getSession().user.email : '') + (statusMsg ? '\n' + statusMsg : '');
  }
  function css() {
    var st = document.createElement('style');
    st.textContent = '#cloud-pill{position:fixed;bottom:12px;left:12px;z-index:2147483000;font:600 12px system-ui,Tahoma,sans-serif;direction:rtl;padding:6px 12px;border-radius:999px;border:1px solid #cfe3dc;background:#fff;color:#0f5c4a;box-shadow:0 2px 10px rgba(0,0,0,.12);cursor:pointer}' +
      '#cloud-pill[data-s=saving],#cloud-pill[data-s=dirty]{color:#8a6100;border-color:#f0dca8}#cloud-pill[data-s=offline],#cloud-pill[data-s=auth],#cloud-pill[data-s=hold]{color:#b42318;border-color:#f3c1bc;background:#fff5f4}' +
      '#cloud-menu{position:fixed;bottom:50px;left:12px;z-index:2147483001;background:#fff;border:1px solid #ddd;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.18);padding:10px;min-width:230px;font:13px system-ui,Tahoma,sans-serif;direction:rtl}' +
      '#cloud-menu button{display:block;width:100%;text-align:right;margin-top:6px;padding:8px 10px;border:1px solid #e3e3e3;border-radius:8px;background:#fafafa;cursor:pointer;font:inherit}#cloud-menu small{color:#666;display:block;word-break:break-all}' +
      '#cloud-banner{position:fixed;top:0;left:0;right:0;z-index:2147483002;background:#0f5c4a;color:#fff;text-align:center;padding:10px;font:600 14px system-ui,Tahoma,sans-serif;direction:rtl}#cloud-banner button{margin-inline-start:10px;padding:4px 14px;border-radius:8px;border:0;background:#fff;color:#0f5c4a;font:inherit;cursor:pointer}';
    document.head.appendChild(st);
  }
  function ui() {
    css(); keepBanner(); mergedNote();
    pill = document.createElement('button'); pill.id = 'cloud-pill'; pill.type = 'button'; document.body.appendChild(pill); paint();
    pill.onclick = function () {
      var m = document.getElementById('cloud-menu'); if (m) { m.remove(); return; }
      m = document.createElement('div'); m.id = 'cloud-menu';
      m.innerHTML = '<small>الحساب: <b></b></small><small>آخر مزامنة: <span></span></small><button data-a="sync">مزامنة الآن</button><button data-a="out">تسجيل الخروج من السحابة</button>';
      m.querySelector('b').textContent = (getSession() || { user: {} }).user.email || '—';
      m.querySelector('span').textContent = lastSync > '1971' ? new Date(lastSync).toLocaleString('ar-SA') : '—';
      m.onclick = function (e) {
        var a = e.target.dataset.a; if (!a) return;
        if (a === 'sync') { flush().then(poll); m.remove(); }
        if (a === 'out') { signOut(); }
      };
      document.body.appendChild(m);
    };
  }
  function keepBanner() {
    var me = (getSession() || { user: {} }).user.id, mine = jget(K.keep, []).filter(function (x) { return x.owner === me; }); if (!mine.length) return;
    var b = document.createElement('div'); b.id = 'cloud-banner'; b.innerHTML = 'على هذا الجهاز نسخة من بيانات المحطات تختلف عن المحفوظة في السحابة <button type="button" data-a="dl">تنزيلها</button><button type="button" data-a="x">حذفها من الجهاز</button><button type="button" data-a="l">لاحقاً</button>';
    b.onclick = function (e) { var a = e.target.dataset.a; if (a === 'dl') mine.forEach(function (x) { stFile(x.v); }); if (a === 'x') { if (!confirm('حذف هذه النسخة من الجهاز؟ نزّلها أولاً إن لم تكن متأكداً.')) return; jset(K.keep, jget(K.keep, []).filter(function (x) { return x.owner !== me; })); } if (a === 'x' || a === 'l') b.remove(); };
    document.body.appendChild(b);
  }
  function mergedNote() {
    var n = jget('cloud:merged', null); if (!n || !n.length) return; nrem('cloud:merged');
    var b = document.createElement('div'); b.id = 'cloud-merged'; b.setAttribute('role', 'status'); b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483002;background:#0f5c4a;color:#fff;text-align:center;padding:10px;font:600 14px/1.8 system-ui,Tahoma,sans-serif;direction:rtl';
    n.forEach(function (t) { var d = document.createElement('div'); d.textContent = t; b.appendChild(d); }); var x = document.createElement('button'); x.type = 'button'; x.textContent = 'حسناً'; x.style.cssText = 'padding:4px 18px;border-radius:8px;border:0;background:#fff;color:#0f5c4a;font:inherit;cursor:pointer'; x.onclick = function () { b.remove(); }; b.appendChild(x); document.body.appendChild(b);
  }
  function showBanner() {
    if (host || !document.body || document.documentElement.getAttribute('data-cloud') !== 'app') return; var hold = Object.keys(held).length;
    if (banner) { if (hold) { banner.firstChild.nodeValue = HOLD; banner.querySelector('button').textContent = 'دمج وتحديث'; } return; }
    var kb = document.getElementById('cloud-banner'); if (kb) kb.remove(); banner = document.createElement('div'); banner.id = 'cloud-banner';
    banner.innerHTML = 'وصلت تحديثات جديدة من جهاز آخر. احفظ عملك ثم حدّث الصفحة لعرضها <button type="button">تحديث الآن</button>'; if (hold) { banner.firstChild.nodeValue = HOLD; banner.querySelector('button').textContent = 'دمج وتحديث'; }
    banner.querySelector('button').onclick = function () { flush().then(function () { leaving = true; goLogin(); }); };
    document.body.appendChild(banner);
  }
  function goLogin() { try { sessionStorage.removeItem('cloud:ready'); } catch (e) {} location.replace('index.html' + (location.search || '')); }
  function signOut() {
    flush().then(function () {
      if (Object.keys(pending).length && !confirm('توجد تغييرات لم تُرفع للسحابة بعد. الخروج سيحذفها من هذا الجهاز. متابعة؟')) return;
      var s = getSession();
      var done = function () { wipe(); nrem(K.owner); setSession(null); goLogin(); };
      if (s) token().then(function (t) { return fetch(CFG.url + '/auth/v1/logout', { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + t } }); }).then(done, done); else done();
    });
  }

  /* ---------- قائمة المنشآت وإدارتها ---------- */
  var regKey = function (id) { return REG + (id || 'main'); };
  function ents() {
    var a = allKeys(function (k) { return k.indexOf(REG) === 0; }).map(function (k) { var v = jget(k, {}) || {}, id = k.slice(REG.length); return { id: id === 'main' ? '' : id, name: v.name || '', arch: !!v.arch, at: v.at || '' }; });
    if (!a.some(function (x) { return !x.id; })) a.push({ id: '', name: '', arch: false, at: '' });
    return a.sort(function (x, y) { return !x.id ? -1 : !y.id ? 1 : x.at < y.at ? -1 : 1; });
  }
  function loadEnts() { return rows(like(REG)).then(function (r) { var g = {}; r.filter(starts(REG)).forEach(function (x) { g[x.key] = x.value; }); saveReg(g); return ents(); }); }
  function putEnt(id, o) { var k = regKey(id), v = Object.assign({ at: new Date().toISOString() }, jget(k, {}), o), t = JSON.stringify(v); if (nget(k) === t) return; nset(k, t); mark(k); }
  function newEnt(name, files) { var id = 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); putEnt(id, { name: name }); Object.keys(files || {}).forEach(function (k) { if (files[k] == null) return; var f = pfx(id) + k; nset(f, files[k]); mark(f); }); return id; }
  function openEnt(id) {
    if (host) return Promise.reject(new Error('غيّر المنشأة من النافذة الرئيسية'));
    return Promise.resolve(flushing).then(function () { return flush(); }).then(function () { return Object.keys(pending).length && !Object.keys(held).length ? flush() : null; }).then(function () {
      if (Object.keys(held).length) throw new Error('سبقك جهاز آخر بالحفظ. اضغط «دمج وتحديث» أعلى الشاشة أولاً');
      if (Object.keys(pending).length) throw new Error('توجد تغييرات لم تُرفع إلى السحابة. تحقق من الاتصال ثم أعد المحاولة');
      for (var a = [], i = 0; i < sessionStorage.length; i++) { var k = N.key.call(sessionStorage, i); if (synced(k)) a.push(k); } a.forEach(srem);
      sset(E.cur, id); nset(E.cur, id); srem('cloud:ready'); location.replace('index.html');
    });
  }

  window.BuhairaCloud = { ent: function () { return ENT; }, ents: ents, loadEnts: loadEnts, putEnt: putEnt, newEnt: newEnt, openEnt: openEnt, logical: logical, mark: mark, cfg: CFG, getSession: getSession, setSession: setSession, authFetch: authFetch, recover: recover, errText: errText, homeUrl: homeUrl, prepare: prepare, flush: flush, signOut: signOut, merge: merge,
    /* ما يشغله هذا الموقع من مساحة المتصفح، والحد نحو 5.2 مليون حرف */
    usage: function () { var n = 0; allKeys(function () { return true; }).forEach(function (k) { n += k.length + (nget(k) || '').length; }); return { used: n, max: 5200000 }; } };

  /* ---------- وضع البرنامج: التقاط الكتابة في مخزن المتصفح ---------- */
  if (document.documentElement.getAttribute('data-cloud') !== 'app') return;
  var s0 = getSession(), ready = null;
  try { ready = sessionStorage.getItem('cloud:ready'); } catch (e) {}
  if (!s0 || ready !== s0.user.id + (ENT ? '|' + ENT : '') || nget(K.owner) !== s0.user.id || (!host && !(ENT ? nget(E.has + ENT) : nget(K.st)))) { goLogin(); document.documentElement.style.display = 'none'; return; }

  /* يُركَّب على هذه الصفحة وعلى إطار برنامج المحطات، فلكل إطار مخزنه البرمجي الخاص */
  function hook(win) {
    var P = win.Storage.prototype, L = win.localStorage, n = win === window ? N : { get: P.getItem, set: P.setItem, rem: P.removeItem, clear: P.clear };
    P.getItem = function (k) { return n.get.call(this, this === L ? phys(k) : k); };
    P.setItem = function (k, v) { if (this !== L) return n.set.call(this, k, v); var f = phys(k), r = n.set.call(this, f, v); if (synced(k)) mark(f); return r; };
    P.removeItem = function (k) { if (this !== L) return n.rem.call(this, k); var f = phys(k), had = synced(k) && n.get.call(this, f) != null, r = n.rem.call(this, f); if (had) mark(f, true); return r; };
    P.clear = function () { if (this === L) { localKeys().forEach(function (k) { n.rem.call(L, k); mark(k, true); }); return; } return n.clear.call(this); };
    /* النسخ الاحتياطية المحلية ومجلد النسخ مستقلة لكل منشأة أيضاً */
    if (ENT && win.IDBFactory) { var F = win.IDBFactory.prototype, op = F.open, dl = F.deleteDatabase; F.open = function (d, v) { return v === undefined ? op.call(this, phys(d)) : op.call(this, phys(d), v); }; F.deleteDatabase = function (d) { return dl.call(this, phys(d)); }; }
  }
  hook(window); window.BuhairaCloud.hook = hook;

  if (host) return;
  if (ENT) { nset(E.has + ENT, String(Date.now())); if (navigator.locks) navigator.locks.request('bh-ent:' + ENT, { mode: 'shared' }, function () { return new Promise(function () {}); }).catch(function () {}); }
  document.addEventListener('DOMContentLoaded', ui);
  window.addEventListener('online', function () { schedule(200); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (Object.keys(pending).length) { clearTimeout(flushT); flush(); } } else { poll(); }
  });
  window.addEventListener('focus', poll);
  setInterval(poll, 25000);
  window.addEventListener('beforeunload', function (e) {
    if (!leaving && Object.keys(pending).length) { flush(); e.preventDefault(); e.returnValue = 'توجد تغييرات لم تُرفع للسحابة بعد'; return e.returnValue; }
  });
  if (Object.keys(pending).length) schedule(500);
})();
