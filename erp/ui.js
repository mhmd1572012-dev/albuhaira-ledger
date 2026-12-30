/* أدوات الواجهة: تنسيق، نوافذ، قائمة بحث، وجدول إدخال يُتنقل فيه بالكيبورد */
export const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const AD='٠١٢٣٤٥٦٧٨٩',PD='۰۱۲۳۴۵۶۷۸۹';
export const latin=s=>String(s??'').replace(/[٠-٩]/g,d=>AD.indexOf(d)).replace(/[۰-۹]/g,d=>PD.indexOf(d));
/* نص الرقم كما كُتب بعد تنظيفه، أو null إن لم يكن رقماً. يُرسل نصاً حتى لا يمر على كسور المتصفح */
export const numText=v=>{let s=latin(v).replace(/[\s٬,\u200e\u200f]/g,'').replace('٫','.');if(/^\(.*\)$/.test(s))s='-'+s.slice(1,-1);if(!s)return '';return /^-?(\d+\.?\d*|\.\d+)$/.test(s)?s:null};
export const num=v=>+(numText(v)||0)||0;
export const r2=x=>{const s=x<0?-1:1;return s*Math.round(+(Math.abs(x)*100).toFixed(6))/100};
export const fmt=(x,d=2)=>(Math.abs(+x)<.5/10**d?0:+x||0).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
export const qty=x=>(+x||0).toLocaleString('en-US',{maximumFractionDigits:4});
export const uid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
export const addDays=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+ +n);return x.toISOString().slice(0,10)};
let tt;export function toast(m,e){const t=$('#toast');t.textContent=m;t.className='on'+(e?' e':'');clearTimeout(tt);tt=setTimeout(()=>t.className='',e?6500:3200)}
export const norm=s=>latin(s).toLowerCase().replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[\u064B-\u0652\u0640]/g,'').trim();

/* ---------- النوافذ */
export function dlg({title,body,foot='',sm,cls='',submit,dirty=true}){
  const d=document.createElement('dialog');d.className=(sm?'sm ':'')+cls;const from=document.activeElement;
  d.innerHTML=`<form method="dialog" novalidate><div class="dh"><h2>${esc(title)}</h2><button type="button" class="btn s np" data-x aria-label="إغلاق">إغلاق</button></div><div class="db">${body}<p class="note b" role="alert" hidden></p></div>${foot?`<div class="df np">${foot}</div>`:''}</form>`;
  document.body.append(d);let ch=false,busy=false;d.addEventListener('input',()=>{ch=true;err('')});
  const err=m=>{const p=$('.db>[role=alert]',d);p.textContent=m||'';p.hidden=!m;if(m)p.scrollIntoView({block:'nearest'})};
  const close=async force=>{if(busy)return;if(!force&&dirty&&ch&&submit&&!await ask('إغلاق دون حفظ؟','ستضيع التعديلات التي كتبتها.','إغلاق دون حفظ'))return;d.close();d.remove();document.body.classList.toggle('pd',!!$('dialog[open]'));d.onclosed?.();if(from?.isConnected)from.focus()};
  d.addEventListener('cancel',e=>{e.preventDefault();close()});$('[data-x]',d).onclick=()=>close();
  const run=async(btn)=>{if(busy)return;busy=true;err('');const bs=$$('.df button',d);bs.forEach(b=>b.disabled=true);let done;try{done=await submit(btn?.value||'',d)}catch(e){err(api.msg(e))}finally{busy=false;bs.forEach(b=>b.disabled=false)}if(done!==false&&done!==undefined)close(true)};
  $('form',d).addEventListener('submit',e=>{e.preventDefault();if(submit)run(e.submitter)});
  /* Enter داخل الحقول لا يحفظ بالخطأ: الحفظ بالزر أو Ctrl+Enter */
  d.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.defaultPrevented&&e.target.matches('input:not([type=checkbox])')&&!e.ctrlKey&&!e.metaKey&&!d.classList.contains('ent')){e.preventDefault();const fs=$$('.db input:not([type=hidden]),.db select,.db textarea,.df button',d).filter(x=>x.offsetParent&&!x.disabled),i=fs.indexOf(e.target);fs[i+1]?.focus()}
    if((e.ctrlKey||e.metaKey)&&(e.key==='Enter'||e.code==='KeyS')){e.preventDefault();e.stopPropagation();const b=e.key==='Enter'?$('.df .p',d):$('.df [data-draft]',d)||$('.df .p',d);if(b&&!b.disabled)run(b)}});
  d.showModal();document.body.classList.add('pd');d.err=err;d.done=()=>close(true);d.touch=()=>ch=true;$('.db input:not([type=hidden]),.db select,.db textarea',d)?.focus();return d}
