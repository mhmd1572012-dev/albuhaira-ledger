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
const SRC={day:'يومية',pur:'فاتورة شراء',sp:'سداد مورد',pay:'عميل',wp:'دفعة عامل',b:'حركة بنكية',j:'قيد يدوي',open:'رصيد افتتاحي',sal:'استحقاق راتب',st:'زيادة / نقص كميات',inv:'مخزون',invm:'تسوية مخزون'};
const srcType=s=>{const t=String(s||'').split(':')[0];return SRC[t]?t:(t==='invm'?'invm':'open')};
function glSids(){return sel.station!=='all'&&station(sel.station)?[sel.station]:activeStations().map(s=>s.id)}
function glEntries(sids,lastYm){
  const key='GL|'+sids.join(',')+'|'+lastYm;if(LC[key])return LC[key];
  const E={},seen=new Set(),out=[];
  sids.forEach(sid=>{tbPosts(sid,lastYm).forEach(p=>{const k=sid+'|'+(p.je||0);let e=E[k];
    if(!e){const sk=p.src||'';if(/^(b|j|sp|pay|wp):/.test(sk)&&seen.has(sk))return;if(sk&&/^(b|j|sp|pay|wp):/.test(sk))seen.add(sk);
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
  return `<div class="head"><div><h1>${ic('file','hi')} دفتر القيود العام</h1><p class="sub">${esc(scope())} — ${esc(ymLabel(ym))} — قيود مزدوجة تُولَّد تلقائياً من كل عملية</p></div>${tools('tGL')}</div>${rhead('دفتر القيود العام — '+scope(),ymLabel(ym))}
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

/* ---------- واجهة: الأستاذ العام ---------- */
let glAcc='',glPer='m';
function vLedger(){
  const sids=glSids();if(!sids.length)return `<section class="card empty"><h2>أضف محطة أولاً</h2></section>`;
  const ym=sel.month,to=ymEnd(ym),from=glPer==='c'?'0000-00-00':glPer==='y'?ym.slice(0,4)+'-01-01':ym+'-01';
  const all=glEntries(sids,ym),accs=new Set();all.forEach(e=>e.lines.forEach(l=>accs.add(l.acc)));
  const list=[...accs].map(a=>({a,c:coa(a)})).sort((x,y)=>x.c.code-y.c.code);
  if(!glAcc||!accs.has(glAcc))glAcc=(list.find(x=>x.a.startsWith('cash:'))||list[0]||{}).a||'';
  const c=coa(glAcc);let open=0;const rows=[];
  all.forEach(e=>{if(e.date>to)return;e.lines.forEach(l=>{if(l.acc!==glAcc)return;if(e.date<from){open+=l.dr-l.cr;return}rows.push({e,l})})});
  let run=open,TD=0,TC=0;
  const h=rows.map(({e,l})=>{run+=l.dr-l.cr;TD+=l.dr;TC+=l.cr;return `<tr><td class="n">${fmtD(e.date==='0000-00-00'?from:e.date)}</td><td class="n">${e.no}</td><td>${esc(e.desc||SRC[e.type]||'')} <small class="chip">${esc(SRC[e.type]||'')}</small></td><td class="n">${l.dr?f2(l.dr):''}</td><td class="n">${l.cr?f2(l.cr):''}</td><td class="n"><b>${money(run)}</b></td></tr>`}).join('');
  const opts=CLS_ORDER.map(k=>{const g=list.filter(x=>x.c.cls===k);return g.length?`<optgroup label="${esc(CLS[k])}">${g.map(x=>`<option value="${esc(x.a)}"${x.a===glAcc?' selected':''}>${x.c.code} — ${esc(accTitle(x.a))}</option>`).join('')}</optgroup>`:''}).join('');
  const perLab=glPer==='c'?'منذ بدء التشغيل حتى '+fmtD(to):glPer==='y'?'من بداية '+ym.slice(0,4)+' حتى '+fmtD(to):ymLabel(ym);
  return `<div class="head"><div><h1>${ic('clipboard','hi')} الأستاذ العام</h1><p class="sub">${esc(scope())} — ${esc(perLab)}</p></div><div class="row"><div class="seg no-print"><button class="${glPer==='m'?'on':''}" data-act="gl-per" data-k="m">الشهر</button><button class="${glPer==='y'?'on':''}" data-act="gl-per" data-k="y">من بداية السنة</button><button class="${glPer==='c'?'on':''}" data-act="gl-per" data-k="c">تراكمي</button></div>${tools('tLedger')}</div></div>${rhead('الأستاذ العام — '+c.code+' '+accTitle(glAcc),scope()+' — '+perLab)}
  <div class="no-print" style="margin-bottom:12px"><select id="glAccSel" style="width:100%;max-width:640px">${opts}</select></div>
  <div class="kpis"><div class="kpi"><span class="kic" style="--c:var(--k1)">${ic('clipboard')}</span><div><span>${c.code} — ${esc(CLS[c.cls])}</span><b>${esc(accTitle(glAcc))}</b><small>طبيعته: ${NATURE[c.cls]}</small></div></div>
  <div class="kpi"><span class="kic" style="--c:var(--muted)">${ic('wallet')}</span><div><span>رصيد أول المدة</span><b>${money(open)}</b><small>${open>=0?'مدين':'دائن'}</small></div></div>
  <div class="kpi"><span class="kic" style="--c:var(--good)">${ic('trend')}</span><div><span>رصيد آخر المدة</span><b>${money(run)}</b><small>مدين ${f2(TD)} — دائن ${f2(TC)}</small></div></div></div>
  <div class="tblwrap"><table class="list" id="tLedger"><thead><tr><th class="n">التاريخ</th><th class="n">رقم القيد</th><th>البيان</th><th class="n">مدين</th><th class="n">دائن</th><th class="n">الرصيد</th></tr></thead>
  <tbody><tr class="openrow"><td colspan="5">رصيد أول المدة</td><td class="n"><b>${money(open)}</b></td></tr>${h||'<tr><td colspan="6" class="empty">لا توجد حركات على هذا الحساب في الفترة</td></tr>'}</tbody>
  <tfoot><tr><td colspan="3">الإجمالي / رصيد آخر المدة</td><td class="n">${f2(TD)}</td><td class="n">${f2(TC)}</td><td class="n">${money(run)}</td></tr></tfoot></table></div>
  <p class="sub" style="margin-top:10px">الرصيد الموجب مدين والسالب (بين قوسين) دائن.</p>`;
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

/* ---------- التسجيل في القائمة والعرض ---------- */
const ti=NAV.findIndex(n=>n[0]==='trial');
NAV.splice(ti+1,0,['coa','دليل الحسابات','scale'],['gl','دفتر القيود العام','file'],['ledgerAcc','الأستاذ العام','clipboard'],['fin','القوائم المالية','trend']);
Object.assign(VIEWS,{gl:vGL,ledgerAcc:vLedger,coa:vCOA,fin:vFin});
['gl','ledgerAcc','coa','fin'].forEach(v=>{VIEW_MOD[v]='reports';if(!FILTER_VIEWS.includes(v))FILTER_VIEWS.push(v)});

document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='gl-type'){glType=b.dataset.k||'';rerender()}
  else if(a==='gl-per'){glPer=b.dataset.k;rerender()}
  else if(a==='fin-per'){finPer=b.dataset.k;rerender()}
  else if(a==='gl-acct'){e.preventDefault();glAcc=b.dataset.a;go('ledgerAcc')}});
document.addEventListener('change',e=>{if(e.target&&e.target.id==='glAccSel'){glAcc=e.target.value;rerender()}});
let qT=null;document.addEventListener('input',e=>{if(e.target&&e.target.id==='glQ'){clearTimeout(qT);const v=e.target.value;qT=setTimeout(()=>{glQ=v;rerender();const i=document.getElementById('glQ');if(i){i.focus();i.setSelectionRange(v.length,v.length)}},300)}});
})();
