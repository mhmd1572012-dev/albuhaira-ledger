/* بيانات النسخة التجريبية: أسماء وأرقام وهمية */
export async function seed(rpc){
  const c=(await rpc('create_company',{name:'مؤسسة النموذج التجارية',vat_no:'300000000000003',cr_no:'1010000000',me:'مستخدم تجريبي',address:{building:'1234',street:'شارع التجربة',district:'الحي النموذجي',city:'الرياض',postal:'12345'}})).id;
  const r=(f,p={})=>rpc(f,{company:c,...p});const M=await r('master'),A=k=>M.accounts.find(a=>a.code===k).id,T=M.today,D=n=>{const x=new Date(T+'T12:00:00Z');x.setUTCDate(x.getUTCDate()-n);return x.toISOString().slice(0,10)};
  const cc=[];for(const [code,name] of [['01','الفرع الرئيسي'],['02','الفرع الثاني']])cc.push((await r('save_cost_center',{code,name})).id);
  const cs=[];for(const [name,vat_no,credit_limit] of [['شركة الأفق للمقاولات','310000000000003',250000],['مؤسسة الواحة للنقل','311000000000003',90000],['عميل نقدي',null,null]])cs.push((await r('save_partner',{kind:'customer',name,vat_no,credit_limit,terms_days:30,phone:'0500000000'})).id);
  const sp=[];for(const name of ['شركة التوريد الأولى','مؤسسة الصيانة الحديثة'])sp.push((await r('save_partner',{kind:'supplier',name,vat_no:'312000000000003',terms_days:45})).id);
  const p=[];for(const [code,name,unit,track,sale_price,buy_price] of [['D','ديزل','لتر',true,2.1,1.5],['G91','بنزين 91','لتر',true,2.6,1.95],['TR','خدمة نقل','رحلة',false,350,null]])p.push((await r('save_product',{code,name,unit,track,sale_price,buy_price})).id);
  const L=(a,debit,credit,x={})=>({account:A(a),debit,credit,...x});
  await r('save_journal',{date:D(170),kind:'opening',memo:'رصيد افتتاحي',post:true,lines:[L('1102',400000,0),L('1101',20000,0),L('3101',0,420000)]});
  for(let m=5;m>=0;m--){const b=m*30;await r('save_invoice',{kind:'purchase',partner_id:sp[0],date:D(b+18),ext_no:'P-'+(100+m),post:true,lines:[{product_id:p[0],qty:30000,price:1.5},{product_id:p[1],qty:15000,price:1.95}]});
    for(const [k,q] of [[0,16000+m*700],[1,9000-m*400]])await r('save_invoice',{kind:'sale',partner_id:cs[k],date:D(b+12-k*3),post:true,override:true,lines:[{product_id:p[0],qty:q,price:2.1,cost_center_id:cc[k]},{product_id:p[1],qty:5000,price:2.6,cost_center_id:cc[k]},{product_id:p[2],qty:3+k,price:350,cost_center_id:cc[k]}]});
    await r('save_payment',{kind:'receipt',date:D(b+4),partner_id:cs[0],cash_account_id:A('1102'),amount:m===0?20000:42000,method:'transfer',memo:'دفعة',auto:true});await r('save_payment',{kind:'payment',date:D(b+3),partner_id:sp[0],cash_account_id:A('1102'),amount:70000,method:'transfer',auto:true});
    await r('save_journal',{date:D(b+2),memo:'رواتب الشهر',post:true,lines:[L('6101',9000,0,{cost_center:cc[0]}),L('6101',6000,0,{cost_center:cc[1]}),L('1102',0,15000)]});}
  await r('save_journal',{date:D(1),memo:'فاتورة كهرباء (مسودة للتجربة)',lines:[L('6103',850,0),L('2301',0,850)]});
  await r('bank_import',{account_id:A('1102'),lines:[{date:D(4),amount:20000,memo:'حوالة واردة',ref:'881'},{date:D(3),amount:-70000,memo:'حوالة صادرة',ref:'882'},{date:D(1),amount:-34.5,memo:'رسوم حوالات',ref:'883'}]});
}
