import test from 'node:test';
import assert from 'node:assert/strict';
import {progressionText,listeningScore} from '../site/course-reading.js';
import {academicKeyNames} from '../site/key-labels.js';
test('reading a modulation names the active key, its return and a timed change',()=>{
 const ex={mode:'major', progression:['I',{mode:'minor',offset:0,symbol:'i'},{offset:7,keyDegree:5,symbol:'I'},{symbol:'I',changes:[{at:3,symbol:'V'}]}]};
 assert.equal(progressionText(ex,'C'),'[C-dur] I – [c-moll] i – [G-dur] I – [C-dur] I → V (4-я доля)');
 assert.match(progressionText(ex,'F#'),/\[Cis-dur\]/);
 assert.equal(progressionText({progression:['V','I'],loop:true,library_section:'genres',mode:'major'},'C'),'V | I · ↻ 2 круга');
});
test('two passes include the actual return and keep score highlighting on original measures',()=>{
 const s={totalBeats:8,bars:[{beat:0,index:0},{beat:4,index:1}],events:[{beat:0,duration:4},{beat:4,duration:4}]};
 assert.equal(listeningScore(s,false),s);
 const t=listeningScore(s,true);assert.equal(t.totalBeats,16);
 assert.deepEqual(t.bars.map(x=>[x.beat,x.index]),[[0,0],[4,1],[8,0],[12,1]]);
 assert.deepEqual(t.events.map(x=>x.beat),[0,4,8,12]);assert.equal(s.bars.length,2);
});
test('Russian names beside their academic equivalent are not needlessly replaced',()=>{
 assert.equal(academicKeyNames('В до мажоре (C-dur)'),'В до мажоре (C-dur)');
 assert.equal(academicKeyNames('B-dur (си-бемоль мажора)'),'B-dur (си-бемоль мажора)');
});
