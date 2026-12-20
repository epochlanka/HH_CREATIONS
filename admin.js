{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const rs=n=>'Rs. '+(+n||0).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
const rs0=n=>'Rs. '+Math.round(+n||0).toLocaleString('en-LK');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fdate=s=>{if(!s)return'';const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})};
const ftime=s=>new Date(s).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const LOGO=new URL('img/logo-light.png',location.href).href;
const cfgJs=window.HH_CONFIG||{};
const sb=window.supabase&&cfgJs.supabaseUrl?.startsWith('https://')?window.supabase.createClient(cfgJs.supabaseUrl,cfgJs.supabaseAnonKey):null;

function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),2600)}
function sure(btn,label){ // two-tap confirm
 if(btn.dataset.sure==='1')return true;
 const old=btn.textContent;btn.dataset.sure='1';btn.textContent=label||'Tap again to confirm';
 setTimeout(()=>{btn.dataset.sure='';btn.textContent=old},3000);return false}
const waNum=p=>{let d=String(p||'').replace(/\D/g,'');if(d.startsWith('0'))d='94'+d.slice(1);else if(d.length===9)d='94'+d;return d};

let cfg={prefix:'HH-',delivery:500,bank:{bank:'Seylan Bank',acc:'038012546989120',branch:'Matale Branch',holder:'M D F HISHMA'}};
let products=[],offers=[],orders=[],invoices=[],reviews=[];
let draft=null;

// ================= navigation =================
const VIEWS=['dashboard','orders','invoices','products','offers','reviews','settings'];
function route(){
 const v=VIEWS.includes(location.hash.slice(1))?location.hash.slice(1):'dashboard';
 for(const n of VIEWS)$('v-'+n).hidden=n!==v;
 for(const a of document.querySelectorAll('#nav a'))if(a.dataset.v===v)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
 ({dashboard:drawDash,orders:drawOrders,invoices:drawInv,products:drawProducts,offers:drawOffers,reviews:drawReviews,settings:drawSettings})[v]();
 window.scrollTo(0,0);
}
addEventListener('hashchange',route);

// ================= dashboard =================
function drawDash(){
 const now=new Date(),m0=new Date(now.getFullYear(),now.getMonth(),1);
 const live=orders.filter(o=>o.status!=='cancelled');
 const month=live.filter(o=>new Date(o.created_at)>=m0);
 const newN=orders.filter(o=>o.status==='new').length;
 const due=invoices.filter(i=>i.status!=='paid').reduce((s,i)=>s+(+i.total||0),0);
 $('kpis').innerHTML=`
  <a class="kpi ${newN?'hot':''}" href="#orders" style="text-decoration:none;color:inherit"><b>${newN}</b><span>New orders to confirm</span></a>
  <div class="kpi"><b>${month.length}</b><span>Orders this month</span></div>
  <div class="kpi"><b>${rs0(month.reduce((s,o)=>s+(+o.total||0),0))}</b><span>Ordered this month</span></div>
  <a class="kpi due" href="#invoices" style="text-decoration:none;color:inherit" data-inv="list"><b>${rs0(due)}</b><span>Unpaid invoices</span></a>`;
 const ok=reviews.filter(r=>r.approved),wait=reviews.length-ok.length;
 if(reviews.length)$('kpis').insertAdjacentHTML('beforeend',`<a class="kpi" href="#reviews" style="text-decoration:none;color:inherit"><b>${ok.length?(ok.reduce((s,r)=>s+r.rating,0)/ok.length).toFixed(1)+' ★':'–'}</b><span>${ok.length} review${ok.length===1?'':'s'} on the website${wait?' · '+wait+' waiting':''}</span></a>`);
 const last=orders.slice(0,6);
 $('dashOrders').innerHTML=last.length?last.map(o=>`<div class="mini"><div><b>${esc(o.no)}</b> · ${esc(o.name)}<small>${esc(ftime(o.created_at))} · ${o.units} item${o.units===1?'':'s'}</small></div><div style="text-align:right">${rs0(o.total)}<br><span class="pill ${o.status}">${label(o.status)}</span></div></div>`).join('')
  :'<div class="empty">No orders yet. Orders placed on the website show up here.</div>';
 const tally={};for(const o of month)for(const l of o.items||[])tally[l.name]=(tally[l.name]||0)+(+l.qty||0);
 const top=Object.entries(tally).sort((a,b)=>b[1]-a[1]).slice(0,6),mx=top[0]?.[1]||1;
 $('dashTop').innerHTML=top.length?`<div class="bars">${top.map(([n,q])=>`<div class="b"><span>${esc(n)}</span><b>${q}</b><i style="width:${Math.max(4,q/mx*100)}%"></i></div>`).join('')}</div>`
  :'<div class="empty">Nothing sold yet this month.</div>';
}
$('kpis').addEventListener('click',e=>{if(e.target.closest('[data-inv]'))setTimeout(()=>showInv('list'))});