export const api={msg:e=>e.message};
export const ask=(title,text,yes='نعم',danger=true)=>new Promise(res=>{let v=false;const d=dlg({title,sm:true,dirty:false,body:`<p>${esc(text)}</p>`,foot:`<button class="btn ${danger?'d':'p'}" value="y">${esc(yes)}</button><button type="button" class="btn" data-no>رجوع</button>`,submit:()=>{v=true;return true}});d.onclosed=()=>res(v);$('[data-no]',d).onclick=()=>d.done();$('[data-no]',d).focus()});
export const askText=(title,label,yes)=>new Promise(res=>{let v=null;const d=dlg({title,sm:true,dirty:false,cls:'ent',body:`<label class="f"><span>${esc(label)}</span><input name="t"></label>`,foot:`<button class="btn p" value="y">${esc(yes)}</button>`,submit:()=>{v=$('[name=t]',d).value.trim();if(!v){d.err(label+' مطلوب');return}return true}});d.onclosed=()=>res(v)});

/* ---------- قائمة البحث: <input data-combo="partner"> والقيمة المختارة في dataset.v */
let pop=null;const closePop=()=>{pop?.el.remove();if(pop){pop.inp.removeAttribute('aria-activedescendant');pop.inp.setAttribute('aria-expanded','false')}pop=null};
export const sources={};
function openPop(inp,all){const src=sources[inp.dataset.combo];if(!src)return;const q=all?'':norm(inp.value),ws=q.split(/\s+/).filter(Boolean);const its=[];let n=0;for(const x of src.items(inp)){const t=norm((x.code||'')+' '+x.name);if(ws.every(w=>t.includes(w))){its.push(x);if(++n>=60)break}}
  if(q&&!ws.some(w=>/^\d+$/.test(w)))its.sort((a,b)=>norm(b.name).startsWith(q)-norm(a.name).startsWith(q));
  if(src.add&&inp.value.trim()&&!its.some(x=>norm(x.name)===norm(inp.value)))its.push({add:true,name:'إضافة «'+inp.value.trim()+'»'});
  closePop();const el=document.createElement('div');el.className='pop';el.id='pop';el.role='listbox';el.innerHTML=its.map((x,i)=>`<div role="option" id="op${i}" data-i="${i}">${esc(x.name)}${x.sub!=null||x.code?`<small>${esc(x.sub??x.code)}</small>`:''}</div>`).join('')||'<div class="mut">لا نتائج</div>';
  const host=inp.closest('dialog')||document.body,r=inp.getBoundingClientRect();el.style.position='fixed';el.style.width=Math.max(r.width,250)+'px';host.append(el);const h=Math.min(el.offsetHeight,290);el.style.top=(r.bottom+h+8>innerHeight&&r.top>h?r.top-h-4:r.bottom+4)+'px';el.style.left=Math.max(6,Math.min(r.right-el.offsetWidth,innerWidth-el.offsetWidth-6))+'px';
  /* fixed داخل dialog يُحسب من الشاشة ما لم يكن للنافذة transform */
  pop={el,inp,its,i:its.length?0:-1};inp.setAttribute('aria-expanded','true');inp.setAttribute('aria-controls','pop');mark();
  el.onmousedown=e=>{e.preventDefault();const o=e.target.closest('[data-i]');if(o)pick(+o.dataset.i)}}
