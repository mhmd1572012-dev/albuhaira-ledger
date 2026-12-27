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
  var K = { session: 'cloud:session', owner: 'cloud:owner', pending: 'cloud:pending', last: 'cloud:last', device: 'cloud:device', st: 'cloud:stsync', keep: 'cloud:keep' };
  var device = nget(K.device);
  if (!device) { device = Math.random().toString(36).slice(2) + Date.now().toString(36); try { nset(K.device, device); } catch (e) {} }
  var synced = function (k) { return typeof k === 'string' && k.indexOf(CFG.prefix) === 0; };
  var localKeys = function () { var a = []; for (var i = 0; i < LS.length; i++) { var k = N.key.call(LS, i); if (synced(k)) a.push(k); } return a; };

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

  /* ---------- الرفع ---------- */
  var pending = jget(K.pending, {}) || {};
  /* قائمة الانتظار مشتركة بين كل التبويبات: ندمجها عند الكتابة ولا نحذف منها إلا ما رُفع فعلاً */
  var savePending = function (done) { var a = jget(K.pending, {}) || {}; Object.keys(pending).forEach(function (k) { a[k] = 1; }); (done || []).forEach(function (k) { delete a[k]; }); jset(K.pending, a); };
  /* نافذة داخل البرنامج: الصفحة الأصلية وحدها ترفع إلى السحابة */
  var host = null; try { if (window.parent !== window && window.parent.BuhairaCloud && window.parent.BuhairaCloud.mark) host = window.parent.BuhairaCloud; } catch (e) {}
  var lastSync = nget(K.last) || '1970-01-01T00:00:00Z';
  var bumpLast = function (t) { if (t && t > lastSync) { lastSync = t; try { nset(K.last, t); } catch (e) {} } };
  var flushT = null, flushing = null, backoff = 2000, status = 'ok', statusMsg = '';
  function mark(k) { if (host) return host.mark(k); pending[k] = 1; savePending(); schedule(1200); setStatus('dirty'); }
  function schedule(ms) { clearTimeout(flushT); flushT = setTimeout(flush, ms); }
  function flush() {
    if (flushing) return flushing;
    pending = Object.assign(jget(K.pending, {}) || {}, pending);
    var keys = Object.keys(pending);
    if (!keys.length) { setStatus('ok'); return Promise.resolve(); }
    var s = getSession(); if (!s) { setStatus('auth'); return Promise.resolve(); }
    setStatus('saving');
    var ups = [], dels = [];
    keys.forEach(function (k) { var v = nget(k); if (v == null) dels.push(k); else ups.push({ owner: s.user.id, key: k, value: v, device: device }); });
    var jobs = [];
    if (ups.length) jobs.push(rest(CFG.table + '?on_conflict=owner,key', { method: 'POST', body: JSON.stringify(ups),
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } })
      .then(function () {}));
    if (dels.length) jobs.push(rest(CFG.table + '?key=in.' + encodeURIComponent('(' + dels.map(function (k) { return '"' + k.replace(/"/g, '\\"') + '"'; }).join(',') + ')'), { method: 'DELETE' }));
    flushing = Promise.all(jobs).then(function () {
      var done = keys.filter(function (k) { return nget(k) === (ups.filter(function (u) { return u.key === k; })[0] || { value: null }).value; });
      done.forEach(function (k) { delete pending[k]; });
      savePending(done); backoff = 2000; flushing = null;
      if (Object.keys(pending).length) schedule(300); else setStatus('ok');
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
  function pullAll() {
    return rest(CFG.table + '?select=key,value,updated_at').then(function (rows) {
      var have = {};
      (rows || []).forEach(function (r) { have[r.key] = r.value; }); stLegacy(have);
      (rows || []).forEach(function (r) { if (!pending[r.key]) nset(r.key, r.value); bumpLast(r.updated_at); });
      localKeys().forEach(function (k) { if (have[k] === undefined && !pending[k]) nrem(k); });
      return (rows || []).length;
    });
  }
  /* يُستدعى من صفحة الدخول: يجهّز مخزن المتصفح ببيانات المستخدم ثم يفتح البرنامج */
  function prepare() {
    var s = getSession(); if (!s) return Promise.reject(new Error('no session'));
    if (nget(K.owner) !== s.user.id) {
      var o = nget(K.owner), sv = nget(ST[0]); if (o && !nget(K.st) && stHas(sv)) stKeep(o, sv);
      localKeys().forEach(nrem); pending = {}; nrem(K.pending); lastSync = '1970-01-01T00:00:00Z'; nrem(K.last);
      nset(K.owner, s.user.id);
    }
    return flush().then(function () {
      if (Object.keys(pending).length) throw new Error('تعذّر رفع تغييرات محفوظة على هذا الجهاز، تحقق من الاتصال');
      return pullAll();
    }).then(function (n) { return flush().then(function () { if (ST.some(function (k) { return pending[k]; })) throw new Error('تعذّر رفع بيانات المحطات، تحقق من الاتصال'); nset(K.st, '1'); return n; });
    }).then(function (n) { try { sessionStorage.setItem('cloud:ready', s.user.id); } catch (e) {} return n; });
  }

  /* ---------- مراقبة التغييرات من أجهزة أخرى ---------- */
  var remoteChanged = false;
  function poll() {
    if (!getSession() || remoteChanged || document.hidden) return;
    rest(CFG.table + '?select=key,device,updated_at&updated_at=gt.' + encodeURIComponent(lastSync) + '&device=neq.' + device)
      .then(function (rows) { if (rows && rows.length) { remoteChanged = true; showBanner(); } }).catch(function () {});
  }

  /* ---------- واجهة: شارة الحالة وشريط التحديث ---------- */
  var pill = null, banner = null;
  var LABEL = { ok: '☁ محفوظ في السحابة', dirty: '☁ تغييرات بانتظار الرفع', saving: '☁ جارٍ الحفظ…', offline: '⚠ غير متصل — سيُعاد المحاولة', auth: '⚠ انتهت الجلسة — سجّل الدخول' };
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
      '#cloud-pill[data-s=saving],#cloud-pill[data-s=dirty]{color:#8a6100;border-color:#f0dca8}#cloud-pill[data-s=offline],#cloud-pill[data-s=auth]{color:#b42318;border-color:#f3c1bc;background:#fff5f4}' +
      '#cloud-menu{position:fixed;bottom:50px;left:12px;z-index:2147483001;background:#fff;border:1px solid #ddd;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.18);padding:10px;min-width:230px;font:13px system-ui,Tahoma,sans-serif;direction:rtl}' +
      '#cloud-menu button{display:block;width:100%;text-align:right;margin-top:6px;padding:8px 10px;border:1px solid #e3e3e3;border-radius:8px;background:#fafafa;cursor:pointer;font:inherit}#cloud-menu small{color:#666;display:block;word-break:break-all}' +
      '#cloud-banner{position:fixed;top:0;left:0;right:0;z-index:2147483002;background:#0f5c4a;color:#fff;text-align:center;padding:10px;font:600 14px system-ui,Tahoma,sans-serif;direction:rtl}#cloud-banner button{margin-inline-start:10px;padding:4px 14px;border-radius:8px;border:0;background:#fff;color:#0f5c4a;font:inherit;cursor:pointer}';
    document.head.appendChild(st);
  }
  function ui() {
    css(); keepBanner();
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
  function showBanner() {
    if (banner) return;
    var kb = document.getElementById('cloud-banner'); if (kb) kb.remove(); banner = document.createElement('div'); banner.id = 'cloud-banner';
    banner.innerHTML = 'وصلت تحديثات جديدة من جهاز آخر. احفظ عملك ثم حدّث الصفحة لعرضها <button type="button">تحديث الآن</button>';
    banner.querySelector('button').onclick = function () { flush().then(function () { goLogin(); }); };
    document.body.appendChild(banner);
  }
  function goLogin() { try { sessionStorage.removeItem('cloud:ready'); } catch (e) {} location.replace('index.html' + (location.search || '')); }
  function signOut() {
    flush().then(function () {
      if (Object.keys(pending).length && !confirm('توجد تغييرات لم تُرفع للسحابة بعد. الخروج سيحذفها من هذا الجهاز. متابعة؟')) return;
      var s = getSession();
      var done = function () { localKeys().forEach(nrem); pending = {}; nrem(K.pending); nrem(K.owner); nrem(K.last); setSession(null); goLogin(); };
      if (s) token().then(function (t) { return fetch(CFG.url + '/auth/v1/logout', { method: 'POST', headers: { apikey: CFG.key, Authorization: 'Bearer ' + t } }); }).then(done, done); else done();
    });
  }

  window.BuhairaCloud = { mark: mark, cfg: CFG, getSession: getSession, setSession: setSession, authFetch: authFetch, recover: recover, errText: errText, homeUrl: homeUrl, prepare: prepare, flush: flush, signOut: signOut };

  /* ---------- وضع البرنامج: التقاط الكتابة في مخزن المتصفح ---------- */
  if (document.documentElement.getAttribute('data-cloud') !== 'app') return;
  var s0 = getSession(), ready = null;
  try { ready = sessionStorage.getItem('cloud:ready'); } catch (e) {}
  if (!s0 || ready !== s0.user.id || nget(K.owner) !== s0.user.id || (!host && !nget(K.st))) { goLogin(); document.documentElement.style.display = 'none'; return; }

  /* يُركَّب على هذه الصفحة وعلى إطار برنامج المحطات، فلكل إطار مخزنه البرمجي الخاص */
  function hook(win) {
    var P = win.Storage.prototype, L = win.localStorage, n = win === window ? N : { get: P.getItem, set: P.setItem, rem: P.removeItem, clear: P.clear };
    P.setItem = function (k, v) { var r = n.set.call(this, k, v); if (this === L && synced(k)) mark(k); return r; };
    P.removeItem = function (k) { var had = this === L && synced(k) && n.get.call(this, k) != null; var r = n.rem.call(this, k); if (had) mark(k); return r; };
    P.clear = function () { if (this === L) { localKeys().forEach(function (k) { n.rem.call(L, k); mark(k); }); return; } return n.clear.call(this); };
  }
  hook(window); window.BuhairaCloud.hook = hook;

  if (host) return;
  document.addEventListener('DOMContentLoaded', ui);
  window.addEventListener('online', function () { schedule(200); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (Object.keys(pending).length) { clearTimeout(flushT); flush(); } } else { poll(); }
  });
  window.addEventListener('focus', poll);
  setInterval(poll, 25000);
  window.addEventListener('beforeunload', function (e) {
    if (Object.keys(pending).length) { flush(); e.preventDefault(); e.returnValue = 'توجد تغييرات لم تُرفع للسحابة بعد'; return e.returnValue; }
  });
  if (Object.keys(pending).length) schedule(500);
})();