// ================= orders =================
const STAT=['new','confirmed','paid','delivered','cancelled'];
const label=s=>({new:'New',confirmed:'Confirmed',paid:'Paid',delivered:'Delivered',cancelled:'Cancelled'})[s]||s;
let oFilter='open';
function drawChips(){
 const c={all:orders.length,open:orders.filter(o=>!['delivered','cancelled'].includes(o.status)).length};
 for(const s of STAT)c[s]=orders.filter(o=>o.status===s).length;
 const keys=[['open','Open'],['new','New'],['confirmed','Confirmed'],['paid','Paid'],['delivered','Delivered'],['cancelled','Cancelled'],['all','All']];
 $('oChips').innerHTML=keys.map(([k,n])=>`<button data-f="${k}" aria-pressed="${oFilter===k}">${n} (${c[k]})</button>`).join('');
}
function drawOrders(){
 drawChips();
 const q=$('oSearch').value.toLowerCase().trim();
 const rows=orders.filter(o=>(oFilter==='all'||(oFilter==='open'?!['delivered','cancelled'].includes(o.status):o.status===oFilter))
  &&(!q||[o.no,o.name,o.phone].join(' ').toLowerCase().includes(q)));
 $('oList').innerHTML=rows.length?rows.map(o=>{
  const inv=o.invoice_id&&invoices.find(i=>i.id===o.invoice_id);
  const msg=`Hello ${o.name}, thank you for your H&H Creations order ${o.no}. `;
  return `<article class="ord ${o.status==='new'?'is-new':''}" data-id="${o.id}">
  <div class="who"><h3>${esc(o.no)} <span class="pill ${o.status}">${label(o.status)}</span></h3><div class="when">${esc(ftime(o.created_at))}</div>
   <div style="margin-top:6px"><b>${esc(o.name)}</b></div><div>${esc(o.phone)}</div><div>${esc(o.addr).replace(/\n/g,'<br>')}</div>
   ${o.note?`<div class="note">“${esc(o.note)}”</div>`:''}</div>
  <ul>${(o.items||[]).map(l=>`<li><span>${l.qty} × ${esc(l.name)}</span><span>${rs0(l.amount)}</span></li>`).join('')}
   ${+o.discount?`<li class="d"><span>${esc(o.offer_title||'Offer')}</span><span>− ${rs0(o.discount)}</span></li>`:''}
   <li><span>Delivery</span><span>${o.delivery==null?'To quote (bulk)':rs0(o.delivery)}</span></li>
   <li class="t"><span>Total</span><span>${rs0(o.total)}${o.delivery==null?' + delivery':''}</span></li></ul>
  <div class="ctl">
   <label for="st_${o.id}" style="margin:0">Status</label>
   <select id="st_${o.id}" data-a="status">${STAT.map(s=>`<option value="${s}" ${s===o.status?'selected':''}>${label(s)}</option>`).join('')}</select>
   <div class="acts">
    <a class="btn sm wa" href="https://wa.me/${waNum(o.phone)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a>
    ${inv?`<button class="btn sm" data-a="openInv">Invoice ${esc(inv.no)}</button>`:`<button class="btn sm" data-a="mkInv">Make invoice</button>`}
    <button class="btn sm danger" data-a="del">Delete</button>
   </div>
   <textarea data-a="note" rows="1" placeholder="Private note (only admins see this)" aria-label="Private note for ${esc(o.no)}">${esc(o.admin_note||'')}</textarea>
  </div></article>`}).join('')
  :`<div class="empty">${orders.length?'No orders match.':'No orders yet. When a customer presses “Place order” on the website, it appears here straight away.'}</div>`;
}
$('oChips').addEventListener('click',e=>{const f=e.target.dataset.f;if(f){oFilter=f;drawOrders()}});
$('oSearch').oninput=drawOrders;
async function updOrder(id,patch){
 const {error}=await sb.from('orders').update(patch).eq('id',id);
 if(error){toast('Could not update: '+error.message);return false}
 Object.assign(orders.find(o=>o.id===id)||{},patch);countNew();return true}
$('oList').addEventListener('change',async e=>{
 const a=e.target.dataset.a,id=e.target.closest('.ord')?.dataset.id;if(!id)return;
 if(a==='status'&&await updOrder(id,{status:e.target.value})){toast('Order marked '+label(e.target.value).toLowerCase());drawOrders()}
 if(a==='note'&&await updOrder(id,{admin_note:e.target.value.trim()||null}))toast('Note saved');
});
$('oList').addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;const id=b.closest('.ord').dataset.id;const o=orders.find(x=>x.id===id);if(!o)return;
 if(b.dataset.a==='mkInv'){
  draft={...blank(),name:o.name,phone:o.phone,addr:o.addr,orderId:o.id,
   items:(o.items||[]).map(l=>({name:l.name,qty:l.qty,price:+l.price})),delivery:+o.delivery||0,discount:+o.discount||0,
   status:o.status==='paid'||o.status==='delivered'?'paid':'unpaid',note:o.note?'Customer note: '+o.note:''};
  location.hash='invoices';showInv('new');fillForm();
  $('status').textContent='Made from order '+o.no+(o.delivery==null?'. Add the delivery fee for this bulk order':'')+'. Press Save invoice to keep it.';
 }
 if(b.dataset.a==='openInv'){const inv=invoices.find(i=>i.id===o.invoice_id);if(inv){draft=JSON.parse(JSON.stringify(inv));location.hash='invoices';showInv('new');fillForm()}}
 if(b.dataset.a==='del'){
  if(!sure(b,'Tap again to delete'))return;
  const {error}=await sb.from('orders').delete().eq('id',id);
  if(error)return toast('Could not delete: '+error.message);
  orders=orders.filter(x=>x.id!==id);countNew();drawOrders();toast('Deleted '+o.no);
 }
});
function countNew(){
 const n=orders.filter(o=>o.status==='new').length;
 $('newCnt').textContent=n;$('newCnt').hidden=!n;
 document.title=(n?'('+n+') ':'')+'H&H admin';
}
async function loadOrders(){
 const {data,error}=await sb.from('orders').select('*').order('created_at',{ascending:false}).limit(500);
 if(error){toast('Could not load orders: '+error.message);return}
 orders=data;countNew();
}
let chan;
function listen(){
 chan=sb.channel('orders-feed').on('postgres_changes',{event:'*',schema:'public',table:'orders'},p=>{
  if(p.eventType==='INSERT'){orders.unshift(p.new);toast('New order '+p.new.no+' from '+p.new.name);ding()}
  else if(p.eventType==='UPDATE'){const i=orders.findIndex(o=>o.id===p.new.id);if(i>=0)orders[i]=p.new}
  else if(p.eventType==='DELETE'){orders=orders.filter(o=>o.id!==p.old.id)}
  countNew();refresh();
 }).on('postgres_changes',{event:'INSERT',schema:'public',table:'reviews'},p=>{reviews.unshift(p.new);countReviews();toast('New review from '+p.new.name);if(location.hash==='#reviews')drawReviews()})
 .subscribe(s=>{$('live').classList.toggle('off',s!=='SUBSCRIBED');$('live').textContent=s==='SUBSCRIBED'?'Live: new orders appear by themselves':'Not live. Reload to see new orders'});
}
function refresh(){const v=location.hash.slice(1)||'dashboard';if(v==='orders'){if(!document.activeElement?.closest('.ord'))drawOrders();else drawChips()}else if(v==='dashboard')drawDash()}
function ding(){try{const c=new AudioContext(),o=c.createOscillator(),g=c.createGain();o.frequency.value=880;g.gain.setValueAtTime(.15,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.6);o.connect(g).connect(c.destination);o.start();o.stop(c.currentTime+.6)}catch(e){}}

