import { LOWER_ICON, HIGHER_ICON, VOICING_ICON, VOICING_TITLE, makeVoicingHint } from './score-controls.js';
import { CLEF_PATHS } from './notation-glyphs.js';
import { mountModes, clearModes } from './modes.js';
import { GENRES, isGenre, genreLabel, selectExercises } from './genre-library.js';
import { keyLabel, academicKeyNames } from './key-labels.js';
import { voicingButtonLabel } from './voicings.js';
import { defaultBass, bassReason, bassButtonLabel, compileExercise } from './bass.js';
import { readEdition } from './studio/edition.js';
import { mountAccess } from './access.js';
import { guideHTML, mountGuide } from './chord-guide.js';
import { transposeKey } from './music.js';
import { progressionText, listeningScore } from './course-reading.js';
import { renderScore, clearScores } from './notation.js';
import { cardPlayback as player, playIcon } from './card-playback.js';
import { getLibraryAPI } from './auth-client.js';
import { isTransientAuthError } from './oauth-session.js';
import { loading,ready,login,loadingError } from './auth-screen.js';
import {firstPhrase} from './studio/opening.js';
import { visualHTML } from './theory-visuals.js';
import { mountTheoryVisuals } from './theory-engraving.js';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const courseText=s=>esc(academicKeyNames(s));
const state={data:null,user:null,view:'course',lesson:1,pattern:'chords',selected:null,settings:new Map(),search:'',filter:'all',collection:'all',genre:'all'};
const explainVoicing=makeVoicingHint();let api,toastTimer;
const notify=s=>{clearTimeout(toastTimer);$('#toast').textContent=s;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,5000);};
const protect=fn=>async(...args)=>{if(studioActive)return;try{await fn(...args);}catch(e){if(e.authExpired)exitToLogin('Сессия завершена. Войдите снова.');else notify(e.message||'Не удалось выполнить действие');}};
const lessonBy=id=>state.data.lessons.find(l=>String(l.id)===String(id));
const rawExerciseBy=id=>state.data.exercises.find(e=>e.id===id);
function hasMinorVariant(e){
 const v=e?.theory?.minor_variant;
 return e?.mode==='major'&&v?.mode==='minor'&&Array.isArray(v.progression)&&v.progression.length>0&&typeof v.title==='string'&&Array.isArray(v.theory?.sections);
}
function variantExercise(e,mode){
 if(mode!=='minor'||!hasMinorVariant(e))return e;
 const v=e.theory.minor_variant;
 return {...e,mode:'minor',title:v.title,progression:v.progression,goal:v.goal,discuss:v.discuss,theory:v.theory};
}
const exerciseBy=id=>{const e=rawExerciseBy(id);return e?variantExercise(e,settings(e).mode):e;};
const exercisesFor=id=>state.data.exercises.filter(e=>String(e.lesson_id)===String(id));
const progressFor=id=>state.data.progress.find(p=>String(p.lesson_id)===String(id));
const isFavorite=id=>state.data.favorites.some(f=>f.exercise_id===id);
function settings(e){if(!state.settings.has(e.id))state.settings.set(e.id,{tonic:e.mode==='minor'?'A':'C',mode:e.mode||'major',showBass:defaultBass(e),inversions:true});return {...state.settings.get(e.id),pattern:state.pattern};}
const chapterRoman=n=>['','I','II','III','IV','V','VI','VII'][n]||n;
function navigate(view,lesson){player.stop();state.selected=null;state.view=view;if(lesson)state.lesson=lesson;history.replaceState(null,'','#'+(view==='lesson'?'lesson-'+state.lesson:view));document.body.classList.remove('menu-open');render();window.scrollTo({top:0,behavior:'instant'});}
function nav(){
 $('[data-view=access]').hidden=!api.isOwner;
 document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===state.view||(b.dataset.view==='course'&&state.view==='lesson')));
 let html='',chapter=null;for(const l of state.data.lessons){if(l.chapter!==chapter){chapter=l.chapter;html+=`<div class="chapter-label">${chapterRoman(chapter)} / ${courseText(l.chapter_title)}</div>`;}html+=`<button class="lesson-link ${state.view==='lesson'&&String(state.lesson)===String(l.id)?'active':''}" data-lesson="${esc(l.id)}"><span class="num">${String(l.position).padStart(2,'0')}</span><span>${courseText(l.title)}</span>${progressFor(l.id)?.completed?'<span class="done">✓</span>':''}</button>`;}
 $('#lesson-nav').innerHTML=html;
}
function render(){clearModes();clearScores();nav();if(state.view==='course')course();else if(state.view==='lesson')lesson();else if(state.view==='reference')reference();else if(state.view==='modes')modes();else if(state.view==='access')access();else library();}
function access(){
 $('#breadcrumb').textContent='Доступ';
 mountAccess($('#content'),api);
}
function modes(){
 $('#breadcrumb').textContent='Лады';
 mountModes($('#content'),notify);
}
function reference(){
 $('#breadcrumb').textContent='Аккорды и обращения';
 $('#content').innerHTML='<section class="page-heading"><h1>Аккорды и обращения</h1></section>'+guideHTML(true);
 mountGuide(document.querySelector('.chord-guide'),notify);
}
function course(){
 $('#breadcrumb').textContent='Мой курс';const complete=state.data.progress.filter(p=>p.completed).length,current=state.data.lessons.find(l=>!progressFor(l.id)?.completed)||state.data.lessons[0];
 let html=`<section class="page-heading"><h1>Курс гармонии</h1><p class="page-count">${complete} / ${state.data.lessons.length} пройдено · ${state.data.exercises.filter(e=>!isGenre(e)).length} упражнений</p></section><div class="resume-row"><span>Урок ${current.position}. ${courseText(current.title)}</span><button data-lesson="${esc(current.id)}">Продолжить →</button></div>`;
 const chapters=[...new Set(state.data.lessons.map(l=>l.chapter))];for(const c of chapters){const ls=state.data.lessons.filter(l=>l.chapter===c);html+=`<div class="section-heading"><h2>${chapterRoman(c)}. ${courseText(ls[0].chapter_title)}</h2></div><div class="course-grid">${ls.map(l=>`<button class="course-card" data-lesson="${esc(l.id)}"><span class="card-num">${String(l.position).padStart(2,'0')}</span><h3>${courseText(l.title)}</h3>${progressFor(l.id)?.completed?'<span class="status-pill">Пройдено</span>':''}</button>`).join('')}</div>`;}
 $('#content').innerHTML=html;
}
function figureHTML(figure){
 if(!figure || !Array.isArray(figure.steps) || !figure.steps.length)return '';
 const steps=figure.steps.slice(0,6).map((step,i)=>`${i?'<span class="figure-arrow" aria-hidden="true">→</span>':''}<div class="figure-step"><strong>${courseText(step.label)}</strong><span>${courseText(step.note||'')}</span></div>`).join('');
 return `<figure class="theory-figure"><div class="figure-flow">${steps}</div>${figure.caption?`<figcaption>${courseText(figure.caption)}</figcaption>`:''}</figure>`;
}
function theoryHTML(theory) {
 if (!theory || !Array.isArray(theory.sections)) return '';
 const illustration=visualHTML(theory.visual);
 const targetSection=Number(theory.visual?.afterSection);
 const insideSections=illustration && targetSection >= 1 && targetSection <= theory.sections.length;
 const sections=theory.sections.map((section,index)=>`<section class="theory-section"><h4>${courseText(section.title)}</h4>${(Array.isArray(section.paragraphs)?section.paragraphs:[]).map(p=>`<p>${courseText(p)}</p>`).join('')}</section>${insideSections&&index+1===targetSection?illustration:''}`).join('');
 const sources=(Array.isArray(theory.sources)?theory.sources:[]).flatMap(source=>{
  try {const url=new URL(source.url);if(url.protocol!=='https:')return [];return [`<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(source.label||url.hostname)}</a>`];}catch{return [];}
 });
 return `<div class="theory-body">${sections}${!insideSections&&illustration?illustration:''}${illustration?'':figureHTML(theory.figure)}${sources.length?`<div class="theory-sources"><span>Справочные материалы:</span> ${sources.join(' · ')}</div>`:''}</div>`;
}
function exerciseHTML(e,i){const s=settings(e),base=e;e=variantExercise(base,s.mode);return `<article class="exercise" data-eid="${esc(e.id)}"><header class="exercise-heading"><span class="exercise-index">${String(i+1).padStart(2,'0')}</span><div>${isGenre(e)?`<p class="genre-badge">${esc(genreLabel(e))} · ${e.progression.length} тактов · ${e.theory?.meter||4}/4</p>`:''}<h3 class="exercise-title">${courseText(e.title)}</h3><div class="roman progression-frame mode-formula">${esc(progressionText(e,s.tonic,s.mode))}</div></div><button type="button" data-star="${esc(e.id)}" class="favorite-control ${isFavorite(e.id)?'saved':''}" aria-label="Избранное" aria-pressed="${isFavorite(e.id)}">${isFavorite(e.id)?'★':'☆'}</button></header><div class="exercise-content"><div class="score-area"><div class="score" id="score-${esc(e.id)}" data-score="${esc(e.id)}"></div></div><div class="card-footer exercise-footer"><div class="exercise-actions" role="group" aria-label="Управление нотами: ${courseText(e.title)}"><button type="button" class="primary icon-play" data-play="${esc(e.id)}" aria-pressed="false" title="Воспроизвести" aria-label="Воспроизвести: ${courseText(e.title)}">${playIcon(false)}</button><div class="key-control"><button type="button" data-shift="-1" data-id="${esc(e.id)}" aria-label="На полтона ниже" title="На полтона ниже">${LOWER_ICON}</button><span class="key-name" data-key="${esc(e.id)}" data-tonic="${esc(s.tonic)}" aria-label="Тональность упражнения" aria-live="polite">${keyLabel(s.tonic,s.mode)}</span><button type="button" data-shift="1" data-id="${esc(e.id)}" aria-label="На полтона выше" title="На полтона выше">${HIGHER_ICON}</button></div><div class="voice-controls" role="group" aria-label="Расположение и показ голосов"><button type="button" data-bass="${esc(e.id)}" aria-controls="score-${esc(e.id)}" aria-pressed="${s.showBass}" aria-label="Басовая строка" title="${esc(bassButtonLabel(s.showBass)+(bassReason(e)?'. '+bassReason(e):''))}"><svg class="bass-control-icon" viewBox="0 0 800 1000" aria-hidden="true" focusable="false"><path d="${CLEF_PATHS.bass}" transform="translate(0 950) scale(1 -1)" fill="currentColor"/></svg></button><button type="button" data-voicing="${esc(e.id)}" aria-controls="score-${esc(e.id)}" aria-pressed="${s.inversions}" aria-label="С обращениями правой руки" title="${esc(VOICING_TITLE+'. '+voicingButtonLabel(s.inversions))}">${VOICING_ICON}</button></div>${hasMinorVariant(base)?`<select class="exercise-mode-select" data-exercise-mode="${esc(e.id)}" aria-label="Лад последовательности: ${courseText(base.title)}"><option value="major" ${s.mode==='major'?'selected':''}>Мажор</option><option value="minor" ${s.mode==='minor'?'selected':''}>Минор</option></select>`:''}</div>${e.theory?.notation?.bass_line?'<div class="small-caption bass-caption">Нижний нотный стан — партия левой руки</div>':e.progression.some(x=>typeof x==='object'&&x.bass)?'<div class="small-caption bass-caption">Бас: '+esc(e.progression.map(x=>typeof x==='object'&&x.bass?x.bass:'—').join(' → '))+'</div>':''}<details class="exercise-notes"><summary>Разбор</summary><p class="small-caption">Названия нот в пояснении даны для исходной тональности (${keyLabel(base.mode==='minor'?'A':'C',e.mode)}). При переносе читайте новые ноты на стане; ступени в формуле сохраняются.</p>${theoryHTML(e.theory)}<div class="task-row"><div><h4>Задача</h4><p>${courseText(e.goal)}</p></div><div><h4>Обсудить</h4><p>${courseText(e.discuss)}</p></div></div></details></div></div></article>`;}
function mountScores(){document.querySelectorAll('.exercise').forEach(d=>{try{draw(d.dataset.eid);}catch(e){const root=d.querySelector('.score');root.textContent=e.message;root.classList.add('score-error');}});}
function draw(id){const e=exerciseBy(id),s=compileExercise(e,settings(e));const root=document.querySelector(`[data-score="${CSS.escape(id)}"]`);if(root)renderScore(root,s,{showBass:settings(e).showBass});return s;}
function patternControl(){return `<div class="toolbar-controls"><select id="pattern" aria-label="Фактура нот и звука"><option value="chords" ${state.pattern==='chords'?'selected':''}>Аккорды целиком</option><option value="arpeggio" ${state.pattern==='arpeggio'?'selected':''}>Широкое арпеджио</option></select><button id="print">Печать нот</button></div>`;}
function homeworkHTML(theory){
 const tasks=theory?.homework;
 if(!Array.isArray(tasks)||tasks.length!==2||tasks.some(t=>!t||typeof t.title!=='string'||typeof t.task!=='string'||!t.title.trim()||!t.task.trim()))return '';
 return `<section class="lesson-homework" aria-labelledby="homework-heading"><h2 id="homework-heading">Композиционные задания</h2><ol class="homework-list" role="list">${tasks.map((t,i)=>`<li class="homework-card"><span class="homework-index" aria-hidden="true">${String(i+1).padStart(2,'0')}</span><div class="homework-body"><h3>${courseText(t.title)}</h3><p>${courseText(t.task)}</p></div></li>`).join('')}</ol></section>`;
}
function lesson(){
 const l=lessonBy(state.lesson);if(!l){navigate('course');return;}
 $('#breadcrumb').textContent=`Урок ${l.position}`;const progress=progressFor(l.id),prev=state.data.lessons.find(x=>x.position===l.position-1),next=state.data.lessons.find(x=>x.position===l.position+1);
 $('#content').innerHTML=`<section class="page-heading"><h1>${courseText(l.title)}</h1><div class="lesson-meta"><button id="complete" aria-pressed="${!!progress?.completed}">${progress?.completed?'✓ Пройдено':'Отметить пройденным'}</button></div></section><details class="prep"><summary>Подготовка и темы</summary><p class="lesson-goal">${courseText(l.goal)}</p><div class="prep-body"><div><h3>Дома</h3><ul>${(l.preparation||[]).map(t=>`<li>${courseText(t)}</li>`).join('')}</ul></div><div><h3>На уроке</h3><ul>${(l.topics||[]).map(t=>`<li>${courseText(t)}</li>`).join('')}</ul></div></div></details>${l.theory?.sections?.length?`<details class="lesson-theory"><summary>Теория</summary>${theoryHTML(l.theory)}</details>`:''}<div class="lesson-toolbar"><h2>Последовательности</h2></div>${exercisesFor(l.id).map(exerciseHTML).join('')}<div class="all-score-controls">${patternControl()}</div>${homeworkHTML(l.theory)}<section class="notes-editor"><label for="notes">Заметки</label><textarea id="notes" maxlength="20000">${esc(progress?.notes||'')}</textarea><button id="save-notes">Сохранить</button><span id="note-status" class="note-status" role="status"></span></section><div class="lesson-pagination">${prev?`<button data-lesson="${esc(prev.id)}">← Урок ${prev.position}</button>`:'<span></span>'}${next?`<button data-lesson="${esc(next.id)}">Урок ${next.position} →</button>`:''}</div>`;
 mountTheoryVisuals($('#content'));
 mountScores();
}
function library(){
 const favorites=state.view==='favorites';$('#breadcrumb').textContent=favorites?'Избранное':'Последовательности';
 $('#content').innerHTML=`<section class="page-heading"><h1>${favorites?'Избранное':'Последовательности'}</h1></section><div class="library-collections" role="group" aria-label="Подборка последовательностей">${[['all','Все'],['course','Из уроков'],['genres','По жанрам']].map(([id,name])=>`<button data-collection="${id}" aria-pressed="${state.collection===id}">${name}</button>`).join('')}</div><div class="search-row library-search"><input id="search" type="search" placeholder="Название, жанр или ступени" value="${esc(state.search)}" aria-label="Поиск последовательностей"><select id="filter" aria-label="Фильтр по уроку" ${state.collection==='genres'?'hidden':''}><option value="all">Все уроки</option>${state.data.lessons.map(l=>`<option value="${l.id}" ${String(state.filter)===String(l.id)?'selected':''}>${l.position}. ${esc(l.title)}</option>`).join('')}</select><select id="genre-filter" aria-label="Жанр" ${state.collection==='course'?'hidden':''}><option value="all">Все жанры</option>${GENRES.map(g=>`<option value="${g.id}" ${state.genre===g.id?'selected':''}>${g.label}</option>`).join('')}</select></div><details class="genre-explanation" ${state.collection==='course'?'hidden':''}><summary>О жанровых примерах</summary><p>Это учебные варианты типовых гармонических моделей, не транскрипции конкретных песен. Один оборот встречается в разных жанрах: характер задают также ритм, мелодия, темп и фактура. Плеер воспроизводит гармоническую схему, не готовую стилистическую аранжировку.</p><p>Вертикальная черта в жанровой схеме разделяет такты. В блюзе их 12, в вальсовых примерах размер 3/4. В варианте «Аккорды целиком» трёхдольный такт записан половинной с точкой; рисунок «бас — аккорд — аккорд» попробуйте на инструменте. Арпеджио воспроизводится ровными восьмыми, без автоматического свинга.</p><p>add9 сохраняет терцию и не добавляет септиму; 9 включает септиму. I(add6) в новых схемах — трезвучие с добавленной секстой, а I6, как и прежде, — обращение. Кнопка голосоведения (два созвучия, соединённые линиями) сохраняет все аккордовые тоны и меняет только расположение правой руки.</p></details><div class="lesson-toolbar"><span id="results-count" class="small-caption" role="status"></span></div><div id="results"></div><div class="all-score-controls">${patternControl()}</div>`;
 renderResults();
}
function renderResults(){
 player.stop();clearScores();
 const list=selectExercises(state.data.exercises,{collection:state.collection,genre:state.genre,lesson:state.filter,query:state.search,favorites:state.view==='favorites'?new Set(state.data.favorites.map(f=>f.exercise_id)):null});
 $('#results-count').textContent=`Найдено: ${list.length}`;
 $('#results').innerHTML=list.length?(state.collection==='genres'?GENRES.map(g=>{
  const group=list.filter(e=>e.genre===g.id);return group.length?`<section class="genre-group"><h2>${g.label}</h2>${group.map(exerciseHTML).join('')}</section>`:'';
 }).join(''):list.map(exerciseHTML).join('')):'<div class="empty">Нет последовательностей.</div>';
 mountScores();
}
async function startPlayback(id,{restart=false}={}){
 const key='exercise:'+id;
 if(!restart&&player.isPlaying(key)){player.stop();return;}
 state.selected=id;
 const e=exerciseBy(id),score=draw(id),card=document.querySelector(`[data-eid="${CSS.escape(id)}"]`);
 if(!card)return;
 await player.start({key,score:listeningScore(score,e.loop),button:card.querySelector('[data-play]'),label:academicKeyNames(e.title),
  onChord:i=>card.querySelectorAll('.score-measure').forEach(n=>n.classList.toggle('playing',Number(n.dataset.scoreBar)===i)),
  clear:()=>card.querySelectorAll('.playing').forEach(n=>n.classList.remove('playing'))});
}
async function refreshExercise(id){
 player.stop();draw(id);
 const e=exerciseBy(id),s=settings(e),label=document.querySelector(`[data-key="${CSS.escape(id)}"]`);
 if(label){label.textContent=keyLabel(s.tonic,s.mode);label.dataset.tonic=s.tonic;}
 const formula=label?.closest('.exercise')?.querySelector('.mode-formula');
 if(formula)formula.textContent=progressionText(e,s.tonic,s.mode);
}
function switchExerciseMode(id,mode){
 const base=rawExerciseBy(id);
 if(!hasMinorVariant(base)||!['major','minor'].includes(mode))return;
 const prev=settings(base);if(prev.mode===mode)return;
 const next={...prev,mode,tonic:transposeKey(prev.tonic,mode,0)};
 const chosen=variantExercise(base,mode);
 // Validate the new musical model before changing the current card.
 compileExercise(chosen,next);
 const card=document.querySelector(`[data-eid="${CSS.escape(id)}"]`);
 if(!card)return;
 const index=Number(card.querySelector('.exercise-index').textContent)-1;
 const open=card.querySelector('.exercise-notes').open;
 player.stop();state.settings.set(id,next);
 // Preserve the actual score root, other cards and lesson notes.
 const template=document.createElement('template');template.innerHTML=exerciseHTML(base,index);
 const fresh=template.content.firstElementChild;
 card.querySelector('.exercise-heading').replaceWith(fresh.querySelector('.exercise-heading'));
 card.querySelector('.exercise-footer').replaceWith(fresh.querySelector('.exercise-footer'));
 card.querySelector('.exercise-notes').open=open;
 draw(id);mountTheoryVisuals(card);
 card.querySelector('[data-exercise-mode]')?.focus({preventScroll:true});
}
async function persistProgress(patch){const rows=await api.saveProgress(state.user.id,state.lesson,patch);const entry=rows?.[0];if(entry){const i=state.data.progress.findIndex(x=>String(x.lesson_id)===String(state.lesson));if(i>=0)state.data.progress[i]=entry;else state.data.progress.push(entry);}nav();}
document.addEventListener('click',protect(async ev=>{
 const b=ev.target.closest('button');if(!b)return;
 if(b.dataset.collection){player.stop();state.collection=b.dataset.collection;state.filter='all';state.genre='all';library();return;}
 if(b.dataset.view){navigate(b.dataset.view);return;}if(b.dataset.lesson){navigate('lesson',b.dataset.lesson);return;}
 if(b.dataset.play){await startPlayback(b.dataset.play);return;}
 if(b.dataset.bass){const e=exerciseBy(b.dataset.bass),s=settings(e),showBass=!s.showBass;state.settings.set(e.id,{...s,showBass});draw(e.id);b.setAttribute('aria-pressed',String(showBass));b.title=bassButtonLabel(showBass)+(bassReason(e)?'. '+bassReason(e):'');return;}
 if(b.dataset.voicing){const e=exerciseBy(b.dataset.voicing),s=settings(e),inversions=!s.inversions;const playing=player.isPlaying('exercise:'+e.id);state.settings.set(e.id,{...s,inversions});b.disabled=true;try{if(playing)await startPlayback(e.id,{restart:true});else draw(e.id);}catch(err){state.settings.set(e.id,s);throw err;}finally{b.disabled=false;}b.setAttribute('aria-pressed',String(inversions));b.title=VOICING_TITLE+'. '+voicingButtonLabel(inversions);if(inversions)explainVoicing(notify);return;}
 if(b.dataset.star){const id=b.dataset.star,enabled=!isFavorite(id);await api.favorite(state.user.id,id,enabled);if(enabled)state.data.favorites.push({exercise_id:id});else state.data.favorites=state.data.favorites.filter(f=>f.exercise_id!==id);b.textContent=enabled?'★':'☆';b.classList.toggle('saved',enabled);b.setAttribute('aria-pressed',enabled);return;}
 if(b.dataset.shift){const e=exerciseBy(b.dataset.id),s=settings(e);state.settings.set(e.id,{...s,tonic:transposeKey(s.tonic,s.mode,Number(b.dataset.shift))});await refreshExercise(e.id);return;}
 if(b.id==='menu'||b.id==='landscape-menu')document.body.classList.toggle('menu-open');
 if(b.id==='print'){player.stop();window.print();}
 if(b.id==='save-notes'){b.disabled=true;try{await persistProgress({notes:$('#notes').value});$('#note-status').textContent='Сохранено';}finally{b.disabled=false;}}
 if(b.id==='complete'){const completed=!progressFor(state.lesson)?.completed;await persistProgress({completed});b.textContent=completed?'✓ Пройдено':'Отметить пройденным';b.setAttribute('aria-pressed',completed);}
 if(b.id==='signout'){clearModes();player.stop();clearScores();let remoteError;try{await api.signOut();}catch(e){remoteError=e;}state.data=null;state.user=null;state.settings.clear();$('[data-view=access]').hidden=true;$('#content').replaceChildren();$('#lesson-nav').replaceChildren();$('#shell').hidden=true;login();$('#email').value='';$('#login-status').textContent=remoteError?'Сессия на этом устройстве очищена. Серверный выход не подтверждён: '+remoteError.message:'Вы вышли.';state.selected=null;}
}));
document.addEventListener('change',protect(async ev=>{const t=ev.target;if(t.dataset.exerciseMode){try{switchExerciseMode(t.dataset.exerciseMode,t.value);}catch(e){t.value=settings(rawExerciseBy(t.dataset.exerciseMode)).mode;throw e;}return;}if(t.id==='pattern'){state.pattern=t.value;player.stop();document.querySelectorAll('.exercise').forEach(d=>draw(d.dataset.eid));}if(t.id==='filter'){state.filter=t.value;if(t.value!=='all'){state.genre='all';$('#genre-filter').value='all';}renderResults();}if(t.id==='genre-filter'){state.genre=t.value;if(t.value!=='all'){state.filter='all';$('#filter').value='all';}renderResults();}}));
document.addEventListener('input',ev=>{if(ev.target.id==='search'){state.search=ev.target.value;renderResults();}});
document.addEventListener('keydown',ev=>{if(studioActive)return;if(ev.code==='Space'&&!['INPUT','TEXTAREA','SELECT','BUTTON','SUMMARY'].includes(document.activeElement.tagName)&&state.selected){ev.preventDefault();if(player.active)player.stop();else protect(startPlayback)(state.selected);}if(ev.key==='Escape'){document.body.classList.remove('menu-open');player.stop();}});
// Mount the new reader only after identity, membership and RLS checks.
let studioActive=false, disposeStudio;
function leaveStudio(){
 if(!studioActive)return;
 disposeStudio?.();
 $('#shell').replaceChildren();
 $('#shell').hidden=true;
 history.replaceState(null,'',location.pathname);
 location.reload();
}
async function openStudio(user,data,edition,epoch){
 const styles=Array.from(document.querySelectorAll('link[data-studio]'));
 const [{mountStudio}]=await Promise.all([import('./studio/app.js'),firstPhrase(),...styles.map(link=>new Promise((resolve,reject)=>{
  if(link.sheet){resolve();return}
  const timer=setTimeout(()=>reject(new Error('Обновите страницу для загрузки оформления.')),15000);
  link.onload=()=>{clearTimeout(timer);resolve()};
  link.onerror=()=>{clearTimeout(timer);reject(new Error('Не удалось загрузить оформление. Обновите страницу.'))};
 }))]);
 if(epoch!==api.epoch||!api.session)throw Object.assign(new Error('Сессия завершена. Войдите снова.'),{status:401,authExpired:true});
 const shell=$('#shell');
 studioActive=true;
 document.documentElement.classList.add('studio-start');
 document.body.classList.add('studio-active');
 $('.skip').href='#main';
 $('.nav-scrim')?.remove();
 shell.innerHTML=`<div id="layout">
  <button id="shade" aria-label="Закрыть" type="button" tabindex="-1"></button>
  <aside id="rail"></aside><main id="main" tabindex="-1"></main>
 </div>`;
 for(const sheet of document.querySelectorAll('link[rel=stylesheet]')){
  if(sheet.hasAttribute('data-studio'))sheet.media='all';
  else if(!sheet.hasAttribute('data-welcome')&&!sheet.getAttribute('href').startsWith('./access.css'))sheet.disabled=true;
 }
 $('#toast').hidden=false;
 $('#gate').hidden=true;shell.hidden=false;
 const expired=()=>{api.stopAutoRefresh();api.clear();leaveStudio()};
 const logout=async()=>{
  try{await api.signOut()}catch{/* signOut always clears the local session. */}
  leaveStudio();
 };
 try{
  disposeStudio=mountStudio({api,user,data,edition,storage:api.remembers?localStorage:sessionStorage,mountAccess,logout,expired});
 }catch(error){
  console.error(error);
  shell.hidden=true;shell.replaceChildren();
  loadingError('Не удалось открыть приложение. Обновите страницу.');
  $('#retry-auth').onclick=()=>location.reload();
  $('#choose-login').onclick=expired;
  return;
 }
 ready({reveal:true});
 // Commit the initial layout before enabling transitions on the sidebar.
 requestAnimationFrame(()=>requestAnimationFrame(()=>document.documentElement.classList.remove('studio-start')));
 api.startAutoRefresh(expired);
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
}
async function enter(user){
 loading('Загружаем уроки…');
 const epoch=api.epoch,data=await api.load();if(epoch!==api.epoch||!api.session)throw Object.assign(new Error('Сессия завершена. Войдите снова.'),{status:401,authExpired:true});
 const edition=readEdition(data);
 if(edition)return openStudio(user,data,edition,epoch);
 state.user=user;state.data=data;if(!state.data.lessons?.length)throw new Error('Личная библиотека пока не заполнена. Вход подтверждён, материалы ещё не загружены.');$('#gate').hidden=true;$('#shell').hidden=false;const m=/^#lesson-(\d+)$/.exec(location.hash);if(m){state.view='lesson';state.lesson=Number(m[1]);}else if(['#reference','#modes','#library','#favorites','#access'].includes(location.hash)){state.view=location.hash.slice(1);}render();ready();api.startAutoRefresh(()=>exitToLogin('Сессия завершена. Войдите снова.'));}
$('#login-form').addEventListener('submit',async ev=>{ev.preventDefault();const b=$('#send');b.disabled=true;try{await api.send($('#email').value);$('#login-status').textContent='Откройте ссылку из нового письма.';$('#code-form').hidden=false;}catch(e){$('#login-status').textContent=e.message;}finally{setTimeout(()=>b.disabled=!api.configured,60000);}});
$('#code-form').addEventListener('submit',async ev=>{
 ev.preventDefault();const b=ev.target.querySelector('button');b.disabled=true;loading('Проверяем вход…');
 try{await enter(await api.verify($('#email').value,$('#code').value));}
 catch(e){if(isTransientAuthError(e))loadingError(e.message);else login(e.message);}
 finally{b.disabled=false;}
});
function exitToLogin(message){
 if(studioActive){leaveStudio();return;}
 clearModes();player.stop();clearScores();api?.stopAutoRefresh();
 state.data=null;state.user=null;state.selected=null;state.settings.clear();
 document.body.classList.remove('menu-open');
 $('#content').replaceChildren();$('#lesson-nav').replaceChildren();
 $('[data-view=access]').hidden=true;$('#shell').hidden=true;
 login(message);
}
let booting=false;
async function bootstrap(){
 if(booting)return;booting=true;
 loading(new URLSearchParams(location.search).has('code')?'Завершаем вход…':'Открываем учебник…');
 try{
  api=await getLibraryAPI();$('#send').disabled=!api.configured;
  if(!api.configured){login('Библиотека не подключена.');return;}
  const user=await api.restore();
  if(user)await enter(user);else login();
 }catch(e){if(isTransientAuthError(e))loadingError(e.message);else login(e.message);}
 finally{booting=false;}
}
$('#retry-auth').addEventListener('click',bootstrap);
$('#choose-login').addEventListener('click',()=>login());
// Changes in other tabs should not re-run OAuth or wipe valid refresh tokens.
window.addEventListener('storage',event=>{
 if(!api||event.key!==api.sessionKey)return;
 const current=api.session;
 if(!event.newValue){
  if(!sessionStorage.getItem(api.sessionKey)){api.clear();exitToLogin('Вход завершён в другой вкладке.');}
  return;
 }
 if(!api.remembers)return;
 let next;try{next=JSON.parse(event.newValue);}catch{return;}
 if(!next?.access_token||!next?.refresh_token)return;
 // Unverified sub is only a signal to reload; identity and RLS still grant all access.
 const subject=token=>{try{return JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub;}catch{return null;}};
 if(subject(current?.access_token)&&subject(next.access_token)!==subject(current.access_token)){location.reload();return;}
 api.session=next;
});
window.addEventListener('online',()=>{if(!$('#auth-loading-actions').hidden)bootstrap();});
bootstrap();
