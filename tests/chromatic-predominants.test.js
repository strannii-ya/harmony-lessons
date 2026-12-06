import test from 'node:test';
import assert from 'node:assert/strict';
import {compileExercise} from '../site/bass.js';
import {compile, parseChord, KEYS, asciiName, mod, pitch, midiBytes, displayChordSymbol} from '../site/music.js';

test('Russian augmented-sixth labels are display-only',()=>{
 for(const [symbol,label] of [['Ger+6','ув. ⁶₅'],['Fr+6','ув. ⁴₃'],['K64','K64'],['V7/V','V7/V'],['DD7(♯1)','DD7(♯1)']]){
  const {bars:[bar]}=compile([symbol]);
  assert.equal(bar.symbol,symbol);assert.equal(displayChordSymbol(bar.symbol),label);
 }
});

const forms={
 'DD7(♯1)':[['D#','F#','A','C'],[3,6,9,0]],
 'DD7(♯5)':[['D','F#','A#','C'],[2,6,10,0]],
 'DD7(♯1,♯5)':[['D#','F#','A#','C'],[3,6,10,0]],
 'DD7(♭5)':[['D','F#','Ab','C'],[2,6,8,0]],
 'DD7(♯1,♭5)':[['D#','F#','Ab','C'],[3,6,8,0]],
 'Ger+6':[['Ab','C','Eb','F#'],[8,0,3,6]],
 'Fr+6':[['Ab','C','D','F#'],[8,0,2,6]]
};
test('alterations follow the named chord member, with distinct written intervals',()=>{
 for(const [symbol,[names]] of Object.entries(forms)){
  const bar=parseChord(symbol,'C');
  assert.deepEqual(bar.tones.map(asciiName),names);
  assert.equal(asciiName(bar.bass),names[0]);
 }
 assert.throws(()=>parseChord('DD7(♭1)'),/Не поддерживается/);
 assert.throws(()=>parseChord('Ger+6/ii'),/Не поддерживается/);
});
test('transposition preserves diatonic letters and pitch classes; events and MIDI stay playable',()=>{
 for(const mode of ['major','minor'])for(const tonic of KEYS[mode])for(const [symbol,[names,intervals]] of Object.entries(forms)){
  const t=pitch(tonic),b=parseChord(symbol,tonic,mode);
  assert.deepEqual(b.tones.map(n=>mod(n.letter-t.letter,7)),names.map(n=>pitch(n).letter));
  assert.deepEqual(b.tones.map(n=>mod(n.midi-t.midi)),intervals);
  for(const pattern of ['chords','arpeggio'])for(const inversions of [false,true]){
   const score=compileExercise({progression:[symbol,'K64','V7',mode==='major'?'I':'i']},{tonic,mode,pattern,inversions});
   assert.ok(score.events.every(e=>e.notes.every(n=>n.midi>=21&&n.midi<=108)));
   assert.deepEqual([...new Set(score.bars[0].rh.flatMap(e=>e.notes.map(n=>mod(n.midi-t.midi))))].sort(),[...intervals].sort());
   assert.equal(mod(score.bars[1].bass.midi-t.midi),7);
   if(inversions)assert.equal(score.bars[1].rhInversion,2);
   assert.equal(String.fromCharCode(...midiBytes(score).slice(0,4)),'MThd');
  }
 }
});
test('explicit enharmonic pairs keep identical piano keys in both textures and both hand-placement modes',()=>{
 const pairs=[
  [{symbol:'DD7(♯1,♭5)',bass:'b6'},{symbol:'V7',offset:1,mode:'major',respellPrevious:true}],
  ['Ger+6',{symbol:'V7',offset:1,mode:'minor',respellPrevious:true}],
  ['V7',{symbol:'Ger+6',offset:-1,mode:'minor',respellPrevious:true}],
  ['Fr+6',{symbol:'Fr+6',bass:'2',offset:6,mode:'major',respellPrevious:true}]
 ];
 for(const mode of ['major','minor'])for(const tonic of KEYS[mode])for(const pair of pairs)
 for(const pattern of ['chords','arpeggio'])for(const inversions of [false,true]){
  const score=compileExercise({progression:[mode==='major'?'I':'i',...pair]},{tonic,mode,pattern,inversions});
  const [a,b]=score.bars.slice(1);
  const keys=bar=>bar.rh.map(e=>e.notes.map(n=>n.midi));
  assert.deepEqual(keys(a),keys(b));
  assert.equal(a.left.notes[0].midi,b.left.notes[0].midi);
  for(const n of b.rh.flatMap(e=>e.notes))assert.ok(b.tones.some(t=>t.letter===n.letter&&t.alter===n.alter));
 }
 const s=compile(pairs[0],{tonic:'C'});
 assert.deepEqual(s.bars[0].rh[0].notes.map(asciiName),['D#','F#','Ab','C']);
 assert.deepEqual(s.bars[1].rh[0].notes.map(asciiName),['Eb','Gb','Ab','C']);
 for(const p of [[{symbol:'I',respellPrevious:true}],['I',{symbol:'IV',respellPrevious:true}],['I',{symbol:'I6',respellPrevious:true}]])
  assert.throws(()=>compile(p),/Энгармоническая/);
});