// ================= invoices =================
function showInv(v){$('iNewView').hidden=v!=='new';$('iListView').hidden=v!=='list';$('iNewTab').setAttribute('aria-pressed',v==='new');$('iListTab').setAttribute('aria-pressed',v==='list');if(v==='list')drawHist()}
$('iNewTab').onclick=()=>showInv('new');$('iListTab').onclick=()=>showInv('list');
function drawInv(){if(!draft)draft=blank();fillForm()}
function nextNo(){let m=0;for(const i of invoices){const n=parseInt(String(i.no).replace(/\D/g,''));if(n>m)m=n}return cfg.prefix+String(m+1).padStart(4,'0')}
function blank(){const p=products[0]||{name:'',price:0};return{id:null,no:nextNo(),date:today(),name:'',phone:'',addr:'',items:[{name:p.name,qty:1,price:+p.price}],delivery:cfg.delivery,discount:0,status:'unpaid',note:''}}
const sub=d=>d.items.reduce((s,i)=>s+(+i.qty||0)*(+i.price||0),0);
const total=d=>Math.max(0,sub(d)+(+d.delivery||0)-(+d.discount||0));
const F={cName:'name',cPhone:'phone',cAddr:'addr',iNo:'no',iDate:'date',iDel:'delivery',iDisc:'discount',iPaid:'status',iNote:'note'};
function fillForm(){for(const k in F)$(k).value=draft[F[k]]??'';drawItems();drawPaper()}
function drawItems(){
 $('plist').innerHTML=products.map(p=>`<option>${esc(p.name)}</option>`).join('');
 $('items').innerHTML=draft.items.map((it,i)=>`<div class="it" data-i="${i}">
  <div class="pn"><label for="pn${i}">Product</label><input id="pn${i}" list="plist" data-f="name" value="${esc(it.name)}"></div>
  <div><label for="pq${i}">Qty</label><input id="pq${i}" type="number" min="1" data-f="qty" value="${esc(it.qty)}"></div>
  <div><label for="pp${i}">Price (Rs.)</label><input id="pp${i}" type="number" min="0" step="5" data-f="price" value="${esc(it.price)}"></div>
  <button class="x" data-del="${i}" aria-label="Remove item">✕</button></div>`).join('');
}
function drawPaper(){
 const d=draft,b=cfg.bank||{};
 $('paper').innerHTML=`<div class="ph"><img src="${LOGO}" alt="H&amp;H Creations"><div class="tt"><b>INVOICE</b><span>No. ${esc(d.no)}</span><span>${esc(fdate(d.date))}</span><span class="stamp ${d.status==='paid'?'':'un'}">${d.status==='paid'?'PAID':'UNPAID'}</span></div></div>
 <div class="pb"><div class="meta"><div><div class="lb">Billed to</div><div><b>${esc(d.name)||'&nbsp;'}</b></div><div>${esc(d.addr).replace(/\n/g,'<br>')}</div><div>${esc(d.phone)}</div></div>
 <div style="text-align:right"><div class="lb">From</div><div><b>H&amp;H Creations</b></div><div>Handmade candles</div><div>WhatsApp +94 77 862 7938</div></div></div>
 <table><thead><tr><th>Description</th><th class="r">Price</th><th class="r">Qty</th><th class="r">Amount</th></tr></thead><tbody>
 ${d.items.filter(i=>i.name||+i.price).map(i=>`<tr><td>${esc(i.name)}</td><td class="r">${rs(i.price)}</td><td class="r">${esc(i.qty)}</td><td class="r">${rs((+i.qty||0)*(+i.price||0))}</td></tr>`).join('')}
 ${+d.delivery?`<tr><td>Delivery fee</td><td class="r">${rs(d.delivery)}</td><td class="r">1</td><td class="r">${rs(d.delivery)}</td></tr>`:''}
 </tbody></table>
 <div class="tot"><div><span>Subtotal</span><span>${rs(sub(d))}</span></div>${+d.delivery?`<div><span>Delivery</span><span>${rs(d.delivery)}</span></div>`:''}${+d.discount?`<div><span>Discount</span><span>− ${rs(d.discount)}</span></div>`:''}<div class="g"><span>Total</span><span>${rs(total(d))}</span></div></div>
 <div class="bank"><div class="lb">Payment details</div><dl><dt>Bank</dt><dd>${esc(b.bank)}</dd><dt>Account no.</dt><dd>${esc(b.acc)}</dd><dt>Branch</dt><dd>${esc(b.branch)}</dd><dt>Account holder</dt><dd>${esc(b.holder)}</dd></dl></div>
 ${d.note?`<div class="note">${esc(d.note).replace(/\n/g,'<br>')}</div>`:''}
 <div class="ty">THANK YOU FOR YOUR ORDER</div></div>`;
}
$('iNewView').addEventListener('input',e=>{
 const t=e.target;
 if(t.id in F){draft[F[t.id]]=t.value;drawPaper();return}
 const row=t.closest('.it');
 if(row){const it=draft.items[+row.dataset.i],f=t.dataset.f;it[f]=t.value;
  if(f==='name'){const p=products.find(p=>p.name===t.value);if(p){it.price=+p.price;row.querySelector('[data-f=price]').value=+p.price}}
  drawPaper()}
});
$('items').addEventListener('click',e=>{const i=e.target.dataset.del;if(i==null)return;draft.items.splice(+i,1);if(!draft.items.length)draft.items.push({name:'',qty:1,price:0});drawItems();drawPaper()});
$('addItem').onclick=()=>{const p=products[0]||{name:'',price:0};draft.items.push({name:p.name,qty:1,price:+p.price});drawItems();drawPaper();$('pn'+(draft.items.length-1)).focus()};
$('bClear').onclick=()=>{draft=blank();fillForm();$('status').textContent='';$('cName').focus()};
const COLS=['id','no','date','name','phone','addr','items','delivery','discount','status','note','total'];
$('bSave').onclick=async()=>{
 if(!draft.name.trim()){$('status').textContent='Add the customer name first.';$('cName').focus();return}
 if(invoices.some(x=>x.no===draft.no&&x.id!==draft.id)){$('status').textContent='Invoice no. '+draft.no+' is already used. Change it before saving.';return}
 draft.id=draft.id||uid();
 const inv={...draft,items:draft.items.map(i=>({name:i.name,qty:+i.qty||0,price:+i.price||0})),delivery:+draft.delivery||0,discount:+draft.discount||0,total:total(draft)};
 const {error}=await sb.from('invoices').upsert(Object.fromEntries(COLS.map(k=>[k,inv[k]??null])));
 if(error){$('status').textContent='Could not save: '+error.message;return}
 if(draft.orderId){await updOrder(draft.orderId,{invoice_id:inv.id});delete draft.orderId}
 await loadInvoices();$('status').textContent='Saved '+inv.no+'.';toast('Invoice saved');
};
async function canvasOf(){const el=$('paper');return html2canvas(el,{scale:2,backgroundColor:'#ffffff',width:el.offsetWidth,windowWidth:820,useCORS:true})}
function offer(filename,data){const url=URL.createObjectURL(data);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);toast('Downloaded '+filename)}
const fname=ext=>('Invoice '+draft.no+(draft.name?' - '+draft.name:'')).replace(/[\\/:*?"<>|]/g,'')+'.'+ext;
async function withWide(fn){const p=$('paper');const w=p.style.width;p.style.width='760px';try{return await fn()}finally{p.style.width=w}}
$('bPdf').onclick=()=>withWide(async()=>{
 if(!window.jspdf||!window.html2canvas){$('status').textContent='PDF tools are still loading. Try again in a moment.';return}
 $('status').textContent='Making PDF…';
 const c=await canvasOf();const pdf=new jspdf.jsPDF({unit:'mm',format:'a4'});
 const W=190,H=c.height*W/c.width;pdf.addImage(c.toDataURL('image/jpeg',.92),'JPEG',10,10,W,Math.min(H,277));
 $('status').textContent='';offer(fname('pdf'),pdf.output('blob'));
});
$('bPng').onclick=()=>withWide(async()=>{
 if(!window.html2canvas){$('status').textContent='Image tools are still loading. Try again in a moment.';return}
 const c=await canvasOf();offer(fname('png'),await new Promise(r=>c.toBlob(r,'image/png')));
});
function asText(d){
 const b=cfg.bank||{};
 const L=['*H&H Creations — Invoice '+d.no+'*','Date: '+fdate(d.date),'Customer: '+d.name+(d.phone?' ('+d.phone+')':''),''];
 for(const i of d.items)if(i.name)L.push(i.name+' × '+i.qty+' = '+rs(i.qty*i.price));
 if(+d.delivery)L.push('Delivery fee = '+rs(d.delivery));
 if(+d.discount)L.push('Discount = − '+rs(d.discount));
 L.push('*Total: '+rs(total(d))+'*','','Payment details:','Bank: '+b.bank,'Acc no: '+b.acc,'Branch: '+b.branch,'Acc holder: '+b.holder);
 if(d.note)L.push('',d.note);
 L.push('','Thank you for your order!');return L.join('\n')}
$('bCopy').onclick=async()=>{try{await navigator.clipboard.writeText(asText(draft));toast('Copied. Paste it into WhatsApp')}catch(e){$('status').textContent='Copy was blocked by the browser.'}};
function drawHist(){
 const q=$('iSearch').value.toLowerCase().trim(),f=$('iFilter').value;
 const rows=invoices.filter(i=>(!f||i.status===f)&&(!q||[i.no,i.name,i.phone].join(' ').toLowerCase().includes(q)));
 const paid=invoices.filter(i=>i.status==='paid').reduce((s,i)=>s+(+i.total||0),0),due=invoices.filter(i=>i.status!=='paid').reduce((s,i)=>s+(+i.total||0),0);
 $('iList').innerHTML=`<div class="ikpis"><div><b>${invoices.length}</b><span>Invoices</span></div><div><b>${rs0(paid)}</b><span>Received</span></div><div class="due"><b>${rs0(due)}</b><span>Still to collect</span></div></div>`+
 (rows.length?`<table class="list"><thead><tr><th>No.</th><th>Date</th><th>Customer</th><th class="r">Total</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(i=>`<tr data-id="${esc(i.id)}"><td>${esc(i.no)}</td><td>${esc(fdate(i.date))}</td><td>${esc(i.name)}${i.phone?'<br><small>'+esc(i.phone)+'</small>':''}</td><td class="r">${rs(i.total)}</td><td><span class="pill ${i.status==='paid'?'paid':'unpaid'}">${i.status==='paid'?'Paid':'Unpaid'}</span></td><td><button class="x" data-a="open">Open</button> <button class="x" data-a="toggle">Mark ${i.status==='paid'?'unpaid':'paid'}</button> <button class="x" data-a="del">Delete</button></td></tr>`).join('')}</tbody></table>`
  :`<div class="empty">${invoices.length?'No invoices match.':'No saved invoices yet.'}</div>`);
}
$('iSearch').oninput=drawHist;$('iFilter').onchange=drawHist;
$('iList').addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;const id=b.closest('tr').dataset.id;const inv=invoices.find(i=>i.id===id);if(!inv)return;
 if(b.dataset.a==='open'){draft=JSON.parse(JSON.stringify(inv));fillForm();showInv('new');$('status').textContent='Editing '+inv.no+'. Press Save invoice to keep changes.'}
 if(b.dataset.a==='toggle'){const {error}=await sb.from('invoices').update({status:inv.status==='paid'?'unpaid':'paid'}).eq('id',id);if(error)toast('Could not update');else await loadInvoices()}
 if(b.dataset.a==='del'){if(!sure(b,'Tap again to delete'))return;const {error}=await sb.from('invoices').delete().eq('id',id);if(error)toast('Could not delete');else{toast('Deleted '+inv.no);await loadInvoices()}}
});
async function loadInvoices(){
 const {data,error}=await sb.from('invoices').select('*').order('date',{ascending:false}).order('no',{ascending:false});
 if(error){toast('Could not load invoices: '+error.message);return}
 invoices=data;if(!$('iListView').hidden)drawHist();
}

