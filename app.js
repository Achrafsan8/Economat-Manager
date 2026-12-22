const $=s=>document.querySelector(s), view=$('#view');
const esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const int=v=>Number.isInteger(+v)&&+v>0&&+v<=100000;
const total=items=>items.reduce((n,i)=>n+i.packs*i.size,0);
let db,products=[],bons=[],draft=[],theme,tab='bon',sel='',editing=null,open=null;

const openDB=()=>new Promise((ok,no)=>{const r=indexedDB.open('economat',1);
 r.onupgradeneeded=()=>{for(const s of ['products','bons','settings'])r.result.createObjectStore(s,{keyPath:'id'})};
 r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
// every write resolves only once the transaction is committed
const tx=(stores,fn)=>new Promise((ok,no)=>{const t=db.transaction(stores,'readwrite');fn(n=>t.objectStore(n));t.oncomplete=ok;t.onabort=t.onerror=()=>{toast('Could not save. Check phone storage.');no(t.error)}});
const all=s=>new Promise((ok,no)=>{const r=db.transaction(s).objectStore(s).getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function load(){
 products=(await all('products')).sort((a,b)=>a.name.localeCompare(b.name));
 bons=(await all('bons')).sort((a,b)=>b.date.localeCompare(a.date));
 const s=await all('settings');draft=s.find(x=>x.id==='draft')?.value||[];
 theme=s.find(x=>x.id==='theme')?.value||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');
 document.documentElement.dataset.theme=theme;
}
const saveDraft=()=>tx('settings',s=>s('settings').put({id:'draft',value:draft}));
let tm;function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(tm);tm=setTimeout(()=>t.style.display='none',3000)}

const table=items=>`<table><tr><th>Product</th><th>Packs</th><th>Per pack</th><th>Units</th></tr>${items.map(i=>`<tr><td>${esc(i.name)}</td><td>${i.packs}</td><td>${i.size}</td><td><b>${i.packs*i.size}</b></td></tr>`).join('')}<tr><th>Total</th><th>${items.reduce((n,i)=>n+i.packs,0)}</th><th></th><th>${total(items)}</th></tr></table>`;
const btn=(act,text,id='',cls='')=>`<button data-act="${act}" data-id="${id}" class="${cls}">${text}</button>`;
const stepper=(id,v,attr)=>`<div class="step">${btn('minus','−',id)}<input ${attr} aria-label="Packs" type="number" inputmode="numeric" min="1" value="${v}">${btn('plus','+',id)}</div>`;
const matches=q=>products.filter(p=>(p.name+' '+p.category).toLowerCase().includes(q.toLowerCase()));

const views={
 bon(){return `<h2>Add to bon</h2>${products.length?`<input id="pick" type="search" placeholder="Search products"><label>Product<select id="sel"></select></label><label>Packs</label>${stepper('',1,'id="packs"')}<div id="result"></div>${btn('add','Add to bon','','primary')}`:`<p>Register your first product to start a bon.</p>${btn('goProducts','Add a product','','primary')}`}
 <h2>Current bon</h2>${draft.map(i=>`<div class="item row"><div class="grow"><b>${esc(i.name)}</b><small>${i.size} per pack</small><span class="total">${i.packs*i.size}</span> units</div>${stepper(i.pid,i.packs,`data-qty="${i.pid}"`)}${btn('remove','Remove',i.pid,'bad')}</div>`).join('')||'<p>No products on this bon yet.</p>'}
 ${draft.length?table(draft)+`<p>${btn('complete','Save completed bon','','primary')}</p>`:''}`},
 products(){const p=products.find(x=>x.id===editing)||{name:'',size:'',category:'Drinks'};
 return `<h2>${editing?'Edit product':'New product'}</h2><form id="form"><label>Name<input name="name" required maxlength="80" value="${esc(p.name)}"></label><label>Units per pack<input name="size" type="number" inputmode="numeric" min="1" max="100000" required value="${p.size}"></label><label>Category<input name="category" list="cats" required value="${esc(p.category)}"></label><datalist id="cats">${[...new Set(['Drinks','Dairy','Food','Cleaning','Guest supplies',...products.map(x=>x.category)])].map(c=>`<option value="${esc(c)}">`).join('')}</datalist><button class="primary">${editing?'Save changes':'Save product'}</button></form>${editing?btn('cancel','Cancel'):''}
 <h2>Registered products (${products.length})</h2><input id="find" type="search" placeholder="Search name or category"><div id="list"></div>`},
 history(){return `<h2>Saved bons</h2>${bons.map(b=>`<div class="item"><b>${new Date(b.date).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})}</b><small>${b.items.length} products, ${total(b.items)} units</small>${open===b.id?table(b.items):''}<div class="row">${btn('open',open===b.id?'Close':'Open',b.id)}${btn('dup','Duplicate',b.id)}${open===b.id?btn('print','Print / PDF',b.id):''}${btn('delBon','Delete',b.id,'bad')}</div></div>${open===b.id?`<section class="print"><h1>Bon d’économat</h1><p>${new Date(b.date).toLocaleString('en-GB')}</p>${table(b.items)}<p>Requested by: ______________</p><p>Issued by: ______________</p></section>`:''}`).join('')||'<p>Completed bons will appear here.</p>'}`},
 backup(){return `<h2>Backup</h2><p>Your data stays on this phone. Export a backup regularly: clearing browser data or uninstalling can erase it.</p>${btn('export','Export backup','','primary')}<h2>Restore</h2><p>Importing replaces all products, bons and the current bon.</p><input id="file" type="file" accept=".json,application/json">`}
};
function render(){view.innerHTML=views[tab]();document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));if($('#sel'))options('');if($('#list'))list('')}
function options(q){$('#sel').innerHTML=matches(q).map(p=>`<option value="${p.id}">${esc(p.name)} (${p.size}/pack)</option>`).join('');if(matches(q).some(p=>p.id===sel))$('#sel').value=sel;result()}
function result(){const p=products.find(x=>x.id===$('#sel').value),n=$('#packs').value;$('#result').innerHTML=p&&int(n)?`<span class="total">${n*p.size} units</span> (${n} × ${p.size})`:'Choose a product and a whole number of packs.'}
function list(q){$('#list').innerHTML=matches(q).map(p=>`<div class="item row"><div class="grow"><b>${esc(p.name)}</b><small>${esc(p.category)}, ${p.size} per pack</small></div>${btn('edit','Edit',p.id)}${btn('del','Delete',p.id,'bad')}</div>`).join('')||'<p>No products found.</p>'}

