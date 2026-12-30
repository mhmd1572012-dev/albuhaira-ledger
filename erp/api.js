/* الاتصال بقاعدة البيانات. البرنامج لا يعرف الجداول: كل شيء عبر دوال تتحقق من الصلاحية في الخادم */
const LS={get(k){try{return JSON.parse(localStorage.getItem('erp:'+k))}catch{return null}},set(k,v){try{v==null?localStorage.removeItem('erp:'+k):localStorage.setItem('erp:'+k,JSON.stringify(v))}catch{}}};
export {LS};
export const PGLITE='./vendor/pglite/index.js';
let demo=null;
export const isDemo=()=>!!demo;
export const cfg=()=>{const c=window.ERP_CONFIG||{};return c.url&&c.key?c:LS.get('cfg')||{}};
export const configured=()=>!!(cfg().url&&cfg().key);
export const session=()=>LS.get('session');
const AR=[[/Invalid login credentials/i,'البريد أو كلمة المرور غير صحيحة'],[/Email not confirmed/i,'افتح رسالة التأكيد في بريدك أولاً'],[/already registered/i,'هذا البريد مسجّل. سجّل الدخول'],[/Signups not allowed/i,'إنشاء الحسابات مغلق. اطلب دعوة من مدير النظام'],[/Failed to fetch|Load failed|NetworkError|fetch failed/i,'لا يوجد اتصال بالخادم. لم يُحفظ شيء، أعد المحاولة'],[/rate limit|security purposes/i,'طلبات كثيرة. انتظر قليلاً'],[/Password should|weak/i,'كلمة المرور ضعيفة. استخدم 8 أحرف على الأقل'],[/inv_ext/,'رقم فاتورة المورد هذا مسجّل من قبل للمورد نفسه'],[/duplicate key/i,'القيمة مسجّلة من قبل'],[/Could not find the function|schema cache/i,'قاعدة البيانات غير مجهّزة. شغّل ملف setup.sql في Supabase'],[/invalid input syntax/i,'قيمة غير صحيحة في أحد الحقول'],[/statement timeout/i,'استغرق الطلب وقتاً طويلاً. قلّص الفترة'],[/expired|link is invalid/i,'انتهت صلاحية الجلسة أو الرابط']];
export const msg=e=>{const m=e?.message||String(e);for(const [r,t] of AR)if(r.test(m))return t;return m};
const err=(j,s)=>Object.assign(new Error(j?.message||j?.msg||j?.error_description||j?.error||'HTTP '+s),{status:s,code:j?.code||j?.error_code});
async function auth(path,body,method='POST',tok){const c=cfg(),r=await fetch(c.url+'/auth/v1/'+path,{method,headers:{apikey:c.key,'Content-Type':'application/json',Authorization:'Bearer '+(tok||c.key)},body:body&&JSON.stringify(body)});const j=await r.json().catch(()=>({}));if(!r.ok)throw err(j,r.status);return j}
const keep=j=>{const s={access_token:j.access_token,refresh_token:j.refresh_token,expires_at:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),email:j.user?.email||session()?.email};LS.set('session',s);return s};
export const home=()=>location.origin+location.pathname;
export const login=(email,password)=>auth('token?grant_type=password',{email,password}).then(keep);
export const signup=(email,password)=>auth('signup?redirect_to='+encodeURIComponent(home()),{email,password}).then(j=>j.access_token?keep(j):null);
export const recover=email=>auth('recover?redirect_to='+encodeURIComponent(home()),{email});
export const setPassword=async password=>auth('user',{password},'PUT',await token());
export const fromHash=async()=>{const h=new URLSearchParams(location.hash.slice(1));if(!h.get('access_token'))return h.get('error_description')?{error:h.get('error_description')}:null;keep({access_token:h.get('access_token'),refresh_token:h.get('refresh_token'),expires_in:+h.get('expires_in')});history.replaceState(null,'',location.pathname);try{const u=await auth('user',null,'GET',h.get('access_token'));LS.set('session',{...session(),email:u.email})}catch{}return {type:h.get('type')}};
export async function logout(){if(demo){location.reload();return}try{await auth('logout',{}, 'POST',session()?.access_token)}catch{}LS.set('session',null)}
let refreshing=null;
async function token(){const s=session();if(!s)throw Object.assign(new Error('سجّل الدخول'),{auth:true});if(s.expires_at-60>Date.now()/1000)return s.access_token;
  /* قد يجدد تبويب آخر الجلسة في اللحظة نفسها، ورمز التجديد يُستخدم مرة واحدة */
  refreshing||=(navigator.locks?navigator.locks.request('erp-refresh',go):go()).finally(()=>refreshing=null);
  async function go(){const n=session();if(n&&n.expires_at-60>Date.now()/1000)return n.access_token;try{return keep(await auth('token?grant_type=refresh_token',{refresh_token:n.refresh_token})).access_token}catch(e){if(e.status===400||e.status===401){LS.set('session',null);e.auth=true}throw e}}
  return refreshing}
export async function rpc(fn,p={},tries=0){
  if(demo)return demo(fn,p);
  const c=cfg(),t=await token();const r=await fetch(c.url+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:c.key,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({p})});
  const j=await r.json().catch(()=>null);if(r.ok)return j;
  /* تعارض قفل بين عمليتين: القاعدة ألغت المعاملة كاملة، فالإعادة آمنة */
  if((j?.code==='40P01'||j?.code==='40001')&&tries<3){await new Promise(z=>setTimeout(z,80+Math.random()*200));return rpc(fn,p,tries+1)}
  const e=err(j,r.status);if(r.status===401){e.auth=true;LS.set('session',null)}throw e}
/* وضع التجربة: قاعدة PostgreSQL كاملة داخل المتصفح بملف setup.sql نفسه، وتُمسح بإغلاق الصفحة */
export async function startDemo(){
  const {PGlite}=await import(PGLITE);const db=new PGlite();const uid='00000000-0000-0000-0000-000000000001';
  await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now());insert into auth.users values('${uid}','demo@example.com');create function auth.uid() returns uuid language sql stable as $$ select '${uid}'::uuid $$;`);
  await db.exec(await (await fetch('db/setup.sql')).text());let q=Promise.resolve();
  demo=(fn,p)=>{const run=()=>db.query(`select public.${fn}($1::jsonb) r`,[JSON.stringify(p)]).then(x=>JSON.parse(JSON.stringify(x.rows[0].r)));const r=q.then(run,run);q=r.catch(()=>{});return r};
}
