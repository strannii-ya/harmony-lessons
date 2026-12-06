import test from 'node:test';
import assert from 'node:assert/strict';
import { compileExercise } from '../site/bass.js';
import { asciiName, compile, localKey, midiBytes, pitch } from '../site/music.js';
import { measureLabels, planEngraving } from '../site/engraving.js';
import { keyLabel } from '../site/key-labels.js';

const keys=b=>b.rh.map(e=>e.notes.map(n=>n.midi));

test('written RH can double, omit or isolate chord members; transposing preserves the actual line',()=>{
 const progression=[{symbol:'I',rh:[0,7,12]},{symbol:'V7',rh:[-1,2,5]},{symbol:'I',rh:[4]}];
 for(const tonic of ['C','F#','B'])for(const pattern of ['arpeggio','chords']){
  const opts={tonic,mode:'major',pattern};
  const plain=compileExercise({progression},opts),optimized=compileExercise({progression},{...opts,inversions:true});
  assert.deepEqual(optimized.bars.map(keys),plain.bars.map(keys));
  for(const [i,b] of plain.bars.entries()){
   assert.deepEqual([...new Set(b.rh.flatMap(e=>e.notes.map(n=>n.midi-pitch(tonic).midi)))],progression[i].rh);
  }
 }
 assert.equal(compile([{symbol:'I',rh:[0,4,7],offset:2,keyDegree:2}],{tonic:'B'}).bars[0].rh[0].notes[0].midi,73);
 assert.equal(compile([{symbol:'I',rh:[0,4,7],offset:-2,keyDegree:7}],{tonic:'C'}).bars[0].rh[0].notes[0].midi,58);
 for(const rh of [[4,0],[],[0,1],[0,0]])assert.throws(()=>compile([{symbol:'I',rh}]),/расположении|соответствуют/);
});

test('one measure with two written harmonies, an independent bass line and identical playback/engraving events',()=>{
 const progression=[{symbol:'I',rh:[0,4,7],changes:[{at:3,symbol:'V64',rh:[-1,2,7]}]},'I'];
 const theory={notation:{bass_line:[[{degree:'1',duration:3},{degree:'2',duration:1}],[{degree:'1',duration:4}]]}};
 for(const inversions of [false,true])for(const pattern of ['arpeggio','chords']){
  const score=compileExercise({progression,theory},{inversions,pattern}),b=score.bars[0];
  assert.equal(score.totalBeats,8);
  assert.deepEqual(measureLabels(b),{symbol:'I → V64',name:'C → G/D'});
  assert.ok([...b.bassEvents,...b.rh].every(e=>score.events.includes(e)));
  assert.deepEqual(b.bassEvents.map(e=>[e.beat,e.duration]),[[0,3],[3,1]]);
  assert.equal(b.rh.find(e=>e.beat===3).notes[0].midi,59);
  assert.deepEqual([...new Set(b.rh.filter(e=>e.beat>=3).flatMap(e=>e.notes.map(n=>n.midi)))],[59,62,67]);
  if(pattern==='chords')assert.deepEqual(b.rh.map(e=>[e.beat,e.duration]),[[0,3],[3,1]]);
  const m=planEngraving(score,320,{showBass:true,compact:true}).rows[0].measures[0];
  assert.equal(m.right.events,b.rh);assert.equal(m.left.events,b.bassEvents);
  const bytes=midiBytes(score);assert.equal(String.fromCharCode(...bytes.slice(0,4)),'MThd');
 }
 const held=compileExercise({progression:['I','I'],theory},{});
 assert.deepEqual(held.bars[0].rh.map(e=>[e.beat,e.duration]),[[0,4]]);
 for(const at of [-1,0,4,.5])assert.throws(()=>compile([{symbol:'I',changes:[{at,symbol:'V'}]}]),/смена гармонии/);
});

test('enharmonic reinterpretation with an authored three-note upper staff keeps the same three keys and bass',()=>{
 const progression=[{symbol:'Ger+6',rh:[0,3,6]},{symbol:'V7',offset:1,keyDegree:2,respellPrevious:true}];
 for(const tonic of ['C','F#','Db'])for(const pattern of ['arpeggio','chords'])for(const inversions of [true,false]){
  const [a,b]=compileExercise({progression},{tonic,mode:'major',pattern,inversions}).bars;
  assert.deepEqual(keys(a),keys(b));assert.equal(a.bass.midi,b.bass.midi);
  assert.equal(new Set(b.rh.flatMap(e=>e.notes.map(n=>n.midi))).size,3);
  assert.equal(b.rh.flatMap(e=>e.notes).every(n=>b.tones.some(s=>s.letter===n.letter&&s.alter===n.alter)),true);
 }
});

test('target keys respect interval spelling and double signs are genuinely engraved in theoretical signatures',()=>{
 assert.equal(localKey('F#',7),'C#');assert.equal(localKey('C',6,5),'Gb');assert.equal(localKey('C',6,4),'F#');
 assert.equal(localKey('D',-1),'C#');assert.equal(keyLabel('Ebb'),'Eses-dur');
 const score=compile(['I',{symbol:'V7',offset:7,keyDegree:5},{symbol:'I',offset:7,keyDegree:5}],{tonic:'C#'});
 assert.equal(score.bars[1].tonic,'G#');
 assert.deepEqual(score.bars[1].tones.map(asciiName),['D#','F##','A#','C#']);
 const {measures}=planEngraving(score,2000,{showBass:true}).rows[0];
 const signature=measures[1].staves[0].getModifiers().find(m=>m.alterKeySpec);
 assert.deepEqual(signature.accList.map(a=>a.type),['##','#','#','#','#','#','#']);
});
