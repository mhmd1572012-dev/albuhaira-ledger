/* ===================== محطاتي — المحرك المحاسبي: دليل الحسابات، دفتر القيود، الأستاذ العام، القوائم المالية =====================
   يُبنى على tbPosts (قيود متوازنة من كل مصدر: اليوميات، الشراء، السداد، البنوك، الرواتب، القيود اليدوية، والمخزون). */
(function(){
'use strict';
if(typeof NAV==='undefined'||typeof VIEWS==='undefined'||typeof tbPosts!=='function')return;

/* ---------- دليل الحسابات ---------- */
const CLS={asset:'الأصول',liab:'الالتزامات',equity:'حقوق الملكية',rev:'الإيرادات',cogs:'تكلفة المبيعات',exp:'المصروفات التشغيلية',other:'إيرادات ومصروفات أخرى',susp:'حسابات وسيطة تحت التسوية'};
const CLS_ORDER=['asset','liab','equity','rev','cogs','exp','other','susp'];
const NATURE={asset:'مدين',liab:'دائن',equity:'دائن',rev:'دائن',cogs:'مدين',exp:'مدين',other:'—',susp:'—'};
function idxIn(arr,id){const i=(arr||[]).findIndex(x=>x.id===id);return i<0?98:i+1}
function coa(a){const [t,id]=accSplit(a);
  if(t==='cash')return{code:1100+idxIn(db.stations,id),cls:'asset',sub:'الصناديق'};
  if(t==='bank')return{code:1200+idxIn(db.bankAccts,id),cls:'asset',sub:'البنوك'};
  if(t==='cust'){const L=custNames().filter(n=>n!=='بدون اسم').sort((x,y)=>x.localeCompare(y,'ar'));const i=L.indexOf(id);return{code:13000+(i<0?999:i+1),cls:'asset',sub:'العملاء (ذمم مدينة)'}}
  if(a==='inv')return{code:1400,cls:'asset',sub:'المخزون'};
  if(t==='oth'&&id==='assets')return{code:1500,cls:'asset',sub:'الأصول الثابتة'};
  if(t==='sup')return{code:21000+idxIn(db.suppliers,id),cls:'liab',sub:'الموردون (ذمم دائنة)'};
  if(a==='legsup')return{code:2150,cls:'liab',sub:'الموردون (ذمم دائنة)'};
  if(t==='wk')return{code:22000+idxIn(db.workers,id),cls:'liab',sub:'العمال (رواتب وسلف)'};
  if(a==='vatout'||(t==='oth'&&id==='vatout'))return{code:2310,cls:'liab',sub:'ضريبة القيمة المضافة'};
  if(a==='vatin'||(t==='oth'&&id==='vatin'))return{code:2320,cls:'liab',sub:'ضريبة القيمة المضافة'};
  if(t==='oth'&&id==='loan')return{code:2400,cls:'liab',sub:'القروض والتمويل'};
  if(t==='oth'&&id==='accr')return{code:2500,cls:'liab',sub:'مصروفات مستحقة'};
  if(a==='open')return{code:3100,cls:'equity',sub:'رأس المال والأرصدة الافتتاحية'};
  if(t==='oth'&&id==='owner')return{code:3200,cls:'equity',sub:'جاري الشريك'};
  if(a==='retained')return{code:3300,cls:'equity',sub:'الأرباح المبقاة'};
  if(a==='bal')return{code:3400,cls:'equity',sub:'الموازنات والتحويلات للإدارة'};
  if(t==='sales')return{code:4100+(id==='other'?99:idxIn(db.fuels,id)),cls:'rev',sub:'مبيعات الوقود'};
  if(a==='revother')return{code:4200,cls:'rev',sub:'إيرادات أخرى'};
  if(a==='gainrev')return{code:4300,cls:'rev',sub:'إيرادات أخرى'};
  if(a==='wkded')return{code:4400,cls:'rev',sub:'إيرادات أخرى'};
  if(t==='purch')return{code:5100+(id==='other'?99:idxIn(db.fuels,id)),cls:'cogs',sub:'المشتريات'};
  if(a==='invchg')return{code:5200,cls:'cogs',sub:'تغيّر المخزون'};
  if(a==='lossexp')return{code:5300,cls:'cogs',sub:'نواقص وتهوية الكميات'};
  if(t==='exp')return{code:id==='__car'?6199:6100+idxIn(db.expCats,id),cls:'exp',sub:'المصروفات'};
  if(a==='wksal')return{code:6200,cls:'exp',sub:'الرواتب والأجور'};
  if(a==='diff')return{code:7100,cls:'other',sub:'عجز وزيادة الصندوق'};
  const S={netun:9100,depun:9200,direct:9300,bankother:9400,unbal:9900};
  return{code:S[a]||(t==='oth'?9500:9800),cls:'susp',sub:'حسابات وسيطة'};
}
const accTitle=a=>tbName(a);

/* ---------- جمع القيود (محطة أو كل المحطات) ---------- */
const SRC={day:'يومية',pur:'فاتورة شراء',sp:'سداد مورد',pay:'عميل',wp:'دفعة عامل',b:'حركة بنكية',j:'قيد يدوي',open:'رصيد افتتاحي',sal:'استحقاق راتب',st:'زيادة / نقص كميات',inv:'مخزون',invm:'تسوية مخزون',rev:'قيد عكسي',cor:'قيد تصحيح'};
const srcType=s=>{const t=String(s||'').split(':')[0];return SRC[t]?t:(t==='invm'?'invm':'open')};
function glSids(){return sel.station!=='all'&&station(sel.station)?[sel.station]:activeStations().map(s=>s.id)}
function glEntries(sids,lastYm){
  const key='GL|'+sids.join(',')+'|'+lastYm;if(LC[key])return LC[key];
  const E={},seen=new Set(),out=[];
  sids.forEach(sid=>{tbPosts(sid,lastYm).forEach(p=>{const k=sid+'|'+(p.je||0);let e=E[k];
    if(!e){const sk=p.src||'';const shr=/^(?:(?:rev|cor):\d+:)?(b|j|sp|pay|wp):/.test(sk);if(shr&&seen.has(sk))return;if(shr)seen.add(sk);
      e=E[k]={key:k,sid,date:p.date,desc:p.desc||'',src:sk,type:srcType(sk),lines:[]};out.push(e)}
    e.lines.push({acc:p.acc,dr:p.dr,cr:p.cr})})});
  out.forEach(e=>{e.dr=e.lines.reduce((s,l)=>s+l.dr,0);e.cr=e.lines.reduce((s,l)=>s+l.cr,0)});
  out.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.sid<b.sid?-1:a.sid>b.sid?1:0));
  let n=0;out.forEach(e=>e.no=++n);
  return LC[key]=out;
}
function glBalances(sids,from,to){
  const B={};glEntries(sids,to.slice(0,7)).forEach(e=>{if(e.date>to)return;const per=e.date>=from;e.lines.forEach(l=>{const x=B[l.acc]||(B[l.acc]={o:0,dr:0,cr:0});if(per){x.dr+=l.dr;x.cr+=l.cr}else x.o+=l.dr-l.cr})});
  return B;
}
const scope=()=>sel.station!=='all'&&station(sel.station)?station(sel.station).name:'جميع المحطات (موحّد)';
const ymEnd=ym=>ym+'-'+pad(daysIn(ym));
const nz=v=>Math.abs(v)>=0.005;const off=v=>Math.abs(v)>=0.05;/* فروق التقريب أقل من 5 هللات لا تُعد خللاً */
const money=v=>(v<0?'(':'')+f2(Math.abs(v))+(v<0?')':'');

