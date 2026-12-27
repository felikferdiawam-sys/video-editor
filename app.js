'use strict';

/* ============================================================
   Video Sound Editor — client-side audio editor
   Web Audio API + FFmpeg.wasm (procedural sound effects)
   ============================================================ */

const EFFECTS = {
  rain:    '🌧️ Hujan',
  wind:    '🌬️ Angin',
  birds:   '🐦 Burung',
  ocean:   '🌊 Ombak',
  thunder: '⛈️ Guntur',
  fire:    '🔥 Api',
};

const state = {
  videoFile: null,
  videoURL: null,
  originalBuffer: null,
  sampleRate: 44100,
  tracks: [],
  effectCache: {},
  master: { volume: 1, low: 0, mid: 0, high: 0, noiseReduce: false, gate: -40 },
  bitrate: 192,
  playhead: 0,
  totalDuration: 0,
  isPlaying: false,
  audioCtx: null,
  scheduled: [],
  rafId: null,
  startCtxTime: 0,
  startOffset: 0,
  ffmpeg: null,
  fetchFile: null,
  ffmpegPromise: null,
  zoom: 100,
  videoSpeed: 1, // pengali kecepatan video (independen, di atas sync audio)
  videoCrop: { enabled:false, left:0, right:0, top:0, bottom:0 },
  videoFreeze: { enabled:false, at:0, dur:2 }, // 'at' = posisi pada SUMBU FINAL (output)
  videoRepeat: { enabled:false, start:0, end:3, count:2 }, // repeat segmen [start,end] sebanyak count kali TOTAL (video saja)
  videoLanes: { main: [], overlay: [] }, // lane CapCut: klip {id, srcStart, srcEnd, start} — sumbu base (audio), top-wins (main di atas)
  videoSel: null, // {lane:'main'|'overlay', id}
  videoLanesTouched: false,
};

let trackSeq = 0;

/* ---------------- helpers ---------------- */
function $(id){ return document.getElementById(id); }
function log(msg, cls){ const el=$('status'); const d=document.createElement('div'); if(cls)d.className=cls; d.textContent=msg; el.appendChild(d); el.scrollTop=el.scrollHeight; }
function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }
function fmt(t){ if(!isFinite(t)||t<0)t=0; const m=Math.floor(t/60); const s=Math.floor(t%60); return m+':'+(s<10?'0':'')+s; }
function fmtVal(v,unit){ if(unit==='dB') return (v>0?'+':'')+v.toFixed(1)+' dB'; if(unit==='s') return v.toFixed(2)+'s'; if(unit==='x') return v.toFixed(2)+'x'; if(unit==='st') return (v>0?'+':'')+v.toFixed(1)+' st'; if(unit===''||unit==null) return v.toFixed(2); return v; }
function u8ToArrayBuffer(u8){ return u8.buffer.slice(u8.byteOffset, u8.byteOffset+u8.byteLength); }

// jalankan perintah ffmpeg dan LEMPAR error jika exit code != 0
async function runFF(ffmpeg, args, label){
  const code = await ffmpeg.exec(args);
  if(code !== 0 && code !== undefined && code !== null){
    throw new Error('ffmpeg gagal ('+(label||'perintah')+', exit code '+code+')');
  }
  // pun begitu, kode lama mengembalikan undefined untuk sukses — perlakukan undefined sbg sukses
  return code;
}

function getCtx(){
  if(!state.audioCtx) state.audioCtx = new (window.AudioContext||window.webkitAudioContext)();
  if(state.audioCtx.state==='suspended') state.audioCtx.resume();
  return state.audioCtx;
}

function fillWhite(buf){ for(let ch=0;ch<buf.numberOfChannels;ch++){ const d=buf.getChannelData(ch); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1; } return buf; }
function fillBrown(buf){ for(let ch=0;ch<buf.numberOfChannels;ch++){ const d=buf.getChannelData(ch); let last=0; for(let i=0;i<d.length;i++){ const w=Math.random()*2-1; last=(last+0.02*w)/1.02; d[i]=last*3.5; } } return buf; }

function makeIR(ctx, dur=2.2, decay=3){
  const rate=ctx.sampleRate, len=Math.floor(rate*dur);
  const buf=ctx.createBuffer(2,len,rate);
  for(let ch=0;ch<2;ch++){ const d=buf.getChannelData(ch); for(let i=0;i<len;i++){ const t=i/len; d[i]=(Math.random()*2-1)*Math.pow(1-t,decay); } }
  return buf;
}

/* ---------------- procedural sound effects ---------------- */
async function renderEffect(type, dur=6){
  const sr=44100;
  const off=new OfflineAudioContext(2, Math.ceil(sr*dur), sr);
  const dest=off.destination;

  if(type==='rain'){
    const n=off.createBufferSource(); n.buffer=fillWhite(off.createBuffer(2,sr*dur,sr));
    const hp=off.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=600;
    const bp=off.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=2200; bp.Q.value=0.5;
    n.connect(hp); hp.connect(bp); bp.connect(dest); n.start();
    for(let i=0;i<dur*10;i++){ const t=Math.random()*dur; const o=off.createOscillator(); o.type='sine'; o.frequency.value=2500+Math.random()*5000;
      const g=off.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(0.04,t+0.002); g.gain.exponentialRampToValueAtTime(0.0001,t+0.06);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t+0.08); }
  }
  else if(type==='wind'){
    const n=off.createBufferSource(); n.buffer=fillBrown(off.createBuffer(2,sr*dur,sr));
    const lp=off.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=500; lp.Q.value=2;
    const lfo=off.createOscillator(); lfo.frequency.value=0.1; const lfg=off.createGain(); lfg.gain.value=300; lfo.connect(lfg); lfg.connect(lp.frequency); lfo.start();
    const g=off.createGain(); g.gain.value=0.7; const lfo2=off.createOscillator(); lfo2.frequency.value=0.07; const lvg=off.createGain(); lvg.gain.value=0.3; lfo2.connect(lvg); lvg.connect(g.gain); lfo2.start();
    n.connect(lp); lp.connect(g); g.connect(dest); n.start();
  }
  else if(type==='birds'){
    for(let i=0;i<dur*4;i++){ const t=Math.random()*dur; const o=off.createOscillator(); o.type='sine';
      const f0=1800+Math.random()*2500; o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(f0*(1.2+Math.random()*0.6),t+0.05); o.frequency.exponentialRampToValueAtTime(f0*0.8,t+0.12);
      const g=off.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(0.08,t+0.01); g.gain.exponentialRampToValueAtTime(0.0001,t+0.14);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t+0.16); }
  }
  else if(type==='ocean'){
    const n=off.createBufferSource(); n.buffer=fillBrown(off.createBuffer(2,sr*dur,sr));
    const lp=off.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=700;
    const g=off.createGain(); g.gain.value=0.4; const lfo=off.createOscillator(); lfo.frequency.value=0.15; const lg=off.createGain(); lg.gain.value=0.35; lfo.connect(lg); lg.connect(g.gain); lfo.start();
    n.connect(lp); lp.connect(g); g.connect(dest); n.start();
  }
  else if(type==='thunder'){
    const n=off.createBufferSource(); n.buffer=fillBrown(off.createBuffer(2,sr*dur,sr));
    const lp=off.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=200;
    const g=off.createGain(); g.gain.value=0.5;
    for(let i=0;i<Math.max(1,dur/4);i++){ const t=Math.random()*dur; g.gain.setValueAtTime(0.2,t); g.gain.linearRampToValueAtTime(0.9,t+0.3); g.gain.linearRampToValueAtTime(0.2,t+2); }
    n.connect(lp); lp.connect(g); g.connect(dest); n.start();
  }
  else if(type==='fire'){
    const n=off.createBufferSource(); n.buffer=fillBrown(off.createBuffer(2,sr*dur,sr));
    const lp=off.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=400; const g=off.createGain(); g.gain.value=0.4; n.connect(lp); lp.connect(g); g.connect(dest); n.start();
    for(let i=0;i<dur*30;i++){ const t=Math.random()*dur; const o=off.createOscillator(); o.type='square'; o.frequency.value=800+Math.random()*2000;
      const cg=off.createGain(); cg.gain.setValueAtTime(0.05,t); cg.gain.exponentialRampToValueAtTime(0.0001,t+0.03); o.connect(cg); cg.connect(dest); o.start(t); o.stop(t+0.04); }
  }
  return off.startRendering();
}

/* ---------------- edit video: repeat + freeze + crop ----------------
   Sumbu waktu:
     base axis   = timeline audio (0..totalDuration)
     pre-freeze  = base + repeat diterapkan
     final axis  = pre-freeze + freeze (dipakai ruler/playhead)
   Freeze & repeat HANYA memengaruhi video — audio tetap kontinu. */
function freezeActive(){ const f=state.videoFreeze; return !!(f && f.enabled && f.dur>0.01); }
function repeatActive(){ const r=state.videoRepeat; return !!(r && r.enabled && (r.count|0)>1 && (r.end-r.start)>0.05); }
function repeatExtra(){ const r=state.videoRepeat; return repeatActive()? (r.count-1)*(r.end-r.start) : 0; }
function effDur(){ return Math.max(state.totalDuration, videoEditEnd()) + repeatExtra() + (freezeActive()? Math.min(state.videoFreeze.dur,600) : 0); }
// pre-freeze axis → base axis (undo repeat)
function repeatOutToBase(p){
  const r=state.videoRepeat; if(!repeatActive()) return p;
  const A=r.start, B=r.end, L=B-A, N=r.count;
  if(p<A) return p;
  if(p<A+N*L) return A+((p-A)%L);
  return B+(p-A-N*L);
}
// final axis → pre-freeze axis (undo freeze)
function finalToPreFreeze(o){
  const f=state.videoFreeze; if(!freezeActive()) return o;
  if(o<f.at) return o;
  if(o<f.at+f.dur) return f.at;
  return o-f.dur;
}
// final axis → base axis
function outToBase(o){ return repeatOutToBase(finalToPreFreeze(o)); }
// waktu source video (detik file asli) pada posisi output o
function videoSourceFor(o){ return sourceTimeAt(o); }
// frame yang ditahan oleh freeze (null jika tidak ada klip di titik freeze)
function freezeSourceTime(){ const t=sourceTimeAt(state.videoFreeze.at); return t==null?0:t; }
// apakah posisi output o berada di dalam jendela freeze
function freezeWindowAt(o){ const f=state.videoFreeze; return freezeActive() && o>=f.at && o<f.at+f.dur; }
function cropOn(){ const c=state.videoCrop; return c.enabled && (c.left+c.right+c.top+c.bottom)>0.001; }
function cropRect(){
  const v=$('video');
  const vw=(v&&v.videoWidth)?v.videoWidth:1920, vh=(v&&v.videoHeight)?v.videoHeight:1080;
  const c=state.videoCrop;
  const l=c.left*vw, r=c.right*vw, t=c.top*vh, b=c.bottom*vh;
  const cw=Math.max(16, vw-l-r), ch=Math.max(16, vh-t-b);
  return { vw, vh, cx:Math.round(l), cy:Math.round(t), cw:Math.round(cw), ch:Math.round(ch) };
}
let cropEditMode=false; // true saat pengguna masuk mode "atur crop langsung di preview"
function setCropEditMode(on){
  cropEditMode=!!on && !!state.videoCrop.enabled;
  const btn=$('cropEditToggle'); if(btn) btn.classList.toggle('on', cropEditMode);
  applyCropPreview();
}
function applyCropPreview(){
  const wrap=$('cropZoom'), info=$('cropInfo');
  const r=cropRect();
  const showOverlay=cropEditMode && !!state.videoCrop.enabled;
  const ov=$('cropOverlay'); if(ov) ov.classList.toggle('hidden', !showOverlay);
  if(showOverlay){
    // mode edit crop: tampilkan video utuh 1:1 (zoom dimatikan) + kotak interaktif
    if(wrap) wrap.style.transform='none';
    syncCropOverlay();
  } else if(!cropOn()){
    if(wrap) wrap.style.transform='';
  } else {
    const sx=r.vw/r.cw, sy=r.vh/r.ch;
    wrap.style.transform='translate('+(-(state.videoCrop.left*r.vw)/r.cw*100)+'%, '+(-(state.videoCrop.top*r.vh)/r.ch*100)+'%) scale('+sx+', '+sy+')';
  }
  if(info) info.textContent='Area: '+r.cw+'×'+r.ch+' px ('+Math.round(r.cw/r.vw*100)+'% × '+Math.round(r.ch/r.vh*100)+'%)';
}
// sinkron posisi mask & kotak overlay crop
function syncCropOverlay(){
  const ov=$('cropOverlay'); if(!ov || ov.classList.contains('hidden')) return;
  const c=state.videoCrop;
  const L=c.left*100, T=c.top*100, W=(1-c.left-c.right)*100, H=(1-c.top-c.bottom)*100, R=c.right*100, B=c.bottom*100;
  const box=$('cropBox');
  if(box){ box.style.left=L+'%'; box.style.top=T+'%'; box.style.width=W+'%'; box.style.height=H+'%'; }
  const set=(id,style)=>{ const el=$(id); if(el) Object.assign(el.style,style); };
  set('coTop',{left:'0',top:'0',width:'100%',height:T+'%'});
  set('coBottom',{left:'0',top:(T+H)+'%',width:'100%',height:B+'%'});
  set('coLeft',{left:'0',top:T+'%',width:L+'%',height:H+'%'});
  set('coRight',{left:(L+W)+'%',top:T+'%',width:R+'%',height:H+'%'});
}


