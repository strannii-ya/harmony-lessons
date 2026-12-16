import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readEdition} from '../site/studio/edition.js';

const locales=['ru','en','es','de'];
const byLocale=make=>Object.fromEntries(locales.map(l=>[l,make(l)]));
function fixture(){
 const revision='synthetic';
 const unit={sections:[{title:'demo',paragraphs:[]}],homework:[{},{}]};
 const catalog={topicCount:1,exerciseCount:1,variantCount:2,genres:[],
   languages:byLocale(l=>({terms:[],chapters:[l]}))};
 const lesson={catalog,revision,rowId:31,topic:1,chapterIndex:0,
   examples:[{rowId:'demo',id:'17',count:2}],
   languages:byLocale(l=>({title:l,unit}))};
 const variants=['17','17m'].map(id=>({
   item:{id,topic:1,titles:locales,scores:Array.from({length:12},()=>[{}])},
   analyses:byLocale(()=>({sections:[]}))
 }));
 return {lessons:[{id:31,position:1,theory:{sequences_v1:lesson}}],
   exercises:[{id:'demo',position:17,lesson_id:31,theory:{sequences_v1:{revision,variants}}}]};
}
test('reading order, source keys, multilingual text and minor variants',()=>{
 const edition=readEdition(fixture());
 assert.deepEqual(edition.seq.map(i=>i.id),['17','17m']);
 assert.deepEqual(edition.allTranslations.map(b=>b.titles[0]),locales);
 assert.equal(edition.allTranslations[3].homework.length,2);
});
test('reject mixed versions, missing content and incorrect lesson links',()=>{
 assert.equal(readEdition({lessons:[{theory:{}}]}),null);
 for(const change of [r=>delete r.theory.sequences_v1,r=>r.lesson_id=98,
   r=>r.theory.sequences_v1.revision='other',r=>r.theory.sequences_v1.variants.pop(),
   r=>r.theory.sequences_v1.variants[0].item.scores.pop()]){
  const data=fixture();
  change(data.exercises[0]);
  assert.throws(()=>readEdition(data));
 }
});
