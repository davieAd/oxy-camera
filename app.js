const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const video=$('#src'),out=$('#out'),ov=$('#ov');
const recCanvas=document.createElement('canvas');
const view=Grader(out),baker=Grader(recCanvas);

const DEF={res:1080,fps:30,lens:'',ev:0,temp:0,tint:0,look:'natural',grid:'thirds',guide:'off',zeb:0,peak:0,fc:0,hist:1,level:0,mir:0,mic:1,bake:0};
const P={...DEF};
try{Object.assign(P,JSON.parse(localStorage.getItem('oxycam')||'{}'));P.lens=''}catch(e){}
const save=()=>{try{localStorage.setItem('oxycam',JSON.stringify(P))}catch(e){}};
const LOOKS={natural:['Natural',{con:1,sat:1,flatk:0,split:0}],flat:['Flat',{con:1,sat:.8,flatk:1,split:0}],warm:['Cine',{con:1.1,sat:1.05,flatk:0,split:1}],punch:['Punch',{con:1.2,sat:1.25,flatk:0,split:0}],mono:['Mono',{con:1.12,sat:0,flatk:0,split:0}]};
let lenses=[],open=null,rec=null,recStart=0,clips=[],hw={},busy=false;

const color=()=>({ev:hw.ev?0:P.ev,temp:P.temp,tint:P.tint,...LOOKS[P.look][1],mir:P.mir});
const graded=()=>{const c=color();return c.ev||c.temp||c.tint||c.mir||P.look!=='natural'};

/* ---------- parameters ---------- */
const range=(cap,cur,fmt,apply)=>({type:'range',min:cap.min,max:cap.max,step:cap.step||(cap.max-cap.min)/100,value:cur,fmt,apply});
const opts=(list,value,apply)=>({type:'opts',list,value,apply});
const toggle=k=>opts([[0,'Вимк'],[1,'Увімк']],P[k],v=>{P[k]=+v});
const locked=why=>({type:'locked',why});
const NATIVE='Цей браузер не дає веб-додаткам ручне керування цим параметром. Зараз камера виставляє його сама. Ручне значення можливе в нативному iOS-додатку.';
const hwSet=c=>Cam.set(c);

function lensName(d,i){const l=d.label.toLowerCase();return /front|фронт|перед/.test(l)?'Фронт':/ultra/.test(l)?'0.5× Ultra':/tele/.test(l)?'Tele':/triple/.test(l)?'Triple':/dual/.test(l)?'Dual':/^back camera$/.test(l)?'1× Wide':d.label||('Камера '+(i+1))}

