const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let peer,conn=null,call=null,rec=null,dragging=false,last=null;
const v=$('#v');
const enable=on=>['#recPhone','#recPc','#snd','#clean'].forEach(s=>$(s).disabled=!on);
const send=m=>conn&&conn.open&&conn.send(m);
function reset(){
 rec&&rec.stop();conn=null;call=null;last=null;v.srcObject=null;$('#pair').hidden=false;enable(false);
 $('#status').textContent='Очікую телефон…';$('#tc').textContent='00:00:00:00';$('#recPhone').classList.remove('on');
 $('#side').innerHTML='<p style="color:#666">Настройки камери з’являться тут після підключення.</p>';
}
async function start(){
 const code=Link.code();
 try{peer=await Link.peer(Link.PREFIX+code)}catch(e){$('#hint').textContent=(e.message||'Немає зв’язку')+' Онови сторінку.';return}
 const url=new URL('index.html',location.href);url.hash='join='+code;
 $('#qr').innerHTML=QR.svg(url.href,260);$('#code').textContent=code;
 if(location.protocol!=='https:')$('#hint').textContent='Увага: щоб телефон відкрив камеру, сайт має бути на https://';
 peer.on('connection',c=>{
  if(conn){const old=conn;rec&&rec.stop();call=null;conn=null;old.close()} /* one phone at a time: the newest wins (reconnect after a lost link) */
  conn=c;
  c.on('open',()=>{$('#status').textContent='● Телефон підключено';enable(true)});
  c.on('data',onData);
  c.on('close',()=>{if(conn===c)reset()});
 });
 peer.on('call',k=>{
  if(!conn||k.peer!==conn.peer){k.close();return}
  call=k;k.answer();
  k.on('stream',s=>{v.srcObject=s;v.play().catch(()=>{});$('#pair').hidden=true});
 });
 peer.on('disconnected',()=>peer.destroyed||peer.reconnect());
}
function onData(m){
 if(!m)return;
 if(m.t==='tc'){$('#tc').textContent=m.tc;return}
 if(m.t!=='state')return;
 $('#tc').textContent=m.tc;$('#recPhone').classList.toggle('on',m.rec);$('#status').textContent='● '+m.info;
 last=m;if(!dragging)render();
}
function render(){
 $('#side').innerHTML=last.params.filter(p=>p.id!=='level').map(p=>{
  let c;
  if(p.type==='locked')c=`<small>${esc(p.why)}</small>`;
  else if(p.type==='opts')c=`<select data-id="${esc(p.id)}">${p.list.map(([val,n])=>`<option value="${esc(val)}" ${String(val)===String(p.value)?'selected':''}>${esc(n)}</option>`).join('')}</select>`;
  else c=`<div class="row"><input type="range" data-id="${esc(p.id)}" min="${+p.min}" max="${+p.max}" step="${+p.step}" value="${+p.value}">${p.auto?`<button data-auto="${esc(p.id)}">A</button>`:''}</div>`;
  return `<div class="p"><label>${esc(p.name)}<output>${esc(p.val)}</output></label>${c}</div>`;
 }).join('');
}
$('#side').addEventListener('pointerdown',e=>{if(e.target.type==='range')dragging=true});
addEventListener('pointerup',()=>dragging=false);
$('#side').addEventListener('change',e=>{const id=e.target.dataset.id;if(id){dragging=false;send({t:'set',id,value:e.target.value})}});
$('#side').addEventListener('click',e=>{const id=e.target.dataset.auto;if(id)send({t:'set',id,auto:true})});
$('#recPhone').onclick=()=>send({t:'rec'});
$('#recPc').onclick=()=>{
 if(rec){rec.stop();return}
 if(!v.srcObject)return;
 const type=['video/mp4;codecs=avc1','video/webm;codecs=vp9','video/webm'].find(t=>MediaRecorder.isTypeSupported(t)),chunks=[];
 rec=new MediaRecorder(v.srcObject,{mimeType:type,videoBitsPerSecond:16e6});
 rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);
 rec.onstop=()=>{rec=null;$('#recPc').classList.remove('on');if(!chunks.length)return;
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(chunks,{type}));a.download=`OXY_PC_${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.${type.includes('mp4')?'mp4':'webm'}`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
 rec.start(1000);$('#recPc').classList.add('on');
};
$('#snd').onclick=()=>{v.muted=!v.muted;$('#snd').textContent='Звук: '+(v.muted?'вимк':'увімк')};
$('#clean').onclick=()=>{document.body.classList.add('clean');document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{})};
const unclean=()=>{document.body.classList.remove('clean');document.fullscreenElement&&document.exitFullscreen()};
v.ondblclick=unclean;addEventListener('keydown',e=>e.key==='Escape'&&unclean());
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)document.body.classList.remove('clean')});
addEventListener('beforeunload',e=>{if(rec){e.preventDefault();e.returnValue=''}});
start();