const mark=()=>{$$('[data-i]',pop.el).forEach((o,i)=>o.setAttribute('aria-selected',i===pop.i));const o=pop.el.children[pop.i];o?.scrollIntoView({block:'nearest'});if(o?.id)pop.inp.setAttribute('aria-activedescendant',o.id)};
async function pick(i){const {inp,its}=pop,x=its[i],src=sources[inp.dataset.combo];closePop();if(!x)return;let v=x;if(x.add){try{v=await src.add(inp.value.trim(),inp)}catch(e){toast(api.msg(e),true);return}if(!v)return}setCombo(inp,v);inp.dispatchEvent(new Event('change',{bubbles:true}))}
export function setCombo(inp,x){inp.dataset.v=x?.id||'';inp.value=x?.name||'';inp.dataset.t=inp.value;inp.classList.remove('bad')}
export const combo=(kind,name,x,ph='',attr='')=>`<input data-combo="${kind}" ${name?`name="${name}"`:''} data-v="${esc(x?.id||'')}" data-t="${esc(x?.name||'')}" value="${esc(x?.name||'')}" placeholder="${esc(ph)}" autocomplete="off" role="combobox" aria-expanded="false" ${attr}>`;
document.addEventListener('input',e=>{const t=e.target;if(t.dataset?.combo){t.dataset.v='';openPop(t)}});
document.addEventListener('click',e=>{const t=e.target;if(t.dataset?.combo&&!pop)openPop(t,true);else if(pop&&t!==pop.inp&&!pop.el.contains(t))closePop()});
document.addEventListener('focusout',e=>{const t=e.target;if(t.matches?.('input.n')){const v=numText(t.value);t.classList.toggle('bad',v===null);if(v!==null&&v!==t.value)t.value=v}if(!t.dataset?.combo)return;if(pop?.inp===t){const p=pop;setTimeout(()=>{if(pop===p)closePop()},0)}
  if(!t.dataset.v&&t.value.trim()){const src=sources[t.dataset.combo],q=norm(t.value),m=[...src.items(t)].filter(x=>norm(x.name)===q||norm(x.code||'')===q);if(m.length===1){setCombo(t,m[0]);t.dispatchEvent(new Event('change',{bubbles:true}))}else t.classList.add('bad')}
  else if(!t.value.trim()&&t.dataset.t){t.dataset.t='';t.classList.remove('bad');t.dispatchEvent(new Event('change',{bubbles:true}))}});
addEventListener('scroll',e=>{if(pop&&!pop.el.contains(e.target))closePop()},true);

/* ---------- لوحة المفاتيح: القائمة ثم جدول الإدخال ثم صفوف القوائم */
document.addEventListener('keydown',e=>{const t=e.target;
  if(pop&&pop.inp===t){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const n=pop.its.length;if(n){pop.i=(pop.i+(e.key==='ArrowDown'?1:-1)+n)%n;mark()}return}
    if(e.key==='Enter'){const go=t.value.trim()||pop.its.length;if(go&&pop.i>=0&&!e.ctrlKey){e.preventDefault();const g=t.closest('.grid');pick(pop.i).then(()=>{if(g)step(t,1)});return}}
    if(e.key==='Tab'&&pop.i>=0&&t.value.trim()&&!t.dataset.v&&!pop.its[pop.i].add)pick(pop.i);
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closePop();return}}
  else if(t.dataset?.combo&&((e.key==='ArrowDown'&&(e.altKey||!t.closest('.grid')))||e.key==='F2')){e.preventDefault();openPop(t,true);return}
  if(t.closest?.('.grid')&&t.matches('input,select')){const c=t.type==='text'||!t.type||t.matches('input:not([type=date])');
    if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();step(t,1);return}
    if((e.key==='ArrowDown'||e.key==='ArrowUp')&&!e.altKey&&t.tagName!=='SELECT'){e.preventDefault();vert(t,e.key==='ArrowDown'?1:-1);return}
    if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&c&&t.tagName!=='SELECT'){const ltr=getComputedStyle(t).direction==='ltr',len=t.value.length,all=t.selectionStart===0&&t.selectionEnd===len,logicalEnd=t.selectionStart===len&&t.selectionEnd===len,start=t.selectionStart===0&&t.selectionEnd===0,left=e.key==='ArrowLeft';
      if(all||(left?(ltr?start:logicalEnd):(ltr?logicalEnd:start))){e.preventDefault();step(t,left?1:-1)}}return}
  if(t.matches?.('tr[tabindex]')){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();let r=t;do r=e.key==='ArrowDown'?r.nextElementSibling:r.previousElementSibling;while(r&&!r.matches('[tabindex]'));r?.focus()}else if(e.key==='Enter'){e.preventDefault();t.click()}}});
