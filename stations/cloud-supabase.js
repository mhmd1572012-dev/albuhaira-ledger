/* ===== البحيرة — الربط السحابي مع Supabase (يحل محل window.claude.use('db')) ===== */
(function(){
  'use strict';
  var SB_URL='https://plrnaipluwlmtiodqetu.supabase.co';
  var SB_KEY='sb_publishable_cATO5M_vTe8lCY_h_nMqwg_Fzli1OOR';
  var T='stations_docs';
  if(!window.supabase||!window.supabase.createClient){console.error('supabase lib missing');return}
  var sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  window.__SB=sb;
  var RECOVERY=/type=recovery/.test(location.hash+location.search);
  sb.auth.onAuthStateChange(function(ev){if(ev==='PASSWORD_RECOVERY')RECOVERY=true});

  function err(e,code){var x=new Error((e&&e.message)||String(e||'error'));
    var m=String((e&&(e.message||e.code))||'');
    x.code=code||(/row-level security|permission|42501|JWT/i.test(m)?'invalid_argument':/quota|too large|413/i.test(m)?'quota_exceeded':'unavailable');return x}
  function split(path){var i=path.indexOf('/');return{coll:path.slice(0,i),id:path.slice(i+1)}}

  /* ---------- live updates: one channel, refetch watched collections on change ---------- */
  var watchers={},timers={},chan=null;
  function fire(coll){clearTimeout(timers[coll]);timers[coll]=setTimeout(function(){(watchers[coll]||[]).forEach(function(f){try{f()}catch(e){console.warn(e)}})},350)}
  function ensureChannel(){if(chan)return;
    chan=sb.channel('stations_docs_live').on('postgres_changes',{event:'*',schema:'public',table:T},function(p){
      var c=(p.new&&p.new.coll)||(p.old&&p.old.coll);if(c)fire(c);else Object.keys(watchers).forEach(fire)}).subscribe();
    document.addEventListener('visibilitychange',function(){if(!document.hidden)Object.keys(watchers).forEach(fire)});
    window.addEventListener('online',function(){Object.keys(watchers).forEach(fire)})}
  function watch(coll,fn){ensureChannel();(watchers[coll]=watchers[coll]||[]).push(fn);return function(){watchers[coll]=(watchers[coll]||[]).filter(function(f){return f!==fn})}}

  function snapDoc(id,data){return{id:id,exists:data!=null,data:function(){return data==null?undefined:JSON.parse(JSON.stringify(data))}}}
  function docRef(path){var s=split(path);return{
    id:s.id,
    get:function(){return sb.from(T).select('data').eq('path',path).maybeSingle().then(function(r){if(r.error)throw err(r.error);return snapDoc(s.id,r.data?r.data.data:null)},function(e){throw err(e)})},
    set:function(obj){return sb.from(T).upsert({path:path,coll:s.coll,doc_id:s.id,data:obj,updated_at:new Date().toISOString()}).then(function(r){if(r.error)throw err(r.error)},function(e){throw err(e)}).then(function(){fire(s.coll)})},
    delete:function(){return sb.from(T).delete().eq('path',path).then(function(r){if(r.error)throw err(r.error)},function(e){throw err(e)}).then(function(){fire(s.coll)})},
    onSnapshot:function(cb,onErr){var me=this;var run=function(){me.get().then(cb,onErr||function(){})};return watch(s.coll,run)}
  }}
  function query(coll,lim){return{
    limit:function(n){return query(coll,n)},
    get:function(){var out=[],size=200,from=0,max=lim||100000;
      var page=function(){return sb.from(T).select('doc_id,data').eq('coll',coll).order('doc_id').range(from,Math.min(from+size,max)-1).then(function(r){
        if(r.error)throw err(r.error);(r.data||[]).forEach(function(x){out.push(snapDoc(x.doc_id,x.data))});
        if(r.data&&r.data.length===size&&out.length<max){from+=size;return page()}
        return{docs:out,size:out.length,empty:!out.length}},function(e){throw err(e)})};return page()},
    onSnapshot:function(cb,onErr){var me=this;var run=function(){me.get().then(cb,onErr||function(){})};return watch(coll,run)}
  }}
  function collection(name){var q=query(name,0);q.doc=function(id){return docRef(name+'/'+id)};return q}
  var DBAPI={doc:docRef,collection:collection};

  /* ---------- sign-in screen ---------- */
  var css=document.createElement('style');css.textContent=
   '#sbGate{position:fixed;inset:0;z-index:2147483000;background:linear-gradient(160deg,#1b2e66,#23397a 55%,#0f1b40);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font:15px/1.7 "IBM Plex Sans Arabic",Tahoma,sans-serif}'+
   '#sbGate .bx{background:#fff;color:#18213a;border-radius:20px;width:min(420px,100%);padding:26px 22px;box-shadow:0 30px 80px rgba(0,0,0,.4)}'+
   '#sbGate h1{margin:0 0 2px;font-size:22px}#sbGate p{margin:4px 0 14px;color:#5b6580;font-size:14px}'+
   '#sbGate label{display:block;font-weight:600;margin:10px 0 4px;font-size:14px}'+
   '#sbGate input{width:100%;box-sizing:border-box;font:16px inherit;font-family:inherit;padding:11px 12px;border:1px solid #cfd6e6;border-radius:12px;direction:ltr;text-align:left}'+
   '#sbGate input:focus{outline:2px solid #23397a;border-color:#23397a}'+
   '#sbGate button{width:100%;margin-top:14px;font:700 16px inherit;font-family:inherit;padding:12px;border-radius:12px;border:0;background:#23397a;color:#fff;cursor:pointer;min-height:46px}'+
   '#sbGate button.ln{background:none;color:#23397a;margin-top:6px;font-weight:600;font-size:14px;min-height:36px;padding:6px}'+
   '#sbGate .msg{margin-top:10px;font-size:14px;font-weight:600;min-height:1em}#sbGate .msg.e{color:#b0302f}#sbGate .msg.o{color:#1d7a4e}'+
   '#sbPill{position:fixed;bottom:calc(112px + env(safe-area-inset-bottom,0px));left:12px;z-index:10050;background:#fff;color:#18213a;border:1px solid #dbe1ec;border-radius:999px;padding:4px 10px;font:600 12px/1.6 "IBM Plex Sans Arabic",Tahoma,sans-serif;box-shadow:0 4px 14px rgba(20,30,70,.12);direction:rtl;display:flex;gap:6px;align-items:center;cursor:pointer;opacity:.85}'+
   '#sbPill i{width:8px;height:8px;border-radius:50%;background:#1d9a5e}@media print{#sbPill,#sbGate{display:none!important}}';
  document.head.appendChild(css);

  function gate(note){return new Promise(function(resolve){
    var mode='in';var g=document.createElement('div');g.id='sbGate';
    g.innerHTML='<form class="bx" autocomplete="on"><h1>حسابات محطات البحيرة</h1><p id="sbSub">سجّل الدخول لفتح بياناتك المحفوظة في السحابة</p>'+
      '<label for="sbE">البريد الإلكتروني</label><input id="sbE" type="email" autocomplete="username" required>'+
      '<label for="sbP">كلمة المرور</label><input id="sbP" type="password" autocomplete="current-password" minlength="6" required>'+
      '<button type="submit" id="sbGo">دخول</button><button type="button" class="ln" id="sbSw">ليس لديك حساب؟ إنشاء حساب</button>'+
      '<button type="button" class="ln" id="sbFg">نسيت كلمة المرور</button><div class="msg" id="sbM"></div></form>';
    var mount=function(){document.body.appendChild(g)};if(document.body)mount();else document.addEventListener('DOMContentLoaded',mount);
    var $=function(id){return g.querySelector('#'+id)},msg=function(t,ok){var m=$('sbM');m.textContent=t||'';m.className='msg '+(ok?'o':'e')};
    if(note)msg(note);
    $('sbSw').onclick=function(){mode=mode==='in'?'up':'in';$('sbGo').textContent=mode==='in'?'دخول':'إنشاء الحساب';$('sbSw').textContent=mode==='in'?'ليس لديك حساب؟ إنشاء حساب':'لديك حساب؟ تسجيل الدخول';$('sbP').autocomplete=mode==='in'?'current-password':'new-password';msg('')};
    $('sbFg').onclick=function(){var e=$('sbE').value.trim();if(!e){msg('اكتب بريدك الإلكتروني أولاً');return}
      sb.auth.resetPasswordForEmail(e,{redirectTo:location.origin+location.pathname}).then(function(r){r.error?msg(/rate limit/i.test(r.error.message)?'تم إرسال رسائل كثيرة خلال وقت قصير. افتح بريدك (وتحقق من الرسائل غير المرغوب فيها) أو أعد المحاولة بعد ساعة.':'تعذّر الإرسال: '+r.error.message):msg('أرسلنا رابط إعادة تعيين كلمة المرور إلى بريدك',true)})};
    g.querySelector('form').onsubmit=function(ev){ev.preventDefault();var e=$('sbE').value.trim(),p=$('sbP').value;$('sbGo').disabled=true;msg('جارٍ التحقق…',true);
      var pr=mode==='in'?sb.auth.signInWithPassword({email:e,password:p}):sb.auth.signUp({email:e,password:p,options:{emailRedirectTo:location.origin+location.pathname}});
      pr.then(function(r){$('sbGo').disabled=false;
        if(r.error){var m=r.error.message||'';msg(/Invalid login/i.test(m)?'البريد أو كلمة المرور غير صحيحة':/not confirmed/i.test(m)?'لم يتم تأكيد البريد بعد — افتح رسالة التأكيد في بريدك':/already registered/i.test(m)?'هذا البريد مسجّل — سجّل الدخول':'تعذّر: '+m);return}
        if(mode==='up'&&!r.data.session){msg('تم إنشاء الحساب. افتح رسالة التأكيد في بريدك ثم سجّل الدخول.',true);mode='up';$('sbSw').click();return}
        g.remove();resolve(r.data.session)},function(){$('sbGo').disabled=false;msg('تعذّر الاتصال بالإنترنت')})};
  })}

  function newPass(){return new Promise(function(resolve){
    var g=document.createElement('div');g.id='sbGate';
    g.innerHTML='<form class="bx"><h1>تعيين كلمة مرور جديدة</h1><p>اكتب كلمة المرور الجديدة لحسابك (6 أحرف على الأقل)</p>'+
      '<label for="sbN1">كلمة المرور الجديدة</label><input id="sbN1" type="password" autocomplete="new-password" minlength="6" required>'+
      '<label for="sbN2">تأكيد كلمة المرور</label><input id="sbN2" type="password" autocomplete="new-password" minlength="6" required>'+
      '<button type="submit" id="sbNGo">حفظ كلمة المرور</button><div class="msg" id="sbNM"></div></form>';
    var mount=function(){document.body.appendChild(g)};if(document.body)mount();else document.addEventListener('DOMContentLoaded',mount);
    var $=function(id){return g.querySelector('#'+id)},msg=function(t,ok){var m=$('sbNM');m.textContent=t||'';m.className='msg '+(ok?'o':'e')};
    g.querySelector('form').onsubmit=function(ev){ev.preventDefault();var a=$('sbN1').value,b=$('sbN2').value;
      if(a!==b){msg('كلمتا المرور غير متطابقتين');return}
      $('sbNGo').disabled=true;msg('جارٍ الحفظ…',true);
      sb.auth.updateUser({password:a}).then(function(r){$('sbNGo').disabled=false;
        if(r.error){msg('تعذّر الحفظ: '+r.error.message);return}
        RECOVERY=false;try{history.replaceState(null,'',location.pathname)}catch(e){}
        msg('تم تغيير كلمة المرور',true);setTimeout(function(){g.remove();resolve()},700)},function(){$('sbNGo').disabled=false;msg('تعذّر الاتصال بالإنترنت')})};
  })}

  async function checkMember(){var r=await sb.from('stations_members').select('email').limit(1);return !r.error&&r.data&&r.data.length>0}
  function pill(email){var p=document.createElement('div');p.id='sbPill';p.title='اضغط لتسجيل الخروج من السحابة';p.innerHTML='<i></i><span></span>';p.querySelector('span').textContent='سحابة: '+email;
    p.onclick=function(){if(window.__sbOut){sb.auth.signOut().then(function(){location.reload()})}else{window.__sbOut=1;p.querySelector('span').textContent='اضغط مرة أخرى للخروج';setTimeout(function(){window.__sbOut=0;p.querySelector('span').textContent='سحابة: '+email},3000)}};
    var mount=function(){document.body.appendChild(p)};if(document.body)mount();else document.addEventListener('DOMContentLoaded',mount)}

  var ready=null;
  async function connect(){
    var s=(await sb.auth.getSession()).data.session,note='';
    if(s&&RECOVERY)await newPass();
    for(;;){
      if(!s)s=await gate(note);
      if(await checkMember())break;
      await sb.auth.signOut();s=null;note='هذا الحساب غير مخوّل بالوصول إلى بيانات المحطات. اطلب من المدير إضافة بريدك.';
    }
    if(s.access_token)sb.realtime.setAuth(s.access_token);
    sb.auth.onAuthStateChange(function(ev,ss){if(ss&&ss.access_token)sb.realtime.setAuth(ss.access_token);if(ev==='SIGNED_OUT')location.reload()});
    pill(s.user.email);
    return DBAPI;
  }
  window.claude={use:function(name){
    if(name==='db'){ready=ready||connect();return ready}
    return Promise.reject(Object.assign(new Error('unsupported'),{code:'unsupported'}));
  }};
})();
