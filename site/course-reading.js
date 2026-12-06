import {localKey,displayChordSymbol} from './music.js';
import {keyLabel} from './key-labels.js';

/** Show the harmonic reference exactly where it changes (including the return home). */
export function progressionText(exercise,tonic,mode=exercise.mode){
 const items=exercise.progression.map(x=>typeof x==='string'?{symbol:x}:x);
 const keys=items.map(x=>keyLabel(localKey(tonic,x.offset||0,x.keyDegree),x.mode||mode));
 const modulates=keys.some(name=>name!==keyLabel(tonic,mode));
 return items.map((x,i)=>(modulates&&(i===0||keys[i]!==keys[i-1])?'['+keys[i]+'] ':'')+
  displayChordSymbol(x.symbol)+(x.changes||[]).map(c=>' → '+displayChordSymbol(c.symbol)+' ('+(c.at+1)+'-я доля)').join(''))
  .join(exercise.library_section==='genres'?' | ':' – ')+(exercise.loop?' · ↻ 2 круга':'');
}

/** Two finite passes, retaining original measure indices for score highlighting. */
export function listeningScore(score,twice){
 if(!twice)return score;
 const next=arr=>arr.concat(arr.map(x=>({...x,beat:x.beat+score.totalBeats})));
 return {...score,bars:next(score.bars),events:next(score.events),totalBeats:2*score.totalBeats};
}
