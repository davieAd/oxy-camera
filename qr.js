/* Minimal QR encoder (byte mode, EC level M, versions 1-10) */
const QR=(()=>{
 const EXP=new Array(512),LOG=new Array(256);
 let x=1;for(let i=0;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&256)x^=0x11d}for(let i=255;i<512;i++)EXP[i]=EXP[i-255];
 const mul=(a,b)=>a&&b?EXP[LOG[a]+LOG[b]]:0;
 const gen=n=>{let g=[1];for(let i=0;i<n;i++){const ng=new Array(g.length+1).fill(0);for(let j=0;j<g.length;j++){ng[j]^=g[j];ng[j+1]^=mul(g[j],EXP[i])}g=ng}return g};
 const rs=(data,n)=>{const g=gen(n),r=new Array(n).fill(0);for(const d of data){const f=d^r[0];r.shift();r.push(0);if(f)for(let i=0;i<n;i++)r[i]^=mul(g[i+1],f)}return r};
 const VT=[null,{g:[[1,16]],ec:10,al:[]},{g:[[1,28]],ec:16,al:[6,18]},{g:[[1,44]],ec:26,al:[6,22]},{g:[[2,32]],ec:18,al:[6,26]},{g:[[2,43]],ec:24,al:[6,30]},{g:[[4,27]],ec:16,al:[6,34]},{g:[[4,31]],ec:18,al:[6,22,38]},{g:[[2,38],[2,39]],ec:22,al:[6,24,42]},{g:[[3,36],[2,37]],ec:22,al:[6,26,46]},{g:[[4,43],[1,44]],ec:26,al:[6,28,50]}];
 const dataCap=v=>VT[v].g.reduce((a,[n,d])=>a+n*d,0);
 const dig=d=>{let n=0;while(d){n++;d>>>=1}return n};
 const bchFmt=data=>{let d=data<<10;while(dig(d)-dig(0x537)>=0)d^=0x537<<(dig(d)-dig(0x537));return((data<<10)|d)^0x5412};
 const bchVer=data=>{let d=data<<12;while(dig(d)-dig(0x1f25)>=0)d^=0x1f25<<(dig(d)-dig(0x1f25));return(data<<12)|d};
 const MASK=[(r,c)=>(r+c)%2===0,(r,c)=>r%2===0,(r,c)=>c%3===0,(r,c)=>(r+c)%3===0,(r,c)=>(Math.floor(r/2)+Math.floor(c/3))%2===0,(r,c)=>(r*c)%2+(r*c)%3===0,(r,c)=>((r*c)%2+(r*c)%3)%2===0,(r,c)=>((r+c)%2+(r*c)%3)%2===0];
 function bytes(s){return Array.from(new TextEncoder().encode(s))}
 function penalty(m,n){let p=0;
  for(let r=0;r<n;r++){for(const get of [(i)=>m[r][i],(i)=>m[i][r]]){let run=1;for(let i=1;i<n;i++){if(get(i)===get(i-1)){run++;if(run===5)p+=3;else if(run>5)p++}else run=1}}}
  for(let r=0;r<n-1;r++)for(let c=0;c<n-1;c++){const v=m[r][c];if(v===m[r][c+1]&&v===m[r+1][c]&&v===m[r+1][c+1])p+=3}
  const pat=[1,0,1,1,1,0,1,0,0,0,0],rev=[0,0,0,0,1,0,1,1,1,0,1];
  for(let r=0;r<n;r++)for(let c=0;c<=n-11;c++){let a=true,b=true,a2=true,b2=true;for(let k=0;k<11;k++){const h=m[r][c+k],v=m[c+k][r];if(h!==pat[k])a=false;if(h!==rev[k])b=false;if(v!==pat[k])a2=false;if(v!==rev[k])b2=false}if(a||b)p+=40;if(a2||b2)p+=40}
  let dark=0;for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(m[r][c])dark++;p+=Math.floor(Math.abs(dark*100/(n*n)-50)/5)*10;return p}
 function matrix(text){
  const data=bytes(text);let v=1;
  for(;v<=10;v++){if(data.length<=dataCap(v)-(v>=10?3:2))break}
  if(v>10)throw new Error('qr too long');
  const info=VT[v],total=dataCap(v),bits=[];
  const put=(val,len)=>{for(let i=len-1;i>=0;i--)bits.push((val>>i)&1)};
  put(4,4);put(data.length,v>=10?16:8);data.forEach(b=>put(b,8));
  for(let i=0;i<4&&bits.length<total*8;i++)bits.push(0);
  while(bits.length%8)bits.push(0);
  const cw=[];for(let i=0;i<bits.length;i+=8){let b=0;for(let k=0;k<8;k++)b=(b<<1)|bits[i+k];cw.push(b)}
  for(let pad=0;cw.length<total;pad^=1)cw.push(pad?0x11:0xec);
  const blocks=[];let off=0;for(const [cnt,dc] of info.g)for(let i=0;i<cnt;i++){blocks.push(cw.slice(off,off+dc));off+=dc}
  const eccs=blocks.map(b=>rs(b,info.ec)),out=[],maxd=Math.max(...blocks.map(b=>b.length));
  for(let i=0;i<maxd;i++)blocks.forEach(b=>{if(i<b.length)out.push(b[i])});
  for(let i=0;i<info.ec;i++)eccs.forEach(e=>out.push(e[i]));
  const fin=[];out.forEach(b=>{for(let i=7;i>=0;i--)fin.push((b>>i)&1)});
  const n=17+4*v,m=Array.from({length:n},()=>new Array(n).fill(0)),fn=Array.from({length:n},()=>new Array(n).fill(false));
  const set=(r,c,val)=>{if(r>=0&&r<n&&c>=0&&c<n){m[r][c]=val?1:0;fn[r][c]=true}};
  const finder=(r0,c0)=>{for(let r=-1;r<=7;r++)for(let c=-1;c<=7;c++){const d=r>=0&&r<=6&&c>=0&&c<=6&&(r===0||r===6||c===0||c===6||(r>=2&&r<=4&&c>=2&&c<=4));set(r0+r,c0+c,d)}};
  finder(0,0);finder(0,n-7);finder(n-7,0);
  for(let i=8;i<n-8;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
  const al=info.al;for(const r of al)for(const c of al){if((r===6&&c===6)||(r===6&&c===al[al.length-1])||(r===al[al.length-1]&&c===6))continue;
   for(let dr=-2;dr<=2;dr++)for(let dc=-2;dc<=2;dc++)set(r+dr,c+dc,Math.max(Math.abs(dr),Math.abs(dc))!==1)}
  for(let i=0;i<15;i++){const a=i<6?[i,8]:i<8?[i+1,8]:[n-15+i,8];fn[a[0]][a[1]]=true;const b=i<8?[8,n-i-1]:i<9?[8,15-i]:[8,14-i];fn[b[0]][b[1]]=true}
  fn[n-8][8]=true;m[n-8][8]=1;
  if(v>=7){const vb=bchVer(v);for(let i=0;i<18;i++){const bit=(vb>>i)&1,a=Math.floor(i/3),b=i%3+n-11;m[a][b]=bit;fn[a][b]=true;m[b][a]=bit;fn[b][a]=true}}
  let bi=0,dir=-1,r=n-1;
  for(let c=n-1;c>0;c-=2){if(c===6)c--;for(;;){for(let k=0;k<2;k++){const cc=c-k;if(!fn[r][cc]){m[r][cc]=bi<fin.length?fin[bi]:0;bi++}}r+=dir;if(r<0||r>=n){dir=-dir;r+=dir;break}}}
  let best=null,bp=1e9;
  for(let mk=0;mk<8;mk++){const t=m.map(row=>row.slice());
   for(let r2=0;r2<n;r2++)for(let c2=0;c2<n;c2++)if(!fn[r2][c2]&&MASK[mk](r2,c2))t[r2][c2]^=1;
   const f=bchFmt(mk);for(let i=0;i<15;i++){const bit=(f>>i)&1;const a=i<6?[i,8]:i<8?[i+1,8]:[n-15+i,8];t[a[0]][a[1]]=bit;const b=i<8?[8,n-i-1]:i<9?[8,15-i]:[8,14-i];t[b[0]][b[1]]=bit}
   t[n-8][8]=1;const p=penalty(t,n);if(p<bp){bp=p;best=t}}
  return best}
 function svg(text,px){const m=matrix(text),n=m.length,q=4;let d='';
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(m[r][c])d+=`M${c+q} ${r+q}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n+2*q} ${n+2*q}" width="${px||240}" height="${px||240}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="${n+2*q}" height="${n+2*q}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`}
 return {matrix,svg}})();

