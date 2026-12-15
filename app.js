const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let me=LS.get('t2me',null),mode='login',results=null,note='';
const cache={};
const empty={fav:[],later:[],hist:[]};
const data=()=>me?LS.get('t2d:'+me.email,{fav:[],later:[],hist:[]}):{fav:[],later:[],hist:[]};
const saveData=d=>LS.set('t2d:'+me.email,d);
const inst=()=>(LS.get('t2set',{}).inst||'').replace(/\/+$/,'');
const titles={fav:'Favoritos',later:'Ver luego',hist:'Historial'};

/* Enlaces e información de vídeos */
function parseId(s){s=s.trim();const m=s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/);return m?m[1]:/^[\w-]{11}$/.test(s)?s:null}
async function info(id){
  try{const r=await fetch('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent('https://www.youtube.com/watch?v='+id));const j=await r.json();return{title:j.title,author:j.author_name}}
  catch(e){return{title:'Vídeo '+id,author:''}}
}
async function search(q){
  const i=inst();
  if(!i){note='Para buscar por texto, añade un servidor Invidious en Ajustes. Mientras tanto, pega un enlace de YouTube.';results=[];return}
  try{const r=await fetch(i+'/api/v1/search?type=video&q='+encodeURIComponent(q));const j=await r.json();
    results=j.filter(x=>x.videoId).map(x=>({id:x.videoId,title:x.title,author:x.author}));note=results.length?'':'Sin resultados.'}
  catch(e){results=[];note='No se pudo conectar con el servidor de búsqueda. Revisa la dirección en Ajustes o prueba con otra instancia.'}
}

/* Cuentas locales con correo y contraseña */
async function hash(p,salt){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+p));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
function openAuth(m){mode=m;$('#authT').textContent=m==='login'?'Iniciar sesión':'Crear cuenta';$('#nameWrap').hidden=m==='login';$('#aGo').textContent=m==='login'?'Entrar':'Crear cuenta';$('#aSwap').textContent=m==='login'?'Crear cuenta nueva':'Ya tengo cuenta';$('#aErr').textContent='';$('#authD').showModal()}
$('#aSwap').onclick=()=>openAuth(mode==='login'?'signup':'login');
$('#aX').onclick=()=>$('#authD').close();
$('#aGo').onclick=async()=>{
  const e=$('#aE').value.trim().toLowerCase(),p=$('#aP').value,n=$('#aN').value.trim(),err=$('#aErr'),users=LS.get('t2users',{});
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))return err.textContent='Escribe un correo válido, por ejemplo nombre@gmail.com.';
  if(p.length<6)return err.textContent='La contraseña necesita al menos 6 caracteres.';
  if(mode==='signup'){
    if(users[e])return err.textContent='Ese correo ya tiene cuenta. Pulsa Ya tengo cuenta.';
    const salt=crypto.getRandomValues(new Uint32Array(2)).join('-');
    users[e]={salt,h:await hash(p,salt),name:n||e.split('@')[0]};LS.set('t2users',users);
  }else{const u=users[e];if(!u||u.h!==await hash(p,u.salt))return err.textContent='Correo o contraseña incorrectos.'}
  me={email:e,name:users[e].name};LS.set('t2me',me);$('#authD').close();$('#aP').value='';render();
};
const logout=()=>{me=null;LS.set('t2me',null);render()};
$('#bSet').onclick=()=>{$('#sI').value=inst();$('#setD').showModal()};
$('#sX').onclick=()=>$('#setD').close();
$('#sGo').onclick=()=>{LS.set('t2set',{inst:$('#sI').value.trim()});$('#setD').close()};

