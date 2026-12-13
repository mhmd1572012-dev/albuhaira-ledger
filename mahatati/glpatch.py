"""Patch tbPosts in the original app: entry ids + descriptions + sources, inventory valuation."""
def patch(s):
    R=[
     ("const E=(date,legs)=>{if(!date)return;let sd=0,sc=0;const out=[];legs.forEach(([a,d,c])=>{const n=(+d||0)-(+c||0);if(Math.abs(n)<0.005)return;const dr=n>0?n:0,cr=n<0?-n:0;sd+=dr;sc+=cr;out.push({date,acc:a,dr,cr})});\n    const rs=sd-sc;if(Math.abs(rs)>=0.005)out.push({date,acc:'unbal',dr:rs<0?-rs:0,cr:rs>0?rs:0});out.forEach(x=>P.push(x))};",
      "let JE=0;const E=(date,legs,desc,src)=>{if(!date)return;const je=++JE;let sd=0,sc=0;const out=[];legs.forEach(([a,d,c])=>{const n=(+d||0)-(+c||0);if(Math.abs(n)<0.005)return;const dr=n>0?n:0,cr=n<0?-n:0;sd+=dr;sc+=cr;out.push({date,acc:a,dr,cr,je,desc:desc||'',src:src||''})});\n    const rs=sd-sc;if(Math.abs(rs)>=0.005)out.push({date,acc:'unbal',dr:rs<0?-rs:0,cr:rs>0?rs:0,je,desc:desc||'',src:src||''});out.forEach(x=>P.push(x))};"),
     ("E(Z,[['cash:'+sid,num(st.openingCash),0],['open',0,num(st.openingCash)]]);",
      "E(Z,[['cash:'+sid,num(st.openingCash),0],['open',0,num(st.openingCash)]],'رصيد افتتاحي — صندوق '+st.name,'open');"),
     ("E(Z,[['bank:'+b.id,num(b.opening),0],['open',0,num(b.opening)]])",
      "E(Z,[['bank:'+b.id,num(b.opening),0],['open',0,num(b.opening)]],'رصيد افتتاحي — '+b.name,'open')"),
     ("E(Z,[['open',num(s.opening),0],['sup:'+s.id,0,num(s.opening)]])",
      "E(Z,[['open',num(s.opening),0],['sup:'+s.id,0,num(s.opening)]],'رصيد افتتاحي — المورد '+s.name,'open')"),
     ("E(Z,[['open',num(w.opening),0],['wk:'+w.id,0,num(w.opening)]]);",
      "E(Z,[['open',num(w.opening),0],['wk:'+w.id,0,num(w.opening)]],'رصيد افتتاحي — العامل '+w.name,'open');"),
     ("E(m+'-'+pad(daysIn(m)),[['wksal',s,0],['wk:'+w.id,0,s]])",
      "E(m+'-'+pad(daysIn(m)),[['wksal',s,0],['wk:'+w.id,0,s]],'استحقاق راتب '+w.name+' — '+m,'sal:'+w.id+':'+m)"),
     ("    E(d.date,L);\n",
      "    E(d.date,L,'يومية '+st.name,'day:'+d.id);\n"
      "    st.tanks.forEach(t=>{const g=c.tanks[t.id];if(!g||!(g.legacy>0))return;const cost=costAt(sid,t.fuelId,d.date),net=g.legacy*cost,vt=net*r/100;if(net)E(d.date,[['purch:'+t.fuelId,net,0],['vatin',vt,0],['legsup',0,net+vt]],'توريد '+fuelName(t.fuelId)+' مسجّل في اليومية بلا فاتورة شراء','day:'+d.id)});\n"),
     ("      E(d.date,[[acc,a,0],[cashA,0,a]])});",
      "      E(d.date,[[acc,a,0],[cashA,0,a]],(OUT_KINDS[k]||'مصروف')+(k==='exp'?' — '+catName(x.catId):k==='sup'?' — '+supName(x.supId):'')+(x.desc?' ('+x.desc+')':''),'day:'+d.id)});"),
     ("E(d.date,[['wk:'+(x.workerId||''),a,0],[x.type==='ded'?'wkded':cashA,0,a]])});",
      "E(d.date,[['wk:'+(x.workerId||''),a,0],[x.type==='ded'?'wkded':cashA,0,a]],(x.type==='ded'?'خصم من العامل ':'سلفة للعامل ')+wkName(x.workerId),'day:'+d.id)});"),
     ("if(a)E(r.date,[['gaininv',a,0],['gainrev',0,a]])});",
      "if(a)E(r.date,[['invchg',a,0],['gainrev',0,a]],'زيادة كميات '+fuelName(r.fuelId||''),'st:'+r.id)});"),
     ("if(a)E(r.date,[['lossexp',a,0],['gaininv',0,a]])});",
      "if(a)E(r.date,[['lossexp',a,0],['invchg',0,a]],'نقص وتهوية كميات '+fuelName(r.fuelId||''),'st:'+r.id)});"),
     ("    E(p.date,L)});",
      "    E(p.date,L,'فاتورة شراء '+(p.invNo||'')+' — '+supName(p.supplierId),'pur:'+p.id)});"),
     ("if(a)E(x.date,[['sup:'+x.supplierId,a,0],[x.bankId&&x.method!=='cash'?'bank:'+x.bankId:'direct',0,a]])});",
      "if(a)E(x.date,[['sup:'+x.supplierId,a,0],[x.bankId&&x.method!=='cash'?'bank:'+x.bankId:'direct',0,a]],'سداد للمورد '+supName(x.supplierId),'sp:'+x.id)});"),
     ("if(p.type==='debit')E(p.date,[['cust:'+custKey(p.customer),a,0],['open',0,a]]);else E(p.date,[[p.bankId?'bank:'+p.bankId:'direct',a,0],['cust:'+custKey(p.customer),0,a]])});",
      "if(p.type==='debit')E(p.date,[['cust:'+custKey(p.customer),a,0],['open',0,a]],'رصيد مدين للعميل '+p.customer,'pay:'+p.id);else E(p.date,[[p.bankId?'bank:'+p.bankId:'direct',a,0],['cust:'+custKey(p.customer),0,a]],'تحصيل من العميل '+p.customer,'pay:'+p.id)});"),
     ("if(a)E(x.date,[['wk:'+x.workerId,a,0],[x.bankId?'bank:'+x.bankId:'direct',0,a]])});",
      "if(a)E(x.date,[['wk:'+x.workerId,a,0],[x.bankId?'bank:'+x.bankId:'direct',0,a]],'دفعة للعامل '+wkName(x.workerId),'wp:'+x.id)});"),
     ("E(x.date,x.type==='in'?[[B,a,0],[C,0,a]]:[[C,a,0],[B,0,a]])});",
      "E(x.date,x.type==='in'?[[B,a,0],[C,0,a]]:[[C,a,0],[B,0,a]],'حركة بنكية — '+bankName(x.bankId)+(x.desc?': '+x.desc:''),'b:'+x.id)});"),
     ("E(e.date,(e.lines||[]).filter(l=>l.acc).map(l=>[mapJ(l.acc),num(l.debit),num(l.credit)]))});\n  return LC[key]=P;",
      "E(e.date,(e.lines||[]).filter(l=>l.acc).map(l=>[mapJ(l.acc),num(l.debit),num(l.credit)]),(JR_TYPES[e.type]||'قيد')+' رقم '+e.no+(e.desc?' — '+e.desc:''),'j:'+e.id)});\n"
      "  /* مخزون الخزانات بسعر التكلفة: رصيد افتتاحي ثم تسوية آخر كل شهر (نظام جرد دوري) */\n"
      "  {const tanks=st.tanks||[];if(tanks.length){const L0=ledger(sid).list,first=(L0[0]&&L0[0].d.date)||todayISO();\n"
      "    const val=(tk,date)=>tanks.reduce((s,t)=>s+num(tk[t.id]!=null?tk[t.id]:0)*costAt(sid,t.fuelId,date),0);\n"
      "    const o={};tanks.forEach(t=>o[t.id]=num(t.opening));let prev=val(o,first);\n"
      "    if(Math.abs(prev)>=0.005)E(Z,[['inv',prev,0],['open',0,prev]],'مخزون افتتاحي للخزانات — '+st.name,'inv');\n"
      "    const byM={};L0.forEach(({d,c})=>{const m=d.date.slice(0,7);if(m<=lastYm)byM[m]=c.next.tanks});\n"
      "    Object.keys(byM).sort().forEach(m=>{const end=m+'-'+pad(daysIn(m)),v=val(byM[m],end),dv=v-prev;prev=v;\n"
      "      if(Math.abs(dv)>=0.005)E(end,dv>0?[['inv',dv,0],['invchg',0,dv]]:[['invchg',-dv,0],['inv',0,-dv]],'تسوية مخزون الخزانات آخر '+m+' — '+st.name,'invm:'+m)})}}\n"
      "  return LC[key]=P;"),
     ("function tbGroup(a){const [t,id]=accSplit(a);if(a==='gaininv')return 0;",
      "function tbGroup(a){const [t,id]=accSplit(a);if(a==='inv'||a==='gaininv')return 0;if(a==='invchg')return 4;if(a==='legsup')return 1;"),
     ("const TB_FIX={retained:","const TB_FIX={legsup:'توريدات مسجّلة في اليومية بلا فاتورة شراء (مستحقة)',inv:'مخزون الوقود في الخزانات (بالتكلفة)',invchg:'تغيّر مخزون الوقود (ضمن تكلفة المبيعات)',retained:"),
    ]
    for a,b in R:
        n=s.count(a)
        assert n==1, ('count',n,a[:90])
        s=s.replace(a,b)
    # update trial-balance footnote (inventory no longer excluded)
    old="والمشتريات بدون مخزون (نظام جرد دوري)"
    if old in s: s=s.replace(old,"والمشتريات مع تقويم مخزون الخزانات آخر كل شهر بسعر التكلفة (نظام جرد دوري)")
    # ---- القيد العكسي: محرك خام + طبقة التصحيحات، وحفظ glAdj، ووضع التصحيح في persist ----
    R2=[
     ("function tbPosts(sid,lastYm){\n  const key='TB'+sid+'|'+lastYm;if(LC[key])return LC[key];",
      "function tbPosts(sid,lastYm){const k='TB'+sid+'|'+lastYm;if(LC[k])return LC[k];const P=tbPostsRaw(sid,lastYm);return LC[k]=typeof glAdjApply==='function'?glAdjApply(sid,lastYm,P):P}\nfunction tbPostsRaw(sid,lastYm){\n  const key='TBR'+sid+'|'+lastYm;if(LC[key])return LC[key];"),
     ("audit:db.audit||[],bankRecon:","audit:db.audit||[],glAdj:db.glAdj||[],bankRecon:"),
     ("if(!Array.isArray(d.audit))d.audit=[];","if(!Array.isArray(d.audit))d.audit=[];if(!Array.isArray(d.glAdj))d.glAdj=[];"),
     ("out.forEach(e=>{if(lock&&AUD_DATED.includes(e.c)&&[e.it.date,e.old&&e.old.date].some(x=>x&&String(x)<=lock)){audRevert(e);blocked++}else keep.push(e)});",
      "const hit=e=>lock&&AUD_DATED.includes(e.c)&&[e.it.date,e.old&&e.old.date].some(x=>x&&String(x)<=lock);const lk=out.filter(hit);\n    if(lk.length&&typeof glCorrActive==='function'&&glCorrActive()&&glCanCorr()){glRecordCorr(lk,window.__glCorr,lock);out.forEach(e=>keep.push(e))}\n    else out.forEach(e=>{if(hit(e)){audRevert(e);blocked++}else keep.push(e)});"),
     ("toast('الفترة مقفلة حتى '+fmtD(db.settings.lockUntil)+': لا يمكن إضافة أو تعديل أو حذف حركات بتاريخ داخلها','err')}",
      "toast('الفترة مقفلة حتى '+fmtD(db.settings.lockUntil)+': لا يمكن إضافة أو تعديل أو حذف حركات بتاريخ داخلها','err');if(typeof glOfferCorr==='function')setTimeout(glOfferCorr,60)}"),
    ]
    for a,b in R2:
        n=s.count(a)
        assert n==1, ('count2',n,a[:90])
        s=s.replace(a,b)
    return s