/* ---------- واجهة: دفتر القيود العام ---------- */
let glType='',glQ='';
function vGL(){
  const sids=glSids();if(!sids.length)return `<section class="card empty"><h2>أضف محطة أولاً</h2></section>`;
  const ym=sel.month,[from,to]=[ym+'-01',ymEnd(ym)];
  let ents=glEntries(sids,ym).filter(e=>e.date>=from&&e.date<=to);
  const counts={};ents.forEach(e=>counts[e.type]=(counts[e.type]||0)+1);
  if(glType)ents=ents.filter(e=>e.type===glType);
  if(glQ){const q=glQ.toLowerCase();ents=ents.filter(e=>(e.desc+' '+e.lines.map(l=>accTitle(l.acc)).join(' ')).toLowerCase().includes(q))}
  const TD=ents.reduce((s,e)=>s+e.dr,0),TC=ents.reduce((s,e)=>s+e.cr,0),unb=ents.filter(e=>e.lines.some(l=>l.acc==='unbal'));
  const chips=['',...Object.keys(SRC)].filter(t=>!t||counts[t]).map(t=>`<button class="${glType===t?'on':''}" data-act="gl-type" data-k="${t}">${t?esc(SRC[t])+' ('+counts[t]+')':'الكل ('+Object.values(counts).reduce((a,b)=>a+b,0)+')'}</button>`).join('');
  const rows=ents.slice(0,600).map(e=>`<tr class="openrow"><td class="n">${e.no}</td><td class="n">${fmtD(e.date==='0000-00-00'?from:e.date)}</td><td colspan="2"><b>${esc(e.desc||SRC[e.type]||'قيد')}</b> <small class="chip">${esc(SRC[e.type]||'')}</small>${sids.length>1?` <small style="color:var(--muted)">${esc(stName(e.sid))}</small>`:''}</td><td class="n"></td><td class="n"></td></tr>`+
    e.lines.map(l=>{const c=coa(l.acc);return `<tr><td></td><td class="n" style="color:var(--muted)">${c.code}</td><td${l.cr?' style="padding-inline-start:28px"':''}><a href="#" data-act="gl-acct" data-a="${esc(l.acc)}">${esc(accTitle(l.acc))}</a></td><td style="color:var(--muted);font-size:12px">${esc(CLS[c.cls])}</td><td class="n">${l.dr?f2(l.dr):''}</td><td class="n">${l.cr?f2(l.cr):''}</td></tr>`}).join('')).join('');
  return `<div class="head"><div><h1>${ic('file','hi')} دفتر القيود العام</h1><p class="sub">${esc(scope())} — ${esc(ymLabel(ym))} — قيود مزدوجة تُولَّد تلقائياً من كل عملية</p></div><div class="row">${db.settings.lockUntil&&window.glCanCorr()?`<button class="btn sm ghost no-print" data-act="corr-start">${ic('lock')} تصحيح حركة في فترة مقفلة</button>`:''}${tools('tGL')}</div></div>${rhead('دفتر القيود العام — '+scope(),ymLabel(ym))}
  <div class="kpis"><div class="kpi"><span class="kic" style="--c:var(--k1)">${ic('file')}</span><div><span>عدد القيود</span><b>${ents.length}</b><small>في ${esc(ymLabel(ym))}</small></div></div>
  <div class="kpi"><span class="kic" style="--c:${off(TD-TC)||unb.length?'var(--bad)':'var(--good)'}">${ic(off(TD-TC)||unb.length?'alert':'check')}</span><div><span>التوازن</span><b>${off(TD-TC)||unb.length?'يوجد فرق':'متوازن'}</b><small>مدين ${f2(TD)} — دائن ${f2(TC)}</small></div></div></div>
  ${unb.length?`<div class="banner no-print">${ic('alert')} ${unb.length} قيد فيه «فروق غير مصنفة» — غالباً قيد يدوي أو حركة غير متوازنة. افتح القيد وراجعه.</div>`:''}
  <div class="row no-print" style="gap:8px;flex-wrap:wrap;margin-bottom:12px"><div class="seg">${chips}</div><input id="glQ" value="${esc(glQ)}" placeholder="بحث في الوصف أو اسم الحساب" style="flex:1;min-width:200px"></div>
  <div class="tblwrap"><table class="list" id="tGL"><thead><tr><th class="n">رقم القيد</th><th class="n">التاريخ / الرمز</th><th>البيان / الحساب</th><th>التصنيف</th><th class="n">مدين</th><th class="n">دائن</th></tr></thead>
  <tbody>${rows||'<tr><td colspan="6" class="empty">لا توجد قيود في هذه الفترة</td></tr>'}</tbody>
  ${ents.length?`<tfoot><tr><td colspan="4">الإجمالي</td><td class="n">${f2(TD)}</td><td class="n">${f2(TC)}</td></tr></tfoot>`:''}</table></div>
  ${ents.length>600?`<p class="sub">يُعرض أول 600 قيد — استخدم البحث أو التصفية.</p>`:''}
  <p class="sub" style="margin-top:10px">كل يومية تولّد قيدها تلقائياً: الصندوق والشبكة (البنك) والآجل (العملاء) مدين، والمبيعات صافية من الضريبة وضريبة المخرجات دائن، مع فروقات الصندوق. ولكل مصروف وإيداع وسلفة وفاتورة شراء وسداد وحركة بنكية قيده. ويُقوَّم مخزون الخزانات آخر كل شهر بسعر التكلفة. تعديل أي عملية يحدّث قيدها فوراً، وكل تعديل مسجّل في «سجل العمليات» على الخادم.</p>`;
}

/* ---------- واجهة: الأستاذ العام (بحث وتصفية — لا يظهر الكشف قبل «بحث») ---------- */
let glAcc='';const lg={from:'',to:'',cls:'',acc:'',type:'',done:false};
const accLabel=a=>coa(a).code+' — '+accTitle(a);
function lgPick(list){const q=(lg.acc||'').trim();let L=list.filter(x=>!lg.cls||x.c.cls===lg.cls);if(!q)return L;
  const ex=L.filter(x=>accLabel(x.a)===q||String(x.c.code)===q);if(ex.length)return ex;const ql=q.toLowerCase();return L.filter(x=>accLabel(x.a).toLowerCase().includes(ql))}