function params(){
 const c=Cam.caps(),s=Cam.settings(),list=[];
 const add=(id,name,def,val)=>list.push({id,name,val,...def});
 const lens=lenses.find(d=>d.deviceId===s.deviceId);
 add('lens','LENS',opts(lenses.map((d,i)=>[d.deviceId,lensName(d,i)]),s.deviceId,async v=>{P.lens=v;await restart()}),lens?lensName(lens,lenses.indexOf(lens)):'—');
 add('res','RES',opts([[720,'720p'],[1080,'1080p'],[2160,'4K']],P.res,async v=>{P.res=+v;await restart()}),P.res===2160?'4K':P.res+'p');
 add('fps','FPS',opts([24,25,30,60].map(f=>[f,f]),P.fps,async v=>{P.fps=+v;await restart()}),Math.round(s.frameRate||P.fps));
 if(c.zoom)add('zoom','ZOOM',range(c.zoom,s.zoom||1,v=>(+v).toFixed(1)+'×',v=>hwSet({zoom:+v})),(s.zoom||1).toFixed(1)+'×');
 else add('zoom','ZOOM',locked('Ця камера не дає плавний зум. Перемикай об’єктиви в LENS.'),'—');
 hw.ev=!!c.exposureCompensation;
 const evCap=hw.ev?c.exposureCompensation:{min:-2,max:2,step:.1},evNow=hw.ev?(s.exposureCompensation||0):P.ev;
 add('ev',hw.ev?'EV':'EV цифр.',range(evCap,evNow,v=>(v>0?'+':'')+(+v).toFixed(1),v=>hw.ev?hwSet({exposureCompensation:+v}):(P.ev=+v)),(evNow>0?'+':'')+(+evNow).toFixed(1));
 if(c.iso)add('iso','ISO',range(c.iso,s.iso,v=>Math.round(v),v=>hwSet({exposureMode:'manual',iso:+v})),Math.round(s.iso));
 else add('iso','ISO',locked(NATIVE),'AUTO');
 if(c.exposureTime){const sh=v=>'1/'+Math.round(10000/v);add('shutter','SHUTTER',range(c.exposureTime,s.exposureTime,sh,v=>hwSet({exposureMode:'manual',exposureTime:+v})),sh(s.exposureTime))}
 else add('shutter','SHUTTER',locked(NATIVE),'AUTO');
 if(c.focusDistance)add('focus','FOCUS',{...range(c.focusDistance,s.focusDistance||c.focusDistance.min,v=>(+v).toFixed(2)+' м',v=>hwSet({focusMode:'manual',focusDistance:+v})),auto:()=>hwSet({focusMode:'continuous'})},s.focusMode==='manual'?(+s.focusDistance).toFixed(2):'AF');
 else add('focus','FOCUS',locked(NATIVE+' Для перевірки різкості є Peaking.'),'AF');
 if(c.colorTemperature)add('kelvin','WB',{...range(c.colorTemperature,s.colorTemperature||5600,v=>Math.round(v)+'K',v=>hwSet({whiteBalanceMode:'manual',colorTemperature:+v})),auto:()=>hwSet({whiteBalanceMode:'continuous'})},s.whiteBalanceMode==='manual'?Math.round(s.colorTemperature)+'K':'AWB');
 const sign=v=>(v>0?'+':'')+Math.round(v*100);
 add('temp','TEMP цифр.',{...range({min:-1,max:1,step:.02},P.temp,sign,v=>{P.temp=+v}),auto:()=>{P.temp=0}},sign(P.temp));
 add('tint','TINT цифр.',{...range({min:-1,max:1,step:.02},P.tint,sign,v=>{P.tint=+v}),auto:()=>{P.tint=0}},sign(P.tint));
 add('look','LOOK',opts(Object.entries(LOOKS).map(([k,v])=>[k,v[0]]),P.look,v=>{P.look=v}),LOOKS[P.look][0]);
 if(c.torch)add('torch','TORCH',opts([[0,'Вимк'],[1,'Увімк']],s.torch?1:0,v=>hwSet({torch:!!+v})),s.torch?'ON':'OFF');
 add('zeb','ZEBRA',opts([[0,'Вимк'],[.7,'70%'],[.85,'85%'],[.95,'95%']],P.zeb,v=>{P.zeb=+v}),P.zeb?Math.round(P.zeb*100)+'%':'OFF');
 add('peak','PEAKING',toggle('peak'),P.peak?'ON':'OFF');
 add('fc','FALSE CLR',toggle('fc'),P.fc?'ON':'OFF');
 add('hist','HISTO',toggle('hist'),P.hist?'ON':'OFF');
 add('grid','GRID',opts([['off','Вимк'],['thirds','Третини'],['cross','Центр'],['safe','Safe area']],P.grid,v=>{P.grid=v}),{off:'OFF',thirds:'3×3',cross:'＋',safe:'SAFE'}[P.grid]);
 add('guide','FRAME',opts(['off','2.39','16:9','1:1','4:5','9:16'].map(x=>[x,x==='off'?'Вимк':x]),P.guide,v=>{P.guide=v}),P.guide==='off'?'OFF':P.guide);
 add('level','LEVEL',opts([[0,'Вимк'],[1,'Увімк']],P.level,async v=>{P.level=+v;if(P.level)await motion()}),P.level?'ON':'OFF');
 add('mir','MIRROR',toggle('mir'),P.mir?'ON':'OFF');
 add('mic','MIC',opts([[0,'Вимк'],[1,'Увімк']],P.mic,async v=>{P.mic=+v;await restart()}),Cam.stream&&Cam.stream.getAudioTracks().length?'ON':'OFF');
 add('bake','BAKE LOOK',toggle('bake'),P.bake?'ON':'OFF');
 return list;
}
const RESTARTS=['lens','res','fps','mic','bake','mir','look','temp','tint','ev'];
const lockedByRec=id=>rec&&(['lens','res','fps','mic','bake'].includes(id)||(!P.bake&&['mir','look','temp','tint'].includes(id))||(!P.bake&&id==='ev'&&!hw.ev));

