/* ===== البحيرة — الربط السحابي مع Supabase (اسم مستخدم وكلمة مرور خاصة بالبرنامج) ===== */
(function(){
  'use strict';
  var SB_URL='https://plrnaipluwlmtiodqetu.supabase.co';
  var SB_KEY='sb_publishable_cATO5M_vTe8lCY_h_nMqwg_Fzli1OOR';
  var TK='bh_st_token';
  if(!window.supabase||!window.supabase.createClient){console.error('supabase lib missing');return}
  var sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  var tok=null;try{tok=localStorage.getItem(TK)}catch(e){}
  var setTok=function(t){tok=t;try{t?localStorage.setItem(TK,t):localStorage.removeItem(TK)}catch(e){}};

  function err(e){var m=String((e&&(e.message||e.code))||e||'');var x=new Error(m);
    x.code=/^auth$|28000/.test(m)||(e&&e.code==='28000')?'invalid_argument':/quota|too large|413/i.test(m)?'quota_exceeded':'unavailable';
    return x}
  function rpc(fn,args){return sb.rpc(fn,args).then(function(r){if(r.error)throw err(r.error);return r.data},function(e){throw err(e)})}
  var READY=false;
  function rpcA(fn,args){return rpc(fn,args).catch(function(e){if(READY&&e.code==='invalid_argument'){setTok(null);setTimeout(function(){location.reload()},1500)}throw e})}
  function split(path){var i=path.indexOf('/');return{coll:path.slice(0,i),id:path.slice(i+1)}}

  /* ---------- live updates between devices: broadcast "collection changed", others refetch ---------- */
  var watchers={},timers={},chan=null;
  function fire(coll){clearTimeout(timers[coll]);timers[coll]=setTimeout(function(){(watchers[coll]||[]).forEach(function(f){try{f()}catch(e){}})},350)}
  function ensureChannel(){if(chan)return;
    chan=sb.channel('stations-sync-plrnaipluwlmtiodqetu').on('broadcast',{event:'chg'},function(m){var c=m&&m.payload&&m.payload.c;if(c)fire(c)}).subscribe();
    document.addEventListener('visibilitychange',function(){if(!document.hidden)Object.keys(watchers).forEach(fire)});
    window.addEventListener('online',function(){Object.keys(watchers).forEach(fire)});
    setInterval(function(){if(!document.hidden)Object.keys(watchers).forEach(fire)},60000)}
  function changed(coll){fire(coll);try{chan&&chan.send({type:'broadcast',event:'chg',payload:{c:coll}})}catch(e){}}
  function watch(coll,fn){ensureChannel();(watchers[coll]=watchers[coll]||[]).push(fn);return function(){watchers[coll]=(watchers[coll]||[]).filter(function(f){return f!==fn})}}

  function snapDoc(id,data){return{id:id,exists:data!=null,data:function(){return data==null?undefined:JSON.parse(JSON.stringify(data))}}}
  function docRef(path){var s=split(path);return{
    id:s.id,
    get:function(){return rpcA('st_get',{tok:tok,pth:path}).then(function(d){return snapDoc(s.id,d)})},
    set:function(obj){return rpcA('st_put',{tok:tok,pth:path,c:s.coll,i:s.id,d:obj}).then(function(){changed(s.coll)})},
    delete:function(){return rpcA('st_del',{tok:tok,pth:path}).then(function(){changed(s.coll)})},
    onSnapshot:function(cb,onErr){var me=this;return watch(s.coll,function(){me.get().then(cb,onErr||function(){})})}
  }}
  function query(coll){return{
    limit:function(){return query(coll)},
    get:function(){return rpcA('st_list',{tok:tok,c:coll}).then(function(a){var docs=(a||[]).map(function(x){return snapDoc(x.id,x.data)});return{docs:docs,size:docs.length,empty:!docs.length}})},
    onSnapshot:function(cb,onErr){var me=this;return watch(coll,function(){me.get().then(cb,onErr||function(){})})}
  }}
  function collection(name){var q=query(name);q.doc=function(id){return docRef(name+'/'+id)};return q}
  var DBAPI={doc:docRef,collection:collection};

  /* ---------- screens ---------- */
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
   '#sbPill{position:fixed;bottom:calc(112px + env(safe-area-inset-bottom,0px));left:12px;z-index:10050;background:#fff;color:#18213a;border:1px solid #dbe1ec;border-radius:999px;padding:4px 10px;font:600 12px/1.6 "IBM Plex Sans Arabic",Tahoma,sans-serif;box-shadow:0 4px 14px rgba(20,30,70,.12);direction:rtl;display:flex;gap:6px;align-items:center;cursor:pointer;opacity:.9}'+
   '#sbPill i{width:8px;height:8px;border-radius:50%;background:#1d9a5e}@media print{#sbPill,#sbGate{display:none!important}}';
  document.head.appendChild(css);

  function screen(html,onSubmit,extra){var g=document.createElement('div');g.id='sbGate';g.innerHTML='<form class="bx" autocomplete="on">'+html+'<div class="msg" id="sbM"></div></form>';
    var mount=function(){document.body.appendChild(g)};if(document.body)mount();else document.addEventListener('DOMContentLoaded',mount);
    var $=function(id){return g.querySelector('#'+id)};var msg=function(t,ok){var m=$('sbM');m.textContent=t||'';m.className='msg '+(ok?'o':'e')};
    g.querySelector('form').onsubmit=function(ev){ev.preventDefault();onSubmit($,msg,g)};if(extra)extra($,msg,g);return g}
  var F=function(id,label,type,ac){return '<label for="'+id+'">'+label+'</label><input id="'+id+'" type="'+type+'" autocomplete="'+ac+'" required>'};
  function emsg(e){var m=String((e&&e.message)||'');return /exists/.test(m)?'تم إنشاء الحساب من قبل — سجّل الدخول':/weak/.test(m)?'اسم المستخدم 3 أحرف على الأقل وكلمة المرور 6 على الأقل':/locked/.test(m)?'محاولات خاطئة كثيرة. أعد المحاولة بعد 15 دقيقة':'تعذّر الاتصال، أعد المحاولة'}

  function setupScreen(){return new Promise(function(resolve){
    screen('<h1>إنشاء حساب الدخول</h1><p>أول تشغيل: اختر اسم المستخدم وكلمة المرور التي ستدخل بها البرنامج من أي جهاز.</p>'+
      F('sbU','اسم المستخدم','text','username')+F('sbP','كلمة المرور (6 أحرف على الأقل)','password','new-password')+F('sbP2','تأكيد كلمة المرور','password','new-password')+
      '<button type="submit" id="sbGo">إنشاء الحساب والدخول</button>'+'<p style="font-size:12px;margin-top:14px;text-align:center;color:#7a84a0"><a href="#" onclick="window.__bhContact&&window.__bhContact();return false" style="color:#23397a;font-weight:700">✉️ التواصل مع المطور</a><br>جميع الحقوق محفوظة © '+new Date().getFullYear()+' لصالح مؤسسة العزي للبرمجيات</p>',
      function($,msg,g){var u=$('sbU').value.trim(),p=$('sbP').value;if(p!==$('sbP2').value){msg('كلمتا المرور غير متطابقتين');return}
        $('sbGo').disabled=true;msg('جارٍ الإنشاء…',true);
        sb.rpc('st_setup',{u:u,p:p}).then(function(r){$('sbGo').disabled=false;if(r.error){msg(emsg(r.error));if(/exists/.test(r.error.message))setTimeout(function(){location.reload()},1500);return}
          setTok(r.data);g.remove();resolve()},function(){$('sbGo').disabled=false;msg('تعذّر الاتصال بالإنترنت')})})})}

  function loginScreen(){return new Promise(function(resolve){
    screen('<h1>حسابات محطات البحيرة</h1><p>سجّل الدخول لفتح بياناتك المحفوظة في السحابة</p>'+
      F('sbU','اسم المستخدم','text','username')+F('sbP','كلمة المرور','password','current-password')+
      '<button type="submit" id="sbGo">دخول</button><p style="font-size:12px;margin-top:12px">نسيت كلمة المرور؟ احذف صف الحساب من جدول stations_auth في لوحة Supabase ثم أنشئ حساباً جديداً — البيانات لا تُحذف.</p>'+'<p style="font-size:12px;margin-top:14px;text-align:center;color:#7a84a0"><a href="#" onclick="window.__bhContact&&window.__bhContact();return false" style="color:#23397a;font-weight:700">✉️ التواصل مع المطور</a><br>جميع الحقوق محفوظة © '+new Date().getFullYear()+' لصالح مؤسسة العزي للبرمجيات</p>',
      function($,msg,g){$('sbGo').disabled=true;msg('جارٍ التحقق…',true);
        sb.rpc('st_login',{u:$('sbU').value,p:$('sbP').value}).then(function(r){$('sbGo').disabled=false;
          if(r.error){msg(emsg(r.error));return}if(!r.data){msg('اسم المستخدم أو كلمة المرور غير صحيحة');return}
          setTok(r.data);g.remove();resolve()},function(){$('sbGo').disabled=false;msg('تعذّر الاتصال بالإنترنت')})})})}

  function accountScreen(){screen('<h1>الحساب</h1><p>تغيير كلمة المرور أو تسجيل الخروج من هذا الجهاز.</p>'+
      F('sbO','كلمة المرور الحالية','password','current-password')+F('sbN','كلمة المرور الجديدة','password','new-password')+F('sbN2','تأكيد الجديدة','password','new-password')+
      '<button type="submit" id="sbGo">تغيير كلمة المرور</button><button type="button" class="ln" id="sbOut">تسجيل الخروج</button><button type="button" class="ln" id="sbX">إغلاق</button>',
      function($,msg){if($('sbN').value!==$('sbN2').value){msg('كلمتا المرور غير متطابقتين');return}
        sb.rpc('st_passwd',{tok:tok,oldp:$('sbO').value,newp:$('sbN').value}).then(function(r){if(r.error){msg(emsg(r.error));return}
          r.data?msg('تم تغيير كلمة المرور، وخرجت الأجهزة الأخرى',true):msg('كلمة المرور الحالية غير صحيحة')})},
      function($,msg,g){$('sbX').onclick=function(){g.remove()};$('sbOut').onclick=function(){sb.rpc('st_logout',{tok:tok}).then(function(){},function(){}).then(function(){setTok(null);location.reload()})}})}

  function pill(){var p=document.createElement('div');p.id='sbPill';p.title='الحساب: تغيير كلمة المرور أو الخروج';p.innerHTML='<i></i><span>متصل بالسحابة</span>';p.onclick=accountScreen;
    var mount=function(){document.body.appendChild(p)};if(document.body)mount();else document.addEventListener('DOMContentLoaded',mount)}

  async function connect(){
    for(;;){
      if(tok){try{await rpc('st_list',{tok:tok,c:'__ping'});break}catch(e){if(e.code!=='invalid_argument'){await new Promise(function(r){setTimeout(r,2000)});continue}setTok(null)}}
      var has=true;try{has=await rpc('st_status',{})}catch(e){}
      if(has)await loginScreen();else await setupScreen();
    }
    READY=true;pill();return DBAPI;
  }
  var ready=null;
  window.claude={use:function(name){
    if(name==='db'){ready=ready||connect();return ready}
    return Promise.reject(Object.assign(new Error('unsupported'),{code:'unsupported'}));
  }};
})();