function vLedger(){
  const sids=glSids();if(!sids.length)return `<section class="card empty"><h2>أضف محطة أولاً</h2></section>`;
  if(!lg.from){lg.from=sel.month+'-01';lg.to=ymEnd(sel.month)}
  const from=lg.from,to=lg.to&&lg.to>=from?lg.to:ymEnd(from.slice(0,7));
  const all=glEntries(sids,to.slice(0,7)),accs=new Set();all.forEach(e=>e.lines.forEach(l=>accs.add(l.acc)));
  const list=[...accs].map(a=>({a,c:coa(a)})).sort((x,y)=>x.c.code-y.c.code);
  const types=Object.keys(SRC).filter(t=>all.some(e=>e.type===t));
  const head=`<div class="head"><div><h1>${ic('clipboard','hi')} الأستاذ العام</h1><p class="sub">${esc(scope())} — كشف حساب لكل حساب من القيود المحاسبية</p></div>${lg.done?tools('tLedger'):''}</div>`;
  const form=`<section class="card no-print lgf"><div class="lgrow">
    <label>من تاريخ<input type="date" id="lgFrom" value="${esc(from)}"></label>
    <label>إلى تاريخ<input type="date" id="lgTo" value="${esc(to)}"></label>
    <label>نوع الحساب<select id="lgCls"><option value="">كل الأنواع</option>${CLS_ORDER.map(k=>`<option value="${k}"${lg.cls===k?' selected':''}>${esc(CLS[k])}</option>`).join('')}</select></label>
    <label class="grow">اسم الحساب أو رمزه<input id="lgAcc" list="lgAccList" value="${esc(lg.acc)}" placeholder="اكتب جزءاً من الاسم أو الرمز — فارغ = كل الحسابات" autocomplete="off"></label>
    <label>نوع الحركة<select id="lgType"><option value="">كل الحركات</option>${types.map(t=>`<option value="${t}"${lg.type===t?' selected':''}>${esc(SRC[t])}</option>`).join('')}</select></label>
    <div class="lgbtns"><button class="btn pri" data-act="lg-go">بحث</button><button class="btn ghost" data-act="lg-reset">مسح</button></div></div>
    <div class="lgq"><span>فترة سريعة:</span><button class="btn sm ghost" data-act="lg-q" data-k="m">${esc(ymLabel(sel.month))}</button><button class="btn sm ghost" data-act="lg-q" data-k="y">من بداية ${sel.month.slice(0,4)}</button><button class="btn sm ghost" data-act="lg-q" data-k="c">منذ بدء التشغيل</button></div>
    <datalist id="lgAccList">${list.filter(x=>!lg.cls||x.c.cls===lg.cls).map(x=>`<option value="${esc(accLabel(x.a))}"></option>`).join('')}</datalist></section>`;
  if(!lg.done)return head+form+`<section class="card empty lgempty">${ic('clipboard')}<h2>حدد معايير البحث ثم اضغط «بحث»</h2><p class="sub">اختر الفترة، ويمكنك تحديد نوع الحساب أو كتابة اسمه أو رمزه ونوع الحركة. إذا تركت اسم الحساب فارغاً يظهر ملخص لكل الحسابات المطابقة، واضغط أي حساب لعرض كشفه.</p></section>`;
  const M=lgPick(list),perLab='من '+fmtD(from)+' إلى '+fmtD(to)+(lg.type?' — '+SRC[lg.type]:'');
  const mov=(a)=>{let o=0,d=0,c=0;const rows=[];all.forEach(e=>{if(e.date>to)return;e.lines.forEach(l=>{if(l.acc!==a)return;if(e.date<from||e.date==='0000-00-00'&&from>'0000-00-00'){o+=l.dr-l.cr;return}if(lg.type&&e.type!==lg.type)return;d+=l.dr;c+=l.cr;rows.push({e,l})})});return{o,d,c,rows}};
  if(!M.length)return head+form+`<section class="card empty"><h2>لا توجد حسابات مطابقة</h2><p class="sub">غيّر اسم الحساب أو نوعه ثم اضغط «بحث».</p></section>`;
  if(M.length>1){
    let TO=0,TD=0,TC=0;const rows=M.map(x=>{const m=mov(x.a);if(!nz(m.o)&&!m.rows.length)return'';TO+=m.o;TD+=m.d;TC+=m.c;
      return `<tr><td class="n">${x.c.code}</td><td><a href="#" data-act="lg-pick" data-a="${esc(x.a)}">${esc(accTitle(x.a))}</a></td><td style="color:var(--muted)">${esc(CLS[x.c.cls])}</td><td class="n">${money(m.o)}</td><td class="n">${m.d?f2(m.d):''}</td><td class="n">${m.c?f2(m.c):''}</td><td class="n"><b>${money(m.o+m.d-m.c)}</b></td></tr>`}).filter(Boolean);
    return head+form+rhead('الأستاذ العام — ملخص الحسابات',scope()+' — '+perLab)+`<div class="tblwrap"><table class="list" id="tLedger"><thead><tr><th class="n">الرمز</th><th>الحساب</th><th>النوع</th><th class="n">رصيد أول المدة</th><th class="n">مدين</th><th class="n">دائن</th><th class="n">رصيد آخر المدة</th></tr></thead>
    <tbody>${rows.join('')||'<tr><td colspan="7" class="empty">لا توجد حركات في هذه الفترة</td></tr>'}</tbody>${rows.length?`<tfoot><tr><td colspan="3">الإجمالي (${rows.length} حساب)</td><td class="n">${money(TO)}</td><td class="n">${f2(TD)}</td><td class="n">${f2(TC)}</td><td class="n">${money(TO+TD-TC)}</td></tr></tfoot>`:''}</table></div>
    <p class="sub" style="margin-top:10px">اضغط اسم أي حساب لعرض كشفه التفصيلي. الرصيد الموجب مدين والسالب (بين قوسين) دائن.</p>`}
  const a=M[0].a,c=M[0].c;glAcc=a;const m=mov(a);let run=m.o;
  const h=m.rows.map(({e,l})=>{run+=l.dr-l.cr;return `<tr><td class="n">${fmtD(e.date==='0000-00-00'?from:e.date)}</td><td class="n">${e.no}</td><td>${esc(e.desc||SRC[e.type]||'')} <small class="chip">${esc(SRC[e.type]||'')}</small></td><td class="n">${l.dr?f2(l.dr):''}</td><td class="n">${l.cr?f2(l.cr):''}</td><td class="n"><b>${money(run)}</b></td></tr>`}).join('');
  return head+form+rhead('الأستاذ العام — '+c.code+' '+accTitle(a),scope()+' — '+perLab)+`
  <div class="kpis"><div class="kpi"><span class="kic" style="--c:var(--k1)">${ic('clipboard')}</span><div><span>${c.code} — ${esc(CLS[c.cls])}</span><b>${esc(accTitle(a))}</b><small>طبيعته: ${NATURE[c.cls]}</small></div></div>
  <div class="kpi"><span class="kic" style="--c:var(--muted)">${ic('wallet')}</span><div><span>رصيد أول المدة</span><b>${money(m.o)}</b><small>${m.o>=0?'مدين':'دائن'} — في ${fmtD(from)}</small></div></div>
  <div class="kpi"><span class="kic" style="--c:var(--good)">${ic('trend')}</span><div><span>رصيد آخر المدة</span><b>${money(run)}</b><small>مدين ${f2(m.d)} — دائن ${f2(m.c)}</small></div></div></div>
  <div class="tblwrap"><table class="list" id="tLedger"><thead><tr><th class="n">التاريخ</th><th class="n">رقم القيد</th><th>البيان</th><th class="n">مدين</th><th class="n">دائن</th><th class="n">الرصيد</th></tr></thead>
  <tbody><tr class="openrow"><td colspan="5">رصيد أول المدة</td><td class="n"><b>${money(m.o)}</b></td></tr>${h||'<tr><td colspan="6" class="empty">لا توجد حركات على هذا الحساب بهذه المعايير</td></tr>'}</tbody>
  <tfoot><tr><td colspan="3">الإجمالي / رصيد آخر المدة</td><td class="n">${f2(m.d)}</td><td class="n">${f2(m.c)}</td><td class="n">${money(run)}</td></tr></tfoot></table></div>
  <p class="sub" style="margin-top:10px">الرصيد الموجب مدين والسالب (بين قوسين) دائن.${lg.type?' مع تصفية نوع الحركة، رصيد آخر المدة = رصيد أول المدة + الحركات المعروضة فقط.':''}</p>`;
}