async function change(id,value,auto){
 const p=params().find(x=>x.id===id);if(!p||p.type==='locked'||busy)return;
 if(lockedByRec(id))return toast('Під час запису цей параметр заблоковано');
 if(auto){if(!p.auto)return;await p.auto()}
 else{
  if(p.type==='opts'){const hit=p.list.find(o=>String(o[0])===String(value));if(!hit)return;value=hit[0]}
  else{value=Math.min(p.max,Math.max(p.min,+value));if(!isFinite(value))return}
  await p.apply(value);
 }
 save();paint();if(RESTARTS.includes(id))syncVideo();send();
}

function paint(){
 const list=params();
 const bar=$('#params'),x=bar.scrollLeft;
 bar.innerHTML=list.map(p=>`<button data-p="${p.id}" class="${p.id===open?'on':''} ${p.type==='locked'?'lock':''}"><small>${p.name}</small><b>${esc(p.val)}</b></button>`).join('');
 bar.scrollLeft=x;
 const p=list.find(x=>x.id===open),d=$('#dial');d.hidden=!p;
 if(p){
  let h=`<h4><span>${p.name}</span><span id="dv">${esc(p.val)}</span></h4>`;
  if(p.type==='locked')h+=`<p>${p.why}</p>`;
  else if(p.type==='opts')h+=`<div class="opts">${p.list.map(([v,n])=>`<button data-v="${esc(v)}" class="${String(v)===String(p.value)?'on':''}" ${lockedByRec(p.id)?'disabled':''}>${esc(n)}</button>`).join('')}</div>`;
  else h+=`<input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${p.value}">${p.auto?'<div class="opts"><button data-auto>Авто / скинути</button></div>':''}`;
  d.innerHTML=h;
 }
 const s=Cam.settings();
 $('#info').textContent=s.width?`${s.width}×${s.height} · ${Math.round(s.frameRate||0)}p`:'';
 $('#hist').hidden=!P.hist;$('#level').hidden=!P.level;
 $('#clipsBtn').textContent='Кліпи '+clips.length;
}
$('#params').onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;open=open===b.dataset.p?null:b.dataset.p;paint()};
$('#dial').onclick=e=>{const b=e.target.closest('button');if(!b)return;change(open,b.dataset.v,b.hasAttribute('data-auto'))};
$('#dial').oninput=async e=>{const p=params().find(x=>x.id===open);if(!p||lockedByRec(p.id))return;const v=+e.target.value;await p.apply(v);$('#dv').textContent=p.fmt(v)};
$('#dial').onchange=e=>change(open,e.target.value);

/* ---------- camera ---------- */
async function restart(){
 busy=true;
 if(bakedStream&&!rec){bakedStream.getTracks().forEach(t=>t.stop());bakedStream=null}
 try{
  try{await Cam.open({deviceId:P.lens||undefined,res:P.res,fps:P.fps,audio:!!P.mic})}
  catch(e){if(!P.lens)throw e;P.lens='';await Cam.open({res:P.res,fps:P.fps,audio:!!P.mic})}
  P.lens=Cam.settings().deviceId||P.lens;
  video.srcObject=Cam.stream;await video.play().catch(()=>{});
  lenses=await Cam.lenses();
  syncVideo();
 }finally{busy=false}
}

/* stream that is recorded and sent: clean sensor video, or the graded one when BAKE is on */
let bakedStream=null;
function output(){
 if(!Cam.stream)return null;
 if(!(P.bake&&baker&&graded()))return Cam.stream;
 if(!bakedStream){baker.draw(video,color(),P.res===2160?3840:1920);bakedStream=recCanvas.captureStream(P.fps)}
 return new MediaStream([...bakedStream.getVideoTracks(),...Cam.stream.getAudioTracks()]);
}

