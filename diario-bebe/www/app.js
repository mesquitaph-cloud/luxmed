import { FIREBASE_CONFIG } from './firebase-config.js';

const FB_URL = 'https://www.gstatic.com/firebasejs/12.19.0/';
const HAS_FIREBASE = !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);

const P='fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
const ICON={
  feed:'<svg viewBox="0 0 24 24" '+P+'><path d="M9 3h6M10.5 3v3M13.5 3v3"/><path d="M9.5 6h5a1.5 1.5 0 0 1 1.5 1.5V19a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V7.5A1.5 1.5 0 0 1 9.5 6z"/><path d="M8 12h3M8 15.5h3"/></svg>',
  sleep:'<svg viewBox="0 0 24 24" '+P+'><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  diaper:'<svg viewBox="0 0 24 24" '+P+'><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>',
  vomit:'<svg viewBox="0 0 24 24" '+P+'><circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01"/><path d="M8.5 15.5c1-1 2-1 3.5 0s2.5 1 3.5 0"/></svg>',
  other:'<svg viewBox="0 0 24 24" '+P+'><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  sun:'<svg viewBox="0 0 24 24" '+P+'><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
};
ICON.wake=ICON.sleep;
const $=id=>document.getElementById(id);
const MIN=60000,HOUR=60*MIN,DAY=24*HOUR;
const MESES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];

// fb: módulos e instâncias do Firebase; fam: família ativa ({id, owner, ownerEmail, members})
let fb=null,fam=null,user=null,live=false,unsubs=[];
let docs=new Map();
let config={name:'',birth:''};
let viewDay=startOfDay(Date.now());

function pad(n){return String(n).padStart(2,'0')}
function startOfDay(t){const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()}
function dayKey(t){const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function hm(t){const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())}
function dur(ms){const m=Math.max(0,Math.round(ms/MIN));if(m<60)return m+' min';return Math.floor(m/60)+'h'+pad(m%60)}
function ago(t){const ms=Date.now()-t;return ms<MIN?'agora':'há '+dur(ms)}
function uidKey(){return ((user&&user.uid)||'shared').replace(/[^A-Za-z0-9_\-.~:@+]/g,'')}
function newId(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function firstName(u){return ((u&&u.displayName)||(u&&u.email)||'').split(/[\s@]/)[0]}

function toast(msg,undo){const el=$('toast');el.textContent=msg;
  if(undo){const b=document.createElement('button');b.textContent='Desfazer';b.onclick=()=>{undo();el.hidden=true;toast('Desfeito')};el.appendChild(b)}
  el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>el.hidden=true,undo?5000:1800)}
function notice(msg){$('notice').textContent=msg||'';$('notice').hidden=!msg}

/* ---------- storage ---------- */
function loadLocal(){try{const raw=localStorage.getItem('diario-bebe-local');if(raw){const o=JSON.parse(raw);docs=new Map(Object.entries(o.docs||{}));config=o.config||config}}catch(e){}}
function saveLocal(){if(live)return;try{localStorage.setItem('diario-bebe-local',JSON.stringify({docs:Object.fromEntries(docs),config}))}catch(e){}}
function famRef(...path){return fb.F.doc(fb.db,'families',fam.id,...path)}