/* ---------- واجهة: دليل الحسابات ---------- */
function vCOA(){
  const sids=glSids(),ym=sel.month,to=ymEnd(ym),B=glBalances(sids,'0000-00-00',to);
  const accs=new Set(Object.keys(B));accList().forEach(([k])=>{const[t,id]=accSplit(k);accs.add(t==='rev'?'revother':t==='oth'&&(id==='vatin'||id==='vatout')?id:k)});
  ['inv','invchg','open','retained','vatout','vatin','diff','wksal','wkded','lossexp','gainrev'].forEach(a=>accs.add(a));(db.fuels||[]).forEach(f=>{accs.add('sales:'+f.id);accs.add('purch:'+f.id)});
  const list=[...accs].map(a=>({a,c:coa(a),b:B[a]?B[a].dr-B[a].cr:0})).sort((x,y)=>x.c.code-y.c.code);
  let h='';CLS_ORDER.forEach(k=>{const g=list.filter(x=>x.c.cls===k);if(!g.length)return;const tot=g.reduce((s,x)=>s+x.b,0);
    h+=`<tr class="openrow"><td colspan="3"><b>${esc(CLS[k])}</b> <small style="color:var(--muted)">طبيعتها: ${NATURE[k]}</small></td><td class="n"><b>${money(tot)}</b></td></tr>`+
      g.map(x=>`<tr><td class="n">${x.c.code}</td><td><a href="#" data-act="gl-acct" data-a="${esc(x.a)}">${esc(accTitle(x.a))}</a></td><td style="color:var(--muted)">${esc(x.c.sub)}</td><td class="n">${nz(x.b)?money(x.b):'<span style="color:var(--muted)">—</span>'}</td></tr>`).join('')});
  return `<div class="head"><div><h1>${ic('scale','hi')} دليل الحسابات</h1><p class="sub">${esc(scope())} — الأرصدة حتى ${fmtD(to)}</p></div>${tools('tCOA')}</div>${rhead('دليل الحسابات — '+scope(),'الأرصدة حتى '+fmtD(to))}
  <div class="tblwrap"><table class="list" id="tCOA"><thead><tr><th class="n">الرمز</th><th>الحساب</th><th>المجموعة</th><th class="n">الرصيد</th></tr></thead><tbody>${h}</tbody></table></div>
  <p class="sub" style="margin-top:10px">الحسابات تُنشأ تلقائياً من المحطات والبنوك والعملاء والموردين والعمال وأنواع الوقود وبنود المصروفات. الرمز الأول: 1 أصول، 2 التزامات، 3 حقوق ملكية، 4 إيرادات، 5 تكلفة المبيعات، 6 مصروفات، 7 أخرى، 9 حسابات وسيطة. اضغط أي حساب لفتح الأستاذ.</p>`;
}