let frame=0;const small=document.createElement('canvas');small.width=96;small.height=54;
function loop(){
 requestAnimationFrame(loop);
 if(video.readyState<2)return;
 view&&view.draw(video,{...color(),zeb:P.zeb,peak:P.peak,fc:P.fc},1920);
 if(bakedStream&&P.bake)baker.draw(video,color(),P.res===2160?3840:1920);
 if(++frame%6===0){overlay();if(P.hist)histogram()}
 tick();
}
function histogram(){
 const g=small.getContext('2d',{willReadFrequently:true});g.drawImage(video,0,0,96,54);
 const d=g.getImageData(0,0,96,54).data,c=color(),bins=new Array(64).fill(0),gain=2**c.ev;
 for(let i=0;i<d.length;i+=4){
  let l=(.2126*d[i]*(1+c.temp*.25+c.tint*.08)+.7152*d[i+1]*(1-c.tint*.16)+.0722*d[i+2]*(1-c.temp*.25+c.tint*.08))/255*gain;
  if(c.flatk)l=l*.72+.12;l=(l-.5)*c.con+.5;
  bins[Math.min(63,Math.max(0,l*64|0))]++;
 }
 const h=$('#hist').getContext('2d'),max=Math.max(...bins);h.clearRect(0,0,128,56);h.fillStyle='#ddd';
 bins.forEach((n,i)=>{const y=Math.sqrt(n/max)*52;h.fillRect(i*2,56-y,2,y)});
}
function overlay(){
 const r=ov.getBoundingClientRect(),k=devicePixelRatio||1;
 ov.width=r.width*k;ov.height=r.height*k;
 const g=ov.getContext('2d');g.scale(k,k);
 const ar=out.width/out.height;let w=r.width,h=w/ar;if(h>r.height){h=r.height;w=h*ar}
 let x=(r.width-w)/2,y=(r.height-h)/2;
 g.strokeStyle='#fff8';g.lineWidth=1;
 if(P.guide!=='off'){
  const [a,b]=P.guide.includes(':')?P.guide.split(':').map(Number):[+P.guide,1],t=a/b;
  let gw=w,gh=w/t;if(gh>h){gh=h;gw=h*t}
  const gx=x+(w-gw)/2,gy=y+(h-gh)/2;
  g.fillStyle='#000a';g.beginPath();g.rect(x,y,w,h);g.rect(gx,gy,gw,gh);g.fill('evenodd');
  x=gx;y=gy;w=gw;h=gh;g.strokeRect(x,y,w,h);
 }
 g.beginPath();
 if(P.grid==='thirds')for(const i of [1,2]){g.moveTo(x+w*i/3,y);g.lineTo(x+w*i/3,y+h);g.moveTo(x,y+h*i/3);g.lineTo(x+w,y+h*i/3)}
 if(P.grid==='cross'){const cx=x+w/2,cy=y+h/2;g.moveTo(cx-14,cy);g.lineTo(cx+14,cy);g.moveTo(cx,cy-14);g.lineTo(cx,cy+14)}
 if(P.grid==='safe')for(const m of [.05,.1])g.rect(x+w*m,y+h*m,w*(1-2*m),h*(1-2*m));
 g.stroke();
}
async function motion(){
 try{if(window.DeviceMotionEvent&&DeviceMotionEvent.requestPermission&&await DeviceMotionEvent.requestPermission()!=='granted'){P.level=0;toast('Доступ до датчика руху не надано')}}
 catch(e){P.level=0;toast('Торкнися LEVEL на телефоні, щоб дозволити датчик')}
}
addEventListener('devicemotion',e=>{
 const a=e.accelerationIncludingGravity;if(!P.level||!a||a.x==null)return;
 let deg=Math.atan2(a.x,a.y)*180/Math.PI+((screen.orientation&&screen.orientation.angle)||window.orientation||0);
 deg=((deg%90)+135)%90-45;
 $('#level').style.transform=`rotate(${deg}deg)`;$('#level').classList.toggle('ok',Math.abs(deg)<1);
});