// ================= products =================
function drawProducts(){
 $('pList').innerHTML=products.length?products.map(p=>`<article class="pcard ${p.active?'':'off'}" data-id="${esc(p.id)}">
  <div class="im">${p.image_url?`<img src="${esc(p.image_url)}" alt="" loading="lazy" style="object-position:${esc(p.image_pos)}">`:''}${p.tag?`<span class="tg">${esc(p.tag)}</span>`:''}${p.active?'':'<span class="hid">Hidden</span>'}</div>
  <div class="bd"><h3>${esc(p.name)}</h3>
   <div class="pr">${(d=>d?`<b class="now">${rs0(d.now)}</b> <s>${rs0(p.price)}</s> <span class="offtag">${esc(d.label)}</span>`:`<b>${rs0(p.price)}</b>`)(dealOf(p))}</div>
   <div class="acts"><button class="btn sm" data-a="edit">Edit</button><button class="btn sm" data-a="vis">${p.active?'Hide':'Show'}</button></div></div></article>`).join('')
  :'<div class="empty">No products yet.</div>';
}
async function loadProducts(){
 const {data,error}=await sb.from('products').select('*').order('sort').order('name');
 if(error){toast('Could not load products: '+error.message);return}
 products=data;
}
let editing=null,newImage=null;
function openProduct(p){
 editing=p;newImage=null;
 $('pTitle').textContent=p?'Edit product':'New product';
 $('pName').value=p?.name||'';$('pDesc').value=p?.description||'';$('pPrice').value=p?.price??'';
 $('pB2').value=p?.bulk200??'';$('pB5').value=p?.bulk500??'';$('pTag').value=p?.tag||'';
 $('pSort').value=p?.sort??((products.at(-1)?.sort||0)+10);$('pActive').checked=p?p.active:true;
 $('pPos').value=['50% 20%','50% 50%','50% 80%'].includes(p?.image_pos)?p.image_pos:'50% 50%';
 $('pImg').src=p?.image_url||LOGO;$('pImg').style.objectPosition=$('pPos').value;
 $('pFile').value='';$('pErr').textContent='';$('pDel').hidden=!p;
 $('pDlg').showModal();
}
$('pAdd').onclick=()=>openProduct(null);
$('pCancel').onclick=()=>$('pDlg').close();
$('pPos').onchange=()=>$('pImg').style.objectPosition=$('pPos').value;
$('pList').addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;const p=products.find(x=>x.id===b.closest('.pcard').dataset.id);if(!p)return;
 if(b.dataset.a==='edit')openProduct(p);
 if(b.dataset.a==='vis'){const {error}=await sb.from('products').update({active:!p.active}).eq('id',p.id);if(error)return toast('Could not update: '+error.message);p.active=!p.active;drawProducts();toast(p.active?'Now showing on the website':'Hidden from the website')}
});
// shrink photos in the browser before upload
async function shrink(file){
 const img=await createImageBitmap(file);const max=1400,s=Math.min(1,max/Math.max(img.width,img.height));
 const c=document.createElement('canvas');c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);
 return new Promise(r=>c.toBlob(r,'image/jpeg',.85));
}
$('pFile').onchange=async()=>{
 const f=$('pFile').files[0];if(!f)return;
 if(!/^image\/(jpeg|png|webp)$/.test(f.type)){$('pErr').textContent='Choose a JPG, PNG or WebP photo.';$('pFile').value='';return}
 try{newImage=await shrink(f);$('pImg').src=URL.createObjectURL(newImage);$('pErr').textContent=''}
 catch(e){$('pErr').textContent='Could not read that photo. Try another one.';newImage=null}
};
const slug=s=>(s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,30)||'candle')+'-'+Math.random().toString(36).slice(2,6);
const num=v=>v===''||v==null?null:+v;
$('pForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const btn=$('pSave');btn.disabled=true;btn.textContent='Saving…';$('pErr').textContent='';
 try{
  const id=editing?.id||slug($('pName').value);
  let image_url=editing?.image_url||null;
  if(newImage){
   const path=id+'-'+Date.now()+'.jpg';
   const {error}=await sb.storage.from('product-images').upload(path,newImage,{contentType:'image/jpeg',cacheControl:'31536000'});
   if(error)throw new Error('Photo upload failed: '+error.message);
   image_url=sb.storage.from('product-images').getPublicUrl(path).data.publicUrl;
  }
  if(!image_url)throw new Error('Add a photo of the product.');
  const row={id,name:$('pName').value.trim(),description:$('pDesc').value.trim(),price:+$('pPrice').value,bulk200:num($('pB2').value),bulk500:num($('pB5').value),
   tag:$('pTag').value.trim()||null,sort:+$('pSort').value||0,active:$('pActive').checked,image_url,image_pos:$('pPos').value};
  if(row.bulk500!=null&&row.bulk200==null)throw new Error('Add the 200+ price too, or leave both bulk prices empty.');
  const {error}=editing?await sb.from('products').update(row).eq('id',id):await sb.from('products').insert(row);
  if(error)throw new Error(error.message);
  await loadProducts();drawProducts();$('pDlg').close();toast(editing?'Product saved':'Product added to the website');
 }catch(err){$('pErr').textContent=err.message}
 finally{btn.disabled=false;btn.textContent='Save product'}
});
$('pDel').onclick=async()=>{
 if(!sure($('pDel'),'Tap again: delete for good'))return;
 const {error}=await sb.from('products').delete().eq('id',editing.id);
 if(error)return $('pErr').textContent='Could not delete: '+error.message;
 await Promise.all([loadProducts(),loadOffers()]);drawProducts();$('pDlg').close();toast('Product deleted');
};