/* ---------------- drag & drop: ruler (freeze/repeat) + crop overlay ---------------- */
function syncCropSlidersUI(){
  document.querySelectorAll('#cropSliders input[type=range]').forEach(inp=>{
    const k=inp.dataset.key; if(!k) return;
    inp.value=state.videoCrop[k];
    const lab=inp.parentElement?inp.parentElement.querySelector('.ctrl-val'):null;
    if(lab) lab.textContent=Math.round(state.videoCrop[k]*100)+'%';
  });
}
function syncVideoEditInputs(){
  const f=state.videoFreeze, r=state.videoRepeat;
  const setV=(id,v)=>{ const el=$(id); if(el) el.value=Math.round(v*10)/10; };
  setV('freezeAt', f.at); setV('freezeDur', f.dur);
  setV('repeatStart', r.start); setV('repeatEnd', r.end);
  const rc=$('repeatCount'); if(rc) rc.value=r.count;
  const fe=$('freezeEnabled'); if(fe) fe.checked=!!f.enabled;
  const re=$('repeatEnabled'); if(re) re.checked=!!r.enabled;
}
let tlQueued=false;
function updateTimelineSoon(){
  if(tlQueued) return; tlQueued=true;
  requestAnimationFrame(()=>{ tlQueued=false; updateTimeline(); updateTotal(); });
}
function showVideoFrameFor(tOut){
  const v=$('video'); if(!v || !state.videoURL) return;
  const inF=freezeWindowAt(tOut);
  const fb=$('freezeBadge'); if(fb) fb.classList.toggle('hidden', !inF);
  const srcT=sourceTimeAt(tOut);
  if(srcT==null){ blackOn(true); try{ v.pause(); }catch(e){} return; }
  blackOn(false);
  const vt=Math.max(0, srcT);
  try{ v.currentTime=vt; v.playbackRate=clampVideoRate(effectiveVideoSpeed()); }catch(e){}
}
// ---- ruler drag ----
let rulerDrag=null;
function rulerSecFromEvent(e){
  const r=$('ruler').getBoundingClientRect();
  return clamp(((e.clientX-r.left)/Math.max(1,r.width))*effDur(), 0, effDur());
}
function onRulerPointerDown(e){
  const h=e.target.closest('[data-drag]'); if(!h) return;
  e.preventDefault();
  if(state.isPlaying) pausePlayback();
  const t=rulerSecFromEvent(e);
  const rp=state.videoRepeat, f=state.videoFreeze, mode=h.dataset.drag;
  rulerDrag={ mode, grab: mode==='rep-start'?rp.start-t : mode==='rep-end'?rp.end-t : mode==='rep-move'?rp.start-t : mode==='frz-move'?f.at-t : 0 };
  window.addEventListener('pointermove', onRulerPointerMove);
  window.addEventListener('pointerup', onRulerPointerUp, {once:true});
}
function onRulerPointerMove(e){
  if(!rulerDrag) return;
  const t=rulerSecFromEvent(e);
  const T=state.totalDuration||1, rp=state.videoRepeat, f=state.videoFreeze, m=rulerDrag.mode;
  if(m==='rep-start'){ rp.start=clamp(t+rulerDrag.grab, 0, rp.end-0.2); }
  else if(m==='rep-end'){ rp.end=clamp(t+rulerDrag.grab, rp.start+0.2, T); }
  else if(m==='rep-move'){ const len=rp.end-rp.start; const ns=clamp(t+rulerDrag.grab, 0, Math.max(0,T-len)); rp.start=ns; rp.end=ns+len; }
  else if(m==='frz-move'){ f.at=clamp(t+rulerDrag.grab, 0, Math.max(0, effDur()-f.dur)); }
  else if(m==='frz-dur'){ f.dur=clamp(t-f.at, 0.5, 10); }
  syncVideoEditInputs();
  state.playhead=clamp(state.playhead,0,effDur());
  updatePlayhead(); updateTime();
  showVideoFrameFor(state.playhead);
  updateTimelineSoon();
}
function onRulerPointerUp(){
  rulerDrag=null;
  window.removeEventListener('pointermove', onRulerPointerMove);
  updateTimeline(); updateTotal();
}
// ---- crop overlay drag ----
let cropDrag=null;
function onCropPointerDown(e){
  if(!cropEditMode) return;
  const h=e.target.closest('[data-h]'); if(!h) return;
  e.preventDefault();
  const rect=$('cropOverlay').getBoundingClientRect();
  cropDrag={ mode:h.dataset.h, x0:e.clientX, y0:e.clientY, fw:Math.max(1,rect.width), fh:Math.max(1,rect.height), c:{...state.videoCrop} };
  window.addEventListener('pointermove', onCropPointerMove);
  window.addEventListener('pointerup', onCropPointerUp, {once:true});
}
function onCropPointerMove(e){
  if(!cropDrag) return;
  const dx=(e.clientX-cropDrag.x0)/cropDrag.fw, dy=(e.clientY-cropDrag.y0)/cropDrag.fh;
  const MIN=0.15, CAP=0.45, PAIR=0.9, m=cropDrag.mode;
  const c={...cropDrag.c};
  if(m==='move'){
    const mx=clamp(dx, -c.left, c.right), my=clamp(dy, -c.top, c.bottom);
    c.left+=mx; c.right-=mx; c.top+=my; c.bottom-=my;
  } else {
    if(m.includes('w')) c.left  = clamp(cropDrag.c.left  + dx, 0, Math.min(CAP, PAIR-c.right,  1-c.right -MIN));
    if(m.includes('e')) c.right = clamp(cropDrag.c.right - dx, 0, Math.min(CAP, PAIR-c.left,   1-c.left  -MIN));
    if(m.includes('n')) c.top   = clamp(cropDrag.c.top   + dy, 0, Math.min(CAP, PAIR-c.bottom, 1-c.bottom-MIN));
    if(m.includes('s')) c.bottom= clamp(cropDrag.c.bottom- dy, 0, Math.min(CAP, PAIR-c.top,    1-c.top   -MIN));
  }
  Object.assign(state.videoCrop, c);
  state.videoCrop.enabled=true; const ce=$('cropEnabled'); if(ce) ce.checked=true;
  syncCropSlidersUI(); applyCropPreview();
}
function onCropPointerUp(){
  cropDrag=null;
  window.removeEventListener('pointermove', onCropPointerMove);
}



/* ---------------- waveform audio & filmstrip thumbs ---------------- */
function trackPeaks(t, n){
  if(t._peaks && t._peaks.n===n) return t._peaks.p;
  const buf=t.buffer; if(!buf) return null;
  n=Math.max(64, n|0);
  const len=buf.length, step=Math.max(1,Math.floor(len/n));
  const p=new Float32Array(n*2);
  // mixdown mono sederhana
  const ch0=buf.getChannelData(0), ch1=buf.numberOfChannels>1?buf.getChannelData(1):null;
  for(let i=0;i<n;i++){
    let mn=1, mx=-1;
    const s=i*step, e=Math.min(len, s+step);
    for(let j=s;j<e;j++){
      let v=ch0[j]; if(ch1) v=(v+ch1[j])*0.5;
      if(v<mn)mn=v; if(v>mx)mx=v;
    }
    p[i*2]=mn; p[i*2+1]=mx;
  }
  t._peaks={n, p};
  return p;
}
function drawTrackWave(canvas, t){
  if(!canvas) return;
  const w=canvas.width=Math.max(60, canvas.offsetWidth||220);
  const h=canvas.height=Math.max(28, canvas.offsetHeight||40);
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,w,h);
  const p=trackPeaks(t, Math.floor(w/2)); if(!p) return;
  ctx.fillStyle = t.type==='effect' ? 'rgba(196,181,253,.85)' : 'rgba(103,232,249,.85)';
  const mid=h/2, n=p.length/2;
  for(let i=0;i<n;i++){
    const x=Math.floor(i*w/n);
    const y1=mid+p[i*2]*mid*0.92, y2=mid+p[i*2+1]*mid*0.92;
    ctx.fillRect(x, Math.min(y1,y2), Math.max(1,Math.ceil(w/n)), Math.max(1,Math.abs(y1-y2)));
  }
}
// filmstrip untuk klip video (hidden <video> + canvas)
let thumbQueue=Promise.resolve();
function captureClipThumbs(c){
  thumbQueue=thumbQueue.then(()=>doCaptureClip(c)).catch(()=>{});
  return thumbQueue;
}
async function doCaptureClip(c){
  const v=$('thumbVideo'); if(!v || !state.videoURL) return;
  if(v.getAttribute('src')!==state.videoURL){ v.src=state.videoURL; }
  if(v.readyState<1){ await new Promise(r=>{ const h=()=>{ v.removeEventListener('loadedmetadata',h); r(); }; v.addEventListener('loadedmetadata',h); setTimeout(r,1200); }); }
  const seg=Math.max(0.05, c.srcEnd-c.srcStart);
  const n=Math.min(4, Math.max(1, Math.round(seg/2.5)+1));
  const urls=[];
  for(let i=0;i<n;i++){
    const t=clamp(c.srcStart + (i+0.5)/n*seg, 0, Math.max(0,(v.duration||seg)-0.05));
    await new Promise(res=>{
      let done=false; const finish=()=>{ if(done) return; done=true; v.removeEventListener('seeked',finish); res(); };
      v.addEventListener('seeked',finish);
      try{ v.currentTime=t; }catch(e){ finish(); }
      setTimeout(finish,700);
    });
    try{
      const cv=document.createElement('canvas'); cv.width=128; cv.height=72;
      cv.getContext('2d').drawImage(v,0,0,cv.width,cv.height);
      urls.push(cv.toDataURL('image/jpeg',0.55));
    }catch(e){}
  }
  c.thumbs=urls;
  renderVideoLanes();
}
function captureAllLaneThumbs(){
  for(const ln of ['main','overlay'])
    for(const c of state.videoLanes[ln])
      if(!c.thumbs) captureClipThumbs(c);
}