/* ---------- recording ---------- */
const pad=n=>String(n).padStart(2,'0');
function timecode(){if(!rec)return '00:00:00:00';const t=(performance.now()-recStart)/1000;return [t/3600,t/60%60,t%60,t%1*P.fps].map(v=>pad(v|0)).join(':')}
function tick(){$('#tc').textContent=timecode()}
function toggleRec(){
 if(rec){rec.stop();return}
 const stream=output();if(!stream)return;
 if(!window.MediaRecorder)return toast('Цей браузер не вміє записувати відео');
 const type=['video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp9','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
 const chunks=[];
 try{rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:{720:8e6,1080:16e6,2160:45e6}[P.res]})}catch(e){rec=null;return toast('Запис не запустився: '+e.message)}
 rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);
 rec.onstop=()=>{
  const t=rec.mimeType||type||'video/mp4',d=new Date();
  const name=`OXY_${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${t.includes('mp4')?'mp4':'webm'}`;
  rec=null;$('#rec').classList.remove('on');$('#tc').classList.remove('on');
  if(chunks.length){clips.push(new File(chunks,name,{type:t.split(';')[0]}));toast('Кліп готовий. Збережи його в «Кліпи».')}
  paint();send();
 };
 rec.start(1000);recStart=performance.now();$('#rec').classList.add('on');$('#tc').classList.add('on');paint();send();
}
$('#rec').onclick=toggleRec;
$('#photo').onclick=()=>{
 const c=document.createElement('canvas'),g=Grader(c);if(!g||video.readyState<2)return;
 g.draw(video,color(),4096);
 c.toBlob(b=>{clips.push(new File([b],`OXY_${Date.now()}.jpg`,{type:'image/jpeg'}));paint();toast('Фото в «Кліпи»')},'image/jpeg',.95);
};

function modal(html){$('#modalBox').innerHTML=html+'<button class="big alt" data-close>Закрити</button>';$('#modal').hidden=false}
$('#modal').onclick=e=>{if(e.target.closest('[data-close]')){$('#modal').hidden=true;$('#modalBox').innerHTML=''}};
const urls=new WeakMap(),url=f=>urls.get(f)||(urls.set(f,URL.createObjectURL(f)),urls.get(f));
$('#clipsBtn').onclick=()=>{
 modal(`<h2>Кліпи</h2><p>Вони живуть, доки відкритий додаток. Збережи потрібні.</p>${clips.map((f,i)=>`<button class="big alt" data-clip="${i}">${esc(f.name)} · ${(f.size/1e6).toFixed(1)} МБ</button>`).reverse().join('')||'<p>Ще нічого не знято.</p>'}`);
};
$('#modalBox').onclick=e=>{
 const c=e.target.closest('[data-clip]');
 if(c){const f=clips[c.dataset.clip];modal(`${f.type.startsWith('video')?`<video src="${url(f)}" controls playsinline></video>`:`<img src="${url(f)}" style="width:100%;height:auto" alt="">`}<button class="big" data-save="${c.dataset.clip}">Зберегти</button>`)}
 const s=e.target.closest('[data-save]');
 if(s){const f=clips[s.dataset.save];
  if(navigator.canShare&&navigator.canShare({files:[f]}))navigator.share({files:[f]}).catch(()=>{});
  else{const a=document.createElement('a');a.href=url(f);a.download=f.name;a.click()}}
};

let tt;function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,3200)}