function writeDoc(path,data){
  docs.set(path,data);render();
  if(!live){saveLocal();return}
  // O Firestore aplica a escrita localmente na hora e sincroniza quando houver rede;
  // a promessa só termina quando o servidor confirma, por isso não a encadeamos.
  fb.F.setDoc(famRef(...path.split('/')),data).catch(e=>{
    if(e&&e.code==='permission-denied'){notice('Sua conta não tem mais acesso a esta família. Peça um novo convite.');return}
    toast(e&&e.code==='resource-exhausted'?'Limite do plano atingido. Tente mais tarde.':'Não foi possível salvar. Confira a conexão.');
  });
}
function allEvents(){
  const out=[];
  for(const [path,d] of docs){ if(!path.startsWith('days/')||!d||!Array.isArray(d.events))continue;
    for(const e of d.events) out.push({...e,_path:path,_by:d.byName||null}); }
  return out.sort((a,b)=>a.t-b.t);
}
function addEvent(ev){
  const k=dayKey(ev.t),path='days/'+k+'_'+uidKey();
  const cur=docs.get(path)||{date:k,by:user?user.uid:null,byName:firstName(user)||null,events:[]};
  writeDoc(path,{...cur,events:[...cur.events,ev]});
  return path;
}
function removeFrom(path,id){
  const cur=docs.get(path);if(!cur)return;
  writeDoc(path,{...cur,events:cur.events.filter(e=>e.id!==id)});
}
function updateEvent(oldPath,ev){
  const cur=docs.get(oldPath);
  if(cur&&cur.date===dayKey(ev.t)){writeDoc(oldPath,{...cur,events:cur.events.map(e=>e.id===ev.id?ev:e)});return}
  removeFrom(oldPath,ev.id);addEvent(ev);
}
function saveConfig(c){
  config=c;render();
  if(live) fb.F.setDoc(famRef('config','baby'),c).catch(()=>toast('Não foi possível salvar. Confira a conexão.'));
  else saveLocal();
}

/* ---------- derived ---------- */
function sleepIntervals(evs){
  const out=[];let start=null;
  for(const e of evs){ if(e.k==='sleep'){ if(start===null)start=e.t; } else if(e.k==='wake'&&start!==null){ out.push([start,e.t]);start=null; } }
  return {out,open:start};
}
function sleepBefore(evs,wake){let s=null;for(const e of evs){if(e.t>=wake.t)break;if(e.k==='sleep')s=s??e.t;if(e.k==='wake')s=null}return s}
function label(e,evs){
  if(e.k==='feed')return e.src==='bottle'?'Mamadeira'+(e.ml?' · '+e.ml+' ml':''):e.src==='breast'?'Peito':'Mamada';
  if(e.k==='sleep')return 'Dormiu';
  if(e.k==='wake'){const s=sleepBefore(evs,e);return s!==null?'Acordou · dormiu '+dur(e.t-s):'Acordou'}
  if(e.k==='diaper')return e.pee&&e.poo?'Xixi + cocô':e.poo?'Cocô':'Xixi';
  if(e.k==='vomit')return 'Vômito';
  return e.note||'Outros';
}
function ageText(){
  if(!config.birth)return config.name?'':'toque para pôr o nome';
  const b=new Date(config.birth+'T00:00'),n=new Date();
  let m=(n.getFullYear()-b.getFullYear())*12+n.getMonth()-b.getMonth();
  if(n.getDate()<b.getDate())m--;
  const ref=new Date(b);ref.setMonth(b.getMonth()+m);
  const d=Math.floor((startOfDay(n)-startOfDay(ref))/DAY);
  if(m<=0){const t=Math.floor((startOfDay(n)-b.getTime())/DAY);return t===1?'1 dia':t+' dias'}
  return (m===1?'1 mês':m+' meses')+(d?' e '+(d===1?'1 dia':d+' dias'):'');
}