function backupData(){return {app:'economat',version:1,exported:new Date().toISOString(),products,bons,draft,theme}}
async function restore(d){
 const str=s=>typeof s==='string'&&s.length>0;
 const items=a=>Array.isArray(a)&&a.every(i=>i&&str(i.pid)&&str(i.name)&&int(i.size)&&int(i.packs)&&typeof i.size==='number'&&typeof i.packs==='number');
 if(d?.app!=='economat'||d.version!==1||!Array.isArray(d.products)||!Array.isArray(d.bons)||!items(d.draft)||!d.products.every(p=>p&&str(p.id)&&str(p.name)&&str(p.category)&&typeof p.size==='number'&&int(p.size))||!d.bons.every(b=>b&&str(b.id)&&str(b.date)&&items(b.items)))throw Error('Not a valid Économat backup');
 await tx(['products','bons','settings'],s=>{for(const n of ['products','bons','settings'])s(n).clear();d.products.forEach(p=>s('products').put(p));d.bons.forEach(b=>s('bons').put(b));s('settings').put({id:'draft',value:d.draft});s('settings').put({id:'theme',value:d.theme==='dark'?'dark':'light'})});
 editing=open=null;await load();render();
}
async function setQty(pid,v){const i=draft.find(x=>x.pid===pid);if(int(v)){i.packs=+v;await saveDraft()}else toast('Packs must be a whole number, 1 or more.');render()}