/* ---------- link to computer ---------- */
let peer=null,conn=null,call=null,sentKey='';
const join=()=>Link.clean(new URLSearchParams(location.hash.slice(1)).get('join'));
const linkState=(t,ok)=>{$('#linkBtn').textContent=t;$('#linkBtn').classList.toggle('ok',!!ok)};
function disconnect(){const p=peer;peer=conn=call=null;sentKey='';p&&p.destroy();linkState('Комп’ютер')}
async function connect(code){
 disconnect();linkState('З’єднання…');
 try{
  const p=await Link.peer();peer=p;
  const fail=m=>{if(peer!==p)return;disconnect();toast(m)};
  p.on('error',()=>fail('Комп’ютер не знайдено. Перевір код і чи відкрита сторінка студії.'));
  const c=p.connect(Link.PREFIX+code,{reliable:true});
  c.on('open',()=>{if(peer!==p)return;conn=c;linkState('● Онлайн',true);$('#modal').hidden=true;syncVideo();send()});
  c.on('data',onRemote);
  c.on('close',()=>fail('Комп’ютер від’єднався'));
 }catch(e){disconnect();toast(e.message||'Немає зв’язку')}
}
function syncVideo(){
 if(bakedStream&&!rec&&!(P.bake&&graded())){bakedStream.getTracks().forEach(t=>t.stop());bakedStream=null}
 if(!conn||!peer)return;
 const s=output();if(!s)return;
 const key=s.getTracks().map(t=>t.id).join();if(key===sentKey)return;sentKey=key;
 const senders=call&&call.peerConnection?call.peerConnection.getSenders():[];
 if(call&&senders.length===s.getTracks().length){s.getTracks().forEach(t=>{const x=senders.find(n=>n.track&&n.track.kind===t.kind);x&&x.replaceTrack(t)})}
 else{call&&call.close();call=peer.call(conn.peer,s);setTimeout(()=>Link.tune(call),1500)}
}
function send(){
 if(!conn||!conn.open||!Cam.track)return;
 const s=Cam.settings();
 conn.send({t:'state',rec:!!rec,tc:timecode(),info:`${s.width}×${s.height} · ${Math.round(s.frameRate||0)}p`,
  params:params().map(({id,name,val,type,list,min,max,step,value,why,auto})=>({id,name,val:String(val),type,list,min,max,step,value,why,auto:!!auto}))});
}
function onRemote(m){
 if(!m)return;
 if(m.t==='set'&&typeof m.id==='string'&&m.id!=='level')change(m.id,m.value,m.auto);
 if(m.t==='rec')toggleRec();
}
setInterval(()=>{if(rec&&conn&&conn.open)conn.send({t:'tc',tc:timecode()})},500);
$('#linkBtn').onclick=()=>{
 if(conn){modal('<h2>Підключено до комп’ютера</h2><p>Відео йде напряму на комп’ютер.</p><button class="big" id="off">Від’єднати</button>');$('#off').onclick=()=>{disconnect();$('#modal').hidden=true};return}
 modal(`<h2>Підключення</h2><p>Відкрий <b>studio.html</b> на комп’ютері й наведи стандартну камеру айфона на QR-код. Або введи код вручну.</p><input class="field" id="code" placeholder="код" autocapitalize="off" autocorrect="off" maxlength="9" value="${join()}"><button class="big" id="doJoin">Підключити</button>`);
 $('#doJoin').onclick=()=>{const c=Link.clean($('#code').value);if(c.length!==8)return toast('Код має 8 символів');$('#modal').hidden=true;connect(c)};
};

/* ---------- start ---------- */
let wake=null;const stayAwake=async()=>{try{wake=await navigator.wakeLock.request('screen')}catch(e){}};
if(join())$('#startMsg').textContent='QR-код зчитано. Увімкни камеру, і телефон підключиться до комп’ютера.';
$('#go').onclick=async()=>{
 if(!navigator.mediaDevices){$('#startMsg').textContent='Камера доступна лише за HTTPS. Відкрий додаток через https:// адресу в Safari.';return}
 if(P.level)await motion();
 try{await restart()}catch(e){$('#startMsg').textContent='Немає доступу до камери ('+e.name+'). Дозволь камеру в налаштуваннях Safari й спробуй ще раз.';return}
 $('#start').hidden=true;stayAwake();paint();loop();
 if(join())connect(join());
};
addEventListener('hashchange',()=>{if(join()&&Cam.track)connect(join())});
addEventListener('resize',()=>Cam.track&&setTimeout(paint,300));
document.addEventListener('visibilitychange',async()=>{
 if(!$('#start').hidden)return;
 if(document.hidden){rec&&rec.stop();return}
 stayAwake();
 if(!Cam.track||Cam.track.readyState==='ended'||Cam.track.muted){bakedStream=null;await restart().catch(()=>toast('Камеру не вдалося відновити'));paint();send()}
});
