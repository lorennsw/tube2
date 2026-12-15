const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let db=null,videos=[],me=LS.get('t2me',null),mode='login',term='';

/* Almacenamiento de vídeos: IndexedDB, con memoria como alternativa */
const idb=(m,fn)=>new Promise((ok,no)=>{if(!db)return ok();const t=db.transaction('v',m),r=fn(t.objectStore('v'));t.oncomplete=()=>ok(r&&r.result);t.onerror=()=>no(t.error)});
async function init(){
  try{db=await new Promise((ok,no)=>{const r=indexedDB.open('tube2',1);r.onupgradeneeded=()=>r.result.createObjectStore('v',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});videos=(await idb('readonly',s=>s.getAll()))||[]}catch(e){db=null}
  render();
}
const save=v=>idb('readwrite',s=>s.put(v)).catch(()=>{});

/* Cuentas: correo + contraseña, guardadas en este navegador */
async function hash(p,salt){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+p));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
function openAuth(m){mode=m;$('#authT').textContent=m==='login'?'Iniciar sesión':'Crear cuenta';$('#nameWrap').hidden=m==='login';$('#aGo').textContent=m==='login'?'Entrar':'Crear cuenta';$('#aSwap').textContent=m==='login'?'Crear cuenta nueva':'Ya tengo cuenta';$('#aErr').textContent='';$('#authD').showModal()}
$('#aSwap').onclick=()=>openAuth(mode==='login'?'signup':'login');
$('#aX').onclick=()=>$('#authD').close();
$('#aGo').onclick=async()=>{
  const e=$('#aE').value.trim().toLowerCase(),p=$('#aP').value,n=$('#aN').value.trim(),err=$('#aErr'),users=LS.get('t2users',{});
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))return err.textContent='Escribe un correo válido, por ejemplo nombre@correo.com.';
  if(p.length<6)return err.textContent='La contraseña necesita al menos 6 caracteres.';
  if(mode==='signup'){
    if(users[e])return err.textContent='Ese correo ya tiene cuenta. Pulsa Ya tengo cuenta.';
    const salt=crypto.getRandomValues(new Uint32Array(2)).join('-');
    users[e]={salt,h:await hash(p,salt),name:n||e.split('@')[0]};LS.set('t2users',users);
  }else{
    const u=users[e];
    if(!u||u.h!==await hash(p,u.salt))return err.textContent='Correo o contraseña incorrectos. Revisa los datos o crea una cuenta.';
  }
  me={email:e,name:users[e].name};LS.set('t2me',me);$('#authD').close();$('#aP').value='';render();
};
const logout=()=>{me=null;LS.set('t2me',null);render()};

/* Subida de vídeos */
const thumb=f=>new Promise(r=>{const v=document.createElement('video'),u=URL.createObjectURL(f);v.muted=true;v.preload='auto';v.src=u;
  v.onloadeddata=()=>{v.currentTime=Math.min(1,(v.duration||2)/2)};
  v.onseeked=()=>{const c=document.createElement('canvas');c.width=320;c.height=180;c.getContext('2d').drawImage(v,0,0,320,180);URL.revokeObjectURL(u);r(c.toDataURL('image/jpeg',.7))};
  v.onerror=()=>r('');setTimeout(()=>r(''),8000)});
$('#uX').onclick=()=>$('#upD').close();
$('#uGo').onclick=async()=>{
  const f=$('#uF').files[0],t=$('#uT').value.trim(),err=$('#uErr');
  if(!f||!f.type.startsWith('video/'))return err.textContent='Elige un archivo de vídeo (mp4, webm…).';
  if(!t)return err.textContent='Ponle un título al vídeo.';
  err.textContent='Publicando…';
  const v={id:'v'+Date.now().toString(36),title:t,desc:$('#uD').value.trim(),owner:me.email,ownerName:me.name,date:Date.now(),blob:f,thumb:await thumb(f),likes:[],comments:[]};
  videos.unshift(v);await save(v);
  $('#upD').close();$('#uF').value=$('#uT').value=$('#uD').value='';err.textContent='';location.hash='watch-'+v.id;
};

