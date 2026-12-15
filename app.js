const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LS={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let yt=null,ytc=null,me=LS.get('t2me',null),mode='login',results=null,note='';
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
  me={email:e,name:users[e].name};LS.set('t2me',me);$('#authD').close();$('#aP').value='';if(location.hash==='#foryou')render();else location.hash='foryou';
};
const logout=()=>{me=null;LS.set('t2me',null);render()};
$('#bSet').onclick=()=>{$('#sI').value=inst();$('#sC').value=LS.get('t2set',{}).cid||'';$('#setD').showModal()};
$('#sX').onclick=()=>$('#setD').close();
$('#sGo').onclick=()=>{LS.set('t2set',{inst:$('#sI').value.trim(),cid:$('#sC').value.trim()});$('#setD').close()};

/* Vistas */
const card=(v,rm)=>`<div class="card"><a href="#watch-${v.id}"><div class="thumb"><img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy"></div><h3>${esc(v.title)}</h3></a><div class="meta">${esc(v.author||'')}</div>${rm?`<button class="rm" data-act="rm" data-list="${rm}" data-id="${v.id}" aria-label="Quitar">×</button>`:''}</div>`;
function bar(){
  $('#bar').innerHTML=`<button id="bYt" class="${yt?'':'main'}">${yt?'YouTube conectado':'Conectar con YouTube'}</button>`+(me?`<span class="who">${esc(me.name)}</span><button class="link" id="bOut">Salir</button>`:`<button id="bIn">Iniciar sesión</button><button id="bNew">Crear cuenta</button>`);
  $('#bYt').onclick=()=>{if(yt){try{google.accounts.oauth2.revoke(yt,()=>{})}catch(e){}yt=null;ytc=null;render()}else connect()};
  if(me)$('#bOut').onclick=logout;else{$('#bIn').onclick=()=>openAuth('login');$('#bNew').onclick=()=>openAuth('signup')}
}
function render(){
  bar();const h=location.hash.slice(1),app=$('#app');
  document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('cur',a.dataset.n===(h.startsWith('watch-')?'':h)));
  if(h.startsWith('watch-'))return watch(h.slice(6));
  if(h==='foryou')return foryou();
  if(h==='ytlists')return ytlists();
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
  app.innerHTML=`<div class="wgrid"><div><div class="player"><iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0" title="Reproductor de vídeo" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div><div id="wi"></div></div><aside class="q" id="wq"></aside></div>`;
  const v=cache[id]||(cache[id]={id,title:'Cargando…',author:''});
  fill(v);
  if(v.title==='Cargando…'){Object.assign(v,await info(id));if(location.hash!=='#watch-'+id)return;fill(v)}
  if(me){const d=data();d.hist=[v,...d.hist.filter(x=>x.id!==id)].slice(0,100);saveData(d)}
}
function fill(v){
  const d=data(),has=k=>d[k].some(x=>x.id===v.id);
  $('#wi').innerHTML=`<h2>${esc(v.title)}</h2><p class="meta">Si el reproductor dice que el vídeo no está disponible, su dueño bloqueó la reproducción fuera de YouTube.</p><div class="row"><span class="meta">${esc(v.author)} · <a href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener">Abrir en YouTube</a></span><span class="bar"><button data-act="fav" data-id="${v.id}" class="${has('fav')?'on':''}">${has('fav')?'En favoritos':'Favorito'}</button><button data-act="later" data-id="${v.id}" class="${has('later')?'on':''}">${has('later')?'En ver luego':'Ver luego'}</button></span></div>`;
  $('#wq').innerHTML=me&&d.later.length?`<h3>Ver luego</h3>${d.later.map(x=>`<a class="qi" href="#watch-${x.id}"><img src="https://i.ytimg.com/vi/${x.id}/mqdefault.jpg" alt=""><span>${esc(x.title)}</span></a>`).join('')}`:'';
}

