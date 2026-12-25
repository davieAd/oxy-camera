/* Camera driver. Everything that touches the hardware lives here, so a native
   iOS (AVFoundation) version can later replace only this layer. */
const Cam={
 stream:null,track:null,
 RES:{720:[1280,720],1080:[1920,1080],2160:[3840,2160]},
 async open({deviceId,facing='environment',res=1080,fps=30,audio=true,audioId}){
  this.stop();
  const [w,h]=this.RES[res];
  const video={width:{ideal:w},height:{ideal:h},frameRate:{ideal:fps}};
  if(deviceId)video.deviceId={exact:deviceId};else video.facingMode={ideal:facing};
  const a=audio?{echoCancellation:false,noiseSuppression:false,autoGainControl:false}:false;
  if(a&&audioId)a.deviceId={exact:audioId};
  try{this.stream=await navigator.mediaDevices.getUserMedia({video,audio:a})}
  catch(e){if(!a)throw e;this.stream=await navigator.mediaDevices.getUserMedia({video,audio:false})}
  this.track=this.stream.getVideoTracks()[0];
  return this.stream;
 },
 stop(){this.stream&&this.stream.getTracks().forEach(t=>t.stop());this.stream=this.track=null},
 caps(){return this.track&&this.track.getCapabilities?this.track.getCapabilities():{}},
 settings(){return this.track?this.track.getSettings():{}},
 async set(c){try{await this.track.applyConstraints({advanced:[c]});return true}catch(e){return false}},
 async mics(){return (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput')},
 async lenses(){return (await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput')}
};