/* ---------- واجهة: القوائم المالية ---------- */
let finPer='m';
function vFin(){
  const sids=glSids();if(!sids.length)return `<section class="card empty"><h2>أضف محطة أولاً</h2></section>`;
  const ym=sel.month,to=ymEnd(ym),from=finPer==='c'?'0000-00-00':finPer==='y'?ym.slice(0,4)+'-01-01':ym+'-01';
  const P=glBalances(sids,from,to),C=glBalances(sids,'0000-00-00',to);
  const grp=(B,cls,mov)=>Object.keys(B).map(a=>({a,c:coa(a),v:mov?B[a].dr-B[a].cr:B[a].o+B[a].dr-B[a].cr})).filter(x=>x.c.cls===cls&&nz(x.v)).sort((x,y)=>x.c.code-y.c.code);
  const rev=grp(P,'rev',1),cogs=grp(P,'cogs',1),exp=grp(P,'exp',1),oth=grp(P,'other',1);
  const S=a=>a.reduce((s,x)=>s+x.v,0),R=-S(rev),CG=S(cogs),GP=R-CG,EX=S(exp),OT=-S(oth),NP=GP-EX+OT;
  const line=(x,neg)=>`<tr><td style="padding-inline-start:22px"><a href="#" data-act="gl-acct" data-a="${esc(x.a)}">${x.c.code} — ${esc(accTitle(x.a))}</a></td><td class="n">${money(neg?-x.v:x.v)}</td></tr>`;
  const sec=(t,arr,neg,tot,cls)=>`<tr class="openrow"><td><b>${t}</b></td><td></td></tr>${arr.map(x=>line(x,neg)).join('')||'<tr><td style="padding-inline-start:22px;color:var(--muted)">لا يوجد</td><td></td></tr>'}<tr><td><b>إجمالي ${t}</b></td><td class="n"><b class="${cls||''}">${money(tot)}</b></td></tr>`;
  const inc=`${sec('الإيرادات',rev,1,R)}${sec('تكلفة المبيعات',cogs,0,CG)}<tr style="background:var(--soft)"><td><b>مجمل الربح</b></td><td class="n"><b>${money(GP)}</b></td></tr>${sec('المصروفات التشغيلية',exp,0,EX)}${oth.length?sec('إيرادات ومصروفات أخرى',oth,1,OT):''}<tr style="background:var(--soft)"><td><b>صافي ${NP>=0?'الربح':'الخسارة'}</b></td><td class="n"><b style="color:${NP>=0?'var(--good)':'var(--bad)'}">${money(NP)}</b></td></tr>`;
  /* الميزانية حتى نهاية الشهر */
  const as=grp(C,'asset'),li=grp(C,'liab'),eq=grp(C,'equity'),su=grp(C,'susp');
  const Rall=-S(grp(C,'rev')),NPall=Rall-S(grp(C,'cogs'))-S(grp(C,'exp'))-S(grp(C,'other'));
  const TA=S(as)+S(su.filter(x=>x.v>0)),TL=-S(li),TE=-S(eq)+NPall,TS=-S(su.filter(x=>x.v<0)),diff=TA-(TL+TE+TS);
  const bl=(x,neg)=>`<tr><td style="padding-inline-start:22px"><a href="#" data-act="gl-acct" data-a="${esc(x.a)}">${x.c.code} — ${esc(accTitle(x.a))}</a></td><td class="n">${money(neg?-x.v:x.v)}</td></tr>`;
  const bal=`<tr class="openrow"><td><b>الأصول</b></td><td></td></tr>${as.map(x=>bl(x)).join('')}${su.filter(x=>x.v>0).map(x=>bl(x)).join('')}<tr style="background:var(--soft)"><td><b>إجمالي الأصول</b></td><td class="n"><b>${money(TA)}</b></td></tr>
    <tr class="openrow"><td><b>الالتزامات</b></td><td></td></tr>${li.map(x=>bl(x,1)).join('')||'<tr><td style="padding-inline-start:22px;color:var(--muted)">لا يوجد</td><td></td></tr>'}${su.filter(x=>x.v<0).map(x=>bl(x,1)).join('')}<tr><td><b>إجمالي الالتزامات</b></td><td class="n"><b>${money(TL+TS)}</b></td></tr>
    <tr class="openrow"><td><b>حقوق الملكية</b></td><td></td></tr>${eq.map(x=>bl(x,1)).join('')}<tr><td style="padding-inline-start:22px">صافي الربح المتراكم (لم يُقفل بعد)</td><td class="n">${money(NPall)}</td></tr><tr><td><b>إجمالي حقوق الملكية</b></td><td class="n"><b>${money(TE)}</b></td></tr>
    <tr style="background:var(--soft)"><td><b>إجمالي الالتزامات وحقوق الملكية</b></td><td class="n"><b>${money(TL+TE+TS)}</b></td></tr>`;
  const perLab=finPer==='c'?'منذ بدء التشغيل حتى '+fmtD(to):finPer==='y'?'من 1 يناير '+ym.slice(0,4)+' حتى '+fmtD(to):ymLabel(ym);
  const margin=R?GP/R*100:0;
  return `<div class="head"><div><h1>${ic('trend','hi')} القوائم المالية</h1><p class="sub">${esc(scope())} — مبنية من القيود المحاسبية</p></div><div class="row"><div class="seg no-print"><button class="${finPer==='m'?'on':''}" data-act="fin-per" data-k="m">الشهر</button><button class="${finPer==='y'?'on':''}" data-act="fin-per" data-k="y">من بداية السنة</button><button class="${finPer==='c'?'on':''}" data-act="fin-per" data-k="c">تراكمي</button></div>${tools('tInc')}</div></div>${rhead('القوائم المالية — '+scope(),perLab)}
  <div class="kpis"><div class="kpi"><span class="kic" style="--c:var(--k1)">${ic('trend')}</span><div><span>صافي الإيرادات</span><b>${money(R)}</b><small>${esc(perLab)}</small></div></div>
  <div class="kpi"><span class="kic" style="--c:var(--warn)">${ic('bars')}</span><div><span>مجمل الربح</span><b>${money(GP)}</b><small>هامش ${margin.toFixed(1)}%</small></div></div>
  <div class="kpi"><span class="kic" style="--c:${NP>=0?'var(--good)':'var(--bad)'}">${ic(NP>=0?'check':'alert')}</span><div><span>صافي ${NP>=0?'الربح':'الخسارة'}</span><b>${money(NP)}</b><small>بعد المصروفات</small></div></div>
  <div class="kpi"><span class="kic" style="--c:${off(diff)?'var(--bad)':'var(--good)'}">${ic(off(diff)?'alert':'scale')}</span><div><span>الميزانية</span><b>${off(diff)?'غير متوازنة':'متوازنة'}</b><small>الأصول ${f2(TA)}</small></div></div></div>
  <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:16px">
  <section class="card"><h2>قائمة الدخل — ${esc(perLab)}</h2><div class="tblwrap"><table class="list" id="tInc"><tbody>${inc}</tbody></table></div></section>
  <section class="card"><h2>الميزانية العمومية — كما في ${fmtD(to)}</h2><div class="tblwrap"><table class="list" id="tBal"><tbody>${bal}</tbody></table></div></section></div>
  <p class="sub" style="margin-top:10px">المبيعات صافية من الضريبة. تكلفة المبيعات = المشتريات + تغيّر المخزون (تقويم الخزانات آخر كل شهر بسعر التكلفة) + نواقص الكميات. الموازنات والتحويلات للإدارة تُعامل ضمن حقوق الملكية لا كمصروف. الحسابات الوسيطة أرصدة تحتاج تسوية (مثل شبكة غير مربوطة ببنك). القوائم إدارية لدعم القرار، ويُفضَّل مراجعتها من محاسب قانوني قبل اعتمادها رسمياً.</p>`;
}