const cells=r=>$$('input:not([type=hidden]),select',r).filter(x=>!x.disabled);
const go=x=>{x?.focus();if(x?.select&&x.type!=='date')x.select()};
function step(t,d){const g=t.closest('.grid'),all=$$('tbody tr',g).flatMap(cells),i=all.indexOf(t);let x=all[i+d];if(!x&&d>0){g.addRow?.();const rs=$$('tbody tr',g).flatMap(cells);x=rs[i+1]}go(x)}
function vert(t,d){const r=t.closest('tr'),i=cells(r).indexOf(t);let n=d>0?r.nextElementSibling:r.previousElementSibling;if(!n&&d>0){t.closest('.grid').addRow?.();n=r.nextElementSibling}if(n)go(cells(n)[i])}
/* لصق من Excel: من الخلية الحالية يميناً ونزولاً */
document.addEventListener('paste',e=>{const t=e.target,g=t.closest?.('.grid');if(!g)return;const s=e.clipboardData.getData('text/plain').replace(/\r/g,'').replace(/\n$/,'');if(!/[\t\n]/.test(s))return;e.preventDefault();closePop();let r=t.closest('tr');const c0=cells(r).indexOf(t);let miss=0;
  for(const line of s.split('\n')){if(!r){g.addRow?.();r=$('tbody',g).lastElementChild}const cs=cells(r);line.split('\t').forEach((v,j)=>{const x=cs[c0+j];if(!x)return;v=v.trim();if(x.dataset.combo){const q=norm(v),m=sources[x.dataset.combo].items(x).filter(k=>norm(k.name)===q||norm(k.code||'')===q);if(m.length===1)setCombo(x,m[0]);else{setCombo(x,null);x.value=v;if(v){x.classList.add('bad');miss++}}}else if(x.tagName!=='SELECT')x.value=x.classList.contains('n')?numText(v)??v:v;x.dispatchEvent(new Event(x.dataset.combo?'change':'input',{bubbles:true}))});r=r.nextElementSibling}
  if(miss)toast('تعذر التعرف على '+miss+' خلية. راجع الخانات الحمراء',true)});
export const readForm=d=>{const o={};for(const x of $$('[name]',d)){if(x.type==='checkbox')o[x.name]=x.checked;else if(x.dataset.combo){if(!x.dataset.v&&x.value.trim())throw new Error('«'+x.value.trim()+'» غير موجود. اختر من القائمة');o[x.name]=x.dataset.v||null}else if(x.classList.contains('n')){const v=numText(x.value);if(v===null)throw new Error('رقم غير صحيح: '+x.value);o[x.name]=v||null}else o[x.name]=x.value.trim()||null}return o};
export function csv(name,rows){const q=v=>{let s=typeof v==='number'?String(v):String(v??'');if(typeof v!=='number'&&/^[=+\-@\t]/.test(s)&&!/^-?[\d.]+$/.test(s))s="'"+s;return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};save(name+'.csv',new Blob(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv'}))}
export function save(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}
