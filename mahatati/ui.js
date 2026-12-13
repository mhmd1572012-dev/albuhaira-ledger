/* ===== محطاتي — أدوات الواجهة: تبديل العرض، التثبيت كتطبيق، ما الجديد، التواصل مع المطور ===== */
(function(){
  'use strict';
  var VERSION='2026.12.13-c';
  var CHANGES=[
    ['🔎','الأستاذ العام: بحث وتصفية','فلترة حسب الفترة (من تاريخ إلى تاريخ) ونوع الحساب واسم الحساب أو رمزه ونوع الحركة، والكشف لا يظهر إلا بعد الضغط على «بحث». بدون اسم حساب يظهر ملخص لكل الحسابات المطابقة.'],
    ['↩️','القيد العكسي للفترات المقفلة','تعديل حركة داخل فترة مقفلة لا يغيّر القيد الأصلي: يُفعَّل «وضع التصحيح» مع كتابة السبب، فيُسجَّل قيد عكسي يلغي الأصل وقيد تصحيح بالأرقام الجديدة بتاريخ اليوم، ويظهران في دفتر القيود وسجل العمليات.'],
    ['💵','قائمة التدفقات النقدية','حركة النقدية في الصناديق والبنوك مقسّمة إلى أنشطة تشغيلية واستثمارية وتمويلية، مع مطابقة تلقائية مع الأرصدة.'],
    ['📒','محرك القيود المحاسبية','كل يومية وفاتورة وسند تتحول تلقائياً إلى قيد مزدوج. أُضيف من «التقارير»: دليل الحسابات المرقّم، دفتر القيود العام، الأستاذ العام لكل حساب برصيد متراكم، والقوائم المالية (قائمة الدخل والميزانية العمومية) مع تقييم مخزون الخزانات بالتكلفة.'],
    ['👥','حساب لكل موظف بصلاحياته','المالك يضيف موظفيه من «الحساب ← المستخدمون والصلاحيات»: محاسب، أو عامل محطة (اليوميات فقط)، أو عرض فقط. الصلاحيات تُطبَّق على الخادم، وكل عملية تُسجَّل باسم صاحبها، ويمكن إيقاف أي حساب فوراً.'],
    ['🛡️','لا ضياع للبيانات بين الأجهزة','إذا عدّل جهازان نفس البيانات في نفس الوقت، يرفض الخادم الحفظ القديم ويحمّل أحدث نسخة بدل أن يمسح عمل الآخر.'],
    ['📜','سجل العمليات','كل حفظ وحذف يُسجَّل على الخادم (الوقت والمستخدم والعملية) ولا يمكن تعديله — من «الحساب ← سجل العمليات».'],
    ['💾','تصدير كل البيانات','نسخة كاملة من بيانات منشأتك بضغطة من «الحساب ← تصدير كل البيانات».'],
    ['🏦','الدفع بالتحويل البنكي','شاشة الاشتراك تعرض بيانات الحساب البنكي مع زر نسخ، وزر «أرسلت التحويل» لإبلاغ المطور.'],
    ['📄','صفحات السياسات','شروط الاستخدام، وسياسة الخصوصية، وسياسة الاشتراك والاسترجاع، ومن نحن — في أسفل الصفحة الرئيسية.'],
    ['🧹','شاشة أنظف','أزرار العرض والحساب والتثبيت أصبحت مخفية، وتظهر عند الضغط على لسان «الأدوات» في يسار الشاشة.'],
    ['⛽','اسم جديد: «محطاتي»','البرنامج أصبح منصة اشتراكات يمكن لأي منشأة محطات وقود التسجيل فيها، مع تجربة مجانية 14 يوماً.'],
    ['💳','الباقات والاشتراك','من «الأدوات» ← «الحساب والاشتراك»: الباقات الشهرية والسنوية وأكواد الخصم.'],
    ['🔐','حماية أقوى','فصل كامل لبيانات كل منشأة، وقفل بعد المحاولات الخاطئة، وكل التحقق على الخادم.']
  ];
  var DEV={org:'مؤسسة العزي للبرمجيات',email:'mhmd1991421@gmail.com'};
  window.__BH_DEV=DEV;
  try{sessionStorage.setItem('bh_landed','1')}catch(e){}

  var css=document.createElement('style');css.textContent=
   '#bhDock{position:fixed;left:12px;bottom:calc(112px + env(safe-area-inset-bottom,0px));z-index:10060;display:flex;flex-direction:column;gap:8px;align-items:flex-end;direction:rtl;font:600 13px/1.4 "IBM Plex Sans Arabic",Tahoma,sans-serif}'+
   '#bhTab{position:fixed;left:0;top:50%;transform:translateY(-50%);z-index:10061;border:0;background:#23397a;color:#fff;border-radius:0 14px 14px 0;padding:14px 8px 14px 6px;cursor:pointer;box-shadow:0 6px 18px rgba(20,30,70,.25);font:700 12px/1.2 "IBM Plex Sans Arabic",Tahoma,sans-serif;display:flex;flex-direction:column;align-items:center;gap:6px;min-height:64px;opacity:.85;transition:opacity .15s,padding .15s}'+'#bhTab:hover,#bhTab:focus-visible{opacity:1;padding-left:10px}#bhTab .ar{font-size:14px;transition:transform .2s}#bhTab.open .ar{transform:rotate(180deg)}#bhTab .lb{writing-mode:vertical-rl}'+'#bhDock{transition:opacity .18s,transform .18s}#bhDock.off{opacity:0;transform:translateX(-24px);pointer-events:none;visibility:hidden}html.bh-off #vPill{display:none!important}'+'@media print{#bhTab{display:none!important}}'+'#bhSeg{display:flex;background:#fff;border:1px solid #cfd6e6;border-radius:14px;padding:4px;box-shadow:0 8px 24px rgba(20,30,70,.18);gap:2px}'+
   '#bhSeg button{border:0;background:none;font:inherit;font-family:inherit;color:#3a4566;padding:8px 12px;border-radius:10px;cursor:pointer;min-height:40px;display:flex;gap:6px;align-items:center;white-space:nowrap}'+
   '#bhSeg button.on{background:#23397a;color:#fff}#bhSeg button:focus-visible{outline:2px solid #ff8a00}'+
   '#bhRow{display:flex;gap:6px;flex-wrap:wrap}'+
   '#bhRow button{border:1px solid #cfd6e6;background:#fff;color:#18213a;font:inherit;font-family:inherit;border-radius:999px;padding:6px 12px;cursor:pointer;box-shadow:0 4px 14px rgba(20,30,70,.12);min-height:34px;display:flex;gap:6px;align-items:center}'+
   '#bhRow button i{width:8px;height:8px;border-radius:50%;background:#1d9a5e;display:inline-block}'+
   '#bhRow button.inst{background:#ff8a00;border-color:#ff8a00;color:#fff}'+
   '#bhDock.min #bhSeg button span,#bhDock.min #bhRow button span{display:none}'+
   '#bhBg{position:fixed;inset:0;z-index:2147482000;background:rgba(10,15,40,.55);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font:15px/1.7 "IBM Plex Sans Arabic",Tahoma,sans-serif;animation:bhIn .2s ease}'+
   '#bhBox{background:#fff;color:#18213a;border-radius:20px;width:min(520px,100%);max-height:90vh;overflow:auto;box-shadow:0 30px 80px rgba(0,0,0,.4)}'+
   '#bhBox .hd{background:linear-gradient(135deg,#23397a,#3b5bc4);color:#fff;padding:20px 22px;border-radius:20px 20px 0 0}#bhBox .hd h2{margin:0;font-size:20px}#bhBox .hd p{margin:4px 0 0;opacity:.85;font-size:13px}'+
   '#bhBox .bd{padding:16px 22px 20px}#bhBox ul{list-style:none;margin:0;padding:0}#bhBox li{display:flex;gap:12px;padding:10px 0;border-bottom:1px solid #eef1f7}#bhBox li:last-child{border:0}'+
   '#bhBox li b{display:block;font-size:15px}#bhBox li small{color:#5b6580;font-size:13px}#bhBox li .e{font-size:22px;line-height:1.2}'+
   '#bhBox .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}#bhBox .acts a,#bhBox .acts button{flex:1 1 140px;text-align:center;text-decoration:none;font:700 15px inherit;font-family:inherit;padding:11px;border-radius:12px;border:1px solid #cfd6e6;background:#fff;color:#23397a;cursor:pointer}'+
   '#bhBox .acts .p{background:#23397a;color:#fff;border-color:#23397a}#bhBox input,#bhBox textarea{width:100%;box-sizing:border-box;font:16px inherit;font-family:inherit;padding:10px 12px;border:1px solid #cfd6e6;border-radius:12px;margin-top:6px}'+
   '#bhBox .mail{direction:ltr;text-align:center;font-weight:700;background:#f3f5fb;border-radius:12px;padding:10px;margin:8px 0;user-select:all}#bhBox .copy{color:#5b6580;font-size:12px;text-align:center;margin-top:14px}'+
   '#bhUpd{position:fixed;top:calc(10px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);z-index:2147482100;background:#ff8a00;color:#fff;border-radius:999px;padding:10px 18px;font:700 14px "IBM Plex Sans Arabic",Tahoma,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.25);cursor:pointer;direction:rtl}'+
   '#bhCopy{position:fixed;bottom:0;right:0;left:0;z-index:1;text-align:center;font:12px "IBM Plex Sans Arabic",Tahoma,sans-serif;color:#7a84a0;padding:4px;pointer-events:none}'+
   '@keyframes bhIn{from{opacity:0}to{opacity:1}}@media print{#bhDock,#bhBg,#bhUpd,#bhCopy{display:none!important}}@media(prefers-reduced-motion:reduce){#bhBg{animation:none}}';
  document.head.appendChild(css);

  function onBody(f){if(document.body)f();else document.addEventListener('DOMContentLoaded',f)}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function modal(head,sub,body){var b=document.createElement('div');b.id='bhBg';
    b.innerHTML='<div id="bhBox" role="dialog" aria-modal="true"><div class="hd"><h2>'+head+'</h2>'+(sub?'<p>'+sub+'</p>':'')+'</div><div class="bd">'+body+'</div></div>';
    b.addEventListener('click',function(e){if(e.target===b||e.target.closest('[data-x]'))b.remove()});document.body.appendChild(b);return b}

  /* ---------- view switch ---------- */
  function curView(){try{return localStorage.getItem('bh_view')||'auto'}catch(e){return'auto'}}
  function setView(v){try{localStorage.setItem('bh_view',v)}catch(e){}
    document.documentElement.classList.toggle('mob',window.__isMob?window.__isMob():v==='mobile');
    try{if(typeof window.mobSync==='function')window.mobSync()}catch(e){}
    try{if(typeof window.rerender==='function')window.rerender()}catch(e){}
    paintSeg();try{window.toast&&window.toast(v==='auto'?'عرض تلقائي حسب الجهاز':v==='mobile'?'تم التحويل إلى عرض الجوال':'تم التحويل إلى عرض الكمبيوتر')}catch(e){}}
  function paintSeg(){var v=curView();document.querySelectorAll('#bhSeg button').forEach(function(b){b.classList.toggle('on',b.dataset.v===v);b.setAttribute('aria-pressed',b.dataset.v===v)})}

  /* ---------- install as app ---------- */
  var deferred=null;
  var standalone=function(){return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true};
  window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();deferred=e;var b=document.getElementById('bhInst');if(b)b.hidden=false});
  window.addEventListener('appinstalled',function(){deferred=null;var b=document.getElementById('bhInst');if(b)b.hidden=true});
  function install(){
    if(deferred){deferred.prompt();deferred.userChoice.then(function(){deferred=null});return}
    var ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    modal('تثبيت البرنامج كتطبيق','يفتح بعدها بملء الشاشة بأيقونة محطاتي',
      ios?'<ul><li><span class="e">1️⃣</span><div><b>افتح الرابط في Safari</b><small>التثبيت على الآيفون يعمل من Safari فقط.</small></div></li><li><span class="e">2️⃣</span><div><b>اضغط زر المشاركة</b><small>المربع الذي يخرج منه سهم، أسفل الشاشة أو أعلاها.</small></div></li><li><span class="e">3️⃣</span><div><b>اختر «إضافة إلى الشاشة الرئيسية»</b><small>ثم «إضافة». ستظهر أيقونة محطاتي بين تطبيقاتك.</small></div></li></ul><div class="acts"><button class="p" data-x>تم</button></div>'
         :'<ul><li><span class="e">1️⃣</span><div><b>افتح قائمة المتصفح</b><small>النقاط الثلاث ⋮ أعلى الشاشة في Chrome أو Edge.</small></div></li><li><span class="e">2️⃣</span><div><b>اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»</b><small>في الكمبيوتر تظهر أيضاً أيقونة تثبيت في شريط العنوان.</small></div></li></ul><div class="acts"><button class="p" data-x>تم</button></div>')}
  window.__bhInstall=install;

  /* ---------- contact developer ---------- */
  function contact(){var m=modal('التواصل مع المطور',DEV.org,
    '<p style="margin:0">لطلب ميزة جديدة أو الإبلاغ عن مشكلة أو الدعم الفني:</p><div class="mail">'+esc(DEV.email)+'</div>'+
    '<label style="font-weight:600;font-size:14px">نوع الرسالة<select id="bhT" style="width:100%;font:16px inherit;font-family:inherit;padding:10px;border:1px solid #cfd6e6;border-radius:12px;margin-top:6px"><option>طلب دعم فني</option><option>الإبلاغ عن مشكلة</option><option>اقتراح ميزة جديدة</option><option>استفسار عن الاشتراك</option></select></label>'+
    '<label style="display:block;margin-top:10px;font-weight:600;font-size:14px">رسالتك<textarea id="bhMsg" rows="4" placeholder="اكتب رسالتك هنا…"></textarea></label>'+
    '<div class="acts"><a class="p" id="bhSend" href="#">إرسال بالبريد</a><button id="bhCp">نسخ البريد</button><button data-x>إغلاق</button></div>'+
    '<div class="copy">جميع الحقوق محفوظة © '+new Date().getFullYear()+' لصالح '+esc(DEV.org)+'</div>');
    var upd=function(){var s=m.querySelector('#bhT').value,t=m.querySelector('#bhMsg').value;
      m.querySelector('#bhSend').href='mailto:'+DEV.email+'?subject='+encodeURIComponent(s+' — محطاتي')+'&body='+encodeURIComponent(t+'\n\n— أُرسلت من برنامج محطاتي (الإصدار '+VERSION+')')};
    m.querySelector('#bhT').onchange=upd;m.querySelector('#bhMsg').oninput=upd;upd();
    m.querySelector('#bhCp').onclick=function(){var b=this;try{navigator.clipboard.writeText(DEV.email).then(function(){b.textContent='تم النسخ ✓'},function(){b.textContent='انسخه من الأعلى'})}catch(e){b.textContent='انسخه من الأعلى'}}}
  window.__bhContact=contact;

  /* ---------- what's new ---------- */
  function whatsNew(force){var seen='';try{seen=localStorage.getItem('bh_seen_ver')||''}catch(e){}
    if(!force&&seen===VERSION)return;
    var first=!seen&&!force;
    modal(first?'مرحباً بك في الإصدار الجديد':'ما الجديد في هذا التحديث','الإصدار '+VERSION,
      '<ul>'+CHANGES.map(function(c){return'<li><span class="e">'+c[0]+'</span><div><b>'+esc(c[1])+'</b><small>'+esc(c[2])+'</small></div></li>'}).join('')+'</ul><div class="acts"><button class="p" data-x>فهمت</button></div>');
    try{localStorage.setItem('bh_seen_ver',VERSION)}catch(e){}}
  window.__bhWhatsNew=function(){whatsNew(true)};

  /* ---------- dock ---------- */
  function dock(){if(document.getElementById('bhDock'))return;var d=document.createElement('div');d.id='bhDock';
    d.innerHTML='<div id="bhSeg" role="group" aria-label="طريقة العرض"><button data-v="mobile">📱 <span>جوال</span></button><button data-v="desktop">💻 <span>كمبيوتر</span></button><button data-v="auto">⚙️ <span>تلقائي</span></button></div>'+
      '<div id="bhRow"><button id="bhAcc" title="الحساب: تغيير كلمة المرور أو الخروج"><i></i><span>الحساب والاشتراك</span></button><button class="inst" id="bhInst">⬇️ <span>تثبيت كتطبيق</span></button><button id="bhCt">✉️ <span>المطور</span></button><button id="bhNew">🔔 <span>الجديد</span></button></div>';
    d.classList.add('off');document.documentElement.classList.add('bh-off');document.body.appendChild(d);
    var tb=document.createElement('button');tb.id='bhTab';tb.type='button';tb.setAttribute('aria-expanded','false');tb.setAttribute('aria-controls','bhDock');tb.title='إظهار أدوات العرض والحساب';
    tb.innerHTML='<span class="ar">❯</span><span class="lb">الأدوات</span>';document.body.appendChild(tb);
    var setOpen=function(o){d.classList.toggle('off',!o);tb.classList.toggle('open',o);tb.setAttribute('aria-expanded',o);document.documentElement.classList.toggle('bh-off',!o)};
    tb.onclick=function(e){e.stopPropagation();setOpen(d.classList.contains('off'))};
    document.addEventListener('click',function(e){if(!d.classList.contains('off')&&!d.contains(e.target)&&!e.target.closest('#vPill')&&e.target!==tb)setOpen(false)});
    document.addEventListener('keydown',function(e){if(e.key==='Escape')setOpen(false)});
    d.addEventListener('click',function(e){if(e.target.closest('#bhSeg button,#bhRow button'))setTimeout(function(){setOpen(false)},250)});
    d.querySelectorAll('#bhSeg button').forEach(function(b){b.onclick=function(){setView(b.dataset.v)}});
    d.querySelector('#bhAcc').onclick=function(){window.__mh&&window.__mh.account()};
    d.querySelector('#bhInst').onclick=install;d.querySelector('#bhInst').hidden=standalone();
    d.querySelector('#bhCt').onclick=contact;d.querySelector('#bhNew').onclick=function(){whatsNew(true)};
    var mm=matchMedia('(max-width:600px)');var fit=function(){d.classList.remove('min')};fit();try{mm.addEventListener('change',fit)}catch(e){}
    paintSeg()}
  /* run after cloud sign-in finishes (the cloud pill appears) */
  onBody(function(){
    var go=function(){if(document.getElementById('sbPill')&&!document.getElementById('sbGate')){var p=document.getElementById('sbPill');p.style.display='none';dock();setTimeout(function(){whatsNew(false)},900);return true}return false};
    if(!go()){var mo=new MutationObserver(function(){if(go())mo.disconnect()});mo.observe(document.body,{childList:true,subtree:true})}
    var vt=document.getElementById('viewTog');if(vt){vt.style.cssText+=';background:#23397a;color:#fff;border-color:#23397a;font-weight:700'}
  });

  /* ---------- service worker + update banner ---------- */
  if('serviceWorker' in navigator&&location.protocol==='https:'){
    window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').then(function(reg){
      var show=function(){if(document.getElementById('bhUpd'))return;var u=document.createElement('div');u.id='bhUpd';u.textContent='🔔 يوجد تحديث جديد — اضغط هنا للتحديث';u.onclick=function(){location.reload()};document.body.appendChild(u)};
      reg.addEventListener('updatefound',function(){var w=reg.installing;if(!w)return;w.addEventListener('statechange',function(){if(w.state==='installed'&&navigator.serviceWorker.controller)show()})});
      setInterval(function(){reg.update().catch(function(){})},30*60*1000);
      document.addEventListener('visibilitychange',function(){if(!document.hidden)reg.update().catch(function(){})});
    }).catch(function(){})})
  }
})();