/* ---------- render ---------- */
function render(){
  const evs=allEvents(),now=Date.now();
  $('babyName').textContent=config.name||'Bebê';
  $('babyInitial').textContent=(config.name||'B').trim().charAt(0).toUpperCase();
  $('babyAge').textContent=ageText();

  const last=k=>{for(let i=evs.length-1;i>=0;i--)if(k.includes(evs[i].k))return evs[i];return null};
  const {out:intervals,open}=sleepIntervals(evs);
  $('sleepBanner').hidden=open===null;
  if(open!==null)$('sleepFor').textContent=dur(now-open);

  const lf=last(['feed']);$('subFeed').textContent=lf?ago(lf.t):'sem registro';
  const lw=last(['wake']);$('subSleep').textContent=open!==null?'dormindo':lw?'acordou '+ago(lw.t):'sem registro';
  const ld=last(['diaper']);$('subDiaper').textContent=ld?'troca '+ago(ld.t):'sem registro';
  const t0=startOfDay(now),vToday=evs.filter(e=>e.k==='vomit'&&e.t>=t0).length;
  $('subVomit').textContent=vToday?vToday+' hoje':'nenhum hoje';
  $('subOther').textContent='anotação livre';

  const d0=viewDay,d1=viewDay+DAY,isToday=d0===startOfDay(now);
  const dt=new Date(d0);
  const nome=isToday?'Hoje':d0===startOfDay(now-DAY)?'Ontem':['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][dt.getDay()];
  $('dayTitle').textContent=nome+', '+dt.getDate()+' '+MESES[dt.getMonth()];
  $('nextDay').disabled=isToday;
  $('prevDay').disabled=d0<=startOfDay(now-59*DAY);

  const day=evs.filter(e=>e.t>=d0&&e.t<d1);
  const feeds=day.filter(e=>e.k==='feed'),ml=feeds.reduce((s,e)=>s+(e.src==='bottle'?(+e.ml||0):0),0);
  const all=intervals.slice();if(open!==null)all.push([open,now]);
  const slept=all.reduce((s,[a,b])=>s+Math.max(0,Math.min(b,d1)-Math.max(a,d0)),0);
  const dia=day.filter(e=>e.k==='diaper'),vom=day.filter(e=>e.k==='vomit').length;
  const chips=[
    ['feed',feeds.length+(feeds.length===1?' mamada':' mamadas')+(ml?' · '+ml+' ml':'')],
    ['sleep',dur(slept)+' de sono'],
    ['diaper',dia.length+(dia.length===1?' fralda':' fraldas')+' · '+dia.filter(e=>e.pee).length+' xixi · '+dia.filter(e=>e.poo).length+' cocô'],
  ];
  if(vom)chips.push(['vomit',vom+(vom===1?' vômito':' vômitos')]);
  $('summary').innerHTML=chips.map(([k,t])=>'<span class="chip k-'+k+'">'+esc(t)+'</span>').join('');

  const tl=$('timeline');
  if(!day.length){tl.innerHTML='<div class="empty">Nada registrado neste dia.</div>'}
  else{
    const showBy=live&&fam&&fam.members.length>1;
    tl.innerHTML=day.slice().reverse().map(e=>{
      const sub=[e.k!=='other'&&e.note?esc(e.note):'',showBy&&e._by?'por '+esc(e._by):''].filter(Boolean).join(' · ');
      return '<button class="row" data-id="'+esc(e.id)+'" data-path="'+esc(e._path)+'"><span class="h">'+hm(e.t)+'</span><span class="d k-'+e.k+'">'+ICON[e.k]+'</span><span><span class="l">'+esc(label(e,evs))+'</span>'+(sub?'<span class="s">'+sub+'</span>':'')+'</span></button>';
    }).join('');
  }
  $('foot').textContent=live?'Sincronizado entre os celulares da família.':HAS_FIREBASE?'Conectando…':'Modo de teste: os registros ficam só neste aparelho.';
}

/* ---------- sheet ---------- */
let S=null;
const TITLE={feed:'Mamada',sleep:'Sono',wake:'Sono',diaper:'Fralda',vomit:'Vômito',other:'Outros'};
function openSheet(k,edit){
  const evs=allEvents(),{open}=sleepIntervals(evs);
  const e=edit?edit.ev:null,t=e?e.t:Date.now();
  S={k:k==='wake'?'sleep':k,edit,base:startOfDay(t),time:hm(t),
     src:e?(e.src||''):'breast',ml:e?(e.ml||''):90,pee:e?e.pee:false,poo:e?e.poo:false,
     sk:e?e.k:(open!==null?'wake':'sleep'),note:e?.note||'',confirmDel:false,err:''};
  showSheet();drawSheet();
}
function showSheet(){$('scrim').hidden=false;$('sheet').hidden=false}
function closeSheet(){S=null;$('scrim').hidden=true;$('sheet').hidden=true}
function opt(txt,on,act,val,big){return '<button class="opt'+(big?' big':'')+(on?' on':'')+'" data-act="'+act+'" data-val="'+val+'">'+txt+'</button>'}
function drawSheet(){
  const k=S.k,c='k-'+k;let h='<div class="grab"></div><div class="shead"><h3>'+(S.edit?'Editar '+TITLE[k].toLowerCase():TITLE[k])+'</h3><button class="x" data-act="close" aria-label="Fechar">×</button></div>';
  if(k==='feed'){
    h+='<div><div class="lbl">Como foi</div><div class="seg '+c+'" style="background:none">'+opt('Peito',S.src==='breast','src','breast',1)+opt('Mamadeira',S.src==='bottle','src','bottle',1)+'</div></div>';
    if(S.src==='bottle'){
      h+='<div><div class="lbl">Quantidade</div><div class="seg k-feed" style="background:none;margin-bottom:10px">'+[30,60,90,120,150,180].map(v=>opt(v+' ml',+S.ml===v,'ml',v)).join('')+'</div>'+
         '<div class="ml"><button data-act="mlstep" data-val="-10" aria-label="Menos 10 ml">−</button><input id="mlIn" inputmode="numeric" value="'+S.ml+'" aria-label="Mililitros"><em>ml</em><button data-act="mlstep" data-val="10" aria-label="Mais 10 ml">+</button></div></div>';
    }
  }
  if(k==='sleep') h+='<div class="seg '+c+'" style="background:none">'+opt('Dormiu',S.sk==='sleep','sk','sleep',1)+opt('Acordou',S.sk==='wake','sk','wake',1)+'</div>';
  if(k==='diaper') h+='<div><div class="lbl">Marque o que tinha</div><div class="seg '+c+'" style="background:none">'+opt('Xixi',S.pee,'pee',1,1)+opt('Cocô',S.poo,'poo',1,1)+'</div></div>';
  if(k==='other') h+='<div><div class="lbl">O que aconteceu</div><input class="field" id="noteIn" placeholder="Tomou vitamina D" value="'+esc(S.note)+'"></div>';
  h+='<div><div class="lbl">Horário</div><div class="time"><input type="time" id="timeIn" value="'+S.time+'"><button class="small" data-act="now">Agora</button><button class="small" data-act="back" data-val="10">−10 min</button><button class="small" data-act="back" data-val="30">−30 min</button></div></div>';
  if(k!=='other') h+='<input class="field" id="noteIn" placeholder="Observação (opcional)" value="'+esc(S.note)+'">';
  if(S.err) h+='<div class="err">'+esc(S.err)+'</div>';
  h+='<button class="save" data-act="save">Salvar</button>';
  if(S.edit) h+='<button class="del" data-act="del">'+(S.confirmDel?'Toque de novo para apagar':'Apagar registro')+'</button>';
  $('sheetIn').innerHTML=h;
}
function computeT(){
  const [H,M]=(S.time||hm(Date.now())).split(':').map(Number);
  let t=S.base+H*HOUR+M*MIN;
  if(!S.edit&&t>Date.now()+5*MIN)t-=DAY;
  return t;
}
$('sheetIn').addEventListener('input',e=>{
  if(!S)return;
  if(e.target.id==='noteIn'){S.note=e.target.value;if(S.err){S.err='';const er=$('sheetIn').querySelector('.err');if(er)er.remove()}}
  if(e.target.id==='timeIn')S.time=e.target.value;
  if(e.target.id==='mlIn'){S.ml=e.target.value.replace(/\D/g,'').slice(0,4)}
});
$('sheetIn').addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,v=b.dataset.val;
  if(a==='close')return closeSheet();
  if(!S)return;
  if(a==='src')S.src=v;
  else if(a==='ml')S.ml=+v;
  else if(a==='mlstep')S.ml=Math.max(0,(+S.ml||0)+(+v));
  else if(a==='sk')S.sk=v;
  else if(a==='pee'||a==='poo'){S[a]=!S[a];S.err=''}
  else if(a==='now'){S.base=startOfDay(Date.now());S.time=hm(Date.now())}
  else if(a==='back'){const t=computeT()-(+v)*MIN;S.base=startOfDay(t);S.time=hm(t)}
  else if(a==='del'){ if(!S.confirmDel){S.confirmDel=true}else{removeFrom(S.edit.path,S.edit.ev.id);closeSheet();toast('Registro apagado');return} }
  else if(a==='save')return save();
  drawSheet();
});
function save(){
  const k=S.k;
  if(k==='diaper'&&!S.pee&&!S.poo){S.err='Marque xixi, cocô ou os dois.';return drawSheet()}
  if(k==='other'&&!S.note.trim()){S.err='Escreva o que aconteceu.';return drawSheet()}
  if(k==='feed'&&!S.src){S.err='Escolha peito ou mamadeira.';return drawSheet()}
  if(k==='feed'&&S.src==='bottle'&&!S.edit&&!(+S.ml>0)){S.err='Informe quantos ml.';return drawSheet()}
  const ev={id:S.edit?S.edit.ev.id:newId(),t:computeT(),k:k==='sleep'?S.sk:k};
  if(k==='feed'){ev.src=S.src;if(S.src==='bottle'&&+S.ml>0)ev.ml=+S.ml}
  if(k==='diaper'){ev.pee=!!S.pee;ev.poo=!!S.poo}
  if(S.note.trim())ev.note=S.note.trim().slice(0,300);
  if(S.edit){updateEvent(S.edit.path,ev);closeSheet();toast('Salvo às '+hm(ev.t));return}
  const p=addEvent(ev);closeSheet();toast('Salvo às '+hm(ev.t),()=>removeFrom(p,ev.id));
}