/* ---------- واجهة: قائمة التدفقات النقدية (الطريقة المباشرة من القيود) ---------- */
let cfPer='m';
const isCashAcc=a=>{const t=accSplit(a)[0];return t==='cash'||t==='bank'};
function cfSec(a){const c=coa(a);if(c.sub==='الأصول الثابتة')return'inv';if(c.cls==='equity'||c.sub==='القروض والتمويل')return'fin';return'op'}
const CF_LAB={'مبيعات الوقود':'متحصلات مبيعات الوقود','إيرادات أخرى':'إيرادات أخرى','العملاء (ذمم مدينة)':'العملاء: البيع الآجل والتحصيل','المشتريات':'مدفوعات مشتريات الوقود','الموردون (ذمم دائنة)':'الموردون: الفواتير الآجلة والسداد','المصروفات':'المصروفات التشغيلية','الرواتب والأجور':'الرواتب والأجور','العمال (رواتب وسلف)':'العمال: السلف والمستحقات','ضريبة القيمة المضافة':'ضريبة القيمة المضافة','عجز وزيادة الصندوق':'عجز وزيادة الصندوق','حسابات وسيطة':'حسابات وسيطة تحت التسوية','الأصول الثابتة':'شراء وبيع أصول ثابتة','القروض والتمويل':'القروض والتمويل','جاري الشريك':'جاري الشريك (إيداع وسحب)','رأس المال والأرصدة الافتتاحية':'رأس المال','الموازنات والتحويلات للإدارة':'التحويلات للإدارة','الأرباح المبقاة':'الأرباح المبقاة','المخزون':'المخزون','تغيّر المخزون':'المخزون','نواقص وتهوية الكميات':'نواقص الكميات','مصروفات مستحقة':'مصروفات مستحقة'};
function vCF(){
  const sids=glSids();if(!sids.length)return `<section class="card empty"><h2>أضف محطة أولاً</h2></section>`;
  const ym=sel.month,to=ymEnd(ym),from=cfPer==='c'?'0000-00-01':cfPer==='y'?ym.slice(0,4)+'-01-01':ym+'-01';
  const ents=glEntries(sids,ym);let open=0,close=0;const G={op:{},inv:{},fin:{}},acct={},GR={};
  ents.forEach(e=>{if(e.date>to)return;const pre=e.date<from;e.lines.forEach(l=>{if(!isCashAcc(l.acc))return;const v=l.dr-l.cr;close+=v;const x=acct[l.acc]||(acct[l.acc]={o:0,m:0});if(pre)open+=v,x.o+=v;else x.m+=v});
    if(pre)return;const cn=e.lines.reduce((s,l)=>s+(isCashAcc(l.acc)?l.dr-l.cr:0),0);if(!nz(cn))return;
    const m=/^(?:rev|cor):(\d+):/.exec(e.src||''),gk=m?'c'+m[1]:e.key,grp=GR[gk]||(GR[gk]={});
    e.lines.forEach(l=>{if(isCashAcc(l.acc))return;const v=l.cr-l.dr;if(!nz(v))return;const sec=cfSec(l.acc),lab=CF_LAB[coa(l.acc).sub]||coa(l.acc).sub,k=sec+'|'+lab;grp[k]=(grp[k]||0)+v})});
  Object.values(GR).forEach(grp=>Object.keys(grp).forEach(k=>{const v=grp[k];if(!nz(v))return;const [sec,lab]=k.split('|');const g=G[sec][lab]||(G[sec][lab]={in:0,out:0});if(v>0)g.in+=v;else g.out-=v}));
  const S=o=>Object.values(o).reduce((s,g)=>s+g.in-g.out,0),NO=S(G.op),NI=S(G.inv),NF=S(G.fin),NET=NO+NI+NF,diff=open+NET-close;
  const sec=(t,o,tot)=>{const ks=Object.keys(o).sort((a,b)=>Math.abs(o[b].in-o[b].out)-Math.abs(o[a].in-o[a].out));
    return `<tr class="openrow"><td><b>${t}</b></td><td class="n">مقبوضات</td><td class="n">مدفوعات</td><td class="n">الصافي</td></tr>${ks.map(k=>`<tr><td style="padding-inline-start:22px">${esc(k)}</td><td class="n">${o[k].in?f2(o[k].in):''}</td><td class="n">${o[k].out?f2(o[k].out):''}</td><td class="n">${money(o[k].in-o[k].out)}</td></tr>`).join('')||'<tr><td style="padding-inline-start:22px;color:var(--muted)" colspan="4">لا يوجد</td></tr>'}<tr><td colspan="3"><b>صافي التدفق من ${t.replace('الأنشطة ','')}</b></td><td class="n"><b style="color:${tot>=0?'var(--good)':'var(--bad)'}">${money(tot)}</b></td></tr>`};
  const perLab=cfPer==='c'?'منذ بدء التشغيل حتى '+fmtD(to):cfPer==='y'?'من 1 يناير '+ym.slice(0,4)+' حتى '+fmtD(to):ymLabel(ym);
  const accRows=Object.keys(acct).sort((a,b)=>coa(a).code-coa(b).code).filter(a=>nz(acct[a].o)||nz(acct[a].m)).map(a=>`<tr><td class="n">${coa(a).code}</td><td><a href="#" data-act="gl-acct" data-a="${esc(a)}">${esc(accTitle(a))}</a></td><td class="n">${money(acct[a].o)}</td><td class="n">${money(acct[a].m)}</td><td class="n"><b>${money(acct[a].o+acct[a].m)}</b></td></tr>`).join('');
  return `<div class="head"><div><h1>${ic('cash','hi')} قائمة التدفقات النقدية</h1><p class="sub">${esc(scope())} — حركة النقدية في الصناديق والبنوك من القيود المحاسبية</p></div><div class="row"><div class="seg no-print"><button class="${cfPer==='m'?'on':''}" data-act="cf-per" data-k="m">الشهر</button><button class="${cfPer==='y'?'on':''}" data-act="cf-per" data-k="y">من بداية السنة</button><button class="${cfPer==='c'?'on':''}" data-act="cf-per" data-k="c">تراكمي</button></div>${tools('tCF')}</div></div>${rhead('قائمة التدفقات النقدية — '+scope(),perLab)}
  <div class="kpis"><div class="kpi"><span class="kic" style="--c:var(--muted)">${ic('wallet')}</span><div><span>النقدية أول المدة</span><b>${money(open)}</b><small>الصناديق والبنوك</small></div></div>
  <div class="kpi"><span class="kic" style="--c:${NO>=0?'var(--good)':'var(--bad)'}">${ic('trend')}</span><div><span>صافي التدفق التشغيلي</span><b>${money(NO)}</b><small>${esc(perLab)}</small></div></div>
  <div class="kpi"><span class="kic" style="--c:var(--k1)">${ic('cash')}</span><div><span>النقدية آخر المدة</span><b>${money(close)}</b><small>صافي التغيّر ${money(NET)}</small></div></div>
  <div class="kpi"><span class="kic" style="--c:${off(diff)?'var(--bad)':'var(--good)'}">${ic(off(diff)?'alert':'check')}</span><div><span>المطابقة مع الأرصدة</span><b>${off(diff)?'يوجد فرق':'مطابقة'}</b><small>${off(diff)?'الفرق '+money(diff):'أول المدة + صافي التغيّر = آخر المدة'}</small></div></div></div>
  <div class="tblwrap"><table class="list" id="tCF"><tbody>${sec('الأنشطة التشغيلية',G.op,NO)}${sec('الأنشطة الاستثمارية',G.inv,NI)}${sec('الأنشطة التمويلية',G.fin,NF)}
  <tr style="background:var(--soft)"><td colspan="3"><b>صافي التغيّر في النقدية</b></td><td class="n"><b>${money(NET)}</b></td></tr>
  <tr><td colspan="3">النقدية أول المدة</td><td class="n">${money(open)}</td></tr>
  <tr style="background:var(--soft)"><td colspan="3"><b>النقدية آخر المدة</b></td><td class="n"><b>${money(open+NET)}</b></td></tr></tbody></table></div>
  <section class="card" style="margin-top:16px"><h2>النقدية حسب الحساب</h2><div class="tblwrap"><table class="list"><thead><tr><th class="n">الرمز</th><th>الصندوق / البنك</th><th class="n">أول المدة</th><th class="n">صافي الحركة</th><th class="n">آخر المدة</th></tr></thead><tbody>${accRows||'<tr><td colspan="5" class="empty">لا توجد أرصدة نقدية</td></tr>'}</tbody></table></div></section>
  <p class="sub" style="margin-top:10px">التحويل بين الصندوق والبنك (الإيداع) لا يظهر كتدفق لأنه انتقال داخل النقدية. البيع الآجل يظهر في بند «العملاء» بالسالب حتى يُحصَّل، وكذلك الشراء الآجل في بند «الموردين». المبالغ مصنفة حسب الحساب المقابل في كل قيد.</p>`;
}