/* ---------------- CapCut lanes: render, drag, split/insert/delete ---------------- */
function laneOut(c){ return clipEnd(c); }
function prevClip(list,c){ let best=null; for(const o of list){ if(o===c) continue; if(clipEnd(o)<=c.start+1e-6 && (!best || o.start>best.start)) best=o; } return best; }
function nextClip(list,c){ let best=null; for(const o of list){ if(o===c) continue; if(o.start>=clipEnd(c)-1e-6 && (!best || o.start<best.start)) best=o; } return best; }
function overlapsAny(list,s,e,excludeId){ for(const o of list){ if(o.id===excludeId) continue; if(s < clipEnd(o)-1e-6 && e > o.start+1e-6) return true; } return false; }
function clampNoOverlap(others,start,len){
  const sorted=others.slice().sort((a,b)=>a.start-b.start);
  for(const o of sorted){
    if(start < clipEnd(o) && start+len > o.start){
      const before=o.start-len, after=clipEnd(o);
      start = (Math.abs(start-before) <= Math.abs(after-start)) ? before : after;
    }
  }
  return Math.max(0,start);
}
function laneId(name){ return name==='main' ? 'laneMain' : 'laneOverlay'; }
function renderVideoLanes(){
  const T=effDur()||1;
  const sel=state.videoSel;
  for(const name of ['main','overlay']){
    const el=$(laneId(name)); if(!el) continue;
    el.innerHTML='';
    for(const c of state.videoLanes[name]){
      const d=document.createElement('div');
      d.className='vclip'+((sel && sel.lane===name && sel.id===c.id)?' sel':'');
      d.dataset.lane=name; d.dataset.id=c.id;
      d.style.left=(c.start/T*100)+'%';
      d.style.width=Math.max(1.2, clipOutLen(c)/T*100)+'%';
      const thumbs=(c.thumbs&&c.thumbs.length) ? '<div class="vc-thumbs">'+c.thumbs.map(u=>'<img src="'+u+'" alt="">').join('')+'</div>' : '';
      d.innerHTML='<span class="vc-edge vc-left" data-vdrag="vtrimL"></span>'+thumbs+'<span class="vc-name">'+fmt(c.srcStart)+'–'+fmt(c.srcEnd)+'</span><span class="vc-edge vc-right" data-vdrag="vtrimR"></span>';
      d.title='src '+fmt(c.srcStart)+'–'+fmt(c.srcEnd)+' · mulai '+fmt(c.start)+' · durasi '+fmt(clipOutLen(c));
      el.appendChild(d);
    }
  }
  const ib=$('videoInsertBtn');
  if(ib) ib.textContent = (sel && sel.lane==='overlay') ? '⬆ Sisipkan ke atas' : '⬇ Sisipkan di bawah';
}
let laneQueued=false;
function syncLaneUI(){
  if(laneQueued) return; laneQueued=true;
  requestAnimationFrame(()=>{
    laneQueued=false;
    renderVideoLanes();
    updateTotal(); updatePlayhead(); updateTime();
    if(!state.isPlaying) showVideoFrameFor(state.playhead);
  });
}
let vdrag=null;
function secFromLaneEvent(e, laneEl){
  const r=laneEl.getBoundingClientRect();
  return clamp(((e.clientX-r.left)/Math.max(1,r.width))*effDur(), 0, effDur());
}
function onLanePointerDown(e){
  const clipEl=e.target.closest('.vclip'); if(!clipEl) return;
  e.preventDefault();
  if(state.isPlaying) pausePlayback();
  const grip=e.target.closest('[data-vdrag]');
  const mode=grip ? grip.dataset.vdrag : 'vmove';
  const laneName=clipEl.dataset.lane, id=clipEl.dataset.id;
  state.videoSel={lane:laneName, id};
  const list=state.videoLanes[laneName];
  const c=list.find(x=>x.id===id); if(!c) return;
  const sec=secFromLaneEvent(e, clipEl.parentElement);
  vdrag={ mode, id, lane:laneName, cStart:c.start, srcStart:c.srcStart, srcEnd:c.srcEnd, grab: sec - c.start };
  window.addEventListener('pointermove', onLanePointerMove);
  window.addEventListener('pointerup', onLanePointerUp, {once:true});
  syncLaneUI();
}
function findClipEverywhere(id){
  for(const ln of ['main','overlay']){
    const c=state.videoLanes[ln].find(x=>x.id===id);
    if(c) return {c, lane:ln};
  }
  return null;
}
function onLanePointerMove(e){
  if(!vdrag) return;
  const found=findClipEverywhere(vdrag.id); if(!found) return;
  let {c, lane}=found; let list=state.videoLanes[lane];
  const ml=$('laneMain').getBoundingClientRect(), ol=$('laneOverlay').getBoundingClientRect();
  let targetLane=lane;
  if(e.clientY>=ol.top-8 && e.clientY<=ol.bottom+8) targetLane='overlay';
  else if(e.clientY>=ml.top-8 && e.clientY<=ml.bottom+8) targetLane='main';
  const vSpeed=effectiveVideoSpeed();
  const srcDur=($('video')&&isFinite($('video').duration))?$('video').duration:60;
  const minSrc=0.2;
  if(vdrag.mode==='vmove'){
    // migrasi antar lane (jika pointer di atas lane lain & tidak tabrakan)
    if(targetLane!==lane){
      const len=clipOutLen(c);
      if(!overlapsAny(state.videoLanes[targetLane], c.start, c.start+len, c.id)){
        list.splice(list.indexOf(c),1); state.videoLanes[targetLane].push(c);
        vdrag.lane=targetLane; lane=targetLane; list=state.videoLanes[lane]; vdrag.id=c.id;
      }
    }
    const len=clipOutLen(c);
    const refEl=$(laneId(lane));
    const sec=secFromLaneEvent(e, refEl);
    const others=list.filter(x=>x.id!==c.id);
    let ns=clampNoOverlap(others, Math.max(0, sec - vdrag.grab), len);
    c.start=ns;
  } else if(vdrag.mode==='vtrimL'){
    const refEl=$(laneId(lane));
    const sec=secFromLaneEvent(e, refEl);
    const end=clipEnd(c);
    const others=list.filter(x=>x.id!==c.id);
    const prev=prevClip(others,c); const prevEnd=prev?clipEnd(prev):0;
    const minStart=Math.max(prevEnd, c.start - c.srcStart/vSpeed); // srcStart >= 0
    const ns=clamp(sec, minStart, Math.max(minStart, end - 0.2));
    const deltaOut=ns - c.start;
    c.srcStart=clamp(c.srcStart + deltaOut*vSpeed, 0, c.srcEnd - minSrc);
    c.start=ns;
  } else if(vdrag.mode==='vtrimR'){
    const refEl=$(laneId(lane));
    const sec=secFromLaneEvent(e, refEl);
    const start=c.start;
    const others=list.filter(x=>x.id!==c.id);
    const next=nextClip(others,c); const nextStart=next?next.start:Infinity;
    const maxEnd=Math.min(start + (srcDur - c.srcStart)/vSpeed, nextStart);
    const ne=clamp(sec, Math.min(maxEnd, start + 0.2), Math.max(start + 0.2, maxEnd));
    c.srcEnd=clamp(c.srcStart + (ne - start)*vSpeed, c.srcStart + minSrc, srcDur);
  }
  state.videoLanesTouched=true;
  syncLaneUI();
}
function onLanePointerUp(){
  vdrag=null;
  window.removeEventListener('pointermove', onLanePointerMove);
  syncLaneUI();
  updateTimeline();
}
function selectedClipLoc(){
  const sel=state.videoSel; if(!sel) return null;
  const c=state.videoLanes[sel.lane].find(x=>x.id===sel.id);
  return c ? {c, lane:sel.lane} : null;
}
function targetClipLoc(){
  const sel=selectedClipLoc(); if(sel) return sel;
  const s=Math.max(0, outToBase(state.playhead));
  const c=topClipAt(s); if(!c) return null;
  const lane=state.videoLanes.main.includes(c)?'main':'overlay';
  return {c, lane};
}
function videoSplitAtPlayhead(){
  const t=Math.max(0, outToBase(state.playhead));
  const loc=targetClipLoc(); if(!loc){ log('Tidak ada klip pada posisi playhead.','err'); return; }
  const {c, lane}=loc;
  const vSpeed=effectiveVideoSpeed();
  const rel=t - c.start;
  const lenOut=clipOutLen(c);
  if(rel<=0.02 || rel>=lenOut-0.02){ log('Geser playhead ke dalam badan klip untuk memotong.','err'); return; }
  const srcSplit=c.srcStart + rel*vSpeed;
  const a=mkClip(c.srcStart, srcSplit, c.start);
  const b=mkClip(srcSplit, c.srcEnd, c.start+rel);
  const arr=state.videoLanes[lane]; arr.splice(arr.indexOf(c),1,a,b);
  state.videoSel={lane, id:b.id};
  state.videoLanesTouched=true;
  captureClipThumbs(a); captureClipThumbs(b);
  renderVideoLanes(); updateTotal();
  log('Klip dipotong di '+fmt(t)+'.','ok');
}
function videoInsertBelow(){
  const loc=targetClipLoc(); if(!loc){ log('Tidak ada klip untuk disisipkan.','err'); return; }
  const {c, lane}=loc;
  const target=lane==='main' ? 'overlay' : 'main';
  const nc=mkClip(c.srcStart, c.srcEnd, c.start);
  if(c.thumbs) nc.thumbs=c.thumbs;
  if(overlapsAny(state.videoLanes[target], nc.start, nc.start+clipOutLen(nc), null)){
    nc.start=state.videoLanes[target].reduce((m,x)=>Math.max(m,clipEnd(x)),0);
  }
  state.videoLanes[target].push(nc);
  state.videoSel={lane:target, id:nc.id};
  state.videoLanesTouched=true;
  renderVideoLanes(); updateTotal();
  log(lane==='main' ? 'Klip disalin ke lane Bawah — tampil jika tidak tertutup lane Utama.' : 'Klip disalin ke lane Utama.','ok');
}
function videoDeleteSelected(){
  const loc=targetClipLoc(); if(!loc){ log('Tidak ada klip untuk dihapus.','err'); return; }
  const {c, lane}=loc;
  const arr=state.videoLanes[lane]; arr.splice(arr.indexOf(c),1);
  state.videoSel=null;
  state.videoLanesTouched=true;
  renderVideoLanes(); updateTotal();
  if(!state.isPlaying) showVideoFrameFor(state.playhead);
  log('Klip dihapus.','ok');
}

/* ---------------- duration / timeline ---------------- */
function computeDuration(){
  let d = state.originalBuffer ? state.originalBuffer.duration : 10;
  for(const t of state.tracks){
    if(t.type==='original'){ const end=t.start+(t.length||0); if(end>d) d=end; }
    else if(t.length!=null){ const end=t.start+t.length; if(end>d) d=end; }
  }
  state.totalDuration=d;
  return d;
}

function scheduleClip(ctx, track, fromTime, toTime, dest, whenBase){
  // whenBase = waktu ctx yang bersesuaian dengan BASE time fromTime
  // (FREEZE hanya memengaruhi video — audio tidak dipotong/dijeda)
  return scheduleClipRaw(ctx, track, fromTime, toTime, dest, whenBase);
}

function scheduleClipRaw(ctx, track, fromTime, toTime, dest, whenBase){
  const total=state.totalDuration;
  let clipStart=track.start, clipEnd = track.length!=null ? track.start+track.length : total;
  clipStart=Math.max(0,clipStart); clipEnd=Math.min(total,clipEnd);
  if(clipEnd<=clipStart) return [];
  const playStart=Math.max(clipStart, fromTime);
  const playEnd=Math.min(clipEnd, toTime);
  if(playEnd<=playStart) return [];
  const timelineDur=playEnd-playStart;
  const buf=track.buffer; if(!buf) return [];
  const rel=t=>whenBase+(t-fromTime);

  const src=ctx.createBufferSource();
  src.buffer=buf; src.playbackRate.value=track.speed; src.detune.value=track.pitch*100;
  if(track.type==='effect'){ src.loop=true; }

  const bufferOffset = track.type==='effect'
    ? (((playStart-clipStart)%buf.duration)+buf.duration)%buf.duration * track.speed
    : (playStart-clipStart)*track.speed;

  const fade=ctx.createGain();
  const pan=ctx.createStereoPanner? ctx.createStereoPanner() : ctx.createGain();
  if(pan.pan) pan.pan.value=track.pan;

  const eqL=ctx.createBiquadFilter(); eqL.type='lowshelf'; eqL.frequency.value=200; eqL.gain.value=track.low;
  const eqM=ctx.createBiquadFilter(); eqM.type='peaking'; eqM.frequency.value=1000; eqM.Q.value=1; eqM.gain.value=track.mid;
  const eqH=ctx.createBiquadFilter(); eqH.type='highshelf'; eqH.frequency.value=4000; eqH.gain.value=track.high;

  src.connect(fade);
  if(track.reverb>0){
    const conv=ctx.createConvolver(); conv.buffer=makeIR(ctx,2.2,3);
    const wet=ctx.createGain(); wet.gain.value=track.reverb; const dry=ctx.createGain(); dry.gain.value=1;
    fade.connect(dry); dry.connect(eqL); fade.connect(conv); conv.connect(wet); wet.connect(eqL);
  } else { fade.connect(eqL); }
  eqL.connect(eqM); eqM.connect(eqH); eqH.connect(pan); pan.connect(dest);

  const whenT0 = rel(playStart);
  const whenT1 = rel(playEnd);
  const g=fade.gain; g.cancelScheduledValues(whenT0); g.setValueAtTime(1, whenT0);
  if(track.fadeIn>0 && playStart < clipStart+track.fadeIn){
    g.setValueAtTime(0, whenT0);
    g.linearRampToValueAtTime(1, whenT0 + (clipStart+track.fadeIn - playStart));
  }
  if(track.fadeOut>0 && playEnd > clipEnd-track.fadeOut){
    const tStart = whenT1 - (playEnd - (clipEnd-track.fadeOut));
    g.setValueAtTime(1, tStart);
    g.linearRampToValueAtTime(0, whenT1);
  }
  try{ src.start(rel(playStart), Math.max(0,bufferOffset)); src.stop(rel(playEnd)); }catch(e){ /* noop */ }
  return [src];
}

function buildMaster(ctx){
  const input=ctx.createGain(); input.gain.value=1;
  let node=input;
  if(state.master.noiseReduce){
    const hp=ctx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=120; hp.Q.value=0.7;
    node.connect(hp); node=hp;
    const comp=ctx.createDynamicsCompressor();
    comp.threshold.value=state.master.gate; comp.knee.value=0; comp.ratio.value=12; comp.attack.value=0.003; comp.release.value=0.25;
    node.connect(comp); node=comp;
  }
  const master=ctx.createGain(); master.gain.value=state.master.volume;
  node.connect(master);
  const eqL=ctx.createBiquadFilter(); eqL.type='lowshelf'; eqL.frequency.value=200; eqL.gain.value=state.master.low;
  const eqM=ctx.createBiquadFilter(); eqM.type='peaking'; eqM.frequency.value=1000; eqM.Q.value=1; eqM.gain.value=state.master.mid;
  const eqH=ctx.createBiquadFilter(); eqH.type='highshelf'; eqH.frequency.value=4000; eqH.gain.value=state.master.high;
  master.connect(eqL); eqL.connect(eqM); eqM.connect(eqH);
  return { input, tail:eqH };
}