/* ---------- bebê, família e conta ---------- */
function babySheet(){
  S=null;showSheet();
  let h='<div class="grab"></div><div class="shead"><h3>Sobre a bebê</h3><button class="x" data-act="close" aria-label="Fechar">×</button></div>'+
    '<div><div class="lbl">Nome</div><input class="field" id="bName" value="'+esc(config.name||'')+'" placeholder="Alice"></div>'+
    '<div><div class="lbl">Nascimento</div><input class="field" type="date" id="bBirth" value="'+esc(config.birth||'')+'"></div>'+
    '<button class="save" id="bSave">Salvar</button>';
  if(live&&fam){
    const mine=user.uid===fam.owner;
    h+='<h4>Família</h4><div class="lbl">Quem entra com um destes e-mails do Google vê e registra a rotina.</div><ul class="members">'+
      fam.members.map(m=>'<li><span>'+esc(m)+(m===fam.ownerEmail?' (criador)':'')+'</span>'+(mine&&m!==fam.ownerEmail?'<button data-rm="'+esc(m)+'">Remover</button>':'')+'</li>').join('')+'</ul>'+
      '<div class="invite"><input class="field" id="invEmail" type="email" inputmode="email" autocomplete="off" placeholder="email@gmail.com" aria-label="E-mail para convidar"><button class="small" id="invBtn">Convidar</button></div>'+
      '<p class="err" id="invErr" hidden></p>'+
      '<button class="small" id="shareBtn">Enviar link do app</button>'+
      '<div class="acct"><span>Conectado como '+esc(user.email||'')+'</span><button class="small" id="outBtn">Sair</button></div>';
  }
  $('sheetIn').innerHTML=h;
  $('bSave').onclick=()=>{saveConfig({name:$('bName').value.trim().slice(0,40),birth:$('bBirth').value});closeSheet();toast('Salvo')};
  if(!(live&&fam))return;
  $('invBtn').onclick=invite;
  $('invEmail').onkeydown=e=>{if(e.key==='Enter')invite()};
  $('shareBtn').onclick=shareLink;
  $('outBtn').onclick=()=>{closeSheet();fb.A.signOut(fb.auth)};
  $('sheetIn').querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{
    fb.F.updateDoc(famRef(),{members:fb.F.arrayRemove(b.dataset.rm)}).then(()=>toast('Removido')).catch(()=>toast('Não foi possível remover.'));
  });
}
function invite(){
  const em=$('invEmail').value.trim().toLowerCase(),err=$('invErr');
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)){err.textContent='Digite um e-mail válido.';err.hidden=false;return}
  if(fam.members.includes(em)){err.textContent='Esse e-mail já faz parte da família.';err.hidden=false;return}
  if(fam.members.length>=20){err.textContent='Limite de 20 pessoas.';err.hidden=false;return}
  fb.F.updateDoc(famRef(),{members:fb.F.arrayUnion(em)})
    .then(()=>{toast('Convidado. Envie o link do app.')})
    .catch(()=>{err.textContent='Não foi possível convidar. Confira a conexão.';err.hidden=false});
}
async function shareLink(){
  const url=location.href.split('#')[0].split('?')[0];
  const text='Entre no Diário da Bebê com sua conta Google: '+url;
  try{ if(navigator.share){await navigator.share({title:'Diário da Bebê',text,url});return}
       await navigator.clipboard.writeText(url);toast('Link copiado'); }
  catch(e){ if(e&&e.name!=='AbortError')toast(url); }
}