// ================= offers =================
// the offer a customer sees on this product's card (same rule as the website)
function dealOf(p){
 let best=null;
 for(const o of offers){
  if(!offerOn(o)||o.code||+o.min_total>+p.price)continue;
  if(o.product_id?o.product_id!==p.id:o.kind!=='percent')continue;
  const off=o.kind==='percent'?Math.round(p.price*o.value/100):Math.min(+o.value,+p.price);
  if(!best||off>best.off)best={off,now:p.price-off,label:o.kind==='percent'?(+o.value)+'% off':rs0(off)+' off'};
 }
 return best}
const offerOn=o=>o.active&&(!o.starts_on||o.starts_on<=today())&&(!o.ends_on||o.ends_on>=today());
function offerState(o){
 if(!o.active)return['Off','st-off'];
 if(o.starts_on&&o.starts_on>today())return['Scheduled','st-sched'];
 if(o.ends_on&&o.ends_on<today())return['Ended','st-off'];
 return['Live','st-live']}
function offerPrice(o){ // what the customer pays, for an offer on one candle
 const p=o.product_id&&products.find(x=>x.id===o.product_id);if(!p)return'';
 const off=o.kind==='percent'?Math.round(p.price*o.value/100):Math.min(+o.value,+p.price);
 return `<small>${rs0(p.price)} → <b>${rs0(p.price-off)}</b></small>`}
