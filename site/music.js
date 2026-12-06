import { extendedType } from './chord-types.js';
/** A single spelled-pitch model drives notation, audio and MIDI. No hidden enharmonic replacement. */
export const LETTERS=['C','D','E','F','G','A','B'];
const PCS=[0,2,4,5,7,9,11], SCALE=[0,2,4,5,7,9,11];
const ROMANS=['I','II','III','IV','V','VI','VII'];
export const KEYS={major:['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'],minor:['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B']};
export const KEY_RU={C:'До','C#':'До♯',Db:'Ре♭',D:'Ре',Eb:'Ми♭',E:'Ми',F:'Фа','F#':'Фа♯',G:'Соль',Ab:'Ля♭','G#':'Соль♯',A:'Ля',Bb:'Си♭',B:'Си'};
export const mod=(x,m=12)=>(x%m+m)%m;
export function pitch(name,octave=4){const m=/^([A-G])(#{0,2}|b{0,2})$/.exec(name);if(!m)throw new Error('Неизвестная нота: '+name);const letter=LETTERS.indexOf(m[1]);const alter=[...m[2]].reduce((n,c)=>n+(c==='#'?1:-1),0);return {letter,alter,octave,midi:12*(octave+1)+PCS[letter]+alter};}
function at(letter,midi){const li=mod(letter,7);let alter=mod(midi-PCS[li]);if(alter>6)alter-=12;if(Math.abs(alter)>3)throw new Error('Слишком сложное нотное написание');return {letter:li,alter,midi,octave:Math.round((midi-PCS[li]-alter)/12)-1};}
export function noteName(n){return LETTERS[n.letter]+(n.alter>0?'♯'.repeat(n.alter):'♭'.repeat(-n.alter));}
export function displayChordSymbol(s){return s==='Ger+6'?'ув. ⁶₅':s==='Fr+6'?'ув. ⁴₃':s;}
export function asciiName(n){return LETTERS[n.letter]+(n.alter>0?'#'.repeat(n.alter):'b'.repeat(-n.alter));}
export function shiftNote(n,semitones){return at(n.letter,n.midi+semitones);}
export function keyPitches(tonic,mode='major'){const t=pitch(tonic);return (mode==='minor'?[0,2,3,5,7,8,10]:SCALE).map((s,i)=>at(t.letter+i,t.midi+s));}
export function normalizeSymbol(s){return String(s).replace(/♭/g,'b').replace(/♯/g,'#').replace(/°/g,'o').replace(/[⁶₆]/g,'6').replace(/[⁵₅]/g,'5').replace(/[⁴₄]/g,'4').replace(/[³₃]/g,'3').replace(/[²₂]/g,'2').replace(/[−–—]/g,'-').trim();}
/** Octave reduction keeps spelling and all chord members. Used only for practical RH positions. */
export function compactTones(tones){
 const low=tones[0].midi;
 return tones.map(n=>{let v=n;while(v.midi>=low+12)v=shiftNote(v,-12);return v;}).sort((a,b)=>a.midi-b.midi);
}
export function arpeggioPattern(tones){
 if(tones.length===2){const [a,b]=tones;return [a,b,shiftNote(a,12),shiftNote(b,12),shiftNote(a,24),shiftNote(b,12),shiftNote(a,12),b];}
 if(tones.length===5)return [tones[0],tones[2],shiftNote(tones[1],12),shiftNote(tones[3],12),shiftNote(tones[4],12),shiftNote(tones[3],12),shiftNote(tones[1],12),tones[2]];
 if(tones.length>5)throw new Error('Для полного расширенного аккорда выберите аккордовую фактуру.');
 return [tones[0],tones[2],shiftNote(tones[1],12),shiftNote(tones.at(-1),12),shiftNote(tones[0],24),shiftNote(tones.at(-1),12),shiftNote(tones[1],12),tones[2]];
}
/** Functional spellings are not interchangeable with a pitch-class lookup.
 * DD alterations name members of V7/V, not degrees of the home scale.
 * Augmented sixths are ordered from their characteristic lowered sixth in the bass. */
function chromaticPredominant(s,key,symbol){
 const alt=/^DD7\((#1,#5|#1,b5|#1|#5|b5)\)$/.exec(s);
 const sixth=s==='Ger+6'||s==='Fr+6';
 if(!alt&&!sixth)return null;
 const degree=sixth?6:2, steps=sixth?[5,7,s==='Fr+6'?8:9,10]:[1,3,5,7];
 const offsets=sixth?[8,12,s==='Fr+6'?14:15,18]:
  [alt[1].includes('#1')?3:2,6,alt[1].includes('#5')?10:alt[1].includes('b5')?8:9,12];
 const first=60+mod(key.midi+offsets[0]);
 const tones=steps.map((d,i)=>at(key.letter+d,first+offsets[i]-offsets[0]));
 const bass=at(tones[0].letter,36+mod(first));
 // Name the pitches directly: e.g. raised-root DD is not an ordinary D♯7.
 const name=tones.map(noteName).join('–');
 return {symbol,degree,quality:sixth?'augmented-sixth':'altered',seventh:!sixth,
  root:tones[0],tones,bass,inversion:0,name,cadential:false};
}
/** Plain scale degrees always refer to the parallel major: minor uses bIII, bVI, bVII. */
export function parseChord(symbol,tonic='C',mode='major'){
 const norm=normalizeSymbol(symbol);const [raw,target,...extra]=norm.split('/');if(extra.length)throw new Error('Неверный аккорд: '+symbol);
 let key=pitch(tonic), s=raw;
 if(target){const t=/^([b#]*)([ivIV]+)$/.exec(target);if(!t)throw new Error('Неверная побочная ступень');const d=ROMANS.indexOf(t[2].toUpperCase());if(d<0)throw new Error('Неверная ступень');key=at(key.letter+d,key.midi+SCALE[d]+[...t[1]].reduce((v,c)=>v+(c==='#'?1:-1),0));}
 const special=!target&&chromaticPredominant(s,key,symbol);if(special)return special;
 const cadential=s==='K64';if(cadential)s=(mode==='minor'?'i':'I')+'64';
 const m=/^([b#]*)([ivIV]+)(maj|ø|o)?(65|64|43|42|7|6)?$/.exec(s);
 if(!m){
  const extended=/^([b#]*)([ivIV]+)(.+)$/.exec(s);
  const type=extended&&extendedType(extended[3],extended[2]===extended[2].toLowerCase());
  if(!type)throw new Error('Не поддерживается обозначение: '+symbol);
  const degree=ROMANS.indexOf(extended[2].toUpperCase());if(degree<0)throw new Error('Неверная ступень');
  const alteration=[...extended[1]].reduce((v,c)=>v+(c==='#'?1:-1),0);
  const original=at(key.letter+degree,key.midi+SCALE[degree]+alteration),root=at(original.letter,60+mod(original.midi));
  const tones=type.semi.map((n,i)=>at(root.letter+type.steps[i],root.midi+n));
  const bass=at(root.letter,36+mod(root.midi));
  return {symbol,degree:degree+1,quality:type.degrees.includes('♭3')?'minor':'major',seventh:type.steps.includes(6),root,tones,bass,inversion:0,name:noteName(root)+type.suffix,cadential:false,extended:true};
 }
 const degree=ROMANS.indexOf(m[2].toUpperCase());if(degree<0)throw new Error('Неверная ступень: '+symbol);
 const alteration=[...m[1]].reduce((v,c)=>v+(c==='#'?1:-1),0), suffix=m[4]||'', seventh=['7','65','43','42'].includes(suffix);
 const quality=m[3]==='o'?'dim':m[3]==='ø'?'half':m[2]===m[2].toLowerCase()?'minor':'major';
 const intervals=quality==='dim'||quality==='half'?[0,3,6]:quality==='minor'?[0,3,7]:[0,4,7];
 if(seventh)intervals.push(quality==='dim'?9:m[3]==='maj'?11:10);
 const root=at(key.letter+degree,key.midi+SCALE[degree]+alteration);
 const rootIn4=at(root.letter,60+mod(root.midi)); // keep spelling such as B#4 correct
 const tones=intervals.map((n,i)=>at(root.letter+2*i,rootIn4.midi+n));
 const inversion=['6','65'].includes(suffix)?1:['64','43'].includes(suffix)?2:suffix==='42'?3:0;
 if(inversion>=tones.length)throw new Error('Обращение не соответствует аккорду');
 const bass=at(tones[inversion].letter,36+mod(tones[inversion].midi));
 let name=noteName(root)+(quality==='minor'?'m':quality==='dim'?'dim':quality==='half'?'m7♭5':'');
 if(seventh&&quality!=='half')name+=m[3]==='maj'?'maj7':'7';
 if(inversion)name+='/'+noteName(bass);
 return {symbol,degree:degree+1,quality,seventh,root:rootIn4,tones,bass,inversion,name,cadential};
}
export function bassDegree(s,tonic){const m=/^([b#]*)([1-7])$/.exec(normalizeSymbol(s));if(!m)throw new Error('Неверная ступень баса');const t=pitch(tonic),d=+m[2]-1;const a=[...m[1]].reduce((v,c)=>v+(c==='#'?1:-1),0);return at(t.letter+d,36+mod(t.midi+SCALE[d]+a));}
// Prefer the written interval (e.g. a fifth above F♯ is C♯, never D♭).
// keyDegree can disambiguate the tritone, chromatic unison, etc. It is always
// counted up from the ORIGINAL tonic, even for a downward semitone offset.
const INTERVAL_STEPS=[0,1,1,2,2,3,3,4,5,5,6,6];
export function localKey(tonic,offset=0,keyDegree){
 if(!Number.isInteger(offset)||Math.abs(offset)>24||keyDegree!==undefined&&(!Number.isInteger(keyDegree)||keyDegree<1||keyDegree>7))throw new Error('Неверный интервал смены тональности');
 const t=pitch(tonic),steps=keyDegree===undefined?Math.sign(offset)*INTERVAL_STEPS[Math.abs(offset)%12]:keyDegree-1;
 return asciiName(at(t.letter+steps,t.midi+offset));
}
function authoredNotes(rh,anchor,c){
 if(!Array.isArray(rh)||rh.length<1||rh.length>5)throw new Error('В авторском расположении должно быть от одной до пяти нот');
 const pcs=new Map(c.tones.map(n=>[mod(n.midi),n]));
 return rh.map((v,i)=>{
  const midi=anchor+v,n=pcs.get(mod(midi));
  if(!Number.isInteger(v)||!n||midi<21||midi>108||i&&v<=rh[i-1])throw new Error('Авторские ноты правой руки не соответствуют аккорду '+c.symbol);
  return at(n.letter,midi);
 });
}
function makeRight(c,atBeat,duration,pattern,authored,index){
 if(pattern==='arpeggio'){
  const base=c.root.midi>65?-12:0;
  const seq=authored?authored.concat(authored.slice(1,-1).reverse()):
   arpeggioPattern((c.extended?compactTones(c.tones):c.tones).map(n=>shiftNote(n,base)));
  const count=duration*2;
  return Array.from({length:count},(_,j)=>{
   // A short harmony can contain more voices than available eighth notes.
   // Break it into small ascending groups, ending on the written melody,
   // rather than dropping the upper voices or changing the teaching pulse.
   const notes=authored&&authored.length>count?
    authored.slice(Math.ceil(j*authored.length/count),Math.ceil((j+1)*authored.length/count)):[seq[j%seq.length]];
   return {hand:'right',notes,beat:atBeat+j*.5,duration:.5,index};
  });
 }
 const notes=authored||(c.extended?compactTones(c.tones):c.tones).map((n,i)=>i<c.inversion?shiftNote(n,12):n).sort((a,b)=>a.midi-b.midi);
 return [{hand:'right',notes,beat:atBeat,duration,index}];
}
export function compile(progression,options={}){
 const tonic=options.tonic||'C',mode=options.mode||'major',pattern=options.pattern||'chords';
 if(!Array.isArray(progression)||!progression.length||progression.length>64)throw new Error('Нужно от 1 до 64 аккордов');
 let beat=0;const events=[],bars=[];
 progression.forEach((input,index)=>{
  const data=typeof input==='string'?{symbol:input}:input;
  const localMode=data.mode||mode;
  const localTonic=localKey(tonic,data.offset,data.keyDegree);
  const c=parseChord(data.symbol,localTonic,localMode), beats=data.beats??options.meter??4;
  if(![1,2,3,4].includes(beats))throw new Error('Поддерживаются длительности 1, 2, 3, 4 доли');
  if(data.bass)c.bass=bassDegree(data.bass,localTonic);
  if(options.pedal)c.bass=bassDegree(options.pedal,tonic);
  if(data.bass||options.pedal)c.name=c.name.split('/')[0]+(mod(c.bass.midi)!==mod(c.root.midi)?'/'+noteName(c.bass):'');
  const changes=data.changes??[];
  if(!Array.isArray(changes)||changes.some((s,j)=>!s||!Number.isInteger(s.at)||s.at<1||s.at>=beats||j>0&&s.at<=changes[j-1].at||typeof s.symbol!=='string'))throw new Error('Неверная смена гармонии внутри такта');
  const anchor=pitch(tonic,4).midi+(data.offset??0);
  const segments=[{...data,at:0},...changes].map((s,j)=>{
   const chord=j?parseChord(s.symbol,localTonic,localMode):c;
   const authored=s.rh===undefined?null:authoredNotes(s.rh,anchor,chord);
   return {at:s.at,chord,authored};
  });
  const rh=segments.flatMap(({at,chord,authored},j)=>makeRight(chord,beat+at,(segments[j+1]?.at??beats)-at,pattern,authored,index));
  events.push(...rh);
  let fixed=segments.length>1||segments[0].authored!==null;
  if(data.respellPrevious===true){
   const prev=bars.at(-1),byClass=new Map(c.tones.map(n=>[mod(n.midi),n]));
   if(!prev||prev.beats!==beats||prev.bass.midi!==c.bass.midi||
      byClass.size!==prev.tones.length||prev.tones.some(n=>!byClass.has(mod(n.midi))))
     throw new Error('Энгармоническая замена требует тех же клавиш, баса и длительности.');
   // Reuse the actual keys in the raw performance too, not just their pitch classes.
   // The optional RH planner already assigns infinite cost to moving these keys.
   if(changes.length||prev.harmonicChanges||prev.rh.length!==rh.length)throw new Error('Энгармоническая замена требует одинакового ритма.');
   rh.forEach((e,j)=>{
    const notes=prev.rh[j].notes.map(n=>at(byClass.get(mod(n.midi)).letter,n.midi));
    if(segments[0].authored&&(notes.length!==e.notes.length||notes.some((n,i)=>n.midi!==e.notes[i].midi)))throw new Error('Энгармоническая замена должна сохранить авторское расположение.');
    e.notes=notes;
   });
   fixed||=prev.fixedRightHand===true;
  }
  const left={hand:'left',notes:[c.bass],beat,duration:beats,index};events.push(left);
  bars.push({...c,index,beat,beats,rh,left,tonic:localTonic,mode:localMode,...(fixed?{fixedRightHand:true}:{}),
   ...(changes.length?{harmonicChanges:segments.map(({at,chord})=>({at,symbol:chord.symbol,name:chord.name}))}:{}),
   ...(data.respellPrevious?{respellPrevious:true}:{}),...(options.meter?{meter:options.meter}:{})});beat+=beats;
 });return {bars,events,totalBeats:beat,tonic,mode,pattern};
}
export function transposeKey(tonic,mode,delta){return KEYS[mode][mod(pitch(tonic).midi+delta)];}
const variable=(n)=>{let b=[n&127];while(n>>=7)b.unshift((n&127)|128);return b;};
export function midiBytes(score,bpm=72,hand='both'){
 if(!Number.isFinite(bpm)||bpm<30||bpm>220)throw new Error('Неверный темп');
 const str=s=>Array.from(s,c=>c.charCodeAt(0)),u32=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
 const tempo=Math.round(60000000/bpm),ev=[{t:0,b:[0xff,0x51,3,(tempo>>16)&255,(tempo>>8)&255,tempo&255],p:0}];
 score.events.filter(e=>hand==='both'||e.hand===hand).forEach(e=>e.notes.forEach(n=>{const ch=e.hand==='left'?1:0;ev.push({t:Math.round(e.beat*480),b:[0x90+ch,n.midi,e.hand==='left'?68:82],p:2});ev.push({t:Math.round((e.beat+e.duration*.88)*480),b:[0x80+ch,n.midi,0],p:1});}));
 ev.sort((a,b)=>a.t-b.t||a.p-b.p);let last=0,data=[0,0xc0,0,0,0xc1,0];for(const e of ev){data.push(...variable(e.t-last),...e.b);last=e.t;}data.push(...variable(Math.max(0,score.totalBeats*480-last)),0xff,0x2f,0);
 return new Uint8Array([...str('MThd'),0,0,0,6,0,0,0,1,1,224,...str('MTrk'),...u32(data.length),...data]);
}
