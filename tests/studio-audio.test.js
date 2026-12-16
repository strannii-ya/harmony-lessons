import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodePiano,PIANO_ANCHORS} from '../site/audio.js';

test('normal MP3 playback makes no additional requests',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected network')});
  const sample=new ArrayBuffer(16);
  const buffer=await decodePiano({decodeAudioData:async bytes=>bytes},sample,60);
  assert.equal(buffer,sample);
  assert.equal(fetch.mock.callCount(),0);
});

test('if the MP3 decoder is unavailable, every piano sample has a stereo fallback',async t=>{
  t.mock.method(globalThis,'fetch',async path=>{
    const file=new URL(path,new URL('../site/',import.meta.url));
    return new Response(await readFile(file));
  });
  const context={
    async decodeAudioData(){throw new Error('test decoder unavailable')},
    createBuffer(count,length,rate){
      assert.equal(count,2);assert.equal(rate,44100);
      const channels=Array.from({length:count},()=>new Float32Array(length));
      return {getChannelData:i=>channels[i]};
    }
  };
  for(const [midi] of PIANO_ANCHORS){
    const sample=await decodePiano(context,new ArrayBuffer(0),midi);
    for(const i of [0,1]){
      const channel=sample.getChannelData(i);
      assert.ok(channel.some(x=>Math.abs(x)>.01));
      assert.ok(channel.every(x=>Math.abs(x)<=1));
    }
  }
});