function drawOffers(){
 $('fList').innerHTML=offers.length?`<table class="list otable"><thead><tr><th>Offer</th><th class="r">Discount</th><th>Applies to</th><th>Code</th><th>Dates</th><th>Status</th><th></th></tr></thead><tbody>${offers.map(o=>{
  const pn=o.product_id?products.find(p=>p.id===o.product_id)?.name:null;const [st,cls]=offerState(o);
  return `<tr data-id="${o.id}">
   <td><b>${esc(o.title)}</b>${o.description?`<small>${esc(o.description)}</small>`:''}</td>
   <td class="r"><b class="disc">${o.kind==='percent'?(+o.value)+'%':rs0(o.value)}</b><small>${o.kind==='percent'?'off':o.product_id?'off each':'off the order'}</small></td>
   <td>${pn?esc(pn)+offerPrice(o):o.kind==='percent'?'Every candle':'Whole order'}${+o.min_total?`<small>When they spend ${rs0(o.min_total)}+</small>`:''}</td>
   <td>${o.code?`<span class="code">${esc(o.code)}</span>`:'<small>None: shown on the website</small>'}</td>
   <td><small>${o.starts_on||o.ends_on?(o.starts_on?fdate(o.starts_on):'Now')+' to '+(o.ends_on?fdate(o.ends_on):'no end'):'No end date'}</small></td>
   <td><span class="pill ${cls}">${st}</span></td>
   <td class="r"><button class="btn sm" data-a="toggle">${o.active?'Turn off':'Turn on'}</button> <button class="btn sm" data-a="edit">Edit</button></td></tr>`}).join('')}</tbody></table>`
  :'<div class="empty">No offers yet. Press “Create offer” to run a sale on one candle, every candle, or the whole order.</div>';
}
async function loadOffers(){
 const {data,error}=await sb.from('offers').select('*').order('created_at',{ascending:false});
 if(error){toast('Could not load offers: '+error.message);return}
 offers=data;
}
let editingOffer=null;
function openOffer(o){
 editingOffer=o;
 $('fTitle').textContent=o?'Edit offer':'New offer';
 $('fProd').innerHTML='<option value="">Whole order</option>'+products.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
 $('fName').value=o?.title||'';$('fDesc').value=o?.description||'';$('fKind').value=o?.kind||'percent';$('fValue').value=o?.value??'';
 $('fMin').value=o?.min_total??0;$('fProd').value=o?.product_id||'';$('fCode').value=o?.code||'';$('fActive').checked=o?o.active:true;
 $('fStart').value=o?.starts_on||'';$('fEnd').value=o?.ends_on||'';$('fErr').textContent='';$('fDel').hidden=!o;fPreview();
 $('fDlg').showModal();
}
$('fAdd').onclick=()=>openOffer(null);
function fPreview(){
 const p=products.find(x=>x.id===$('fProd').value),v=+$('fValue').value,k=$('fKind').value;
 if(!v){$('fPreview').textContent='';return}
 if(p){const off=k==='percent'?Math.round(p.price*v/100):Math.min(v,+p.price);$('fPreview').textContent='Customers pay '+rs0(p.price-off)+' instead of '+rs0(p.price)+' for each one.'}
 else $('fPreview').textContent=k==='percent'?v+'% off every candle in the basket.':rs0(v)+' off the whole order, once.';
}
for(const id of['fKind','fValue','fProd'])$(id).addEventListener('input',fPreview);
$('fCancel').onclick=()=>$('fDlg').close();
$('fCode').oninput=()=>{$('fCode').value=$('fCode').value.toUpperCase().replace(/[^A-Z0-9_-]/g,'')};
$('fList').addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;const o=offers.find(x=>x.id===b.closest('tr').dataset.id);if(!o)return;
 if(b.dataset.a==='edit')openOffer(o);
 if(b.dataset.a==='toggle'){const {error}=await sb.from('offers').update({active:!o.active}).eq('id',o.id);if(error)return toast('Could not update: '+error.message);o.active=!o.active;drawOffers();toast(o.active?'Offer turned on':'Offer turned off')}
});
$('fForm').addEventListener('submit',async e=>{
 e.preventDefault();$('fErr').textContent='';
 const row={title:$('fName').value.trim(),description:$('fDesc').value.trim(),kind:$('fKind').value,value:+$('fValue').value,min_total:+$('fMin').value||0,
  product_id:$('fProd').value||null,code:$('fCode').value.trim()||null,active:$('fActive').checked,starts_on:$('fStart').value||null,ends_on:$('fEnd').value||null};
 if(row.kind==='percent'&&row.value>100)return $('fErr').textContent='A percent discount can be at most 100.';
 if(row.code&&row.code.length<3)return $('fErr').textContent='Make the code at least 3 letters or numbers.';
 if(row.starts_on&&row.ends_on&&row.ends_on<row.starts_on)return $('fErr').textContent='The end date is before the start date.';
 const {error}=editingOffer?await sb.from('offers').update(row).eq('id',editingOffer.id):await sb.from('offers').insert(row);
 if(error)return $('fErr').textContent=/duplicate|unique/.test(error.message)?'Another offer already uses that code.':'Could not save: '+error.message;
 await loadOffers();drawOffers();$('fDlg').close();toast('Offer saved');
});
$('fDel').onclick=async()=>{
 if(!sure($('fDel'),'Tap again to delete'))return;
 const {error}=await sb.from('offers').delete().eq('id',editingOffer.id);
 if(error)return $('fErr').textContent='Could not delete: '+error.message;
 await loadOffers();drawOffers();$('fDlg').close();toast('Offer deleted');
};

