// The website already ships Salamander Grand Piano. Reuse its sample bank.
import {pianoSampleFor,decodePiano} from '../audio.js';
let ac, output, live=null, generation=0, keysGeneration=0;
const cache=new Map(), voices=new Set();
export function pitch(note){
  if(typeof note==='number') return note;
  const m=/^([A-G])([b#♭♯]*)(-?\d+)$/.exec(note);
  if(!m) throw Error('Invalid pitch '+note);
  return (Number(m[3])+1)*12+[0,2,4,5,7,9,11]['CDEFGAB'.indexOf(m[1])]+[...m[2]].reduce((n,c)=>n+('b♭'.includes(c)?-1:1),0)
}
export function eventParts(e){
  if(e.upperNotes||e.bassNotes)return [e.upperNotes||[],e.bassNotes||[]]
  return [e.notes.slice(1),e.notes.slice(0,1)]
}
function base(n){return Math.min(96,Math.max(21,3*Math.round(n/3)))}
async function ready(notes) {
  // Only claim media playback on a user-initiated sound, never at launch.
  try {
    const session=navigator.audioSession;
    if(session && session.type!=='playback')session.type='playback';
  } catch { /* Older WebViews can restrict the session type. */ }
  if(!ac){
    const Context=window.AudioContext||window.webkitAudioContext;
    ac=new Context({latencyHint:'interactive'});
    output=ac.createDynamicsCompressor();output.threshold.value=-12;output.knee.value=9;output.ratio.value=5;output.connect(ac.destination)
  }
  if(ac.state!=='running')await ac.resume();
  await Promise.all([...new Set(notes.map(n=>base(pitch(n))))].map(async k=>{
    if(!cache.has(k)){
      const sample=(async()=>{
        const key=pianoSampleFor(k,.7).key;
        const r=await fetch('./samples/grand/'+key+'.mp3');
        if(!r.ok)throw Error('Piano '+k);
        const bytes=await r.arrayBuffer();
        return decodePiano(ac,bytes,k)
      })();
      cache.set(k,sample);
      sample.catch(()=>cache.delete(k))
    }
    await cache.get(k);
  }))
}
function noteOn(n,time,duration,volume){
  const k=base(n), buf=cache.get(k),stamp=generation;
  buf.then(buffer=>{
    if(stamp!==generation)return;
    const source=ac.createBufferSource(), gain=ac.createGain();
    source.buffer=buffer;source.playbackRate.value=2**((n-k)/12);
    source.connect(gain);gain.connect(output);
    const v={source,gain};voices.add(v);
    source.onended=()=>{voices.delete(v);source.disconnect();gain.disconnect()};
    const release=Math.min(.36,duration*.38+.06);
    gain.gain.setValueAtTime(volume,time);
    gain.gain.setValueAtTime(volume,time+duration*.95);
    gain.gain.exponentialRampToValueAtTime(.0001,time+duration+release);
    source.start(time);source.stop(time+duration+release+.02)
  });
}
function quiet(){
  for(const {source,gain} of voices){
    const t=ac.currentTime;
    gain.gain.cancelScheduledValues(t);gain.gain.setTargetAtTime(0,t,.012);
    try{source.stop(t+.06)}catch{}
  }
}
export function stop(){
  generation++;keysGeneration++;quiet();
  if(live){const old=live;live=null;clearInterval(old.timer);old.finish()}
}
export async function playKeys(notes){
  if(live)stop();
  const ticket=++keysGeneration;
  quiet();
  if(!notes.length)return;
  await ready(notes);
  if(ticket!==keysGeneration)return;
  const now=ac.currentTime+.008;
  for(const note of notes)noteOn(pitch(note),now,1.35,.96)
}
// Schedule both hands against the audio clock. Independent durations avoid
// re-striking pedal notes when only one staff changes.
export async function perform(events,opt){
  stop();
  if(!events.length)return;
  const token=generation;
  const session=live={finish:opt.finish};
  try{
    await ready(events.flatMap(e=>eventParts(e).flat()));
    if(generation!==token)return;
    let next=ac.currentTime+.043,i=0,pass=0;
    const queue=[];
    function tick(){
      if(live!==session)return;
      const now=ac.currentTime;
      if(next<now-.3)next=now+.018;
      while(next<now+.12){
        if(i===events.length){
          if(!opt.loop()&&pass+1>=(opt.twice?2:1)){
            if(next<=now){clearInterval(session.timer);live=null;session.finish()}
            break
          }
          pass++;i=0
        }
        const e=events[i],unit=60/opt.speed()/4, beats=e.length??4,parts=eventParts(e);
        const duration=unit*beats;
        const playPart=(notes,len,vol)=>{
          if(len===0)return;
          for(const n of notes)noteOn(pitch(n),next,unit*(len??beats),vol)
        };
        playPart(parts[0],e.upperLength,.86);
        if(opt.bass())playPart(parts[1],e.bassLength,.78);
        queue.push({time:next,index:i++});
        next+=duration
      }
      while(queue.length&&queue[0].time<=now+.009)opt.frame(queue.shift().index)
    }
    session.timer=setInterval(tick,18);tick()
  }catch(err){
    if(live===session){stop();throw err}
  }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
window.addEventListener('pagehide',stop);