/* Vistas */
const ago=d=>{const m=Math.round((Date.now()-d)/6e4);return m<1?'ahora':m<60?`hace ${m} min`:m<1440?`hace ${Math.round(m/60)} h`:`hace ${Math.round(m/1440)} d`};
function bar(){
  $('#bar').innerHTML=me
   ?`<span class="who">${esc(me.name)}</span><button class="main" id="bUp">Subir vídeo</button><button class="link" id="bOut">Salir</button>`
   :`<button id="bIn">Iniciar sesión</button><button class="main" id="bNew">Crear cuenta</button>`;
  if(me){$('#bUp').onclick=()=>$('#upD').showModal();$('#bOut').onclick=logout}
  else{$('#bIn').onclick=()=>openAuth('login');$('#bNew').onclick=()=>openAuth('signup')}
}
function render(){
  bar();const app=$('#app'),h=location.hash.slice(1);
  if(h.startsWith('watch-')){const v=videos.find(x=>x.id===h.slice(6));if(v)return watch(v,app)}
  const list=videos.filter(v=>v.title.toLowerCase().includes(term));
  if(!list.length){
    app.innerHTML=videos.length?`<div class="empty"><h1>Sin resultados</h1><p>Ningún vídeo coincide con tu búsqueda. Prueba con otra palabra.</p></div>`
    :`<div class="empty"><h1>Aquí aún no hay vídeos</h1><p>Crea una cuenta con cualquier correo, sin Google, y sube el primer vídeo.</p><button class="main" id="eCta">${me?'Subir vídeo':'Crear cuenta'}</button></div>`;
    const b=$('#eCta');if(b)b.onclick=()=>me?$('#upD').showModal():openAuth('signup');return;
  }
  app.innerHTML=`<div class="grid">${list.map(v=>`<a class="card" href="#watch-${v.id}"><div class="thumb">${v.thumb?`<img src="${v.thumb}" alt="">`:esc(v.title[0].toUpperCase())}</div><h3>${esc(v.title)}</h3><div class="meta">${esc(v.ownerName)} · ${ago(v.date)} · ${v.likes.length} me gusta</div></a>`).join('')}</div>`;
}
function watch(v,app){
  const liked=me&&v.likes.includes(me.email);
  app.innerHTML=`<div class="watch"><video controls playsinline></video><h1>${esc(v.title)}</h1>
  <div class="row"><span class="meta">${esc(v.ownerName)} · ${ago(v.date)}</span><span class="bar"><button id="lk" class="${liked?'liked':''}">${liked?'Te gusta':'Me gusta'} · ${v.likes.length}</button>${me&&me.email===v.owner?'<button id="dl">Eliminar</button>':''}</span></div>
  ${v.desc?`<p>${esc(v.desc)}</p>`:''}
  <section><h2>${v.comments.length} comentarios</h2>
  ${me?`<textarea id="ct" rows="2" placeholder="Escribe un comentario" aria-label="Comentario"></textarea><div class="acts"><button class="main" id="cs">Comentar</button></div>`:`<p class="meta">Inicia sesión para dar me gusta y comentar.</p>`}
  ${v.comments.map(c=>`<div class="cm"><b>${esc(c.n)}</b> <span class="meta">${ago(c.d)}</span><p>${esc(c.t)}</p></div>`).join('')}</section></div>`;
  app.querySelector('video').src=URL.createObjectURL(v.blob);
  $('#lk').onclick=()=>{if(!me)return openAuth('login');v.likes=liked?v.likes.filter(x=>x!==me.email):[...v.likes,me.email];save(v);render()};
  if($('#dl'))$('#dl').onclick=async()=>{videos=videos.filter(x=>x!==v);await idb('readwrite',s=>s.delete(v.id)).catch(()=>{});location.hash=''};
  if($('#cs'))$('#cs').onclick=()=>{const t=$('#ct').value.trim();if(!t)return;v.comments.unshift({n:me.name,t,d:Date.now()});save(v);render()};
}
$('#q').oninput=e=>{term=e.target.value.toLowerCase();if(location.hash)location.hash='';else render()};
addEventListener('hashchange',render);
init();