/* ---------- القيد العكسي: تعديل حركة داخل فترة مقفلة ---------- */
window.glCanCorr=function(){try{if(window.__mh&&__mh.me){const m=__mh.me();if(m&&m.role)return m.role==='owner'||m.role==='accountant'}}catch(e){}return typeof isAdmin==='function'?isAdmin():true};
window.glCorrActive=function(){const c=window.__glCorr;if(c&&Date.now()<c.until)return true;if(c){window.__glCorr=null;corrBar()}return false};
const r4=v=>Math.round(v*1e4)/1e4;
function rawSnap(lock){const ym=lock.slice(0,7),R={};(db.stations||[]).forEach(st=>{const G={};tbPostsRaw(st.id,ym).forEach(p=>{if(p.date>lock)return;const k=p.src||('~'+p.desc);const g=G[k]||(G[k]={date:p.date,desc:p.desc,L:{}});g.L[p.acc]=(g.L[p.acc]||0)+p.dr-p.cr});R[st.id]=G});return R}
function audApply(e){const arr=db[e.c];if(!Array.isArray(arr))return;const i=arr.findIndex(x=>String(x&&(x.id||x.name))===e.k);if(e.a==='del'){if(i>=0)arr.splice(i,1)}else if(i>=0)arr[i]=e.it;else arr.push(e.it)}
const linesOf=L=>Object.keys(L).map(a=>[a,r4(L[a])]).filter(x=>Math.abs(x[1])>=0.00005);
const sameL=(a,b)=>{const m={};a.forEach(([k,v])=>m[k]=(m[k]||0)+v);b.forEach(([k,v])=>m[k]=(m[k]||0)-v);return Object.values(m).every(v=>Math.abs(v)<0.005)};
window.glRecordCorr=function(lk,corr,lock){try{
  const A=rawSnap(lock);lk.slice().reverse().forEach(e=>audRevert(e));invalidate();const B=rawSnap(lock);lk.forEach(audApply);invalidate();
  const items=[];Object.keys(Object.assign({},A,B)).forEach(sid=>{const a=A[sid]||{},b=B[sid]||{};Object.keys(Object.assign({},a,b)).forEach(k=>{
    const lb=linesOf((b[k]||{}).L||{}),la=linesOf((a[k]||{}).L||{});if(sameL(lb,la))return;const g=b[k]||a[k];items.push({sid,src:k,date:g.date,desc:g.desc,before:lb,after:la})})});
  if(!items.length)return 0;db.glAdj=Array.isArray(db.glAdj)?db.glAdj:[];
  const no=db.glAdj.reduce((m,c)=>Math.max(m,c.no||0),0)+1,t=todayISO(),at=t>lock?t:addDays(lock,1);
  let by='';try{const m=window.__mh&&__mh.me&&__mh.me();by=m?(m.display_name||m.username):(typeof meName==='function'?meName():'')}catch(e){}
  db.glAdj.push({no,at,lock,t:Date.now(),by:by||'',reason:corr.reason,items});invalidate();
  if(typeof audPush==='function')audPush('add','journal','قيد عكسي وقيد تصحيح رقم '+no+' بتاريخ '+at+' — '+corr.reason);
  setTimeout(()=>{if(typeof toast==='function')toast('سُجّل التعديل بقيد عكسي وقيد تصحيح رقم '+no+' بتاريخ '+fmtD(at)+' — القيد الأصلي لم يتغيّر')},300);
  return no}catch(e){console.error('glRecordCorr',e);return 0}};
window.glAdjApply=function(sid,lastYm,P){
  const adj=Array.isArray(db.glAdj)?db.glAdj:[];if(!adj.length)return P;const its=[];adj.forEach(c=>(c.items||[]).forEach(i=>{if(i.sid===sid)its.push({c,i})}));if(!its.length)return P;
  const end=lastYm+'-31',first={},last={};its.forEach(x=>{const k=x.i.src;if(!first[k]||x.c.no<first[k].c.no)first[k]=x;if(!last[k]||x.c.no>last[k].c.no)last[k]=x});
  let je=P.reduce((m,p)=>Math.max(m,p.je||0),0);const raw={};
  const out=P.filter(p=>{const k=p.src||('~'+p.desc),f=first[k];if(f&&p.date<=f.c.lock){const r=raw[k]||(raw[k]={});r[p.acc]=(r[p.acc]||0)+p.dr-p.cr;return false}return true});
  const push=(date,L,desc,src,neg)=>{if(date>end||!L.length)return;const j=++je;L.forEach(([a,v])=>{v=neg?-v:v;if(Math.abs(v)<0.00005)return;out.push({date,acc:a,dr:v>0?v:0,cr:v<0?-v:0,je:j,desc,src})})};
  Object.keys(first).forEach(k=>{const f=first[k].i,src=k[0]==='~'?'':k;push(f.date,f.before,f.desc,src);
    const r=linesOf(raw[k]||{}),la=last[k].i.after;if(!sameL(r,la)){const m={};r.forEach(([a,v])=>m[a]=(m[a]||0)+v);la.forEach(([a,v])=>m[a]=(m[a]||0)-v);push(f.date,linesOf(m),f.desc+' (تعديل بعد إعادة فتح الفترة)',src)}});
  its.sort((a,b)=>a.c.no-b.c.no).forEach(({c,i})=>{const base=i.src[0]==='~'?'x':i.src;
    push(c.at,i.before,'قيد عكسي ('+c.no+'): إلغاء «'+i.desc+'» بتاريخ '+fmtD(i.date)+' — '+c.reason,'rev:'+c.no+':'+base,true);
    push(c.at,i.after,'قيد تصحيح ('+c.no+'): «'+i.desc+'» بتاريخ '+fmtD(i.date)+' — '+c.reason,'cor:'+c.no+':'+base)});
  return out};
function corrBar(){let b=document.getElementById('glCorrBar');const on=window.__glCorr&&Date.now()<window.__glCorr.until;
  if(!on){if(b)b.remove();return}if(!b){b=document.createElement('div');b.id='glCorrBar';document.body.appendChild(b)}
  const mins=Math.max(1,Math.round((window.__glCorr.until-Date.now())/60000));
  b.innerHTML=`<span>${ic('edit')} <b>وضع تصحيح الفترة المقفلة مفعّل</b> — أي تعديل على حركة بتاريخ حتى ${fmtD(db.settings.lockUntil||'')} يُسجَّل بقيد عكسي وقيد تصحيح بتاريخ اليوم. السبب: «${esc(window.__glCorr.reason)}» — ينتهي خلال ${mins} دقيقة</span><button class="btn sm" data-act="corr-off">إنهاء</button>`}
setInterval(()=>{if(window.__glCorr)window.glCorrActive()&&corrBar()},30000);
window.glOfferCorr=function(){if(!window.glCanCorr()||!db.settings.lockUntil||document.getElementById('glCorrDlg'))return;
  const d=document.createElement('div');d.id='glCorrDlg';d.innerHTML=`<div class="gcbox" role="dialog" aria-modal="true"><h2>${ic('lock')} الفترة مقفلة حتى ${fmtD(db.settings.lockUntil)}</h2>
  <p>لا يُعدَّل القيد الأصلي داخل فترة مقفلة. يمكنك تسجيل التعديل بالطريقة المحاسبية الصحيحة: <b>قيد عكسي</b> يلغي أثر القيد الأصلي، ثم <b>قيد تصحيح</b> بالأرقام الجديدة، وكلاهما بتاريخ اليوم داخل الفترة المفتوحة.</p>
  <label>سبب التعديل (يظهر في القيد وفي سجل العمليات)<input id="gcReason" maxlength="120" placeholder="مثال: تصحيح قراءة عداد مسجّلة خطأ"></label>
  <div class="gcbtn"><button class="btn pri" data-act="corr-on">تفعيل وضع التصحيح</button><button class="btn ghost" data-act="corr-x">إلغاء</button></div>
  <p class="sub">بعد التفعيل اضغط «حفظ» مرة أخرى في الشاشة التي كنت تعدّلها. ينتهي الوضع تلقائياً بعد 20 دقيقة.</p></div>`;
  document.body.appendChild(d);setTimeout(()=>{const i=document.getElementById('gcReason');if(i)i.focus()},50)};