function effectiveVideoSpeed(){
  const orig=state.tracks.find(t=>t.type==='original');
  const base=(orig && orig.syncVideo!==false) ? orig.speed : 1;
  return base * state.videoSpeed;
}
/* ---- lane CapCut: komposit 2 lane, sumbu base (audio) 1:1 ---- */
let clipSeq=1;
function mkClip(srcStart,srcEnd,start){
  return { id:'vc'+(clipSeq++)+'_'+Math.random().toString(36).slice(2,7),
           srcStart:Math.max(0,srcStart), srcEnd:Math.max(0,srcEnd), start:Math.max(0,start||0) };
}
function clipOutLen(c){ return Math.max(0,(c.srcEnd-c.srcStart))/effectiveVideoSpeed(); }
function clipEnd(c){ return c.start + clipOutLen(c); }
function allLaneClips(){ return state.videoLanes.overlay.concat(state.videoLanes.main); } // z: bawah → atas
function videoEditEnd(){ let m=0; for(const c of allLaneClips()) m=Math.max(m, clipEnd(c)); return m; }
function clipAtLane(list,s){ for(const c of list){ if(s>=c.start-1e-6 && s<clipEnd(c)-1e-6) return c; } return null; }
function topClipAt(s){ return clipAtLane(state.videoLanes.main,s) || clipAtLane(state.videoLanes.overlay,s); }
// posisi di FINAL axis → detik source video (null = tidak ada klip di posisi itu → layar hitam)
function sourceTimeAt(finalT){
  const s=Math.max(0, outToBase(finalT));
  const c=topClipAt(s); if(!c) return null;
  return c.srcStart + (s-c.start)*effectiveVideoSpeed();
}
function blackOn(on){
  const b=$('videoBlack'); if(b) b.classList.toggle('hidden', !on);
  const hint=$('videoEndHint'); if(hint) hint.classList.toggle('hidden', !on);
}
function resetVideoLanes(){
  const v=$('video');
  const dur=(v && isFinite(v.duration))? v.duration : 0;
  state.videoLanes={ main: dur>0 ? [mkClip(0,dur,0)] : [], overlay: [] };
  blackOn(false);
  state.videoSel=null; state.videoLanesTouched=false;
  renderVideoLanes();
  captureAllLaneThumbs();
}
function clampVideoRate(r){ return clamp(r,0.0625,16); }
function updateVideoSpeedUI(){
  const el=$('videoSpeedEffective');
  if(el) el.textContent='Efektif untuk video: '+effectiveVideoSpeed().toFixed(2)+'×';
}
function applyVideoSpeedToPreview(){
  const v=$('video'); if(!v || !state.videoURL) return;
  v.playbackRate=clampVideoRate(effectiveVideoSpeed());
  if(!state.isPlaying){ const srcT=sourceTimeAt(state.playhead); if(srcT==null){ blackOn(true); v.pause(); } else { blackOn(false); try{ v.currentTime = srcT; }catch(e){} } }
}

/* ---------------- video FX: menu Edit Video ---------------- */
const VF_DEFAULTS = { brightness:1, contrast:1, saturate:1,
  grayscale:false, sepia:false, vignette:false,
  snow:false, rain:false, rays:false, lamps:false };
const vfState = Object.assign({}, VF_DEFAULTS);
const VF_TOGGLES = [
  { key:'grayscale', label:'⬛ Hitam-Putih' },
  { key:'sepia',     label:'🟤 Sepia' },
  { key:'vignette',  label:'🕳️ Vignette' },
];
const VF_PARTICLES = [
  { key:'rays',  label:'☀️ Sinar Matahari' },
  { key:'lamps', label:'💡 Lampu Cahaya' },
  { key:'snow',  label:'❄️ Salju' },
  { key:'rain',  label:'🌧️ Hujan' },
];

const vfParticles = { snow:[], rain:[], t:0 };
let vfLast = 0;

function vfEnsure(arr, n, maker){ while(arr.length<n) arr.push(maker()); return arr; }
function vfResetParticles(){ vfParticles.snow=[]; vfParticles.rain=[]; }

