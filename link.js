/* Link phone <-> computer. WebRTC video goes device to device; the free PeerJS
   server is used only to introduce the two sides. No database. */
const Link=(()=>{
 const SRC='https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js';
 const PREFIX='oxycam-',ABC='abcdefghjkmnpqrstuvwxyz23456789';
 const load=()=>window.Peer?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src=SRC;s.onload=ok;s.onerror=()=>{s.remove();no(new Error('Не вдалося завантажити модуль зв’язку. Перевір інтернет.'))};document.head.appendChild(s)});
 const code=()=>Array.from(crypto.getRandomValues(new Uint32Array(8)),n=>ABC[n%ABC.length]).join('');
 const clean=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8);
 async function peer(id){await load();return new Promise((ok,no)=>{const p=id?new Peer(id):new Peer();p.once('open',()=>ok(p));p.once('error',no)})}
 /* raise WebRTC bitrate, keep resolution */
 function tune(call){const pc=call&&call.peerConnection;if(!pc)return;pc.getSenders().forEach(s=>{if(!s.track||s.track.kind!=='video')return;const p=s.getParameters();p.degradationPreference='maintain-resolution';if(p.encodings&&p.encodings[0])p.encodings[0].maxBitrate=14e6;s.setParameters(p).catch(()=>{})})}
 return {PREFIX,code,clean,peer,tune};
})();