const acts={
 goProducts(){tab='products'},
 async add(){const p=products.find(x=>x.id===$('#sel').value),n=$('#packs').value;if(!p||!int(n))return toast('Choose a product and a valid number of packs.');
  const i=draft.find(x=>x.pid===p.id);if(i)i.packs+=+n;else draft.push({pid:p.id,name:p.name,size:p.size,packs:+n});sel=p.id;await saveDraft();toast(`Added ${n*p.size} units of ${p.name}`)},
 async remove(id){draft=draft.filter(i=>i.pid!==id);await saveDraft()},
 async complete(){const b={id:uid(),date:new Date().toISOString(),items:draft};await tx(['bons','settings'],s=>{s('bons').put(b);s('settings').put({id:'draft',value:[]})});await load();toast('Bon saved to history')},
 edit(id){editing=id;scrollTo(0,0)},cancel(){editing=null},
 async del(id){if(!confirm('Delete this product? Saved bons keep it.'))return;await tx('products',s=>s('products').delete(id));if(editing===id)editing=null;await load()},
 open(id){open=open===id?null:id},
 async dup(id){if(draft.length&&!confirm('Replace your current bon?'))return;draft=bons.find(b=>b.id===id).items.map(i=>({...i}));await saveDraft();tab='bon'},
 async delBon(id){if(!confirm('Delete this bon?'))return;await tx('bons',s=>s('bons').delete(id));await load()},
 print(){print();return false},
 export(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(backupData(),null,2)],{type:'application/json'}));a.download=`economat-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);return false}
};
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;
 if(b.id==='theme'){theme=theme==='dark'?'light':'dark';document.documentElement.dataset.theme=theme;return tx('settings',s=>s('settings').put({id:'theme',value:theme}))}
 if(b.dataset.tab){tab=b.dataset.tab;return render()}
 const {act,id}=b.dataset;if(!act)return;
 if(act==='plus'||act==='minus'){const d=act==='plus'?1:-1;if(id)return setQty(id,Math.max(1,draft.find(i=>i.pid===id).packs+d));$('#packs').value=Math.max(1,(+$('#packs').value||0)+d);return result()}
 b.disabled=true;if(await acts[act](id)!==false)render();else b.disabled=false});
view.addEventListener('input',e=>{const t=e.target;if(t.id==='pick')options(t.value);if(t.id==='find')list(t.value);if(t.id==='packs'||t.id==='sel')result()});
view.addEventListener('change',async e=>{const t=e.target;if(t.dataset.qty)return setQty(t.dataset.qty,t.value);
 if(t.id==='file'&&t.files[0]&&confirm('Replace all data with this backup?'))try{await restore(JSON.parse(await t.files[0].text()));toast('Backup restored')}catch(x){toast('Import failed: not a valid backup. Nothing changed.')}});
view.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target),name=f.get('name').trim(),size=+f.get('size'),category=f.get('category').trim();
 if(!name||!category||!int(size))return toast('Fill in all fields with a whole pack size.');
 if(products.some(p=>p.id!==editing&&p.name.toLowerCase()===name.toLowerCase()))return toast('That product is already registered.');
 const p={id:editing||uid(),name,size,category};const i=draft.find(x=>x.pid===p.id);if(i)Object.assign(i,{name,size});
 await tx(['products','settings'],s=>{s('products').put(p);s('settings').put({id:'draft',value:draft})});editing=null;await load();render();toast('Product saved')});
(async()=>{db=await openDB();await load();render();navigator.storage?.persist?.();navigator.serviceWorker?.register('service-worker.js')})().catch(()=>view.textContent='Storage is unavailable. Open this app in Chrome, not in private mode.');