// ================= reviews =================
let rFilter='pending';
const stars=n=>'★'.repeat(n)+'<span class="e">'+'★'.repeat(5-n)+'</span>';
function countReviews(){const n=reviews.filter(r=>!r.approved).length;$('rvCnt').textContent=n;$('rvCnt').hidden=!n}
function drawReviews(){
 const pend=reviews.filter(r=>!r.approved).length,shown=reviews.length-pend;
 $('rChips').innerHTML=[['pending','Waiting for approval ('+pend+')'],['approved','On the website ('+shown+')'],['all','All ('+reviews.length+')']]
  .map(([k,n])=>`<button data-f="${k}" aria-pressed="${rFilter===k}">${n}</button>`).join('');
 const rows=reviews.filter(r=>rFilter==='all'||(rFilter==='pending'?!r.approved:r.approved));
 $('rList').innerHTML=rows.length?rows.map(r=>{const p=r.product_id&&products.find(x=>x.id===r.product_id);
  return `<article class="rv ${r.approved?'':'is-new'}" data-id="${r.id}">
   <div class="rv-top"><span class="rstars">${stars(r.rating)}</span>${r.verified?`<span class="pill st-live" title="Matched order ${esc(r.order_no||'')} and its phone number">✓ Verified buyer · ${esc(r.order_no||'')}</span>`:''}<span class="sp"></span><span class="pill ${r.approved?'st-live':'new'}">${r.approved?'On website':'Waiting'}</span></div>
   <div class="rv-body">${r.photo_url?`<a class="rv-ph" href="${esc(r.photo_url)}" target="_blank" rel="noopener" title="Open the photo"><img src="${esc(r.photo_url)}" alt="Candle photo from ${esc(r.name)}" loading="lazy"></a>`:''}
    <div><blockquote>${esc(r.comment)}</blockquote>
    <small><b>${esc(r.name)}</b>${p?' · '+esc(p.name):''} · ${esc(ftime(r.created_at))}</small></div></div>
   <div class="acts">${r.approved?'<button class="btn sm" data-a="hide">Hide from website</button>':'<button class="btn sm pri" data-a="ok">Approve</button>'}${r.photo_url?'<button class="btn sm" data-a="rmpic">Remove photo</button>':''}<button class="btn sm danger" data-a="del">Delete</button></div></article>`}).join('')
  :`<div class="empty">${rFilter==='pending'?'No reviews waiting. New reviews from customers appear here.':'No reviews here yet.'}</div>`;
}
$('rChips').addEventListener('click',e=>{const f=e.target.dataset.f;if(f){rFilter=f;drawReviews()}});
$('rList').addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;const id=b.closest('.rv').dataset.id;const r=reviews.find(x=>x.id===id);if(!r)return;
 if(b.dataset.a==='ok'||b.dataset.a==='hide'){
  const approved=b.dataset.a==='ok';
  const {error}=await sb.from('reviews').update({approved}).eq('id',id);
  if(error)return toast('Could not update: '+error.message);
  r.approved=approved;countReviews();drawReviews();toast(approved?'Review is now on the website':'Review hidden from the website');
 }
 if(b.dataset.a==='del'){
  if(!sure(b,'Tap again to delete'))return;
  const {error}=await sb.from('reviews').delete().eq('id',id);
  if(error)return toast('Could not delete: '+error.message);
  await dropPhoto(r.photo_url);
  reviews=reviews.filter(x=>x.id!==id);countReviews();drawReviews();toast('Review deleted');
 }
 if(b.dataset.a==='rmpic'){
  if(!sure(b,'Tap again to remove'))return;
  const {error}=await sb.from('reviews').update({photo_url:null}).eq('id',id);
  if(error)return toast('Could not update: '+error.message);
  await dropPhoto(r.photo_url);r.photo_url=null;drawReviews();toast('Photo removed');
 }
});
async function dropPhoto(url){ // delete the file from storage too
 const m=/\/review-photos\/(.+)$/.exec(url||'');if(m)await sb.storage.from('review-photos').remove([m[1]]);
}
async function loadReviews(){
 const {data,error}=await sb.from('reviews').select('*').order('created_at',{ascending:false}).limit(500);
 if(error){toast('Could not load reviews: '+error.message);return}
 reviews=data;countReviews();
}

