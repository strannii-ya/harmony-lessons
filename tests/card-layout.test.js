import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compile,KEYS} from '../site/music.js';
import {planEngraving} from '../site/engraving.js';

test('portrait block chords use five measures in every standard key without changing music',()=>{
 for(const mode of ['major','minor'])for(const tonic of KEYS[mode])for(const actual of [276,331,346,386])for(const showBass of [false,true]){
  const progression=mode==='major'?['I','IV','V7','I','vi','ii7','V7','I']:['i','iv','V7','i','VI','iiø7','V7','i'];
  const score=compile(progression,{tonic,mode}),before=JSON.stringify(score),options={showBass,compact:true,barsPerSystem:5};
  const needed=Math.ceil(Math.max(...planEngraving(score,10000,options).rows.map(r=>r.used+32)))+1;
  const plan=planEngraving(score,Math.max(actual/.75,Math.min(needed,actual/.49)),options);
  if(needed<=actual/.49+.01)assert.deepEqual(plan.rows.map(r=>r.measures.length),[5,3],mode+' '+tonic+' '+actual);
  else assert(plan.rows.every(r=>r.measures.length<=5));
  if(actual>=331)assert.deepEqual(plan.rows.map(r=>r.measures.length),[5,3]);
  assert.deepEqual(plan.rows.flatMap(r=>r.measures.map(m=>m.bar)),score.bars);
  assert.equal(JSON.stringify(score),before);
  for(const row of plan.rows)for(const m of row.measures)assert(m.width>=m.minimum-.01);
 }
});
test('dense arpeggios reflow without squeezing glyphs or dropping bars',()=>{
 const score=compile(['I','IV','V7','I','vi','ii7','V7','I'],{tonic:'F#',mode:'major',pattern:'arpeggio'});
 const p=planEngraving(score,331/.75,{compact:true,barsPerSystem:5,showBass:true});
 assert.deepEqual(p.rows.flatMap(r=>r.measures.map(m=>m.bar.index)),score.bars.map(b=>b.index));
 for(const row of p.rows){assert(row.measures.length<=5);for(const m of row.measures)assert(m.width>=m.minimum-.01);}
});
test('card footer, header favorite and text-only navigation are structural, not hidden duplicates',()=>{
 const app=readFileSync('site/app.js','utf8'),html=readFileSync('site/index.html','utf8');
 assert.match(app,/favorite-control/);assert.match(app,/card-footer exercise-footer/);
 assert(app.indexOf('data-star=')<app.indexOf('class="exercise-actions"'));
 assert(!app.includes('card-arrow'));assert(!html.includes('id="focus"'));
 assert(!html.includes('<span>Аккаунт</span>'));assert.match(html,/id="signout" type="button">Выйти/);
 assert(!/data-view="[a-z]+"[^>]*>[♮♬♫☆♧▦]/.test(html));
 assert.match(readFileSync('site/modes.js','utf8'),/card-footer mode-footer/);
 assert.match(readFileSync('site/chord-guide.js','utf8'),/card-footer guide-footer/);
});

test('course overview stays compact and text-only without losing lesson illustrations',()=>{
 const app=readFileSync('site/app.js','utf8');
 const course=app.split('function course(){')[1]?.split('function figureHTML(')[0];
 const scoreCSS=readFileSync('site/score.css','utf8');
 assert.ok(course,'Course overview renderer must exist');
 assert.doesNotMatch(course,/visualHTML\(|mountTheoryVisuals\(/);
 assert.doesNotMatch(course,/\$\{ls\.length\}/);
 assert.match(course,/class="course-card"/);
 assert.match(course,/class="status-pill">Пройдено/);
 assert.match(app,/function theoryHTML\(theory\)[\s\S]*?visualHTML\(theory\.visual\)/);
 assert.match(scoreCSS,/\.course-card\{min-height:125px;padding:17px 18px\}/);
 assert.match(scoreCSS,/#content \.course-card\{min-height:112px;padding:15px 16px\}/);
});

test('composition assignments render exactly two text cards in the lesson before notes, with safe escaping',()=>{
 const app=readFileSync('site/app.js','utf8');
 const start=app.indexOf('function homeworkHTML('),end=app.indexOf('function lesson(){',start);
 assert(start>=0&&end>start);
 const courseText=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const render=new Function('courseText',app.slice(start,end)+';return homeworkHTML;')(courseText);
 assert.equal(render(null),'');
 assert.equal(render({homework:[{title:'A',task:'B'}]}),'');
 const data={homework:[{title:'Example 1',task:'Compose <script>safe</script>'},{title:'Example 2',task:'Compose another'}]};
 const before=JSON.stringify(data),html=render(data);
 assert.equal((html.match(/class="homework-card"/g)||[]).length,2);
 assert.match(html,/&lt;script&gt;safe&lt;\/script&gt;/);
 assert.doesNotMatch(html,/<script>|data-score|data-play/);
 assert.equal(JSON.stringify(data),before);
 const lesson=app.slice(end,app.indexOf('function library(){',end));
 assert(lesson.indexOf('homeworkHTML(l.theory)')>lesson.indexOf('patternControl()'));
 assert(lesson.indexOf('homeworkHTML(l.theory)')<lesson.indexOf('class="notes-editor"'));
 assert.match(readFileSync('site/card-layout.css','utf8'),/grid-template-columns: 1\.5rem minmax\(0, 1fr\)/);
});
