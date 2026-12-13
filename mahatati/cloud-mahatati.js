/* ===== محطاتي — الربط السحابي متعدد المنشآت (Supabase) ===== */
(function(){
  'use strict';
  var SB_URL='https://plrnaipluwlmtiodqetu.supabase.co';
  var SB_KEY='sb_publishable_cATO5M_vTe8lCY_h_nMqwg_Fzli1OOR';
  var BANK={bank:'بنك الإنماء',name:'محمد نصر احمد العزي',iban:'SA3905000068203312763000'};
  var TK='mh_token',APP='محطاتي',DEV='mhmd1991421@gmail.com',ORGN='مؤسسة العزي للبرمجيات';
  if(!window.supabase||!window.supabase.createClient){console.error('supabase lib missing');return}
  var sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  var tok=null;try{tok=localStorage.getItem(TK)}catch(e){}
  var setTok=function(t){tok=t;try{t?localStorage.setItem(TK,t):localStorage.removeItem(TK)}catch(e){}};
  var ME=null,READY=false;
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  var f0=function(n){return(+n||0).toLocaleString('en-US',{maximumFractionDigits:2})};
  var fd=function(s){if(!s)return'—';var d=new Date(s);return d.getDate()+'/'+(d.getMonth()+1)+'/'+d.getFullYear()};

  function err(e){var m=String((e&&(e.message||e.code))||e||'');var x=new Error(m);
    x.code=/^conflict/.test(m)?'aborted':/^auth$|28000/.test(m)||(e&&e.code==='28000')?'auth':/^(expired|suspended|limit|forbidden|readonly)/.test(m)?'invalid_argument':/too large|quota/i.test(m)?'quota_exceeded':'unavailable';
    x.mh=m;return x}
  function rpc(fn,args){return sb.rpc(fn,args).then(function(r){if(r.error)throw err(r.error);return r.data},function(e){throw err(e)})}
  var noticeAt=0;
  function rpcA(fn,args){return rpc(fn,args).catch(function(e){
    if(READY&&e.code==='auth'){setTok(null);setTimeout(function(){location.reload()},1200);e.code='invalid_argument'}
    if(e.mh&&Date.now()-noticeAt>4000){
      if(/^expired/.test(e.mh)){noticeAt=Date.now();subscribe('انتهت الفترة — البرنامج الآن للعرض فقط. اشترك لمتابعة الإدخال.')}
      else if(/^suspended/.test(e.mh)){noticeAt=Date.now();info('الحساب موقوف','تم إيقاف حساب المنشأة. تواصل مع المطور لإعادة التفعيل.')}
      else if(/^(forbidden|readonly)/.test(e.mh)){noticeAt=Date.now();info('صلاحيتك لا تسمح بهذا','دورك في المنشأة ('+roleName(ME&&ME.user&&ME.user.role)+') لا يسمح بهذا التعديل. اطلب من مالك المنشأة تعديل صلاحيتك.')}
      else if(/^limit/.test(e.mh)){noticeAt=Date.now();var n=e.mh.split(':')[1]||'';subscribe('باقتك الحالية تسمح بـ '+n+' محطة نشطة فقط. اختر باقة أكبر لإضافة محطات.')}}
    throw e})}
  function split(path){var i=path.indexOf('/');return{coll:path.slice(0,i),id:path.slice(i+1)}}

  /* ---------- live updates between devices of the same organization ---------- */
  var watchers={},timers={},chan=null;
  function fire(coll){clearTimeout(timers[coll]);timers[coll]=setTimeout(function(){(watchers[coll]||[]).forEach(function(f){try{f()}catch(e){}})},350)}
  function ensureChannel(){if(chan||!ME)return;
    chan=sb.channel('mh-'+ME.org.id).on('broadcast',{event:'chg'},function(m){var c=m&&m.payload&&m.payload.c;if(c)fire(c)}).subscribe();
    document.addEventListener('visibilitychange',function(){if(!document.hidden)Object.keys(watchers).forEach(fire)});
    window.addEventListener('online',function(){Object.keys(watchers).forEach(fire)});
    setInterval(function(){if(!document.hidden)Object.keys(watchers).forEach(fire)},60000)}
  function changed(coll){fire(coll);try{chan&&chan.send({type:'broadcast',event:'chg',payload:{c:coll}})}catch(e){}}
  function watch(coll,fn){ensureChannel();(watchers[coll]=watchers[coll]||[]).push(fn);return function(){watchers[coll]=(watchers[coll]||[]).filter(function(f){return f!==fn})}}
  function snapDoc(id,data){return{id:id,exists:data!=null,data:function(){return data==null?undefined:JSON.parse(JSON.stringify(data))}}}
  var VER={},V2=true;
  var missing=function(e){return /Could not find the function|PGRST202|does not exist/i.test(String(e&&e.message||''))};
  function rpcV(fn2,a2,fn1,a1,map1){if(!V2)return rpcA(fn1,a1).then(map1);return rpcA(fn2,a2).catch(function(e){if(missing(e)){V2=false;return rpcA(fn1,a1).then(map1)}throw e})}
  var vset=function(path,v){if(v==null)delete VER[path];else VER[path]=v};
  function conflictNotice(coll){fire(coll);if(Date.now()-noticeAt<3000)return;noticeAt=Date.now();
    info('تم التعديل من جهاز آخر','عُدّلت هذه البيانات من جهاز آخر قبل حفظ تعديلك، فلم يُحفظ حتى لا يُمسح عمل الآخر. حمّلنا أحدث نسخة الآن — راجعها ثم أعد إدخال تعديلك.')}
  function docRef(path){var s=split(path);return{id:s.id,
    get:function(){return rpcV('mh_get2',{tok:tok,pth:path},'mh_get',{tok:tok,pth:path},function(d){return{data:d,ver:null}}).then(function(r){vset(path,r&&r.ver);return snapDoc(s.id,r?r.data:null)})},
    set:function(obj){return rpcV('mh_put2',{tok:tok,pth:path,c:s.coll,i:s.id,d:obj,expect:VER[path]==null?null:VER[path]},'mh_put',{tok:tok,pth:path,c:s.coll,i:s.id,d:obj},function(){return null}).then(function(nv){vset(path,nv);changed(s.coll)},function(e){if(e.code==='aborted')conflictNotice(s.coll);throw e})},
    delete:function(){return rpcV('mh_del2',{tok:tok,pth:path,expect:VER[path]==null?null:VER[path]},'mh_del',{tok:tok,pth:path},function(){return null}).then(function(){vset(path,null);changed(s.coll)},function(e){if(e.code==='aborted')conflictNotice(s.coll);throw e})},
    onSnapshot:function(cb,onErr){var me=this;return watch(s.coll,function(){me.get().then(cb,onErr||function(){})})}}}
  function query(coll){return{limit:function(){return query(coll)},
    get:function(){return rpcV('mh_list2',{tok:tok,c:coll},'mh_list',{tok:tok,c:coll},function(a){return a}).then(function(a){var docs=(a||[]).map(function(x){vset(coll+'/'+x.id,x.ver);return snapDoc(x.id,x.data)});return{docs:docs,size:docs.length,empty:!docs.length}})},
    onSnapshot:function(cb,onErr){var me=this;return watch(coll,function(){me.get().then(cb,onErr||function(){})})}}}
  function collection(name){var q=query(name);q.doc=function(id){return docRef(name+'/'+id)};return q}
  var DBAPI={doc:docRef,collection:collection};

  /* ---------- styles ---------- */
  var css=document.createElement('style');css.textContent=
   '#sbGate{position:fixed;inset:0;z-index:2147483000;background:radial-gradient(120% 90% at 85% 0%,#3b5bc4,#1b2e66 45%,#0f1b40);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font:15px/1.7 "IBM Plex Sans Arabic",Tahoma,sans-serif;overflow:auto}'+
   '#sbGate .bx{background:#fff;color:#18213a;border-radius:22px;width:min(440px,100%);padding:24px 22px;box-shadow:0 30px 80px rgba(0,0,0,.4);margin:auto}'+
   '#sbGate .lg{display:flex;align-items:center;gap:10px;margin-bottom:6px}#sbGate .lg img{width:44px;height:44px;border-radius:12px}#sbGate .lg b{font-size:20px;color:#23397a}'+
   '#sbGate h1{margin:6px 0 2px;font-size:21px}#sbGate p{margin:4px 0 12px;color:#5b6580;font-size:14px}'+
   '#sbGate label{display:block;font-weight:600;margin:10px 0 4px;font-size:14px}'+
   '#sbGate input,#sbGate select{width:100%;box-sizing:border-box;font:16px inherit;font-family:inherit;padding:11px 12px;border:1px solid #cfd6e6;border-radius:12px;background:#fff;color:#18213a}'+
   '#sbGate input.ltr{direction:ltr;text-align:left}#sbGate input:focus,#sbGate select:focus{outline:2px solid #23397a;border-color:#23397a}'+
   '#sbGate .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}'+
   '#sbGate .acts2{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}#sbGate .acts2 label{margin:0;border:1px solid #cfd6e6;border-radius:12px;padding:10px 6px;text-align:center;cursor:pointer;font-size:13px}'+
   '#sbGate .acts2 input{display:none}#sbGate .acts2 label:has(input:checked){border-color:#23397a;background:#eef2ff;color:#23397a}#sbGate .acts2 b{display:block;font-size:20px}'+
   '#sbGate button{width:100%;margin-top:14px;font:700 16px inherit;font-family:inherit;padding:12px;border-radius:12px;border:0;background:#23397a;color:#fff;cursor:pointer;min-height:46px}'+
   '#sbGate button.or{background:#ff8a00}#sbGate button.ln{background:none;color:#23397a;margin-top:6px;font-weight:600;font-size:14px;min-height:36px;padding:6px}'+
   '#sbGate .ck{display:flex;gap:8px;align-items:flex-start;font-weight:500;font-size:13px;color:#5b6580}#sbGate .ck input{width:auto;margin-top:4px}'+
   '#sbGate .msg{margin-top:10px;font-size:14px;font-weight:600;min-height:1em}#sbGate .msg.e{color:#b0302f}#sbGate .msg.o{color:#1d7a4e}'+
   '#sbGate .ft{font-size:12px;margin-top:14px;text-align:center;color:#7a84a0}#sbGate .ft a{color:#23397a;font-weight:700}'+
   '#mhBar{position:sticky;top:0;z-index:10040;direction:rtl;font:600 13px/1.5 "IBM Plex Sans Arabic",Tahoma,sans-serif;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:7px 12px;color:#fff;background:#23397a}'+
   '#mhBar.wn{background:#b26a00}#mhBar.bd{background:#b0302f}#mhBar button{border:0;background:#fff;color:#18213a;font:700 13px inherit;font-family:inherit;border-radius:999px;padding:5px 14px;cursor:pointer}'+
   '#mhBg{position:fixed;inset:0;z-index:2147482500;background:rgba(10,15,40,.55);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font:15px/1.7 "IBM Plex Sans Arabic",Tahoma,sans-serif;overflow:auto}'+
   '#mhBox{background:#fff;color:#18213a;border-radius:22px;width:min(640px,100%);box-shadow:0 30px 80px rgba(0,0,0,.4);margin:auto}'+
   '#mhBox .hd{background:linear-gradient(135deg,#23397a,#3b5bc4);color:#fff;padding:18px 22px;border-radius:22px 22px 0 0}#mhBox .hd h2{margin:0;font-size:20px}#mhBox .hd p{margin:4px 0 0;opacity:.88;font-size:13px}'+
   '#mhBox .bd{padding:16px 22px 20px}#mhBox .seg{display:inline-flex;background:#f0f3fa;border-radius:12px;padding:4px;gap:2px;margin-bottom:12px}'+
   '#mhBox .seg button{border:0;background:none;font:700 14px inherit;font-family:inherit;padding:8px 16px;border-radius:9px;cursor:pointer;color:#3a4566}#mhBox .seg button.on{background:#fff;color:#23397a;box-shadow:0 2px 8px rgba(0,0,0,.1)}'+
   '#mhBox .plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}'+
   '#mhBox .pl{border:2px solid #e3e7f1;border-radius:16px;padding:14px;cursor:pointer;text-align:center;background:#fff;font-family:inherit;color:#18213a}#mhBox .pl.on{border-color:#ff8a00;background:#fff8ef}'+
   '#mhBox .pl b{display:block;font-size:16px}#mhBox .pl .pr{font-size:26px;font-weight:700;color:#23397a;margin:6px 0 0;white-space:nowrap}#mhBox .pl small{color:#5b6580;font-size:12px;display:block}'+
   '#mhBox .row{display:flex;gap:8px;margin-top:14px}#mhBox input{flex:1;font:16px inherit;font-family:inherit;padding:10px 12px;border:1px solid #cfd6e6;border-radius:12px}'+
   '#mhBox .btn{font:700 15px inherit;font-family:inherit;padding:11px 16px;border-radius:12px;border:1px solid #cfd6e6;background:#fff;color:#23397a;cursor:pointer;text-decoration:none;text-align:center}'+
   '#mhBox .btn.p{background:#23397a;border-color:#23397a;color:#fff}#mhBox .btn.or{background:#ff8a00;border-color:#ff8a00;color:#fff}'+
   '#mhBox .tot{margin-top:14px;background:#f3f5fb;border-radius:14px;padding:12px 14px}#mhBox .tot div{display:flex;justify-content:space-between;gap:10px}#mhBox .tot .big{font-size:20px;font-weight:700;color:#23397a;border-top:1px dashed #cfd6e6;margin-top:6px;padding-top:6px}'+
   '#mhBox .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}#mhBox .acts>*{flex:1 1 150px}#mhBox .note{font-size:12px;color:#5b6580;margin-top:10px}'+
   '#mhBox .kv{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 14px;font-size:14px}#mhBox .kv span{color:#5b6580}'+
   '#mhBox .msg{font-size:13px;font-weight:600;margin-top:6px}#mhBox .msg.o{color:#1d7a4e}#mhBox .msg.e{color:#b0302f}'+
   '#mhBox .bank{margin-top:14px;border:1px solid #cfd6e6;border-radius:14px;padding:12px 14px}#mhBox .bank h3{margin:0 0 6px;font-size:16px}'+'#mhBox .bank .r{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:5px 0;border-bottom:1px dashed #e3e7f1;font-size:14px}#mhBox .bank .r:last-of-type{border:0}'+'#mhBox .bank .iban{direction:ltr;font-weight:700;letter-spacing:.5px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}#mhBox .bank ol{margin:8px 0 0;padding-inline-start:20px;font-size:13px;color:#5b6580}'+'#mhBox .cpb{border:1px solid #cfd6e6;background:#fff;color:#23397a;border-radius:8px;padding:4px 10px;font:700 12px inherit;font-family:inherit;cursor:pointer;white-space:nowrap}'+'#sbPill{display:none!important}@media print{#sbGate,#mhBar,#mhBg{display:none!important}}';
  document.head.appendChild(css);
  var LOGO='icon-192.png';

  function onBody(f){if(document.body)f();else document.addEventListener('DOMContentLoaded',f)}
  function screen(html,onSubmit,extra){var g=document.createElement('div');g.id='sbGate';
    g.innerHTML='<form class="bx" autocomplete="on" novalidate><div class="lg"><img src="'+LOGO+'" alt=""><b>'+APP+'</b></div>'+html+'<div class="msg" id="sbM" role="alert"></div>'+
      '<div class="ft"><a href="#" data-ct>✉️ التواصل مع المطور</a><br>جميع الحقوق محفوظة © '+new Date().getFullYear()+' لصالح '+ORGN+'</div></form>';
    onBody(function(){document.body.appendChild(g)});
    var $=function(id){return g.querySelector('#'+id)};var msg=function(t,ok){var m=$('sbM');m.textContent=t||'';m.className='msg '+(ok?'o':'e')};
    g.querySelector('[data-ct]').onclick=function(e){e.preventDefault();if(window.__bhContact)window.__bhContact();else location.href='mailto:'+DEV};
    g.querySelector('form').onsubmit=function(ev){ev.preventDefault();onSubmit($,msg,g)};if(extra)extra($,msg,g);return g}
  var F=function(id,label,type,ac,cls,ph){return '<label for="'+id+'">'+label+'</label><input id="'+id+'" type="'+type+'" autocomplete="'+ac+'"'+(cls?' class="'+cls+'"':'')+(ph?' placeholder="'+ph+'"':'')+'>'};
  function emsg(e){var m=String((e&&(e.mh||e.message))||'');
    return /taken/.test(m)?'اسم المستخدم مستخدم من قبل — اختر اسماً آخر':/username/.test(m)?'اسم المستخدم من 3 إلى 30 حرفاً أو رقماً، بدون مسافات':/weak/.test(m)?'كلمة المرور 8 أحرف على الأقل':
      /org_name/.test(m)?'اكتب اسم المنشأة':/inactive/.test(m)?'هذا الحساب موقوف — تواصل مع مالك المنشأة':/self/.test(m)?'لا يمكنك إيقاف حسابك أو تغيير دورك بنفسك':/users_limit/.test(m)?'وصلت للحد الأقصى من المستخدمين':/forbidden/.test(m)?'هذا الإجراء للمالك فقط':/locked/.test(m)?'محاولات كثيرة. أعد المحاولة بعد 15 دقيقة':'تعذّر الاتصال، تحقق من الإنترنت وأعد المحاولة'}

  function loginScreen(){return new Promise(function(resolve){
    screen('<h1>تسجيل الدخول</h1><p>ادخل إلى حساب منشأتك</p>'+F('sbU','اسم المستخدم','text','username','ltr')+F('sbP','كلمة المرور','password','current-password','ltr')+
      '<button type="submit" id="sbGo">دخول</button><button type="button" class="or" id="sbNew">سجّل منشأتك — تجربة مجانية 14 يوماً</button>'+
      '<p style="font-size:12px;margin-top:10px;text-align:center">نسيت كلمة المرور؟ تواصل مع المطور لإعادة تعيينها.</p>',
      function($,msg,g){var u=$('sbU').value,p=$('sbP').value;if(!u||!p){msg('اكتب اسم المستخدم وكلمة المرور');return}
        $('sbGo').disabled=true;msg('جارٍ التحقق…',true);
        rpc('mh_login',{u:u,p:p}).then(function(t){$('sbGo').disabled=false;if(!t){msg('اسم المستخدم أو كلمة المرور غير صحيحة');return}setTok(t);g.remove();resolve()},
          function(e){$('sbGo').disabled=false;msg(emsg(e))})},
      function($,msg,g){$('sbNew').onclick=function(){g.remove();signupScreen().then(resolve)}})})}

  function signupScreen(){return new Promise(function(resolve){
    screen('<h1>سجّل منشأتك</h1><p>تجربة مجانية كاملة لمدة 14 يوماً — بدون بطاقة دفع.</p>'+
      F('suO','اسم المنشأة','text','organization','','مثال: مؤسسة النور للمحروقات')+
      '<label>نوع النشاط</label><div class="acts2"><label><input type="radio" name="act" value="single" checked><b>⛽</b>محطة واحدة</label><label><input type="radio" name="act" value="multi"><b>⛽⛽</b>عدة محطات</label><label><input type="radio" name="act" value="enterprise"><b>🏢</b>مؤسسة كبيرة</label></div>'+
      '<div class="two"><div>'+F('suN','عدد المحطات','number','off','ltr')+'</div><div>'+F('suPh','رقم الجوال','tel','tel','ltr','05xxxxxxxx')+'</div></div>'+
      F('suU','اسم المستخدم (للدخول)','text','username','ltr','بالإنجليزي أو العربي، بدون مسافات')+
      '<div class="two"><div>'+F('suP','كلمة المرور','password','new-password','ltr')+'</div><div>'+F('suP2','تأكيدها','password','new-password','ltr')+'</div></div>'+
      '<label class="ck"><input type="checkbox" id="suAg"><span>أوافق على <a href="terms.html" target="_blank" rel="noopener">شروط الاستخدام</a> و<a href="privacy.html" target="_blank" rel="noopener">سياسة الخصوصية</a>، وأن بيانات منشأتي محفوظة في السحابة.</span></label>'+
      '<button type="submit" class="or" id="suGo">ابدأ التجربة المجانية</button><button type="button" class="ln" id="suIn">لدي حساب — تسجيل الدخول</button>',
      function($,msg,g){var o=$('suO').value.trim(),act=g.querySelector('input[name=act]:checked').value,n=parseInt($('suN').value||'1',10)||1,ph=$('suPh').value.trim(),u=$('suU').value.trim(),p=$('suP').value;
        if(o.length<2){msg('اكتب اسم المنشأة');return}if(!/^[a-zA-Z0-9_.؀-ۿ-]{3,30}$/.test(u)){msg('اسم المستخدم من 3 إلى 30 حرفاً أو رقماً، بدون مسافات');return}
        if(p.length<8){msg('كلمة المرور 8 أحرف على الأقل');return}if(p!==$('suP2').value){msg('كلمتا المرور غير متطابقتين');return}if(!$('suAg').checked){msg('يلزم الموافقة على الشروط');return}
        $('suGo').disabled=true;msg('جارٍ إنشاء حسابك…',true);
        rpc('mh_signup',{org_name:o,activity:act,stations:n,phone:ph,u:u,p:p}).then(function(t){setTok(t);window.__MH_NEW=1;g.remove();resolve()},function(e){$('suGo').disabled=false;msg(emsg(e))})},
      function($,msg,g){$('suN').value='1';$('suN').min='1';$('suIn').onclick=function(){g.remove();loginScreen().then(resolve)};
        g.querySelectorAll('input[name=act]').forEach(function(r){r.onchange=function(){$('suN').value=r.value==='single'?'1':r.value==='multi'?'3':'10'}})})})}

  /* ---------- modal + subscription ---------- */
  function modal(head,sub,body){var old=document.getElementById('mhBg');if(old)old.remove();var b=document.createElement('div');b.id='mhBg';
    b.innerHTML='<div id="mhBox" role="dialog" aria-modal="true"><div class="hd"><h2>'+head+'</h2>'+(sub?'<p>'+sub+'</p>':'')+'</div><div class="bd">'+body+'</div></div>';
    b.addEventListener('click',function(e){if(e.target===b||e.target.closest('[data-x]'))b.remove()});document.body.appendChild(b);return b}
  function info(h,t){modal(h,'',' <p style="margin:0">'+esc(t)+'</p><div class="acts"><button class="btn" data-ct2>✉️ التواصل مع المطور</button><button class="btn p" data-x>حسناً</button></div>').querySelector('[data-ct2]').onclick=function(){window.__bhContact&&window.__bhContact()}}
  function stateText(m){return m.state==='trial'?'تجربة مجانية — متبقٍ '+m.days_left+' يوم':m.state==='active'?'مشترك — ينتهي '+fd(m.paid_until):m.state==='expired'?'انتهت الفترة (للعرض فقط)':'موقوف'}

  function subscribe(note){
    Promise.all([rpc('mh_plans_pub',{}),rpc('mh_me',{tok:tok})]).then(function(r){var plans=r[0]||[],me=r[1];ME=me;var per='month',pid=(me.plan&&me.plan.id)||(plans[0]&&plans[0].id),cp='';
      var m=modal('الاشتراك في '+APP,esc(me.org.name)+' — '+esc(stateText(me)),
        (note?'<p style="margin:0 0 10px;color:#b0302f;font-weight:700">'+esc(note)+'</p>':'')+
        '<div class="seg" role="group"><button data-per="month" class="on">شهري</button><button data-per="year">سنوي (وفّر أكثر)</button></div><div class="plans" id="mhPl"></div>'+
        '<div class="row"><input id="mhCp" placeholder="كود الخصم (إن وُجد)" autocomplete="off"><button class="btn" id="mhAp">تطبيق</button></div><div class="msg" id="mhCm"></div>'+
        '<div class="tot" id="mhTot"></div>'+
        '<div class="bank"><h3>🏦 الدفع بالتحويل البنكي</h3>'+
        '<div class="r"><span>البنك</span><b>'+esc(BANK.bank)+'</b></div><div class="r"><span>اسم المستفيد</span><b>'+esc(BANK.name)+'</b><button class="cpb" data-cp="'+esc(BANK.name)+'">نسخ</button></div>'+
        '<div class="r"><span>الآيبان</span><span class="iban">'+esc(BANK.iban.replace(/(.{4})/g,'$1 ').trim())+'</span><button class="cpb" data-cp="'+esc(BANK.iban)+'">نسخ</button></div>'+
        '<ol><li>حوّل <b id="mhAmt">الإجمالي</b> إلى الحساب أعلاه.</li><li>اضغط «أرسلت التحويل» وأرفق صورة الإيصال في الرسالة.</li><li>يُفعَّل اشتراكك فور تأكيد وصول المبلغ.</li></ol></div>'+
        '<div class="acts"><a class="btn or" id="mhReq" href="#">أرسلت التحويل — إبلاغ المطور</a><button class="btn" data-x>لاحقاً</button></div>'+
        '<p class="note">الدفع بالبطاقة (مدى / فيزا / Apple Pay) قريباً. بالاشتراك أنت توافق على <a href="terms.html" target="_blank" rel="noopener">شروط الاستخدام</a> و<a href="refund.html" target="_blank" rel="noopener">سياسة الاشتراك والاسترجاع</a>.</p>');
      m.querySelectorAll('[data-cp]').forEach(function(b){b.onclick=function(){var v=b.dataset.cp;try{navigator.clipboard.writeText(v).then(function(){b.textContent='تم ✓'},function(){b.textContent='انسخ يدوياً'})}catch(e){b.textContent='انسخ يدوياً'}}});
      var price=function(p){var own=me.plan&&me.plan.id===p.id;return per==='year'?(own?me.plan.price_year:p.price_year):(own?me.plan.price_month:p.price_month)};
      var draw=function(){m.querySelector('#mhPl').innerHTML=plans.map(function(p){return'<button class="pl'+(p.id===pid?' on':'')+'" data-p="'+esc(p.id)+'"><b>'+esc(p.name)+'</b><small>'+esc(p.note||'')+'</small><div class="pr">'+f0(price(p))+' ر.س</div><small>'+(per==='year'?'سنوياً':'شهرياً')+' — حتى '+(p.max_stations>=1000?'∞':p.max_stations)+' محطة</small></button>'}).join('');
        m.querySelectorAll('.pl').forEach(function(b){b.onclick=function(){pid=b.dataset.p;draw();quote()}})};
      var quote=function(){rpc('mh_quote',{tok:tok,plan:pid,period:per,coupon:cp}).then(function(q){
        var cm=m.querySelector('#mhCm');cm.textContent=q.msg||'';cm.className='msg '+(q.coupon_ok?'o':'e');
        m.querySelector('#mhTot').innerHTML='<div><span>'+esc(q.plan)+' — '+(per==='year'?'سنوي':'شهري')+'</span><b>'+f0(q.base)+' ر.س</b></div>'+(q.discount>0?'<div><span>الخصم</span><b style="color:#1d7a4e">− '+f0(q.discount)+' ر.س</b></div>':'')+'<div class="big"><span>الإجمالي</span><span>'+f0(q.total)+' ر.س</span></div>';
        m.querySelector('#mhReq').href='mailto:'+DEV+'?subject='+encodeURIComponent('طلب اشتراك '+APP+' — '+me.org.name)+'&body='+encodeURIComponent('المنشأة: '+me.org.name+'\nاسم المستخدم: '+me.user.username+'\nالجوال: '+(me.org.phone||'')+'\nالباقة: '+q.plan+' ('+(per==='year'?'سنوي':'شهري')+')\nالمبلغ: '+f0(q.total)+' ر.س'+(q.coupon_ok?'\nكود الخصم: '+cp:'')+'\n\nتم التحويل إلى حساب '+BANK.bank+' (الآيبان '+BANK.iban+').\nمرفق صورة الإيصال. أرجو تفعيل الاشتراك.');var am=m.querySelector('#mhAmt');if(am)am.textContent=f0(q.total)+' ر.س'}).catch(function(){})};
      m.querySelectorAll('[data-per]').forEach(function(b){b.onclick=function(){per=b.dataset.per;m.querySelectorAll('[data-per]').forEach(function(x){x.classList.toggle('on',x===b)});draw();quote()}});
      m.querySelector('#mhAp').onclick=function(){cp=m.querySelector('#mhCp').value.trim();quote()};
      draw();quote()}).catch(function(){info('تعذّر التحميل','تحقق من الإنترنت وأعد المحاولة.')})}


  var RN={owner:'مالك',accountant:'محاسب',station:'عامل محطة',viewer:'عرض فقط'};
  var RD={owner:'كل الصلاحيات وإدارة المستخدمين والاشتراك',accountant:'إدخال وتعديل كل البيانات',station:'إدخال اليوميات فقط',viewer:'عرض البيانات دون تعديل'};
  function roleName(r){return RN[r]||r||'—'}
  var AL={create:'إنشاء',update:'تعديل',delete:'حذف',user_add:'إضافة مستخدم',user_update:'تعديل مستخدم',user_pass:'تغيير كلمة مرور مستخدم'};
  function pathName(p){var s=split(p);if(s.coll==='users'){var q=s.id.split(':');return'المستخدم '+q[0]+(q[1]?' ('+roleName(q[1])+(q[2]==='off'?'، موقوف':q[2]==='on'?'، مفعّل':'')+')':'')}if(p==='app/config')return'الإعدادات والمحطات والعملاء';if(s.coll==='months')return'يوميات شهر '+s.id.split('_').pop();if(s.coll==='b')return'سجلات '+s.id;return p}
  function auditLog(){rpc('mh_audit_list',{tok:tok,lim:200}).catch(function(e){if(missing(e)){info('قريباً','سجل العمليات يتفعّل خلال دقائق بعد تحديث الخادم.');return null}throw e}).then(function(rows){if(!rows)return;
    modal('سجل العمليات','آخر 200 عملية حفظ — مسجّلة على الخادم ولا يمكن تعديلها أو حذفها',
      (rows.length?'<div style="max-height:60vh;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="color:#5b6580;text-align:right"><th style="padding:6px">الوقت</th><th>المستخدم</th><th>العملية</th><th>البيانات</th><th>الإصدار</th></tr></thead><tbody>'+
      rows.map(function(r){var d=new Date(r.at);return'<tr style="border-top:1px solid #eef1f7"><td style="padding:6px;white-space:nowrap">'+d.getDate()+'/'+(d.getMonth()+1)+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')+'</td><td dir="ltr" style="text-align:right">'+esc(r.username||'')+'</td><td>'+esc(AL[r.action]||r.action)+'</td><td>'+esc(pathName(r.path))+'</td><td style="white-space:nowrap">'+(r.old_ver==null?'':r.old_ver+' ← ')+(r.new_ver==null?'—':r.new_ver)+'</td></tr>'}).join('')+'</tbody></table></div>'
      :'<p style="margin:0">لا توجد عمليات مسجّلة بعد. كل حفظ من الآن فصاعداً يُسجَّل هنا.</p>')+'<div class="acts"><button class="btn p" data-x>إغلاق</button></div>')}).catch(function(){info('تعذّر التحميل','تحقق من الإنترنت وأعد المحاولة.')})}
  function exportAll(btn){var t=btn.textContent;btn.textContent='جارٍ التجهيز…';btn.disabled=true;
    rpc('mh_export',{tok:tok}).catch(function(e){if(missing(e)){btn.textContent=t;btn.disabled=false;info('قريباً','التصدير يتفعّل خلال دقائق بعد تحديث الخادم.');return null}throw e}).then(function(x){if(!x)return;var b=new Blob([JSON.stringify(x,null,1)],{type:'application/json'});var a=document.createElement('a');var d=new Date();
      a.href=URL.createObjectURL(b);a.download='محطاتي-'+(ME&&ME.org?ME.org.name:'بيانات').replace(/[\\/:*?"<>|]/g,'')+'-'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'.json';
      document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},2000);btn.textContent='تم التصدير ✓';btn.disabled=false},
      function(){btn.textContent=t;btn.disabled=false;info('تعذّر التصدير','تحقق من الإنترنت وأعد المحاولة.')})}

  function usersScreen(){rpc('mh_users_list',{tok:tok}).then(function(list){
    var opts=function(sel){return Object.keys(RN).map(function(k){return'<option value="'+k+'"'+(k===sel?' selected':'')+'>'+RN[k]+'</option>'}).join('')};
    var m=modal('مستخدمو المنشأة','كل موظف بحسابه ودوره — الصلاحيات تُطبَّق على الخادم، وكل عملية تُسجَّل باسمه',
      '<div style="max-height:46vh;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="color:#5b6580;text-align:right"><th style="padding:6px">الموظف</th><th>الدور</th><th>الحالة</th><th>كلمة مرور جديدة</th></tr></thead><tbody>'+
      list.map(function(x){return'<tr style="border-top:1px solid #eef1f7" data-u="'+esc(x.id)+'"><td style="padding:6px"><b>'+esc(x.display_name||x.username)+'</b>'+(x.me?' <small style="color:#1d7a4e">(أنت)</small>':'')+'<div dir="ltr" style="text-align:right;color:#5b6580">'+esc(x.username)+'</div></td>'+
        '<td><select data-role'+(x.me?' disabled':'')+' style="font:inherit;padding:6px;border:1px solid #cfd6e6;border-radius:8px">'+opts(x.role)+'</select></td>'+
        '<td><button class="btn" data-act style="padding:6px 10px;font-size:12px"'+(x.me?' disabled':'')+'>'+(x.active?'✅ مفعّل':'⛔ موقوف')+'</button></td>'+
        '<td style="white-space:nowrap"><input type="password" data-np placeholder="8+ أحرف" autocomplete="new-password" style="width:110px;padding:6px;font-size:13px"> <button class="btn" data-sp style="padding:6px 10px;font-size:12px">تعيين</button></td></tr>'}).join('')+'</tbody></table></div>'+
      '<div class="msg" id="mhUm"></div>'+
      '<h3 style="font-size:16px;margin:16px 0 4px">إضافة موظف</h3>'+
      '<div class="row"><input id="nuN" placeholder="الاسم (مثلاً: أحمد — محطة 1)"><input id="nuU" placeholder="اسم المستخدم" dir="ltr" autocomplete="off"></div>'+
      '<div class="row"><input id="nuP" type="password" placeholder="كلمة المرور (8+)" autocomplete="new-password"><select id="nuR" style="flex:1;font:16px inherit;font-family:inherit;padding:10px;border:1px solid #cfd6e6;border-radius:12px">'+opts('station')+'</select></div>'+
      '<p class="note" id="nuD">'+esc(RD.station)+'</p>'+
      '<div class="acts"><button class="btn or" id="nuGo">إضافة الموظف</button><button class="btn" data-x>إغلاق</button></div>');
    var um=function(t,ok){var e=m.querySelector('#mhUm');e.textContent=t;e.className='msg '+(ok?'o':'e')};
    m.querySelector('#nuR').onchange=function(){m.querySelector('#nuD').textContent=RD[this.value]||''};
    m.querySelectorAll('tr[data-u]').forEach(function(tr){var id=tr.dataset.u,x=list.find(function(y){return y.id===id});
      tr.querySelector('[data-role]').onchange=function(){var r=this.value;rpc('mh_user_update',{tok:tok,uid:id,r:r,act:null,dname:null}).then(function(){um('تم تغيير دور '+(x.display_name||x.username)+' إلى '+roleName(r),true)},function(e){um(emsg(e))})};
      tr.querySelector('[data-act]').onclick=function(){var b=this,na=!x.active;rpc('mh_user_update',{tok:tok,uid:id,r:null,act:na,dname:null}).then(function(){x.active=na;b.textContent=na?'✅ مفعّل':'⛔ موقوف';um(na?'تم تفعيل الحساب':'تم إيقاف الحساب وإنهاء جلساته',true)},function(e){um(emsg(e))})};
      tr.querySelector('[data-sp]').onclick=function(){var np=tr.querySelector('[data-np]').value;rpc('mh_user_setpass',{tok:tok,uid:id,newp:np}).then(function(){tr.querySelector('[data-np]').value='';um('تم تعيين كلمة المرور — أبلغ الموظف بها',true)},function(e){um(emsg(e))})}});
    m.querySelector('#nuGo').onclick=function(){var b=this,u=m.querySelector('#nuU').value.trim(),pw=m.querySelector('#nuP').value;
      if(!/^[a-zA-Z0-9_.؀-ۿ-]{3,30}$/.test(u)){um('اسم المستخدم من 3 إلى 30 حرفاً أو رقماً، بدون مسافات');return}if(pw.length<8){um('كلمة المرور 8 أحرف على الأقل');return}
      b.disabled=true;rpc('mh_user_add',{tok:tok,uname:u,p:pw,r:m.querySelector('#nuR').value,dname:m.querySelector('#nuN').value}).then(function(){usersScreen()},function(e){b.disabled=false;um(emsg(e))})};
  }).catch(function(e){info('تعذّر التحميل',emsg(e))})}
  function account(){rpc('mh_me',{tok:tok}).then(function(me){ME=me;
    var m=modal('حساب المنشأة',esc(me.org.name),
      '<div class="kv"><span>المنشأة</span><b>'+esc(me.org.name)+'</b><span>المستخدم</span><b>'+esc(me.user.display_name||me.user.username)+' <small dir="ltr" style="color:#5b6580">'+esc(me.user.username)+'</small></b><span>دورك</span><b>'+esc(roleName(me.user.role))+' <small style="color:#5b6580;font-weight:500">— '+esc(RD[me.user.role]||'')+'</small></b><span>الباقة</span><b>'+esc(me.plan?me.plan.name:'—')+'</b><span>الحالة</span><b>'+esc(stateText(me))+'</b></div>'+
      '<div class="acts">'+(me.user.role==='owner'?'<button class="btn or" id="mhSub">الاشتراك والباقات</button><button class="btn p" id="mhUsers">المستخدمون والصلاحيات</button>':'')+'<button class="btn" id="mhLog">سجل العمليات</button><button class="btn" id="mhExp">تصدير كل البيانات</button></div>'+
      '<h3 style="font-size:16px;margin:18px 0 4px">تغيير كلمة المرور</h3><div class="row"><input type="password" id="mhO" placeholder="الحالية" autocomplete="current-password"><input type="password" id="mhN" placeholder="الجديدة (8+)" autocomplete="new-password"></div>'+
      '<div class="msg" id="mhPm"></div><div class="acts"><button class="btn p" id="mhPw">حفظ كلمة المرور</button><button class="btn" id="mhOut">تسجيل الخروج</button><button class="btn" data-x>إغلاق</button></div>');
    if(m.querySelector('#mhSub'))m.querySelector('#mhSub').onclick=function(){subscribe()};if(m.querySelector('#mhUsers'))m.querySelector('#mhUsers').onclick=usersScreen;
    m.querySelector('#mhLog').onclick=auditLog;m.querySelector('#mhExp').onclick=function(){exportAll(this)};
    m.querySelector('#mhPw').onclick=function(){var pm=m.querySelector('#mhPm');rpc('mh_passwd',{tok:tok,oldp:m.querySelector('#mhO').value,newp:m.querySelector('#mhN').value}).then(function(ok){pm.textContent=ok?'تم تغيير كلمة المرور، وخرجت الأجهزة الأخرى':'كلمة المرور الحالية غير صحيحة';pm.className='msg '+(ok?'o':'e')},function(e){pm.textContent=emsg(e);pm.className='msg e'})};
    m.querySelector('#mhOut').onclick=function(){rpc('mh_logout',{tok:tok}).catch(function(){}).then(function(){setTok(null);location.reload()})}}).catch(function(){})}

  function bar(){var b=document.getElementById('mhBar');if(!ME)return;var st=ME.state,d=ME.days_left;
    var show=st==='trial'||st==='expired'||st==='suspended'||(st==='active'&&d<=7);if(!show){if(b)b.remove();return}
    if(!b){b=document.createElement('div');b.id='mhBar';document.body.insertBefore(b,document.body.firstChild)}
    b.className=st==='expired'||st==='suspended'?'bd':d<=3?'wn':'';
    b.innerHTML='<span>'+(st==='trial'?'🎁 تجربة مجانية — متبقٍ '+d+' يوم':st==='expired'?'⛔ انتهت الفترة — البرنامج للعرض فقط':st==='suspended'?'⛔ الحساب موقوف':'⏰ ينتهي اشتراكك خلال '+d+' يوم')+'</span><button type="button">'+(st==='suspended'?'تواصل مع المطور':'اشترك الآن')+'</button>';
    b.querySelector('button').onclick=function(){st==='suspended'?(window.__bhContact&&window.__bhContact()):subscribe()}}

  async function connect(){
    var wantSignup=/(^|[#&])signup\b/.test(location.hash);
    for(;;){
      if(tok){try{ME=await rpc('mh_me',{tok:tok});break}catch(e){if(e.code!=='auth'){await new Promise(function(r){setTimeout(r,2000)});continue}setTok(null)}}
      if(wantSignup){wantSignup=false;await signupScreen()}else await loginScreen();
    }
    window.__ORG=ME;window.__ORG_LOGO=window.__MH_LOGO||null;READY=true;
    onBody(function(){bar();setInterval(function(){rpc('mh_me',{tok:tok}).then(function(m){ME=m;bar()}).catch(function(){})},15*60*1000)});
    var p=document.createElement('div');p.id='sbPill';onBody(function(){document.body.appendChild(p)});
    if(ME.state==='expired')setTimeout(function(){subscribe('انتهت الفترة — البرنامج الآن للعرض فقط. اشترك لمتابعة الإدخال.')},1500);
    return DBAPI;
  }
  window.__mh={account:account,subscribe:subscribe,me:function(){return ME}};
  var ready=null;
  window.claude={use:function(name){if(name==='db'){ready=ready||connect();return ready}
    return Promise.reject(Object.assign(new Error('unsupported'),{code:'unsupported'}))}};
})();