/* Vistas */
const card=(v,rm)=>`<div class="card"><a href="#watch-${v.id}"><div class="thumb"><img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy"></div><h3>${esc(v.title)}</h3></a><div class="meta">${esc(v.author||'')}</div>${rm?`<button class="rm" data-act="rm" data-list="${rm}" data-id="${v.id}" aria-label="Quitar">×</button>`:''}</div>`;
function bar(){
  $('#bar').innerHTML=me?`<span class="who">${esc(me.name)}</span><button class="link" id="bOut">Salir</button>`:`<button id="bIn">Iniciar sesión</button><button class="main" id="bNew">Crear cuenta</button>`;
  if(me)$('#bOut').onclick=logout;else{$('#bIn').onclick=()=>openAuth('login');$('#bNew').onclick=()=>openAuth('signup')}
}
function render(){
  bar();const h=location.hash.slice(1),app=$('#app');
  document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('cur',a.dataset.n===(h.startsWith('watch-')?'':h)));
  if(h.startsWith('watch-'))return watch(h.slice(6));
  if(titles[h]){
    if(!me){app.innerHTML=`<div class="empty"><h1>${titles[h]}</h1><p>Crea una cuenta con cualquier correo para guardar tus vídeos. No necesitas cuenta de Google.</p><button class="main" id="eC">Crear cuenta</button></div>`;$('#eC').onclick=()=>openAuth('signup');return}
    const l=data()[h];
    app.innerHTML=`<h1>${titles[h]}</h1>`+(l.length?`<div class="grid">${l.map(v=>card(v,h)).join('')}</div>`:`<p class="meta">Aún no hay nada aquí.</p>`);return;
  }
  if(results){app.innerHTML=`<h1>Resultados</h1>${note?`<p class="meta">${esc(note)}</p>`:''}<div class="grid">${results.map(v=>card(v)).join('')}</div>`;return}
  const hist=me?data().hist.slice(0,12):[];
  app.innerHTML=hist.length?`<h1>Seguir viendo</h1><div class="grid">${hist.map(v=>card(v)).join('')}</div>`
   :`<div class="empty"><h1>YouTube, con tu propia interfaz</h1><p>Pega el enlace de cualquier vídeo de YouTube en la barra de arriba y míralo aquí. Con una cuenta de correo guardas favoritos, ver luego e historial.</p>${me?'':'<button class="main" id="eC">Crear cuenta</button>'}</div>`;
  if($('#eC'))$('#eC').onclick=()=>openAuth('signup');
}
async function watch(id){
  const app=$('#app');
  app.innerHTML=`<div class="wgrid"><div><div class="player"><iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0" title="Reproductor de vídeo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div><div id="wi"></div></div><aside class="q" id="wq"></aside></div>`;
  const v=cache[id]||(cache[id]={id,title:'Cargando…',author:''});
  fill(v);
  if(v.title==='Cargando…'){Object.assign(v,await info(id));if(location.hash!=='#watch-'+id)return;fill(v)}
  if(me){const d=data();d.hist=[v,...d.hist.filter(x=>x.id!==id)].slice(0,100);saveData(d)}
}
function fill(v){
  const d=data(),has=k=>d[k].some(x=>x.id===v.id);
  $('#wi').innerHTML=`<h2>${esc(v.title)}</h2><div class="row"><span class="meta">${esc(v.author)}</span><span class="bar"><button data-act="fav" data-id="${v.id}" class="${has('fav')?'on':''}">${has('fav')?'En favoritos':'Favorito'}</button><button data-act="later" data-id="${v.id}" class="${has('later')?'on':''}">${has('later')?'En ver luego':'Ver luego'}</button></span></div>`;
  $('#wq').innerHTML=me&&d.later.length?`<h3>Ver luego</h3>${d.later.map(x=>`<a class="qi" href="#watch-${x.id}"><img src="https://i.ytimg.com/vi/${x.id}/mqdefault.jpg" alt=""><span>${esc(x.title)}</span></a>`).join('')}`:'';
}

/* Acciones */
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  if(!me)return openAuth('signup');
  const d=data(),id=b.dataset.id;
  if(b.dataset.act==='rm'){d[b.dataset.list]=d[b.dataset.list].filter(x=>x.id!==id);saveData(d);return render()}
  const k=b.dataset.act,v=cache[id];
  d[k]=d[k].some(x=>x.id===id)?d[k].filter(x=>x.id!==id):[v,...d[k]];saveData(d);fill(v);
});
$('#sf').onsubmit=async e=>{
  e.preventDefault();const t=$('#q').value.trim();if(!t)return;
  const id=parseId(t);
  if(id){results=null;location.hash='watch-'+id;return}
  await search(t);if(location.hash)location.hash='';else render();
};
addEventListener('hashchange',()=>{if(!location.hash.startsWith('#watch-')&&location.hash!=='')results=null;render()});
$('nav a[data-n=""]').onclick=()=>{results=null};
render();