function drawRays(ctx,W,H){
  const t=vfParticles.t;
  ctx.save(); ctx.globalCompositeOperation='screen';
  const L=Math.hypot(W,H)*1.3, origins=[[0.74,-0.06],[0.94,-0.04],[0.55,-0.08]];
  const baseA=[-1.05,-0.78,-1.3];
  for(let i=0;i<3;i++){
    const ang=baseA[i]+Math.sin(t*0.22+i*1.7)*0.12;
    ctx.save(); ctx.translate(W*origins[i][0], H*origins[i][1]); ctx.rotate(ang);
    const g=ctx.createLinearGradient(0,0,L,0);
    g.addColorStop(0,'rgba(255,246,205,0.5)'); g.addColorStop(0.4,'rgba(255,246,205,0.14)'); g.addColorStop(1,'rgba(255,246,205,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(L,-L*0.17); ctx.lineTo(L,L*0.17); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
function drawLamps(ctx,W,H){
  const t=vfParticles.t, cols=['255,214,120','255,236,170','186,220,255'];
  ctx.save(); ctx.globalCompositeOperation='lighter';
  for(let i=0;i<3;i++){
    const x=W*(0.20+0.30*i)+Math.sin(t*0.5+i*2.1)*W*0.055;
    const y=H*(0.16+0.14*i)+Math.sin(t*0.37+i*1.6)*H*0.05;
    const r=H*(0.17+0.05*Math.sin(t*0.8+i*2));
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba('+cols[i]+',0.55)'); g.addColorStop(0.4,'rgba('+cols[i]+',0.16)'); g.addColorStop(1,'rgba('+cols[i]+',0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
  }
  ctx.restore();
}
function drawSnow(ctx,W,H,dt){
  vfEnsure(vfParticles.snow, Math.max(70,Math.floor(W*H/11000)), ()=>({x:Math.random(),y:Math.random(),r:0.8+Math.random()*2.4,vy:0.05+Math.random()*0.085,vx:(Math.random()-0.5)*0.02,seed:Math.random()*10,a:0.55+Math.random()*0.45}));
  ctx.save(); ctx.fillStyle='#ffffff';
  for(const p of vfParticles.snow){
    p.y+=p.vy*dt; p.x+=(p.vx+Math.sin(vfParticles.t*0.8+p.seed)*0.01)*dt;
    if(p.y>1.02){ p.y=-0.02; p.x=Math.random(); }
    if(p.x>1.02)p.x=-0.02; else if(p.x<-0.02)p.x=1.02;
    ctx.globalAlpha=p.a; ctx.beginPath(); ctx.arc(p.x*W,p.y*H,p.r*(H/360),0,Math.PI*2); ctx.fill();
  }
  ctx.restore();
}
function drawRain(ctx,W,H,dt){
  vfEnsure(vfParticles.rain, 140, ()=>({x:Math.random(),y:Math.random(),vy:0.8+Math.random()*0.5,len:0.035+Math.random()*0.055,seed:Math.random()}));
  ctx.save(); ctx.strokeStyle='rgba(178,198,228,0.6)'; ctx.lineWidth=Math.max(1,H/360*1.1); ctx.lineCap='round';
  for(const p of vfParticles.rain){
    const x=p.x*W, y=p.y*H, len=p.len*H;
    ctx.globalAlpha=0.35+0.4*p.seed;
    ctx.beginPath(); ctx.moveTo(x, y-len); ctx.lineTo(x+len*0.16, y); ctx.stroke();
    p.y+=p.vy*dt; p.x+=0.075*dt;
    if(p.y>1.05){ p.y=-0.05; p.x=Math.random(); }
    if(p.x>1.05)p.x=-0.02;
  }
  ctx.restore();
}
function vfDrawFrame(ctx,W,H,dt){
  if(vfState.rays) drawRays(ctx,W,H);
  if(vfState.lamps) drawLamps(ctx,W,H);
  if(vfState.rain) drawRain(ctx,W,H,dt);
  if(vfState.snow) drawSnow(ctx,W,H,dt);
}

function applyVfPreview(){
  const v=$('video'); if(!v) return;
  const f=['brightness('+vfState.brightness+')','contrast('+vfState.contrast+')','saturate('+vfState.saturate+')'];
  if(vfState.grayscale) f.push('grayscale(1)');
  if(vfState.sepia) f.push('sepia(0.9)');
  v.style.filter=f.join(' ');
  const wrap=v.closest('.video-frame'); if(wrap) wrap.classList.toggle('vignette', vfState.vignette);
  document.querySelectorAll('.vf-toggles button').forEach(b=>b.classList.toggle('on', !!vfState[b.dataset.key]));
}

function vfPreviewLoop(ts){
  requestAnimationFrame(vfPreviewLoop);
  const canvas=$('videoFxCanvas'); if(!canvas) return;
  const want=vfState.snow||vfState.rain||vfState.rays||vfState.lamps;
  if(!want){ if(!canvas.hidden) canvas.hidden=true; vfLast=0; return; }
  const v=$('video');
  const W=Math.max(2,v.videoWidth||640), H=Math.max(2,v.videoHeight||360);
  if(canvas.width!==W||canvas.height!==H){ canvas.width=W; canvas.height=H; }
  canvas.hidden=false;
  const dt=Math.min(0.05, vfLast? (ts-vfLast)/1000 : 1/60); vfLast=ts;
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,W,H);
  vfParticles.t+=dt;
  vfDrawFrame(ctx,W,H,dt);
}

function buildVideoChain(vSpeed){
  const c=[];
  if(Math.abs(vSpeed-1)>1e-6) c.push('setpts=PTS/'+vSpeed);
  if(cropOn()){ const r=cropRect(); const W=r.vw-(r.vw%2), H=r.vh-(r.vh%2); c.push('crop='+r.cw+':'+r.ch+':'+r.cx+':'+r.cy, 'scale='+W+':'+H); }
  if(vfState.brightness!==1||vfState.contrast!==1||vfState.saturate!==1)
    c.push('eq=brightness='+(vfState.brightness-1).toFixed(3)+':contrast='+vfState.contrast.toFixed(3)+':saturation='+vfState.saturate.toFixed(3));
  if(vfState.grayscale) c.push('hue=s=0');
  if(vfState.sepia) c.push('colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131');
  if(vfState.vignette) c.push('vignette=PI/3.2');
  return c.join(',');
}
function hasParticleFx(){ return vfState.snow||vfState.rain||vfState.rays||vfState.lamps; }

async function renderOverlayFrames(W,H,duration,fps,onProgress){
  const OW=Math.max(2,Math.min(W,640)), OH=Math.max(2,Math.round(OW*H/W));
  const ow=OW%2?OW-1:OW, oh=OH%2?OH-1:OH;
  const cv=document.createElement('canvas'); cv.width=ow; cv.height=oh;
  const ctx=cv.getContext('2d');
  // render deterministik dari kondisi bersih
  const backup={snow:vfParticles.snow, rain:vfParticles.rain, t:vfParticles.t};
  vfParticles.snow=[]; vfParticles.rain=[]; vfParticles.t=0;
  const frames=Math.ceil(duration*fps), dt=1/fps, files=[];
  for(let i=0;i<frames;i++){
    ctx.clearRect(0,0,ow,oh);
    vfParticles.t+=dt;
    vfDrawFrame(ctx,ow,oh,dt);
    const blob=await new Promise(r=>cv.toBlob(r,'image/png'));
    files.push(blob);
    if(onProgress) onProgress((i+1)/frames);
  }
  vfParticles.snow=backup.snow; vfParticles.rain=backup.rain; vfParticles.t=backup.t;
  return files;
}

function vfResetAll(){
  Object.assign(vfState, VF_DEFAULTS);
  document.querySelectorAll('#vfSliders input[type=range]').forEach(inp=>{ inp.value=inp.dataset.def; inp.dispatchEvent(new Event('input',{bubbles:true})); });
  // reset crop
  Object.assign(state.videoCrop, {enabled:false,left:0,right:0,top:0,bottom:0});
  document.querySelectorAll('#cropSliders input[type=range]').forEach(inp=>{ inp.value=0; inp.dispatchEvent(new Event('input',{bubbles:true})); });
  state.videoCrop.enabled=false; const ce=$('cropEnabled'); if(ce) ce.checked=false;
  // reset freeze
  Object.assign(state.videoFreeze, {enabled:false,at:0,dur:2});
  Object.assign(state.videoRepeat, {enabled:false,start:0,end:3,count:2});
  cropEditMode=false; const cet=$('cropEditToggle'); if(cet) cet.classList.remove('on');
  resetVideoLanes();
  const fe=$('freezeEnabled'); if(fe) fe.checked=false;
  const fa=$('freezeAt'); if(fa) fa.value='0';
  const fd=$('freezeDur'); if(fd) fd.value='2';
  const re=$('repeatEnabled'); if(re) re.checked=false;
  const rs=$('repeatStart'); if(rs) rs.value='0';
  const rd=$('repeatEnd'); if(rd) rd.value='3';
  const rc=$('repeatCount'); if(rc) rc.value='2';
  // reset video speed
  state.videoSpeed=1; const vs=$('videoSpeed'); if(vs){ vs.value='1'; $('videoSpeedVal').textContent='1.00×'; }
  applyVfPreview(); applyCropPreview(); applyVideoSpeedToPreview(); updateVideoSpeedUI(); updateTimeline(); updateTotal();
}

/* ---------------- playback ---------------- */
function activeTracks(){
  const solo=state.tracks.some(t=>t.solo);
  return state.tracks.filter(t=> !t.mute && (!solo || t.solo));
}

async function play(){
  if(state.isPlaying) return;
  const ctx=getCtx();
  computeDuration();
  const E=effDur(); if(E<=0) return;
  const { input, tail } = buildMaster(ctx);
  tail.connect(ctx.destination);
  let sources=[];
  const fromB=Math.min(state.playhead, state.totalDuration);
  for(const t of activeTracks()){
    const s=scheduleClip(ctx, t, fromB, state.totalDuration, input, ctx.currentTime);
    sources.push(...s);
  }
  state.scheduled.push({ master: input, sources });
  state.startCtxTime=ctx.currentTime; state.startOffset=state.playhead; state.isPlaying=true;
  $('videoEndHint').classList.add('hidden');
  const orig=state.tracks.find(t=>t.type==='original');
  const isStartFreeze = freezeWindowAt(state.playhead);
  if(state.videoURL){
    const v=$('video');
    v.muted=true;
    v.playbackRate = clampVideoRate(effectiveVideoSpeed());
    const srcT = sourceTimeAt(state.playhead);
    if(srcT==null){ blackOn(true); v.pause(); }
    else {
      blackOn(false);
      const vt = isStartFreeze ? Math.max(0,freezeSourceTime()) : Math.max(0, srcT);
      try{ v.currentTime = vt; }catch(e){}
      if(!isStartFreeze) v.play().catch(()=>{}); else v.pause();
    }
  }
  updatePlayBtn(); tick();
}

function tick(){
  if(!state.isPlaying) return;
  const ctx=getCtx();
  const nowOut=state.startOffset + (ctx.currentTime - state.startCtxTime);
  const now=nowOut;
  state.playhead=now; updatePlayhead(); updateTime();
  // badge freeze
  const inFreeze = freezeWindowAt(now);
  const fb=$('freezeBadge'); if(fb) fb.classList.toggle('hidden', !inFreeze);
  // koreksi preview video + tahan frame saat freeze
  const v=$('video');
  if(v && state.videoURL){
    const srcT=sourceTimeAt(now);
    if(srcT==null){ blackOn(true); if(!v.paused) v.pause(); }
    else if(inFreeze){
      blackOn(false);
      if(!v.paused) v.pause();
      const hold=Math.max(0, freezeSourceTime());
      if(Math.abs(v.currentTime-hold)>0.05){ try{ v.currentTime=hold; }catch(e){} }
    } else {
      blackOn(false);
      if(v.paused) v.play().catch(()=>{});
      const exp=Math.max(0, srcT);
      if(Math.abs(v.currentTime-exp)>0.4){ try{ v.currentTime=exp; }catch(e){} }
    }
  }
  if(nowOut>=effDur()){ fullStop(true); return; }
  state.rafId=requestAnimationFrame(tick);
}

function pausePlayback(){
  if(!state.isPlaying) return;
  state.isPlaying=false;
  if(state.rafId) cancelAnimationFrame(state.rafId);
  for(const grp of state.scheduled){ for(const s of grp.sources){ try{s.stop();}catch(e){} } try{grp.master.disconnect();}catch(e){} }
  state.scheduled=[];
  const v=$('video'); if(v) v.pause();
  const fb=$('freezeBadge'); if(fb) fb.classList.add('hidden');
  updatePlayBtn();
}

function fullStop(reset){
  pausePlayback();
  if(reset){
    state.playhead=0; updatePlayhead(); updateTime();
    const v=$('video');
    if(v && state.videoURL){ const srcT=sourceTimeAt(0); if(srcT==null){ blackOn(true); v.pause(); } else { blackOn(false); try{ v.currentTime = srcT; v.playbackRate = clampVideoRate(effectiveVideoSpeed()); }catch(e){} } }
    const fb=$('freezeBadge'); if(fb) fb.classList.add('hidden');
  }
}

function seek(t){
  t=clamp(t,0,effDur());
  if(state.isPlaying){ pausePlayback(); state.playhead=t; play(); }
  else {
    state.playhead=t; updatePlayhead(); updateTime(); $('videoEndHint').classList.add('hidden');
    const inF=freezeWindowAt(t);
    const fb=$('freezeBadge'); if(fb) fb.classList.toggle('hidden', !inF);
    const v=$('video'); if(v&&state.videoURL){ const srcT=sourceTimeAt(t); if(srcT==null){ blackOn(true); v.pause(); } else { blackOn(false); const vt=inF ? Math.max(0,freezeSourceTime()) : Math.max(0, srcT); try{ v.currentTime = vt; v.playbackRate = clampVideoRate(effectiveVideoSpeed()); }catch(e){} } }
  }
}

/* ---------------- offline render + export ---------------- */
async function renderOffline(){
  computeDuration();
  const total=state.totalDuration; const sr=state.sampleRate;
  const off=new OfflineAudioContext(2, Math.max(1,Math.ceil(sr*total)), sr);
  const { input, tail } = buildMaster(off);
  tail.connect(off.destination);
  for(const t of activeTracks()) scheduleClip(off, t, 0, total, input, 0);
  return off.startRendering();
}

function audioBufferToWav(buffer){
  const numCh=2, sr=buffer.sampleRate;
  const ch0=buffer.getChannelData(0), ch1=buffer.numberOfChannels>1?buffer.getChannelData(1):ch0;
  const len=ch0.length;
  const out=new ArrayBuffer(44+len*numCh*2);
  const view=new DataView(out);
  const ws=(off,s)=>{ for(let i=0;i<s.length;i++) view.setUint8(off+i, s.charCodeAt(i)); };
  ws(0,'RIFF'); view.setUint32(4,36+len*numCh*2,true); ws(8,'WAVE'); ws(12,'fmt ');
  view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,numCh,true);
  view.setUint32(24,sr,true); view.setUint32(28,sr*numCh*2,true); view.setUint16(32,numCh*2,true);
  view.setUint16(34,16,true); ws(36,'data'); view.setUint32(40,len*numCh*2,true);
  let offset=44;
  for(let i=0;i<len;i++){
    let s0=clamp(ch0[i],-1,1); view.setInt16(offset, s0<0?s0*0x8000:s0*0x7FFF, true); offset+=2;
    let s1=clamp(ch1[i],-1,1); view.setInt16(offset, s1<0?s1*0x8000:s1*0x7FFF, true); offset+=2;
  }
  return new Blob([view], {type:'audio/wav'});
}

function download(blob, name){
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a'); a.href=url; a.download=name; document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(url); a.remove(); }, 1000);
}

function setProgress(p, text){
  const w=$('progressWrap');
  if(p<=0){ hideProgress(); return; }
  w.classList.remove('hidden','indeterminate');
  if(text!==undefined) $('progressText').textContent=text;
  $('progressPercent').textContent=Math.round(clamp(p,0,1)*100)+'%';
  $('progressBar').style.width=(clamp(p,0,1)*100)+'%';
}
function progressStage(text, indeterminate=true){
  const w=$('progressWrap');
  w.classList.remove('hidden');
  $('progressText').textContent=text;
  if(indeterminate){ w.classList.add('indeterminate'); $('progressPercent').textContent='…'; $('progressBar').style.width='35%'; }
  else { w.classList.remove('indeterminate'); $('progressBar').style.width='0%'; $('progressPercent').textContent='0%'; }
}
function hideProgress(){
  const w=$('progressWrap');
  w.classList.add('hidden'); w.classList.remove('indeterminate');
  $('progressBar').style.width='0%';
}
function progressDone(){
  setProgress(1,'Selesai ✓');
  setTimeout(hideProgress, 1500);
}
function setBusy(b){ const hasAudio=!!state.originalBuffer||state.tracks.length>0; ['exportWavBtn','exportMp3Btn','exportMp4Btn'].forEach(id=>$(id).disabled=(!hasAudio||b)); $('loadBtn').disabled=b; }

async function headOk(url){
  try{ const r=await fetch(url,{method:'HEAD'}); return r.ok; }catch(e){ return false; }
}

async function ensureFFmpeg(){
  if(state.ffmpeg) return state.ffmpeg;
  if(state.ffmpegPromise) return state.ffmpegPromise;
  log('Memuat FFmpeg...');
  progressStage('Memuat FFmpeg…', true);
  state.ffmpegPromise=(async()=>{
    try{
      const { FFmpeg } = await import('./vendor/ffmpeg/index.js');
      const { toBlobURL, fetchFile } = await import('./vendor/util/index.js');
      const ffmpeg=new FFmpeg();
      ffmpeg.on('progress',({progress})=>setProgress(progress));
      // Core lokal bila tersedia (git push penuh), kalau tidak unduh dari CDN sekali saja.
      const base=new URL('vendor/core/', window.location.href).href;
      let coreURL, wasmURL;
      const localReady = (await headOk(base+'ffmpeg-core.js')) && (await headOk(base+'ffmpeg-core.wasm'));
      if(localReady){
        progressStage('Memuat FFmpeg core (lokal)…', true);
        log('Memakai FFmpeg core lokal (vendor/core/)');
        coreURL = base+'ffmpeg-core.js'; wasmURL = base+'ffmpeg-core.wasm';
      } else {
        progressStage('Mengunduh FFmpeg core (~32 MB, sekali saja)…', true);
        log('Mengunduh FFmpeg core (~32 MB) dari CDN — sekali saja, lalu ter-cache browser...');
        const CDNB='https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
        coreURL = await toBlobURL(CDNB+'/ffmpeg-core.js','text/javascript');
        wasmURL = await toBlobURL(CDNB+'/ffmpeg-core.wasm','application/wasm');
      }
      progressStage('Inisialisasi WebAssembly…', true);
      await ffmpeg.load({ coreURL, wasmURL });
      state.ffmpeg=ffmpeg; state.fetchFile=fetchFile; log('FFmpeg siap ✓','ok'); return ffmpeg;
    }catch(e){ log('Gagal memuat FFmpeg: '+((e&&e.message)?e.message:e),'err'); hideProgress(); throw e; }
  })();
  return state.ffmpegPromise;
}

async function extractAudio(file){
  setBusy(true);
  try{
    const ffmpeg=await ensureFFmpeg();
    log('Mengekstrak audio dari video...'); progressStage('Mengekstrak audio dari video…', false);
    await ffmpeg.writeFile('in.mp4', await state.fetchFile(file));
    await runFF(ffmpeg, ['-i','in.mp4','-vn','-acodec','pcm_s16le','-ar','44100','-ac','2','out.wav'], 'ekstrak audio');
    progressStage('Mendekode audio…', true);
    const data=await ffmpeg.readFile('out.wav');
    const ctx=getCtx();
    let buf;
    try{ buf=await ctx.decodeAudioData(u8ToArrayBuffer(data)); }
    catch(e){ buf=await ctx.decodeAudioData(await file.arrayBuffer()); }
    state.originalBuffer=buf; state.sampleRate=buf.sampleRate;
    progressDone();
    // add original track
    const t=makeTrack({ type:'original', name:'🎞️ Audio Video', buffer:buf, start:0, length:buf.duration, loop:false });
    state.tracks.unshift(t);
    buildTrackRow(t); computeDuration(); updateTimeline(); updateTotal();
    log('Audio diekstrak: '+fmt(buf.duration)+' ('+buf.numberOfChannels+' ch)','ok');
    enableEditing(true);
  }catch(e){
    log('Gagal mengekstrak audio: '+(e&&e.message||e),'err');
    hideProgress();
  }
  setBusy(false);
}

async function exportWav(){
  if(!state.originalBuffer && state.tracks.length===0){ log('Belum ada audio untuk diekspor.','err'); return; }
  setBusy(true);
  try{
    log('Rendering mix...'); progressStage('Rendering mix audio…', true);
    const buf=await renderOffline();
    progressStage('Menulis file WAV…', true);
    const wav=audioBufferToWav(buf);
    download(wav,'hasil-edit.wav');
    log('WAV diekspor ✓','ok');
    progressDone();
  }catch(e){ log('Export WAV gagal: '+e.message,'err'); hideProgress(); }
  setBusy(false);
}

async function exportMp3(){
  if(!state.originalBuffer && state.tracks.length===0){ log('Belum ada audio untuk diekspor.','err'); return; }
  setBusy(true);
  try{
    const ffmpeg=await ensureFFmpeg();
    progressStage('Rendering mix audio…', true);
    log('Rendering mix...');
    const buf=await renderOffline();
    progressStage('Menulis audio sementara…', true);
    const wav=audioBufferToWav(buf);
    await ffmpeg.writeFile('in.wav', await state.fetchFile(wav));
    log('Encoding MP3 ('+state.bitrate+' kbps)...');
    progressStage('Encoding MP3 ('+state.bitrate+' kbps)…', false);
    await runFF(ffmpeg, ['-i','in.wav','-c:a','libmp3lame','-b:a',state.bitrate+'k','out.mp3'], 'export MP3');
    progressStage('Membaca hasil MP3…', true);
    const data=await ffmpeg.readFile('out.mp3');
    download(new Blob([u8ToArrayBuffer(data)],{type:'audio/mpeg'}),'hasil-edit.mp3');
    log('MP3 diekspor ✓','ok');
    progressDone();
  }catch(e){ log('Export MP3 gagal: '+e.message,'err'); hideProgress(); }
  setBusy(false);
}

async function exportMp4(){
  if(!state.videoFile){ log('Tidak ada file video untuk digabung.','err'); return; }
  if(!state.originalBuffer && state.tracks.length===0){ log('Belum ada audio untuk diekspor.','err'); return; }
  setBusy(true);
  try{
    const ffmpeg=await ensureFFmpeg();
    progressStage('Rendering mix audio…', true);
    log('Rendering mix audio...');
    const buf=await renderOffline();
    progressStage('Menulis file sementara…', true);
    const wav=audioBufferToWav(buf);
    await ffmpeg.writeFile('in.mp4', await state.fetchFile(state.videoFile));
    await ffmpeg.writeFile('in.wav', await state.fetchFile(wav));

    // ===== pipeline video: A0) komposit 2 lane → A) filter/retime → B1) repeat → B2) freeze → C) overlay/mux =====
    const vSpeed=effectiveVideoSpeed();
    const chain=buildVideoChain(vSpeed);
    const particleFx=hasParticleFx();
    const rpNeeded=repeatActive();
    const frzNeeded=freezeActive();
    const lanesTouched=state.videoLanesTouched;
    const vEl=$('video');
    let W=(vEl&&vEl.videoWidth)?vEl.videoWidth:1280, H=(vEl&&vEl.videoHeight)?vEl.videoHeight:720;
    W=Math.max(2, W-(W%2)); H=Math.max(2, H-(H%2));
    const fps=30;
    const rawDur=(vEl&&isFinite(vEl.duration))?vEl.duration:1e9;
    const maxEnd=videoEditEnd();
    // durasi sumbu base komposit (comp sejajar base; proc sejajar base setelah setpts bila vSpeed≠1)
    const compDur=lanesTouched ? Math.max(maxEnd, state.totalDuration, 0.5) : rawDur;
    const procDur=(chain && Math.abs(vSpeed-1)>1e-6 && isFinite(compDur)) ? compDur/vSpeed : compDur;

    // PASS A0 — komposit 2 lane (hanya jika klip video diedit/dipotong/disisip/digeser)
    let compName='in.mp4';
    if(lanesTouched){
      const parts=[];
      parts.push('color=black:s='+W+'x'+H+':r=30:d='+compDur.toFixed(3)+'[base]');
      const zorder=state.videoLanes.overlay.concat(state.videoLanes.main); // bawah dulu
      let idx=0;
      for(const c of zorder){
        const s=+c.start.toFixed(3), e=+clipEnd(c).toFixed(3);
        parts.push('[0:v]trim=start='+c.srcStart.toFixed(3)+':end='+c.srcEnd.toFixed(3)+',setpts=PTS-STARTPTS,fps=30[vc'+idx+']');
        parts.push('['+(idx===0?'base':'cmp'+(idx-1))+'][vc'+idx+']overlay=enable=\'between(t,'+s+','+e+')\'[cmp'+idx+']');
        idx++;
      }
      const outLbl=idx?('cmp'+(idx-1)):'base';
      log('Menyusun komposit video 2 lane ('+idx+' klip)…');
      progressStage('Menyusun komposit video…', false);
      await runFF(ffmpeg, ['-i','in.mp4','-filter_complex',parts.join(';'),'-map','['+outLbl+']','-c:v','libx264','-preset','veryfast','-crf','23','-an','comp.mp4'], 'komposit lane');
      compName='comp.mp4';
    }

    // PASS A — kecepatan, crop, warna (tanpa freeze & partikel)
    let procName=compName;
    if(chain){
      log('Menerapkan edit video (crop/warna/kecepatan, re-encode H.264)...');
      progressStage('Menerapkan edit video…', false);
      await runFF(ffmpeg, ['-i',compName,'-vf',chain,'-c:v','libx264','-preset','veryfast','-crf','23','-an','proc.mp4'], 'filter video');
      procName='proc.mp4';
    }

    // PASS B1 — repeat segmen: out = proc[0,B] + proc[A,B] × (N-1 tambahan) + proc[B,end]
    let repName=procName;
    if(rpNeeded){
      const r=state.videoRepeat, N=r.count|0;
      const A=clamp(r.start, 0, Math.max(0,procDur)), B=clamp(r.end, 0, Math.max(0,procDur));
      if(B-A>0.05){
        const segs=[], labels=[]; let idx=0;
        const endB=procDur;
        segs.push('[0:v]trim=start=0:end='+B.toFixed(3)+',setpts=PTS-STARTPTS,fps='+fps+'[p'+idx+']'); labels.push('[p'+idx+']'); idx++;
        for(let k=1;k<N;k++){
          segs.push('[0:v]trim=start='+A.toFixed(3)+':end='+B.toFixed(3)+',setpts=PTS-STARTPTS,fps='+fps+'[p'+idx+']');
          labels.push('[p'+idx+']'); idx++;
        }
        if(B<endB-1/fps){
          segs.push('[0:v]trim=start='+B.toFixed(3)+',setpts=PTS-STARTPTS,fps='+fps+'[p'+idx+']'); labels.push('[p'+idx+']'); idx++;
        }
        const fc=segs.join(';')+';'+labels.join('')+'concat=n='+idx+':v=1:a=0[rv]';
        log('Mengulang segmen video '+(B-A).toFixed(1)+'s sebanyak '+N+'× total…');
        progressStage('Mengulang segmen video…', false);
        await runFF(ffmpeg, ['-i',procName,'-filter_complex',fc,'-map','[rv]','-c:v','libx264','-preset','veryfast','-crf','23','-an','rep.mp4'], 'repeat');
        repName='rep.mp4';
      }
    }
    const repDur=procDur + (repName==='rep.mp4' ? repeatExtra() : 0);

    // PASS B2 — freeze frame (sisipkan bingkai diam di titik freeze, sumbu pasca-repeat)
    let frzName=repName;
    if(frzNeeded){
      const f=state.videoFreeze;
      const N=Math.max(1,Math.round(f.dur*fps));
      const vt=clamp(f.at, 0, Math.max(0, repDur-1/fps));
      const vElDur=repDur;
      const segs=[], labels=[];
      if(vt>0.05){ segs.push('[0:v]trim=start=0:end='+vt.toFixed(3)+',setpts=PTS-STARTPTS,fps='+fps+'[v0]'); labels.push('[v0]'); }
      segs.push('[0:v]trim=start='+vt.toFixed(3)+':end='+(vt+1/fps).toFixed(3)+',setpts=PTS-STARTPTS,fps='+fps+',loop=loop='+(Math.max(1,N-1))+':size=1:start=0[v1]'); labels.push('[v1]');
      if(vt<vElDur-1.01/fps){ segs.push('[0:v]trim=start='+(vt+1/fps).toFixed(3)+',setpts=PTS-STARTPTS,fps='+fps+'[v2]'); labels.push('[v2]'); }
      let fc;
      if(segs.length===1){ fc=segs[0].replace('[v1]','[vf]'); }
      else { fc=segs.join(';')+';'+labels.join('')+'concat=n='+segs.length+':v=1:a=0[vf]'; }
      log('Menyisipkan freeze frame ('+f.dur.toFixed(1)+'s di '+vt.toFixed(2)+'s video)...');
      progressStage('Menyisipkan freeze frame…', false);
      await runFF(ffmpeg, ['-i',repName,'-filter_complex',fc,'-map','[vf]','-c:v','libx264','-preset','veryfast','-crf','23','-an','frz.mp4'], 'freeze');
      frzName='frz.mp4';
    }

    // PASS C — partikel overlay & mux audio
    const anyProc = chain || lanesTouched || rpNeeded || frzNeeded;
    const srcIsMp4 = !!(state.videoFile && /mp4|m4v|mov/i.test((state.videoFile.type||'') + ' ' + (state.videoFile.name||'')));
    const skipCopy = !srcIsMp4; // webm/vp9 dsb tidak bisa di-copy ke .mp4 — langsung re-encode
    if(particleFx){
      const total=effDur()||1;
      const dur=Math.min(Math.max(total,0.5), 120);
      if(total>120) log('Efek partikel dibatasi 120 detik pertama (akan di-loop) untuk menjaga performa.');
      log('Merender efek video ('+dur.toFixed(1)+'s @10fps)...');
      const frames=await renderOverlayFrames(W,H,dur,10, p=>setProgress(p*0.6,'Merender efek video… '+Math.round(p*100)+'%'));
      progressStage('Menulis frame efek ke FFmpeg…', true);
      for(let i=0;i<frames.length;i++){
        await ffmpeg.writeFile('ov_'+String(i).padStart(4,'0')+'.png', await state.fetchFile(frames[i]));
        frames[i]=null;
      }
      const fc='[0:v]format=rgba,scale='+W+':'+H+'[ov];[1:v]setsar=1[gv];[gv][ov]overlay=0:0[vout]';
      log('Menggabungkan video + efek…');
      progressStage('Menggabungkan video + efek (re-encode)…', false);
      await runFF(ffmpeg, ['-framerate','10','-loop','1','-i','ov_%04d.png','-i',frzName,'-i','in.wav','-filter_complex',fc,'-map','[vout]','-map','2:a','-c:v','libx264','-preset','veryfast','-crf','23','-c:a','aac','out4.mp4'], 'overlay partikel');
      progressStage('Membaca hasil video…', true);
      const data=await ffmpeg.readFile('out4.mp4');
      download(new Blob([u8ToArrayBuffer(data)],{type:'video/mp4'}),'hasil-edit.mp4');
      log('MP4 diekspor ✓ (dengan efek video'+(rpNeeded?' + repeat':'')+(frzNeeded?' + freeze':'')+')','ok');
    } else if(anyProc){
      log('Menggabungkan audio diedit ke video…');
      progressStage('Menggabungkan audio ke video…', true);
      try{
        if(skipCopy) throw new Error('sumber bukan MP4/H.264 — re-encode langsung');
        await runFF(ffmpeg, ['-i',frzName,'-i','in.wav','-c:v','copy','-c:a','aac','-map','0:v:0','-map','1:a:0','out.mp4'], 'mux copy');
        const data=await ffmpeg.readFile('out.mp4');
        download(new Blob([u8ToArrayBuffer(data)],{type:'video/mp4'}),'hasil-edit.mp4');
      }catch(copyErr){
        progressStage('Re-encode video ke H.264…', false);
        try{ await ffmpeg.deleteFile('out.mp4'); }catch(_){}
        await runFF(ffmpeg, ['-i',frzName,'-i','in.wav','-c:v','libx264','-preset','veryfast','-crf','23','-c:a','aac','-map','0:v:0','-map','1:a:0','out2.mp4'], 'mux re-encode');
        const data=await ffmpeg.readFile('out2.mp4');
        download(new Blob([u8ToArrayBuffer(data)],{type:'video/mp4'}),'hasil-edit.mp4');
      }
      log('MP4 diekspor ✓'+(frzNeeded?' (freeze '+state.videoFreeze.dur.toFixed(1)+'s)':'')+(rpNeeded?' (repeat ×'+state.videoRepeat.count+')':'')+(chain?' (video diedit)':''),'ok');
    } else {
      log('Menggabungkan audio ke video (MP4)...');
      progressStage('Menggabungkan audio ke video…', true);
      try{
        if(skipCopy) throw new Error('sumber bukan MP4/H.264 — re-encode langsung');
        await runFF(ffmpeg, ['-i',frzName,'-i','in.wav','-c:v','copy','-c:a','aac','-map','0:v:0','-map','1:a:0','out.mp4'], 'mux copy');
        const data=await ffmpeg.readFile('out.mp4');
        download(new Blob([u8ToArrayBuffer(data)],{type:'video/mp4'}),'hasil-edit.mp4');
      }catch(copyErr){
        log('Video stream tidak bisa di-copy ('+(copyErr&&copyErr.message||copyErr)+'), mencoba re-encode H.264...');
        try{ await ffmpeg.deleteFile('out.mp4'); }catch(_){}
        progressStage('Re-encode video ke H.264…', false);
        await runFF(ffmpeg, ['-i',frzName,'-i','in.wav','-c:v','libx264','-preset','veryfast','-crf','23','-c:a','aac','-map','0:v:0','-map','1:a:0','out2.mp4'], 'mux re-encode');
        const data=await ffmpeg.readFile('out2.mp4');
        download(new Blob([u8ToArrayBuffer(data)],{type:'video/mp4'}),'hasil-edit.mp4');
      }
      log('MP4 diekspor ✓','ok');
    }
    progressDone();
  }catch(e){ log('Export MP4 gagal: '+e.message,'err'); hideProgress(); }
  setBusy(false);
}

/* ---------------- tracks UI ---------------- */
function makeTrack(opts){
  return Object.assign({
    id:++trackSeq, name:'', type:'effect', effectType:null, buffer:null,
    start:0, length:null, volume:1, pan:0, fadeIn:0, fadeOut:0,
    low:0, mid:0, high:0, reverb:0, speed:1, pitch:0, loop:true, mute:false, solo:false, syncVideo:true
  }, opts);
}

function sliderRow(pairs){
  const row=document.createElement('div'); row.className='ctrl-row';
  for(const p of pairs){
    const c=document.createElement('label'); c.className='ctrl';
    const lab=document.createElement('span'); lab.className='ctrl-label'; lab.textContent=p.label;
    const val=document.createElement('span'); val.className='ctrl-val'; val.textContent=fmtVal(p.value,p.unit);
    const inp=document.createElement('input'); inp.type='range'; inp.min=p.min; inp.max=p.max; inp.step=p.step; inp.value=p.value;
    inp.addEventListener('input',()=>{ const v=parseFloat(inp.value); val.textContent=fmtVal(v,p.unit); p.oninput(v); });
    c.appendChild(lab); c.appendChild(inp); c.appendChild(val); row.appendChild(c);
  }
  return row;
}

function numRow(items){
  const row=document.createElement('div'); row.className='num-row';
  for(const it of items){
    const wrap=document.createElement('div');
    const lab=document.createElement('label'); lab.textContent=it.label;
    const inp=document.createElement('input'); inp.type='number'; inp.step=it.step||0.1; inp.value=it.value; inp.min=0;
    inp.addEventListener('input',()=>{ it.oninput(parseFloat(inp.value)||0); });
    wrap.appendChild(lab); wrap.appendChild(inp); row.appendChild(wrap);
  }
  return row;
}

function onSpeedInput(track, sNew, row){
  if(!(sNew>0)) sNew=0.25;
  const sOld = track.speed;
  // untuk track video asli: pertahankan rentang buffer yang sama (panjang clip ikut skala)
  if(track.type==='original' && track.syncVideo!==false && track.length!=null){
    track.length = track.length * sOld / sNew;
    const inputs=row.querySelectorAll('.num-row input');
    if(inputs[1]) inputs[1].value = track.length.toFixed(3);
  }
  track.speed = sNew;
  applyVideoSpeedToPreview(); updateVideoSpeedUI();
  computeDuration(); updateTimeline(); updateTotal();
}

function buildTrackRow(track){
  const row=document.createElement('div'); row.className='track-row'; row.dataset.id=track.id;
  const head=document.createElement('div'); head.className='track-head';
  const nm=document.createElement('div'); nm.className='tname'; nm.textContent=track.name;
  const btns=document.createElement('div'); btns.className='tbtns';
  const mute=document.createElement('button'); mute.className='mini'+(track.mute?' on':''); mute.textContent='M'; mute.title='Mute';
  mute.onclick=()=>{ track.mute=!track.mute; mute.classList.toggle('on',track.mute); };
  const solo=document.createElement('button'); solo.className='mini'+(track.solo?' on':''); solo.textContent='S'; solo.title='Solo';
  solo.onclick=()=>{ track.solo=!track.solo; solo.classList.toggle('on',track.solo); };
  const split=document.createElement('button'); split.className='mini'; split.textContent='✂'; split.title='Split di playhead';
  split.onclick=()=>splitTrackAt(track, state.playhead);
  const del=document.createElement('button'); del.className='mini del'; del.textContent='✕'; del.title='Hapus';
  del.onclick=()=>{ state.tracks=state.tracks.filter(x=>x.id!==track.id); row.remove(); computeDuration(); updateTimeline(); updateTotal(); };
  btns.appendChild(mute); btns.appendChild(solo); btns.appendChild(split); btns.appendChild(del);
  head.appendChild(nm); head.appendChild(btns);

  const body=document.createElement('div'); body.className='track-body';
  body.appendChild(numRow([
    { label:'Mulai (s)', value:track.start, oninput:v=>{ track.start=Math.max(0,v); computeDuration(); updateTimeline(); } },
    { label:'Panjang (s)', value:track.length!=null?track.length:'', oninput:v=>{ track.length=v>0?v:null; computeDuration(); updateTimeline(); } },
  ]));
  body.appendChild(sliderRow([
    { label:'Volume', min:0, max:2, step:0.05, value:track.volume, unit:'x', oninput:v=>{ track.volume=v; } },
    { label:'Pan', min:-1, max:1, step:0.05, value:track.pan, unit:'', oninput:v=>{ track.pan=v; } },
    { label:'Fade In', min:0, max:30, step:0.1, value:track.fadeIn, unit:'s', oninput:v=>{ track.fadeIn=v; } },
    { label:'Fade Out', min:0, max:30, step:0.1, value:track.fadeOut, unit:'s', oninput:v=>{ track.fadeOut=v; } },
  ]));
  body.appendChild(sliderRow([
    { label:'EQ Low', min:-12, max:12, step:0.5, value:track.low, unit:'dB', oninput:v=>{ track.low=v; } },
    { label:'EQ Mid', min:-12, max:12, step:0.5, value:track.mid, unit:'dB', oninput:v=>{ track.mid=v; } },
    { label:'EQ High', min:-12, max:12, step:0.5, value:track.high, unit:'dB', oninput:v=>{ track.high=v; } },
    { label:'Reverb', min:0, max:1, step:0.02, value:track.reverb, unit:'', oninput:v=>{ track.reverb=v; } },
  ]));
  body.appendChild(sliderRow([
    { label:'Speed', min:0.25, max:4, step:0.05, value:track.speed, unit:'x', oninput:v=>onSpeedInput(track, v, row) },
    { label:'Pitch', min:-12, max:12, step:0.5, value:track.pitch, unit:'st', oninput:v=>{ track.pitch=v; } },
  ]));
  if(track.type==='original'){
    const chk=document.createElement('label'); chk.className='check';
    const cb=document.createElement('input'); cb.type='checkbox'; cb.checked=track.syncVideo!==false;
    cb.onchange=()=>{ track.syncVideo=cb.checked; applyVideoSpeedToPreview(); updateVideoSpeedUI(); computeDuration(); updateTimeline(); };
    chk.appendChild(cb); chk.appendChild(document.createTextNode(' 🎬 Video ikut kecepatan audio (sinkron)'));
    body.appendChild(chk);
  }
  if(track.type==='effect'){
    const chk=document.createElement('label'); chk.className='check';
    const cb=document.createElement('input'); cb.type='checkbox'; cb.checked=track.length==null;
    cb.onchange=()=>{ track.length = cb.checked? null : (state.totalDuration - track.start); track.loop = cb.checked; computeDuration(); updateTimeline(); };
    chk.appendChild(cb); chk.appendChild(document.createTextNode(' Sampai akhir (loop)'));
    body.appendChild(chk);
  }

  row.appendChild(head); row.appendChild(body);
  $('tracks').appendChild(row);
  updateTimeline();
}

async function addEffect(type){
  if(!state.originalBuffer && state.tracks.length===0){ log('Muat video dulu untuk menambah efek.','err'); return; }
  log('Membuat efek '+EFFECTS[type]+'...');
  try{
    let buf=state.effectCache[type];
    if(!buf){ buf=await renderEffect(type,6); state.effectCache[type]=buf; }
    const t=makeTrack({ type:'effect', effectType:type, name:EFFECTS[type], buffer:buf, start:0, length:null, loop:true });
    state.tracks.push(t);
    buildTrackRow(t); computeDuration(); updateTimeline(); updateTotal();
    log('Efek '+EFFECTS[type]+' ditambahkan ✓','ok');
  }catch(e){ log('Gagal membuat efek: '+e.message,'err'); }
}

async function addCustomEffect(file){
  if(!state.originalBuffer && state.tracks.length===0){ log('Muat video dulu untuk menambah efek.','err'); return; }
  log('Memuat efek kustom: '+file.name);
  try{
    const ctx=getCtx();
    const ab=await file.arrayBuffer();
    const buf=await ctx.decodeAudioData(ab);
    const t=makeTrack({ type:'effect', effectType:'custom', name:'📁 '+file.name, buffer:buf, start:0, length:buf.duration, loop:false });
    state.tracks.push(t);
    buildTrackRow(t); computeDuration(); updateTimeline(); updateTotal();
    log('Efek kustom ditambahkan ✓ ('+fmt(buf.duration)+', '+buf.numberOfChannels+'ch)','ok');
  }catch(e){ log('Gagal memuat efek kustom: '+e.message,'err'); }
}

function rebuildTracksUI(){
  const c=$('tracks'); c.innerHTML='';
  for(const t of state.tracks) buildTrackRow(t);
  updateTimeline();
}

function splitTrackAt(track, at){
  const total=state.totalDuration;
  const clipEnd = track.length!=null ? track.start+track.length : total;
  if(at<=track.start+0.05 || at>=clipEnd-0.05){ log('Playhead harus di dalam track untuk split.','err'); return; }
  const base={...track}; delete base.id;
  const left=makeTrack({ ...base, length: at-track.start });
  const right=makeTrack({ ...base, start: at, length: track.length!=null ? (track.start+track.length)-at : null });
  const idx=state.tracks.findIndex(x=>x.id===track.id);
  state.tracks.splice(idx,1,left,right);
  rebuildTracksUI();
  log('Track di-split di '+fmt(at)+' (hapus salah satu bagian untuk memotong)','ok');
}

/* ---------------- timeline render ---------------- */
function updateTimeline(){
  renderVideoLanes();
  computeDuration();
  const total=effDur()||1;
  const inner=$('timelineInner');
  // remove old bars
  inner.querySelectorAll('.bar').forEach(b=>b.remove());
  const rowH=46;
  inner.style.minHeight=(Math.max(1,state.tracks.length)*rowH)+'px';
  state.tracks.forEach((t,idx)=>{
    const clipEnd = t.length!=null ? t.start+t.length : total;
    const left=(t.start/total)*100;
    const width=((clipEnd-t.start)/total)*100;
    const bar=document.createElement('div');
    bar.className='bar '+(t.type==='effect'?'effect':'');
    bar.style.left=left+'%'; bar.style.width=Math.max(1,width)+'%';
    bar.style.top=(idx*rowH+6)+'px';
    bar.innerHTML='<canvas class="bar-wave"></canvas><span class="bar-name">'+t.name+(t.type==='effect'?' 🔁':'')+'</span>';
    inner.appendChild(bar);
    const cv=bar.querySelector('.bar-wave');
    drawTrackWave(cv, t);
  });
  renderRuler(total);
}

function renderRuler(total){
  const r=$('ruler'); r.innerHTML='';
  const step = total>120?30: total>60?15: total>20?5:2;
  for(let t=0;t<=total;t+=step){
    const tick=document.createElement('div'); tick.className='tick'; tick.style.left=(t/total*100)+'%'; tick.textContent=fmt(t);
    r.appendChild(tick);
  }
  // repeat: area segmen (salinan pertama) + perluasan hasil repeat
  if(repeatActive()){
    const r=state.videoRepeat, L=r.end-r.start, N=r.count;
    const ext=document.createElement('div'); ext.className='repeat-ext';
    ext.style.left=(r.end/total*100)+'%'; ext.style.width=((N-1)*L/total*100)+'%';
    ext.title='Salinan repeat ('+N+'× total)';
    r.appendChild(ext);
    const m=document.createElement('div'); m.className='repeat-mark';
    m.style.left=(r.start/total*100)+'%'; m.style.width=Math.max(2,(L/total*100))+'%';
    m.dataset.drag='rep-move';
    m.title='Repeat '+N+'× — geser area untuk pindah, pegang tepi kanan/kiri untuk ubah batas';
    m.innerHTML='<span class="rm-grip rm-left" data-drag="rep-start"></span><span class="rm-txt">🔁×'+N+'</span><span class="rm-grip rm-right" data-drag="rep-end"></span>';
    r.appendChild(m);
  }
  // freeze: rentang frame yang ditahan
  if(freezeActive()){
    const f=state.videoFreeze;
    const m=document.createElement('div'); m.className='freeze-range'; m.dataset.drag='frz-move';
    m.style.left=(f.at/total*100)+'%'; m.style.width=(f.dur/total*100)+'%';
    m.title='Freeze di '+fmt(f.at)+' selama '+f.dur.toFixed(1)+'s — geser untuk pindah, pegang tepi kanan untuk durasi';
    m.innerHTML='<span class="frz-txt">❄️</span><span class="frz-end" data-drag="frz-dur"></span>';
    r.appendChild(m);
  }
}

function updatePlayhead(){
  const ph=$('playhead'); const total=effDur()||1;
  ph.style.display='block';
  ph.style.left=(state.playhead/total*100)+'%';
}
function updateTime(){ $('timeDisplay').textContent=fmt(state.playhead); }
function updateTotal(){ computeDuration(); $('totalDisplay').textContent=fmt(effDur()); }

function updatePlayBtn(){
  const b=$('playBtn');
  b.textContent=state.isPlaying?'⏸ Pause':'▶ Play';
}

function enableEditing(on){
  ['playBtn','stopBtn','exportWavBtn','exportMp3Btn','exportMp4Btn'].forEach(id=>$(id).disabled=!on);
}

/* ---------------- wiring ---------------- */
function init(){
  // effect buttons
  const eg=$('addEffectBtns');
  Object.entries(EFFECTS).forEach(([k,label])=>{
    const b=document.createElement('button'); b.textContent=label; b.onclick=()=>addEffect(k); eg.appendChild(b);
  });
  // master controls
  const mc=$('masterControls');
  mc.appendChild(sliderRow([
    { label:'Master Vol', min:0, max:2, step:0.05, value:state.master.volume, unit:'x', oninput:v=>state.master.volume=v },
    { label:'EQ Low', min:-12, max:12, step:0.5, value:state.master.low, unit:'dB', oninput:v=>state.master.low=v },
    { label:'EQ Mid', min:-12, max:12, step:0.5, value:state.master.mid, unit:'dB', oninput:v=>state.master.mid=v },
    { label:'EQ High', min:-12, max:12, step:0.5, value:state.master.high, unit:'dB', oninput:v=>state.master.high=v },
  ]));
  // noise reduction
  const nr=document.createElement('label'); nr.className='check';
  const nrcb=document.createElement('input'); nrcb.type='checkbox';
  nrcb.onchange=()=>state.master.noiseReduce=nrcb.checked;
  nr.appendChild(nrcb); nr.appendChild(document.createTextNode(' Noise Reduction (high-pass 120Hz + gate)'));
  mc.appendChild(nr);
  const gateCtrl=document.createElement('div'); gateCtrl.className='ctrl';
  const gl=document.createElement('span'); gl.className='ctrl-label'; gl.textContent='Gate Threshold';
  const gv=document.createElement('span'); gv.className='ctrl-val'; gv.textContent=fmtVal(state.master.gate,'dB');
  const gi=document.createElement('input'); gi.type='range'; gi.min=-80; gi.max=0; gi.step=1; gi.value=state.master.gate;
  gi.addEventListener('input',()=>{ const v=parseFloat(gi.value); gv.textContent=fmtVal(v,'dB'); state.master.gate=v; });
  gateCtrl.appendChild(gl); gateCtrl.appendChild(gi); gateCtrl.appendChild(gv);
  mc.appendChild(gateCtrl);

  // video speed menu
  const vsEl=$('videoSpeed');
  vsEl.addEventListener('input', ()=>{
    state.videoSpeed=parseFloat(vsEl.value);
    $('videoSpeedVal').textContent=state.videoSpeed.toFixed(2)+'×';
    applyVideoSpeedToPreview(); updateVideoSpeedUI();
  });
  $('videoSpeedReset').onclick=()=>{
    state.videoSpeed=1; vsEl.value='1';
    $('videoSpeedVal').textContent='1.00×';
    applyVideoSpeedToPreview(); updateVideoSpeedUI();
  };

  // === Edit Video menu (di atas track Audio Video) ===
  const vfSliderDefs=[
    { label:'Kecerahan', key:'brightness', min:0.4, max:1.6, step:0.02, fmt:v=>v.toFixed(2) },
    { label:'Kontras',   key:'contrast',   min:0.4, max:1.8, step:0.02, fmt:v=>v.toFixed(2) },
    { label:'Saturasi',  key:'saturate',   min:0,   max:3,   step:0.02, fmt:v=>v.toFixed(2) },
  ];
  const vfS=$('vfSliders');
  for(const def of vfSliderDefs){
    const c=document.createElement('label'); c.className='ctrl';
    const lab=document.createElement('span'); lab.className='ctrl-label'; lab.textContent=def.label;
    const val=document.createElement('span'); val.className='ctrl-val'; val.textContent=def.fmt(vfState[def.key]);
    const inp=document.createElement('input'); inp.type='range'; inp.min=def.min; inp.max=def.max; inp.step=def.step; inp.value=vfState[def.key]; inp.dataset.def=vfState[def.key];
    inp.addEventListener('input',()=>{ const v=parseFloat(inp.value); vfState[def.key]=v; val.textContent=def.fmt(v); applyVfPreview(); });
    c.appendChild(lab); c.appendChild(inp); c.appendChild(val); vfS.appendChild(c);
  }
  const mkVfBtn=def=>{
    const b=document.createElement('button'); b.textContent=def.label; b.dataset.key=def.key;
    if(VF_PARTICLES.includes(def)) b.classList.add('particle');
    b.onclick=()=>{ vfState[def.key]=!vfState[def.key]; applyVfPreview(); };
    return b;
  };
  const vt=$('vfToggles'); for(const def of VF_TOGGLES) vt.appendChild(mkVfBtn(def));
  const vp=$('vfParticles'); for(const def of VF_PARTICLES) vp.appendChild(mkVfBtn(def));
  // === Potong (Crop) ===
  const cropAspectDefs=[
    {label:'Bebas', ratio:null}, {label:'16:9', ratio:16/9}, {label:'9:16', ratio:9/16}, {label:'1:1', ratio:1}, {label:'4:5', ratio:4/5},
  ];
  const ca=$('cropAspects');
  for(const def of cropAspectDefs){
    const b=document.createElement('button'); b.textContent=def.label;
    b.onclick=()=>{
      $('cropEnabled').checked=true; state.videoCrop.enabled=true;
      if(def.ratio!=null){
        const v=$('video'); const vw=(v&&v.videoWidth)||16, vh=(v&&v.videoHeight)||9;
        const r=def.ratio, cur=vw/vh;
        if(r>cur){ const cut=(1-(vh*r)/vw); state.videoCrop.left=cut/2; state.videoCrop.right=cut/2; state.videoCrop.top=0; state.videoCrop.bottom=0; }
        else { const cut=(1-(vw/r)/vh); state.videoCrop.top=cut/2; state.videoCrop.bottom=cut/2; state.videoCrop.left=0; state.videoCrop.right=0; }
      } else { state.videoCrop.left=0; state.videoCrop.right=0; state.videoCrop.top=0; state.videoCrop.bottom=0; }
      updateCropUI(); applyCropPreview();
    };
    ca.appendChild(b);
  }
  const cropSliderDefs=[['Kiri','left'],['Kanan','right'],['Atas','top'],['Bawah','bottom']];
  const cs=$('cropSliders');
  const cropRefs=[];
  for(const [label,key] of cropSliderDefs){
    const c=document.createElement('label'); c.className='ctrl';
    const lab=document.createElement('span'); lab.className='ctrl-label'; lab.textContent=label;
    const val=document.createElement('span'); val.className='ctrl-val'; val.textContent='0%';
    const inp=document.createElement('input'); inp.type='range'; inp.min=0; inp.max=0.45; inp.step=0.005; inp.value=0; inp.dataset.def=0; inp.dataset.key=key;
    inp.addEventListener('input',()=>{
      const c2=state.videoCrop;
      const horiz=(key==='left'||key==='right');
      const other=horiz?(key==='left'?c2.right:c2.left):(key==='top'?c2.bottom:c2.top);
      const nv=Math.min(parseFloat(inp.value), 0.9-other);
      c2[key]=Math.max(0,nv); inp.value=c2[key];
      val.textContent=Math.round(c2[key]*100)+'%';
      state.videoCrop.enabled=true; $('cropEnabled').checked=true;
      applyCropPreview();
    });
    c.appendChild(lab); c.appendChild(inp); c.appendChild(val); cs.appendChild(c);
    cropRefs.push({inp,val});
  }
  function updateCropUI(){
    for(const {inp,val} of cropRefs){ const v=state.videoCrop[inp.dataset.key]; inp.value=v; val.textContent=Math.round(v*100)+'%'; }
    applyCropPreview();
  }
  $('cropEnabled').addEventListener('change', e=>{
    state.videoCrop.enabled=e.target.checked;
    if(!e.target.checked){ setCropEditMode(false); } else { applyCropPreview(); }
  });
  $('cropEditToggle').addEventListener('click', ()=>{
    if(!state.videoCrop.enabled){ state.videoCrop.enabled=true; $('cropEnabled').checked=true; }
    setCropEditMode(!cropEditMode);
  });
  $('cropOverlay').addEventListener('pointerdown', onCropPointerDown);

  // === Freeze Frame ===
  $('freezeEnabled').addEventListener('change', e=>{ state.videoFreeze.enabled=e.target.checked; if(e.target.checked && state.videoFreeze.at===0){ state.videoFreeze.at=clamp(state.playhead,0,effDur()); $('freezeAt').value=state.videoFreeze.at.toFixed(1); } updateTimeline(); updateTotal(); });
  $('freezeAt').addEventListener('input', e=>{ state.videoFreeze.at=clamp(parseFloat(e.target.value)||0,0,Math.max(0,effDur()-state.videoFreeze.dur)); updateTimeline(); updateTotal(); });
  $('freezeAtPlayhead').onclick=()=>{ state.videoFreeze.at=clamp(state.playhead,0,Math.max(0,effDur()-state.videoFreeze.dur)); $('freezeAt').value=state.videoFreeze.at.toFixed(1); updateTimeline(); updateTotal(); };
  $('freezeDur').addEventListener('input', e=>{ state.videoFreeze.dur=clamp(parseFloat(e.target.value)||2,0.5,10); updateTimeline(); updateTotal(); });
  // ---- repeat segmen ----
  $('repeatEnabled').addEventListener('change', e=>{
    state.videoRepeat.enabled=e.target.checked;
    const T=state.totalDuration||1, r=state.videoRepeat;
    if(e.target.checked && !(r.end-r.start>0.05)){ r.start=0; r.end=Math.min(3,T); }
    $('repeatStart').value=r.start.toFixed(1); $('repeatEnd').value=r.end.toFixed(1);
    updateTimeline(); updateTotal();
  });
  $('repeatStart').addEventListener('input', e=>{
    const T=state.totalDuration||1, r=state.videoRepeat;
    r.start=clamp(parseFloat(e.target.value)||0, 0, Math.max(0, r.end-0.2));
    r.start=Math.min(r.start, T);
    updateTimeline(); updateTotal();
  });
  $('repeatEnd').addEventListener('input', e=>{
    const T=state.totalDuration||1, r=state.videoRepeat;
    r.end=clamp(parseFloat(e.target.value)||0, r.start+0.2, Math.max(r.start+0.2, T));
    updateTimeline(); updateTotal();
  });
  $('repeatCount').addEventListener('input', e=>{
    state.videoRepeat.count=clamp(Math.round(parseFloat(e.target.value)||2), 2, 6);
    updateTimeline(); updateTotal();
  });
  // ---- rail menu ala CapCut ----
  const railBtns=document.querySelectorAll('.rail-btn');
  const activateTab=(id)=>{
    railBtns.forEach(x=>x.classList.toggle('on', x.dataset.tab===id));
    document.querySelectorAll('.panel-page').forEach(p=>p.classList.toggle('hidden', p.id!==id));
  };
  railBtns.forEach(b=>b.addEventListener('click', ()=>activateTab(b.dataset.tab)));
  const topExp=$('topExportBtn'); if(topExp) topExp.addEventListener('click', ()=>activateTab('tabExport'));

  // ---- lane video CapCut ----
  $('videoSplitBtn').addEventListener('click', videoSplitAtPlayhead);
  $('videoInsertBtn').addEventListener('click', videoInsertBelow);
  $('videoDeleteBtn').addEventListener('click', videoDeleteSelected);
  $('laneMain').addEventListener('pointerdown', onLanePointerDown);
  $('laneOverlay').addEventListener('pointerdown', onLanePointerDown);
  renderVideoLanes();

  // ---- drag & drop di ruler ----
  $('ruler').addEventListener('pointerdown', onRulerPointerDown);

  $('videoFxReset').onclick=vfResetAll;
  applyVfPreview();
  applyCropPreview();
  requestAnimationFrame(vfPreviewLoop);

  // preview = hasil edit, bukan file asli: kunci mute & pasang indikator
  const vel=$('video');
  vel.muted=true; vel.defaultMuted=true;
  try{ vel.disableRemotePlayback=true; }catch(e){}
  vel.addEventListener('volumechange', ()=>{ if(!vel.muted) vel.muted=true; });
  vel.addEventListener('ended', ()=>{ $('videoEndHint').classList.remove('hidden'); });

  // file input
  $('videoFile').addEventListener('change', e=>{
    const f=e.target.files[0]; if(!f) return;
    state.videoFile=f;
    if(state.videoURL) URL.revokeObjectURL(state.videoURL);
    state.videoURL=URL.createObjectURL(f);
    const v=$('video');
    v.src=state.videoURL;
    v.muted=true;
    v.addEventListener('loadedmetadata', ()=>{ resetVideoLanes(); applyCropPreview(); updateVideoSpeedUI(); }, {once:true});
    $('videoEndHint').classList.add('hidden');
    $('videoName').textContent=f.name;
    $('loadBtn').disabled=false;
  });
  $('loadBtn').onclick=()=>{ if(state.videoFile) extractAudio(state.videoFile); };
  $('bitrate').addEventListener('change', e=>state.bitrate=parseInt(e.target.value,10));
  $('effectFile').addEventListener('change', e=>{ const f=e.target.files[0]; if(f) addCustomEffect(f); e.target.value=''; });

  // transport
  $('playBtn').onclick=()=>{ if(state.isPlaying) pausePlayback(); else play(); };
  $('stopBtn').onclick=()=>fullStop(true);
  $('zoom').addEventListener('input', e=>{
    state.zoom=parseInt(e.target.value,10);
    const w=state.zoom+'%';
    $('timelineInner').style.width=w;
    $('ruler').style.width=w;
  });

  // timeline click to seek
  $('timeline').addEventListener('click', e=>{
    const rect=e.currentTarget.getBoundingClientRect();
    const ratio=clamp((e.clientX-rect.left)/rect.width,0,1);
    seek(ratio*effDur());
  });

  // exports
  $('exportWavBtn').onclick=exportWav;
  $('exportMp3Btn').onclick=exportMp3;
  $('exportMp4Btn').onclick=exportMp4;

  enableEditing(false);
  updateTotal(); updatePlayhead(); updateTime();
  if(window.location.protocol==='file:'){
    log('⚠️ Dibuka via file:// — FFmpeg tidak akan bisa dimuat. Buka lewat server lokal (python3 -m http.server) atau GitHub Pages.','err');
  }
  updateVideoSpeedUI();
  log('Siap. Pilih file video lalu klik "Muat & Ekstrak Audio".');
}

document.addEventListener('DOMContentLoaded', init);