/* Conexión oficial con YouTube (OAuth de Google) */
const msg=t=>{$('#app').innerHTML=`<p class="meta">${esc(t)}</p>`};
function connect(){
  const cid=LS.get('t2set',{}).cid;
  if(!cid){$('#sI').value=inst();$('#sC').value='';$('#setD').showModal();return}
  if(!window.google||!google.accounts)return msg('No se cargó el inicio de sesión de Google. Comprueba tu conexión y que abres la página desde http://localhost o https.');
  google.accounts.oauth2.initTokenClient({client_id:cid,scope:'https://www.googleapis.com/auth/youtube.readonly',callback:r=>{
    if(r.error)return msg('No se pudo conectar con YouTube ('+r.error+').');
    yt=r.access_token;ytc=null;if(location.hash==='#foryou')render();else location.hash='foryou';
  }}).requestAccessToken();
}
async function api(p){
  const r=await fetch('https://www.googleapis.com/youtube/v3/'+p,{headers:{Authorization:'Bearer '+yt}});
  if(r.status===401){yt=null;ytc=null;bar();throw new Error('caducada')}
  if(!r.ok)throw new Error(r.status);return r.json();
}
const okTitle=t=>!/^(Private|Deleted) video$/.test(t);
async function loadYT(){
  if(ytc)return ytc;
  const subs=(await api('subscriptions?part=snippet&mine=true&maxResults=50')).items.map(x=>({ch:x.snippet.resourceId.channelId,name:x.snippet.title}));
  const liked=(await api('videos?part=snippet&myRating=like&maxResults=30')).items.map(x=>({id:x.id,title:x.snippet.title,author:x.snippet.channelTitle}));
  const news=[];
  await Promise.all(subs.slice(0,30).map(async s=>{try{
    const j=await api('playlistItems?part=snippet&maxResults=2&playlistId=UU'+s.ch.slice(2));
    j.items.filter(x=>okTitle(x.snippet.title)).forEach(x=>news.push({id:x.snippet.resourceId.videoId,title:x.snippet.title,author:s.name,t:x.snippet.publishedAt}));
  }catch(e){}}));
  news.sort((a,b)=>b.t.localeCompare(a.t));
  return ytc={subs,liked,news:news.slice(0,24)};
}
async function foryou(){
  const app=$('#app');
  if(!me&&!yt){app.innerHTML=`<div class="empty"><h1>Para ti</h1><p>Conecta tu cuenta de YouTube o inicia sesión en Tube2 y prepararé una selección a partir de lo que ves y te gusta.</p><button class="main" id="eC">Conectar con YouTube</button></div>`;$('#eC').onclick=connect;return}
  app.innerHTML=`<h1>Para ti</h1><p class="meta">Preparando tu selección…</p>`;
  let y=null;
  if(yt){try{y=await loadYT()}catch(e){app.innerHTML=`<h1>Para ti</h1><p class="meta">No pude leer tu cuenta de YouTube. Si la conexión caducó, pulsa Conectar con YouTube otra vez.</p>`;return}}
  const d=data(),liked=y?y.liked:[],i=inst(),score={};
  const seeds=[...liked.slice(0,4),...d.fav,...d.hist].filter((v,k,a)=>a.findIndex(x=>x.id===v.id)===k).slice(0,8);
  const seen=new Set([...d.hist,...d.fav,...d.later,...liked].map(v=>v.id));
  if(i)await Promise.all(seeds.map(async s=>{try{
    const r=await fetch(`${i}/api/v1/videos/${s.id}?fields=recommendedVideos`),j=await r.json();
    (j.recommendedVideos||[]).forEach(x=>{if(!x.videoId||seen.has(x.videoId))return;const e=score[x.videoId]||(score[x.videoId]={id:x.videoId,title:x.title,author:x.author,n:0});e.n++});
  }catch(e){}}));
  if(location.hash!=='#foryou')return;
  const recs=Object.values(score).sort((a,b)=>b.n-a.n).slice(0,24);
  [...(y?y.news:[]),...recs,...liked].forEach(v=>{cache[v.id]=cache[v.id]||v});
  const sec=(t,l,n)=>l.length?`<h2>${t}</h2>${n?`<p class="meta">${n}</p>`:''}<div class="grid">${l.map(v=>card(v)).join('')}</div>`:'';
  let html=sec('Novedades de tus suscripciones',y?y.news:[])+sec('Recomendados',recs,'Basado en lo que has visto y te ha gustado.')+sec('Tus me gusta de YouTube',liked.slice(0,12));
  if(!html)html=`<p class="meta">${!seeds.length?'Aún no tengo con qué recomendarte. Mira o guarda algunos vídeos y vuelve aquí.':!i?'Para generar recomendaciones necesito un servidor Invidious. Añádelo en Ajustes.':'No pude obtener recomendaciones. Revisa el servidor en Ajustes o prueba con otra instancia.'}</p>`;
  app.innerHTML=`<h1>Para ti</h1>`+html;
}
async function ytlists(){
  const app=$('#app');
  if(!yt){app.innerHTML=`<div class="empty"><h1>Listas de YouTube</h1><p>Conecta tu cuenta de YouTube para ver tus listas de reproducción.</p><button class="main" id="eC">Conectar con YouTube</button></div>`;$('#eC').onclick=connect;return}
  try{const j=await api('playlists?part=snippet&mine=true&maxResults=50');
    app.innerHTML=`<h1>Listas de YouTube</h1>`+(j.items.length?`<div class="bar" style="flex-wrap:wrap">${j.items.map(p=>`<button data-pl="${p.id}">${esc(p.snippet.title)}</button>`).join('')}</div><div id="pl"></div>`:`<p class="meta">No tienes listas todavía.</p>`);
  }catch(e){app.innerHTML=`<h1>Listas de YouTube</h1><p class="meta">No pude leer tus listas. Vuelve a conectar tu cuenta.</p>`}
}
async function loadPl(id){
  const box=$('#pl');box.innerHTML=`<p class="meta">Cargando…</p>`;
  try{const j=await api('playlistItems?part=snippet&maxResults=50&playlistId='+id);
    const l=j.items.filter(x=>x.snippet.resourceId&&okTitle(x.snippet.title)).map(x=>({id:x.snippet.resourceId.videoId,title:x.snippet.title,author:x.snippet.videoOwnerChannelTitle||''}));
    l.forEach(v=>{cache[v.id]=cache[v.id]||v});
    box.innerHTML=`<div class="grid" style="margin-top:16px">${l.map(v=>card(v)).join('')}</div>`;
  }catch(e){box.innerHTML=`<p class="meta">No pude abrir esa lista.</p>`}
}

/* Acciones */
document.addEventListener('click',e=>{
  const p=e.target.closest('[data-pl]');if(p)return loadPl(p.dataset.pl);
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