/* ---------- التسجيل في القائمة والعرض ---------- */
const ti=NAV.findIndex(n=>n[0]==='trial');
NAV.splice(ti+1,0,['coa','دليل الحسابات','scale'],['gl','دفتر القيود العام','file'],['ledgerAcc','الأستاذ العام','clipboard'],['fin','القوائم المالية','trend'],['cf','قائمة التدفقات النقدية','cash']);
Object.assign(VIEWS,{gl:vGL,ledgerAcc:vLedger,coa:vCOA,fin:vFin,cf:vCF});
['gl','ledgerAcc','coa','fin','cf'].forEach(v=>{VIEW_MOD[v]='reports';if(!FILTER_VIEWS.includes(v))FILTER_VIEWS.push(v)});

const lgRead=()=>{const v=id=>{const x=document.getElementById(id);return x?x.value:''};lg.from=v('lgFrom')||lg.from;lg.to=v('lgTo')||lg.to;lg.cls=v('lgCls');lg.acc=v('lgAcc');lg.type=v('lgType');if(lg.to<lg.from){const t=lg.to;lg.to=lg.from;lg.from=t}};
let lastView='';
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='gl-type'){glType=b.dataset.k||'';rerender()}
  else if(a==='fin-per'){finPer=b.dataset.k;rerender()}
  else if(a==='cf-per'){cfPer=b.dataset.k;rerender()}
  else if(a==='gl-acct'){e.preventDefault();lg.acc=accLabel(b.dataset.a);lg.cls='';lg.type='';if(!lg.from){lg.from=sel.month+'-01';lg.to=ymEnd(sel.month)}lg.done=true;lastView='ledgerAcc';go('ledgerAcc')}
  else if(a==='lg-go'){lgRead();lg.done=true;rerender()}
  else if(a==='lg-reset'){Object.assign(lg,{from:sel.month+'-01',to:ymEnd(sel.month),cls:'',acc:'',type:'',done:false});rerender()}
  else if(a==='lg-q'){const k=b.dataset.k,ym=sel.month;lgRead();lg.to=ymEnd(ym);lg.from=k==='c'?'2000-01-01':k==='y'?ym.slice(0,4)+'-01-01':ym+'-01';const f=document.getElementById('lgFrom'),t=document.getElementById('lgTo');if(f)f.value=lg.from;if(t)t.value=lg.to}
  else if(a==='lg-pick'){e.preventDefault();lg.acc=accLabel(b.dataset.a);lg.done=true;rerender()}
  else if(a==='corr-on'){const i=document.getElementById('gcReason'),r=(i&&i.value||'').trim();if(r.length<3){if(i){i.focus();i.style.borderColor='var(--bad)'}return}
    window.__glCorr={reason:r,until:Date.now()+20*60000};const d=document.getElementById('glCorrDlg');if(d)d.remove();corrBar();if(typeof toast==='function')toast('تم التفعيل — اضغط «حفظ» مرة أخرى لتسجيل التعديل')}
  else if(a==='corr-x'){const d=document.getElementById('glCorrDlg');if(d)d.remove()}
  else if(a==='corr-off'){window.__glCorr=null;corrBar()}
  else if(a==='corr-start'){window.glOfferCorr()}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&/^lg(From|To|Acc|Cls|Type)$/.test(e.target.id)){e.preventDefault();lgRead();lg.done=true;rerender()}if(e.key==='Escape'){const d=document.getElementById('glCorrDlg');if(d)d.remove()}});
/* الكشف لا يظهر قبل «بحث»: عند الدخول للشاشة من مكان آخر تُمسح النتيجة السابقة */
const _vl=vLedger;VIEWS.ledgerAcc=function(){if(lastView!=='ledgerAcc')lg.done=false;lastView='ledgerAcc';return _vl()};
['gl','coa','fin','cf'].forEach(v=>{const f=VIEWS[v];VIEWS[v]=function(){lastView=v;return f()}});
let qT=null;document.addEventListener('input',e=>{if(e.target&&e.target.id==='glQ'){clearTimeout(qT);const v=e.target.value;qT=setTimeout(()=>{glQ=v;rerender();const i=document.getElementById('glQ');if(i){i.focus();i.setSelectionRange(v.length,v.length)}},300)}});
const css=document.createElement('style');css.textContent=`
.lgf{padding:14px 16px;margin-bottom:14px}.lgrow{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}.lgrow label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--muted);min-width:140px;flex:0 1 160px}.lgrow label.grow{flex:1 1 260px}.lgrow input,.lgrow select{width:100%}.lgbtns{display:flex;gap:6px}.lgbtns .btn{min-width:84px}
.lgq{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:10px;font-size:12.5px;color:var(--muted)}
.lgempty{text-align:center;padding:36px 18px}.lgempty svg{width:38px;height:38px;color:var(--muted)}
#glCorrBar{position:fixed;inset-inline:0;bottom:0;z-index:9000;background:#7c2d12;color:#fff;padding:10px 16px;display:flex;gap:12px;align-items:center;justify-content:space-between;font-size:13.5px;box-shadow:0 -4px 18px rgba(0,0,0,.2)}#glCorrBar svg{width:16px;height:16px;vertical-align:-3px}#glCorrBar .btn{background:#fff;color:#7c2d12;border:0;font-weight:700;flex:0 0 auto}
#glCorrDlg{position:fixed;inset:0;z-index:9500;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px}
#glCorrDlg .gcbox{background:var(--surface,#fff);color:var(--ink,#0f172a);border-radius:18px;max-width:520px;width:100%;padding:20px 22px;box-shadow:0 20px 60px rgba(0,0,0,.3)}#glCorrDlg h2{margin:0 0 8px;font-size:18px;display:flex;gap:8px;align-items:center}#glCorrDlg h2 svg{width:20px;height:20px}
#glCorrDlg p{line-height:1.8;margin:6px 0}#glCorrDlg label{display:flex;flex-direction:column;gap:6px;margin:10px 0;font-size:13px}#glCorrDlg input{width:100%}.gcbtn{display:flex;gap:8px;margin-top:6px}
@media(max-width:640px){.lgrow label{flex:1 1 45%}.lgbtns{flex:1 1 100%}.lgbtns .btn{flex:1}#glCorrBar{flex-direction:column;align-items:stretch;font-size:12.5px}}`;document.head.appendChild(css);
})();