// ================= settings =================
function drawSettings(){
 const b=cfg.bank||{};$('sBank').value=b.bank||'';$('sAcc').value=b.acc||'';$('sBr').value=b.branch||'';$('sHold').value=b.holder||'';
 $('sDel').value=cfg.delivery;$('sPrefix').value=cfg.prefix;$('sStatus').textContent='';
}
$('sSave').onclick=async()=>{
 const next={prefix:$('sPrefix').value.trim()||'HH-',delivery:+$('sDel').value||0,bank:{bank:$('sBank').value.trim(),acc:$('sAcc').value.trim(),branch:$('sBr').value.trim(),holder:$('sHold').value.trim()}};
 const {error}=await sb.from('settings').update({...next,updated_at:new Date().toISOString()}).eq('id',1);
 if(error){$('sStatus').textContent='Could not save: '+error.message;return}
 cfg={...cfg,...next};$('sStatus').textContent='Saved. The website now charges '+rs0(cfg.delivery)+' delivery on normal orders.';toast('Settings saved');
};
async function loadSettings(){
 const {data}=await sb.from('settings').select('prefix,delivery,bank').eq('id',1).maybeSingle();
 if(data)cfg={...cfg,...data};
}

// ================= login =================
async function enter(session){
 $('meEmail').textContent=session.user.email;
 await Promise.all([loadSettings(),loadProducts(),loadOffers(),loadOrders(),loadInvoices(),loadReviews()]);
 $('gate').hidden=true;$('app').hidden=false;
 draft=null;route();listen();
}
function leave(){$('app').hidden=true;$('gate').hidden=false;orders=invoices=products=offers=reviews=[];if(chan){sb.removeChannel(chan);chan=null}$('lEmail').focus()}
$('loginForm').addEventListener('submit',async e=>{
 e.preventDefault();$('lErr').textContent='';$('lBtn').disabled=true;$('lBtn').textContent='Logging in…';
 const {data,error}=await sb.auth.signInWithPassword({email:$('lEmail').value.trim(),password:$('lPass').value});
 $('lBtn').disabled=false;$('lBtn').textContent='Log in';$('lPass').value='';
 if(error){$('lErr').textContent='Wrong email or password.';return}
 const {data:ok}=await sb.rpc('is_admin');
 if(!ok){await sb.auth.signOut();$('lErr').textContent='This account is not an H&H Creations admin.';return}
 enter(data.session);
});
$('bOut').onclick=async()=>{await sb.auth.signOut();leave()};
if(!sb){$('lErr').textContent='Could not reach the database. Check the internet connection and config.js.';$('lBtn').disabled=true}
else sb.auth.getSession().then(async({data})=>{
 if(data.session){const {data:ok}=await sb.rpc('is_admin');if(ok)return enter(data.session)}
 leave();
});
}