/* ---------- Firebase ---------- */
async function startFirebase(){
  let app,A,F;
  try{
    [app,A,F]=await Promise.all([import(FB_URL+'firebase-app.js'),import(FB_URL+'firebase-auth.js'),import(FB_URL+'firebase-firestore.js')]);
  }catch(e){$('loading').hidden=true;notice('Sem conexão para carregar o app. Verifique a internet e recarregue.');return}
  const fapp=app.initializeApp(FIREBASE_CONFIG);
  let db;
  try{db=F.initializeFirestore(fapp,{localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager()})})}
  catch(e){db=F.getFirestore(fapp)}
  const auth=A.getAuth(fapp);
  fb={A,F,db,auth};
  A.getRedirectResult(auth).catch(loginError);
  A.onAuthStateChanged(auth,u=>{ $('loading').hidden=true; if(u)signedIn(u); else signedOut(); });
}
function loginError(e){
  if(!e||e.code==='auth/popup-closed-by-user'||e.code==='auth/cancelled-popup-request')return;
  $('loginErr').textContent=e.code==='auth/unauthorized-domain'
    ?'Este endereço ainda não foi autorizado no Firebase (Authentication → Settings → Authorized domains).'
    :'Não foi possível entrar. Tente de novo.';
  $('loginErr').hidden=false;
}
async function login(){
  $('loginErr').hidden=true;
  const provider=new fb.A.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  try{await fb.A.signInWithPopup(fb.auth,provider)}
  catch(e){
    if(e&&(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment'))return fb.A.signInWithRedirect(fb.auth,provider).catch(loginError);
    loginError(e);
  }
}
function stopListeners(){unsubs.forEach(f=>f());unsubs=[]}
function signedOut(){
  stopListeners();user=null;fam=null;live=false;docs=new Map();config={name:'',birth:''};
  closeSheet();notice('');
  $('login').hidden=false;$('main').hidden=true;$('babyBtn').disabled=true;render();
}
async function signedIn(u){
  user=u;$('login').hidden=true;$('main').hidden=false;$('babyBtn').disabled=false;notice('');
  const {F,db}=fb,email=(u.email||'').toLowerCase();
  if(!email||!u.emailVerified){notice('Sua conta Google precisa ter um e-mail verificado.');return}
  let fid;
  try{
    const snap=await F.getDocs(F.query(F.collection(db,'families'),F.where('members','array-contains',email)));
    const list=snap.docs.map(d=>({id:d.id,...d.data()}));
    // Prefere a família de quem convidou esta pessoa; senão, a própria (criada no primeiro acesso).
    const pick=list.find(f=>f.owner!==u.uid)||list[0];
    if(pick)fid=pick.id;
    else{
      fid=u.uid;
      await F.setDoc(F.doc(db,'families',fid),{owner:u.uid,ownerEmail:email,members:[email],created:F.serverTimestamp()});
    }
  }catch(e){
    notice(e&&e.code==='permission-denied'?'Acesso negado pelo banco de dados. Confira as regras do Firestore.':'Não foi possível conectar. Confira a internet e recarregue.');
    return;
  }
  if(user!==u)return;
  stopListeners();
  fam={id:fid,owner:null,ownerEmail:null,members:[email]};
  live=true;docs=new Map();render();
  const since=dayKey(Date.now()-60*DAY);
  unsubs.push(F.onSnapshot(F.doc(db,'families',fid),s=>{
    if(!s.exists())return;const d=s.data();
    fam={id:fid,owner:d.owner,ownerEmail:d.ownerEmail,members:d.members||[]};
    render();
  },()=>{}));
  unsubs.push(F.onSnapshot(F.query(F.collection(db,'families',fid,'days'),F.where('date','>=',since)),snap=>{
    docs=new Map(snap.docs.map(x=>['days/'+x.id,x.data()]));render();
  },e=>{
    if(e&&e.code==='permission-denied'){notice('Você não faz mais parte desta família. Saia e entre de novo.')}
    else toast('Sem conexão com os dados. Recarregue a página.');
  }));
  unsubs.push(F.onSnapshot(famRef('config','baby'),s=>{if(s.exists()){config=s.data();render()}},()=>{}));
}

/* ---------- wiring ---------- */
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=ICON[el.dataset.i]);
document.querySelectorAll('.act').forEach(b=>b.addEventListener('click',()=>openSheet(b.dataset.k)));
$('wakeBtn').onclick=()=>{const ev={id:newId(),t:Date.now(),k:'wake'};const p=addEvent(ev);toast('Acordou às '+hm(ev.t),()=>removeFrom(p,ev.id))};
$('scrim').onclick=closeSheet;
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});
$('babyBtn').onclick=babySheet;
$('loginBtn').onclick=()=>fb&&login();
$('prevDay').onclick=()=>{viewDay=startOfDay(viewDay-DAY/2);render()};
$('nextDay').onclick=()=>{viewDay=startOfDay(viewDay+DAY*1.5);render()};
$('timeline').addEventListener('click',e=>{
  const r=e.target.closest('.row');if(!r)return;
  const d=docs.get(r.dataset.path);const ev=d&&d.events.find(x=>x.id===r.dataset.id);
  if(ev)openSheet(ev.k,{path:r.dataset.path,ev});
});

function isDark(){const a=document.documentElement.dataset.theme;return a?a==='dark':matchMedia('(prefers-color-scheme: dark)').matches}
function paintTheme(){
  $('themeBtn').innerHTML=isDark()?ICON.sun:ICON.sleep;
  document.querySelectorAll('meta[name="theme-color"]').forEach(m=>m.content=isDark()?'#16131F':'#FFF7F5');
}
try{const th=localStorage.getItem('diario-bebe-theme');if(th)document.documentElement.dataset.theme=th}catch(e){}
$('themeBtn').onclick=()=>{const th=isDark()?'light':'dark';document.documentElement.dataset.theme=th;try{localStorage.setItem('diario-bebe-theme',th)}catch(e){}paintTheme()};
paintTheme();

if(HAS_FIREBASE){$('main').hidden=true;$('loading').hidden=false;render();startFirebase()}
else{loadLocal();render()}
setInterval(()=>{if(!S)render()},30000);

if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost')){
  navigator.serviceWorker.register('sw.js').catch(()=>{});
}
