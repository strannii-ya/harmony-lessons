import {drawScore as engrave,markScore} from './score.js';
import {stop,perform,playKeys,eventParts} from './audio.js';
import {createSync} from './sync.js';
import {mountPrinting,stopPrinting} from './printing.js';
import './opening.js';
import {mountBuilder} from './builder.js';
import {mountModes,mountChords} from './modes.js';
import {labels} from './labels.js';
import {icon} from './icons.js';

const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const languages=['ru','en','es','de'];
let root,rail,account,sync,uid,lang='ru',li=0,L={},seq,byID,reader,book,texts,allTranslations,mainList,groups,favorites,complete,played,homework,route='contents',backTo='contents',dispose=[],timer,theme,zoom=1,selectedKey=null,partBass=true,profile,repeat=false,seqFilters={type:'all',tag:'',query:''},topicSearch='',favSearch='',glossSearch='';
let menuOpen=false,previousScroll=0;
const t=(...strings)=>strings[li]??strings[0];
function toast(s){const el=$('#toast');el.textContent=s;el.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('show'),2750)}
// These preferences belong to this website's account, independently of the Mini App.
const prefix=key=>'harmony.studio.'+uid+'.'+key;
function load(key,fallback){try{return JSON.parse(account.storage.getItem(prefix(key)))??fallback}catch{return fallback}}
function save(key,value){try{account.storage.setItem(prefix(key),JSON.stringify(value));return true}catch{toast(t('Не удалось сохранить на устройстве','Could not save on device','No se pudo guardar','Speichern fehlgeschlagen'));return false}}
function drawScore(node,events,opt={}){engrave(node,events,{zoom,...opt})}
function soundError(){toast(t('Не удалось загрузить рояль. Повторите попытку.','Unable to load piano. Please retry.','No se pudo cargar el piano. Vuelva a intentarlo.','Klavier konnte nicht geladen werden. Bitte erneut versuchen.'))}
function keyboardSound(notes){stopPrinting();playKeys(notes).catch(soundError)}
function context(){return {lang,t,icon,drawScore,markScore,keyboardSound,mountPlayer,stop,toast,load,save}}
function button(name,label,attr='',cls=''){return `<button type="button" class="icon-btn ${cls}" title="${esc(label)}" aria-label="${esc(label)}" ${attr}>${icon(name)}</button>`}
function keyLabel(k){
  const m=k.endsWith('m'),letter=k[0],sign=k.slice(1,m?-1:undefined),alt=sign.replace(/b/g,'♭').replace(/#/g,'♯');
  if(['ru','de'].includes(lang)){
    let n=({Bb:'B',B:'H',Ab:'As',Eb:'Es',Gb:'Ges',Db:'Des',Cb:'Ces'})[letter+sign]||((letter==='B'?'H':letter)+sign.replace(/#/g,'is').replace(/b/g,'es'));
    return (m?n.toLowerCase():n)+'-'+(m?t('moll','','','Moll'):t('dur','','','Dur'))
  }
  return (lang==='es'?['do','re','mi','fa','sol','la','si']['CDEFGAB'.indexOf(letter)]:letter)+alt+' '+(m?L.minor:L.major).toLowerCase()
}
const shiftIndex=s=>(s%12+12)%12;
function degree(s){return s==='ув. ⁶₅'?t(s,'Ger⁺⁶','6ª aum. al.','überm. ⁶₅'):s==='ув. ⁴₃'?t(s,'Fr⁺⁶','6ª aum. fr.','überm. ⁴₃'):s}
const setLanguage=()=>{
  const automatic=[...(navigator.languages||[]),navigator.language].map(s=>s?.slice(0,2).toLowerCase()).find(v=>languages.includes(v))||'en';
  lang=languages.includes(profile)?profile:automatic;
  li=languages.indexOf(lang);document.documentElement.lang=lang;
  L=Object.fromEntries(Object.entries(labels).map(([k,v])=>[k,t(...v)]));
  book=allTranslations[li];texts=[book,...(li?book.reading:reader.reading)];
};
function setTheme(){
  // Older installs may still have the automatic theme saved.
  const color=theme==='graphite'||theme==='sage'?theme:'paper';
  document.documentElement.dataset.theme=color;
  for(const choice of $$('#theme button'))choice.setAttribute('aria-pressed',choice.value===color);
  const bg=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  $('meta[name=theme-color]').content=bg;
}
function toggleSet(set,key,item){if(set.has(item))set.delete(item);else set.add(item);save(key,[...set])}
function noteNames(event,bass=true){return eventParts(event).slice(0,bass?2:1).flat()}
function mountPlayer(node,events,opt={}){
  const {score,center,twice=false,active=-1}=opt;
  let loop=!!opt.loop,playing=false,local=0;
  node.innerHTML=`<div class="player"><div class="playrow">${button('play',L.play,'data-play','round-play')}<div class="play-center">${center||`<button class="listen" data-listen>${L.listen}</button>`}</div>${button('repeat',L.repeatLoop,'data-loop')}</div><label class="speed"><span>${L.tempo}</span><input aria-label="${L.tempo}" type="range" min="36" max="112" step="1" value="${speed}"></label></div>`;
  const play=$('[data-play]',node),loopBtn=$('[data-loop]',node),slider=$('input',node);
  function paintLoop(){
    loopBtn.setAttribute('aria-pressed',loop);
    play.classList.toggle('twice',twice&&!loop);
  }
  function showPlay(){
    play.innerHTML=icon(playing?'stop':'play');play.title=playing?L.stop:L.play;
    play.setAttribute('aria-label',play.title);
    if($('[data-listen]',node))$('[data-listen]',node).textContent=playing?L.stop:L.listen
  }
  function frame(i){
    if(score)markScore(score,i);
  }
  const toggle=()=>{
    if(playing){stop();return}
    if(!events.length)return;
    stopPrinting();
    const run=++local;
    playing=true;showPlay();
    perform(events,{loop:()=>loop,speed:()=>speed,twice,bass:()=>typeof opt.bass==='function'?opt.bass():opt.bass!==false,frame,finish(){if(local===run){playing=false;showPlay();frame(active)}}}).catch(soundError)
  };
  play.onclick=toggle;
  const listen=$('[data-listen]',node);if(listen)listen.onclick=toggle;
  loopBtn.onclick=()=>{loop=!loop;paintLoop();opt.onLoop?.(loop)};
  function syncSlider(s){s.value=speed;s.style.setProperty('--pos',((speed-36)/76*100)+'%')}
  slider.oninput=()=>{speed=+slider.value;save('speed',speed);$$('.player input[type=range]').forEach(syncSlider)};
  syncSlider(slider);paintLoop();
  return ()=>{if(playing)stop();local++}
}
let speed=60;
const menuItems=()=>[
  ['contents','list',L.contents],['progressions','music',L.progressionLibrary],['chords','piano',L.chordLibrary],['modes','note',L.modeLibrary],['glossary','glossary',L.glossary],['favorites','bookmark',L.favorites],['builder','build',L.builder],['settings','settings',L.settings],
  ...(account.api.isOwner ? [['access','access',t('Доступ','Access','Acceso','Zugang')]] : [])
];
const sectionName=id=>menuItems().find(e=>e[0]===id)?.[2]||L.contents;
function menu(open){
  menuOpen=open;document.body.classList.toggle('menu-open',open);
  if(innerWidth<930){rail.inert=!open;root.inert=open}
  if(open)$('#closeMenu')?.focus();else $('#menu')?.focus({preventScroll:true});

}
function renderRail(){
  const activeTopic=detail()?byID.get(route.split('/')[1])?.topic:null;
  const current=activeTopic?null:detail()?backTo:route;
  const nav=([to,img,label])=>`<button class="nav-link ${current===to?'selected':''}" data-to="${to}" ${current===to?'aria-current="page"':''}>${icon(img)}<span>${label}</span></button>`;
  const items=menuItems();
  const roman=['I','II','III','IV','V','VI','VII'];
  const topics=book.chapters.map((chapter,c)=>{
   const rows=reader.chapterIDs.map((chapterID,i)=>{
    if(chapterID!==c)return '';
    const n=i+1;
    return `<button class="rail-topic" data-rail-topic="${n}" ${n===activeTopic?'aria-current="page"':''}>
     <span class="num">${String(n).padStart(2,'0')}</span><span>${esc(book.titles[i])}</span>
     ${complete.has(n)?`<span role="img" aria-label="${esc(L.completed)}">${icon('target')}</span>`:''}</button>`
   }).join('');
   return `<section class="rail-chapter"><h2>${roman[c]}. ${esc(chapter)}</h2>${rows}</section>`
  }).join('');
  const scroll=$('.rail-scroll',rail)?.scrollTop||0;
  rail.innerHTML=`<div class="brand-row"><button data-to="contents" class="brand"><img src="./studio/Sequences.png" alt="">Sequences</button>${button('close',L.closeMenu,'id="closeMenu"')}</div>
  <nav class="rail-scroll">${items.slice(0,1).map(nav).join('')}<hr>${items.slice(1,5).map(nav).join('')}<hr>${items.slice(5,7).map(nav).join('')}${items[8]?nav(items[8]):''}<hr>${topics}</nav>
  <div class="rail-foot row">${nav(items[7])}${button('exit',t('Выйти','Sign out','Salir','Abmelden'),'id="signout"')}</div>`;
  if(scroll)$('.rail-scroll',rail).scrollTop=scroll;
  rail.inert=innerWidth<930&&!menuOpen;
  $('#closeMenu').onclick=()=>menu(false);
  $('#signout').onclick=signOut;
  $('#shade').onclick=()=>menu(false);$('#shade').ariaLabel=L.closeMenu;
}
function header(title,extra='',kind=''){
 return `<header class="page-head ${kind}"><div class="head-title">${button('menu',L.menuLabel,'id="menu"','mobile-menu')}<h1>${esc(title)}</h1></div>${extra}</header>`
}
const detail=()=>route.startsWith('e/');
function back(){
 const dialog=$('dialog[open]');if(dialog){dialog.close();return}
 if(menuOpen)return menu(false);
 if(detail()&&route.split('/')[2])return go(route.split('/').slice(0,2).join('/'),true);
 go(detail()?backTo:'contents',true)
}
// The two floating controls and the numbers stay above both moving pages.
// Both pages are rendered at their own natural height during the horizontal turn.
let turn=null;
function pageMotion(from,to){
 if(from===to||!root.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const [,a,section]=from.split('/'),[,b,nextSection]=to.split('/');
 const prev=byID.get(a),next=byID.get(b),article=$('#article');
 const same=prev&&next&&prev.topic&&prev.topic===next.topic;
 const exercise=same&&!section&&!nextSection;
 const direction=exercise?Math.sign(Number(basename(next))-Number(basename(prev))):0;
 if(direction&&article){
  const exampleCount=article.parentElement.style.getPropertyValue('--example-count');
  const bounds=article.getBoundingClientRect();
  return ()=>{
   const incoming=$('#article'),width=innerWidth;
   if(!incoming)return;
   const layer=document.createElement('div');
   layer.inert=true;layer.setAttribute('aria-hidden','true');
   layer.className='turn-out';
   if(exampleCount)layer.style.setProperty('--example-count',exampleCount);
   for(const node of [article,...$$('[id]',article)])node.removeAttribute('id');
   Object.assign(article.style,{position:'absolute',left:bounds.left+'px',top:bounds.top+'px',width:bounds.width+'px'});
   layer.append(article);document.body.append(layer);
   const timeline={duration:220,easing:'ease-in-out',fill:'both'};
   const x=sign=>({transform:'translate3d('+sign*width+'px,0,0)'});
   const leaving=article.animate([x(0),x(-direction)],timeline);
   const entering=incoming.animate([x(direction),x(0)],timeline);
   // A paused web view may stop its animation clock when Telegram is minimized.
   const state=turn={cancel(){
    clearTimeout(state.timer);entering.onfinish=null;entering.cancel();leaving.cancel();layer.remove();turn=null
   }};
   entering.onfinish=()=>{
    if(turn!==state)return;
    const pending=state.pending;state.cancel();
    if(pending&&pending!==route)go(pending)
   };
   state.timer=setTimeout(entering.onfinish,275)
  }
 }
 if(exercise&&article){
  const before=$('#sheet')?.getBoundingClientRect().height;
  return ()=>{
   const sheet=$('#sheet'),active=$('.mode-row .active');
   if(!sheet||!before)return;
   const end=sheet.getBoundingClientRect().height;
   const opts={duration:180,easing:'ease-in-out'};
   sheet.animate([{height:before+'px',overflow:'hidden'},{height:end+'px',overflow:'hidden'}],opts);
   $('#score')?.animate([{opacity:.25},{opacity:1}],opts);
   active?.classList.add('glide')
  }
 }
 const shift=same?(nextSection?18:-18):next?32:prev?-24:0;
 return ()=>{
  const targets=same?[$('#article')]:next?$$('.detail-page > h1,#article,.detail-page > .return'):[root];
  for(const el of targets)el?.animate([{opacity:.35,transform:'translate3d('+shift+'px,0,0)'},{opacity:1,transform:'none'}],{duration:210,easing:'cubic-bezier(.22,.68,.28,1)'})
 }
}
function go(next,replace=false,keep=false,fromTopicMenu=false){
 if(turn){
  if(!menuOpen&&!replace&&$('.numbers')&&$$('.numbers button').some(b=>b.dataset.to===next)){turn.pending=next;return}
  turn.cancel()
 }
 if(menuOpen)menu(false);
 const animate=pageMotion(route,next);
 if(fromTopicMenu){backTo='contents';previousScroll=0;topicSearch=''}
 else if(!detail()&&next.startsWith('e/')){backTo=route;previousScroll=window.scrollY}
 const restore=detail()&&next===backTo;
 if(next.split('/')[1]!==route.split('/')[1]){selectedKey=null;partBass=true;repeat=false}
 const old=window.scrollY;
 route=next;
 const link='#/'+route;
 try{history[replace?'replaceState':'pushState']({route,backTo,previousScroll},'',link)}catch{}
 render();
 window.scrollTo(0,keep?old:restore?previousScroll:0);
 animate?.()
}
window.onpopstate=e=>{
 if(!account)return;
 const from=route;route=e.state?.route||location.hash.replace(/^#\//,'')||'contents';
 if(e.state?.backTo)backTo=e.state.backTo;
 selectedKey=null;repeat=false;render();
 if(from.startsWith('e/')&&!detail())window.scrollTo(0,previousScroll)
};
function basename(item){return item.id.replace(/m$/,'')}
const examples=n=>groups[n]||[];
const bookmark=id=>button('bookmark',favorites.has(id)?L.inFavorites:L.addFavorite,`data-fav="${id}" aria-pressed="${favorites.has(id)}"`,'bm');
function fold(s){return s.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('♭','b').replaceAll('♯','#').replace(/[\s–\-—→|·]+/g,' ').trim()}
function searchUI(label,val){return `<label class="search">${icon('search')}<input id="find" type="search" autocomplete="off" aria-label="${esc(label)}" placeholder="${esc(label)}" value="${esc(val)}"></label>`}
function empty(text){return `<div class="empty">${icon('search')}<p>${esc(text)}</p></div>`}
function topicPage(){
 let q=topicSearch;
 root.innerHTML=header(sectionName(route),searchUI(L.search,q),'catalog-head')+`<div id="results"></div>`;
 function list(){
  const term=fold(q);
  const html=book.chapters.map((chapter,c)=>{
   let ids=reader.chapterIDs.map((v,i)=>v===c?i+1:0).filter(n=>n&&(!term||fold([String(n).padStart(2,'0'),chapter,book.titles[n-1],texts[n-1].goal].join(' ')).includes(term)||seq.some(e=>e.topic===n&&(fold(e.titles[li]).includes(term)||e.scores[shiftIndex(e.initialShift)].some(a=>fold(a.name.split('/')[0])===term)))));
   if(!ids.length)return '';
   return `<section class="chapter"><h2>${esc(chapter)}</h2><div class="rows">${ids.map(n=>`<div class="topic-row">
     <button class="topic-link" data-to="e/${examples(n)[0].id}"><span class="num">${String(n).padStart(2,'0')}</span><span>${esc(book.titles[n-1])}</span>${complete.has(n)?icon('target'):''}</button>${bookmark(examples(n)[0].id)}</div>`).join('')}</div></section>`
  }).join('');
  $('#results').innerHTML=html||empty(L.nothingFound);
 }
 const input=$('#find');input.oninput=()=>{q=topicSearch=input.value;list()};
 list()
}
function genres(){return {blues:t('Блюз','Blues','Blues','Blues'),jazz:t('Джаз','Jazz','Jazz','Jazz'),rock:t('Рок','Rock','Rock','Rock'),pop:t('Поп','Pop','Pop','Pop'),waltz:t('Вальс','Waltz','Vals','Walzer'),country:t('Кантри','Country','Country','Country'),soul:t('Соул / R&B','Soul / R&B','Soul / R&B','Soul / R&B'),funk:t('Фанк','Funk','Funk','Funk'),folk:t('Фолк','Folk','Folk','Folk'),postrock:t('Пост-рок','Post-rock','Post-rock','Post-Rock')}}
function options(items,selected){return items.map(([id,label])=>`<option value="${esc(id)}" ${String(id)===String(selected)?'selected':''}>${esc(label)}</option>`).join('')}
function picker(id,label,items,selected){return `<label class="picker"><select aria-label="${esc(label)}" id="${id}">${options(items,selected)}</select>${icon('chevron')}</label>`}
function segments(items,selected,action){return `<div class="segmented">${items.map(([id,label])=>`<button data-${action}="${id}" aria-pressed="${selected===id}" class="${selected===id?'active':''}">${esc(label)}</button>`).join('')}</div>`}
function progressions(){
 const only=route==='favorites',gen=genres();
 const f=only?{type:'all',tag:'',query:favSearch}:seqFilters;
 const all=t('Все','All','Todo','Alle'),source=t('По темам','By topic','Por tema','Themen'),kind=t('По жанрам','By genre','Por género','Genres');
 root.innerHTML=header(sectionName(route),searchUI(t('Название, аккорды или ступени','Name, chords or degrees','Título, acordes o grados','Name, Akkorde oder Stufen'),f.query),'catalog-head')+
 (only?'':`<div class="seq-filters">${segments([['all',all],['topic',source],['genre',kind]],f.type,'source')}${f.type==='all'?'':picker('tag',f.type==='topic'?source:kind,[['',all],...(f.type==='topic'?book.titles.map((title,i)=>[''+(i+1),title]):Object.entries(gen))],f.tag)}</div>`)+`<div id="results"></div>`;
 function list(){
 const q=fold(f.query);
 const titles=new Map();
 for(const a of mainList){
   if(only&&!favorites.has(a.id))continue;
   if(f.type==='topic'&&(!a.topic||f.tag&&+f.tag!==a.topic))continue;
   if(f.type==='genre'&&(!a.genre||f.tag&&f.tag!==a.genre))continue;
   const title=a.genre?gen[a.genre]:book.titles[a.topic-1];
   const item=[a,byID.get(a.id+'m')].find(x=>{
     if(!x)return false;
     const ev=x.scores[shiftIndex(x.initialShift)];
     return !q||fold([x.titles[li],title,li?x.goals[li-1]:x.goal,ev.map(v=>degree(v.degree)).join(' '),ev.map(v=>v.name).join(' ')].join(' ')).includes(q)
   });
   if(!item)continue;
   if(!titles.has(title))titles.set(title,[]);
   titles.get(title).push(item)
 }
 $('#results').innerHTML=[...titles].map(([title,items])=>`<section class="chapter"><h2>${esc(title)}</h2><div class="rows">${items.map(a=>{
   const line=a.scores[shiftIndex(a.initialShift)].filter(v=>v.upperLength!==0);
   return `<div class="topic-row"><button class="seq-item" data-to="e/${a.id}"><span>${esc(a.titles[li])}${played.has(a.id)?icon('target'):''}</span><small>${esc(line.map(v=>degree(v.degree)).join(' – '))}</small></button>${bookmark(basename(a))}</div>`
 }).join('')}</div></section>`).join('')||empty(only&&!favorites.size?L.noFavorites:L.nothingFound)
 }
 $('#find').oninput=e=>{f.query=e.target.value;if(only)favSearch=f.query;list()};
 if($('#tag'))$('#tag').onchange=e=>{f.tag=e.target.value;list()};
 $$('[data-source]').forEach(b=>b.onclick=()=>{f.type=b.dataset.source;f.tag='';progressions()});
 list()
}
function glossary(){
 root.innerHTML=header(L.glossary,searchUI(L.termSearch,glossSearch),'catalog-head')+'<section class="rows terms" id="results"></section>';
 const list=()=>{$('#results').innerHTML=book.terms.filter(o=>fold(o.name+' '+o.meaning).includes(fold(glossSearch))).sort((a,b)=>a.name.localeCompare(b.name,lang)).map(o=>`<details><summary>${esc(o.name)}${icon('chevron')}</summary><p>${music(o.meaning)}</p></details>`).join('')||empty(L.noTerms)};
 $('#find').oninput=e=>{glossSearch=e.target.value;list()};list()
}
function music(value){
 return esc(value).replace(/(^|[\s(«“„–—])([A-H](?:[♯♭b#])?(?:m|maj|min|dim|sus|°)?(?:\d+)?(?:\/[A-G][♭♯]?)?(?:-dur|-moll|-Dur|-Moll)?)(?=$|[\s,.!?:…)–»])/gu,(a,b,c)=>b+'<em>'+c+'</em>')
}
function sections(arr){return arr.map(s=>`<section class="copy"><h3>${music(s.title)}</h3>${s.paragraphs.map(p=>`<p>${music(p)}</p>`).join('')}</section>`).join('')}
function toggleAllowed(item){
 return ![10,11,12].includes(item.topic)&&item.scores.every(events=>events.every(e=>e.notes.length>=4&&!e.name.includes('/')&&e.upperLength==null&&e.bassLength==null&&e.notes.slice(1).some(n=>n.slice(0,-1)===e.notes[0].slice(0,-1))))
}
function lessonScore(item){
 const k=selectedKey??shiftIndex(item.initialShift),ev=[];
 const panel=$('#sheet'),canBass=toggleAllowed(item);
 let bass=canBass?partBass:true,cancelMotion;
 panel.innerHTML='<div class="sheet-body"><div class="key-path" hidden></div><div id="score"></div></div><div id="transport" class="lesson-transport"></div>';
 const staff=$('#score'),box=staff.parentElement,keys=$('.key-path',box);
 function notes(key){
  const animate=box.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const old=animate&&staff.firstElementChild;
  // Resume a quick second tap from the currently visible height.
  const from=old&&box.getBoundingClientRect().height,top=old&&staff.offsetTop;
  cancelMotion?.();
  const active=key==null?Number($('.is-active',staff)?.dataset.scoreIndex??-1):-1;
  if(key!=null){
   // Keep the transport, speed slider and event array mounted across key changes.
   ev.splice(0,ev.length,...item.scores[key].map(o=>({...o,degree:degree(o.degree)})));
   const path=ev.filter((e,i)=>e.key!==ev[i-1]?.key).map(e=>keyLabel(e.key));
   keys.hidden=path.length<2;keys.textContent=path.join(' → ')
  }
  drawScore(staff,ev,{bass,active,onTap:i=>{keyboardSound(noteNames(ev[i],bass));markScore(staff,i)}});
  if(!old)return;
  // Resize only the clipping box. Both engraved SVGs retain their natural proportions.
  const to=box.getBoundingClientRect().height,timing={duration:180,easing:'ease-in-out'};
  old.setAttribute('aria-hidden','true');old.setAttribute('inert','');
  Object.assign(old.style,{position:'absolute',top:top+'px',left:'0',pointerEvents:'none'});
  box.append(old);
  const slide=box.animate([{height:from+'px'},{height:to+'px'}],timing);
  const outgoing=old.animate([{opacity:1},{opacity:0}],{...timing,fill:'forwards'});
  const incoming=staff.animate([{opacity:0},{opacity:1}],timing);
  cancelMotion=slide.onfinish=()=>{
   slide.onfinish=null;slide.cancel();incoming.cancel();outgoing.cancel();old.remove();cancelMotion=null
  }
 }
 notes(k);
 const center=picker('key',L.keyPicker,item.scores.map((line,i)=>[i,keyLabel(line[0].key)]),k)+(canBass?`<button id="bass" class="chip bass-option" aria-pressed="${bass}">${t('Бас','Bass','Bajo','Bass')}</button>`:'');
 const release=mountPlayer($('#transport'),ev,{score:staff,twice:item.loop,bass:()=>bass,center,loop:repeat,onLoop:v=>repeat=v});
 $('#key').onchange=e=>{selectedKey=+e.target.value;stop();notes(selectedKey)};
 if(canBass)$('#bass').onclick=e=>{partBass=bass=!bass;e.currentTarget.setAttribute('aria-pressed',bass);notes()};
 dispose.push(()=>{cancelMotion?.();release()})
}
function practice(item,n){
 const parent=basename(item),minor=byID.get(parent+'m'),base=byID.get(parent);
 const idx=n?examples(n).indexOf(base):-1,more=n&&idx+1<examples(n).length;
 const original=item.scores[shiftIndex(item.initialShift)][0].key;
 const a=li?book.analyses[item.id]:item;
 $('#article').innerHTML=`<div class="mode-row">${minor?segments([['major',L.major],['minor',L.minor]],item===base?'major':'minor','variant'):''}${n?`<h2 class="example-name">${esc(item.titles[li])}</h2>`:''}</div>
 <div class="card sheet" id="sheet"></div>
 <div class="task copy"><h3>${t('Задача','Task','Objetivo','Aufgabe')}</h3><p>${music(li?item.goals[li-1]:item.goal)}</p></div>
 <details class="card analysis"><summary>${L.analysis}${icon('chevron')}</summary><p class="muted">${t('Исходная тональность','Original key','Tonalidad original','Ausgangstonart')} · ${keyLabel(original)}</p>${sections(a.sections)}<section class="copy"><h3>${L.discuss}</h3><p>${music(a.discuss)}</p></section></details>
 <div id="print-version"></div>
 <div class="spread exercise-footer"><button id="played" class="mark"></button>
 ${n?`<button class="chip" data-to="e/${more?examples(n)[idx+1].id:item.id+'/tasks'}">${more?L.nextExercise:L.homework}</button>`:''}</div>
 ${n?`<div class="numbers" role="group" aria-label="${L.exercise}">${examples(n).map((ex,i)=>`<button data-to="e/${ex.id+(item.id.endsWith('m')&&byID.has(ex.id+'m')?'m':'')}" class="${idx===i?'current':''}" aria-label="${L.exercise} ${i+1}" ${idx===i?'aria-current="step"':''}>${i+1}</button>`).join('')}</div>`:''}`;
 function check(){
  const p=played.has(item.id);$('#played').innerHTML=icon('target')+(p?L.played:L.markExercise);$('#played').setAttribute('aria-pressed',p)
 }
 check();$('#played').onclick=()=>{toggleSet(played,'played',item.id);check()};
 $$('[data-variant]').forEach(b=>b.onclick=()=>{const v=b.dataset.variant==='minor'?minor:base;if(item!==v)go('e/'+v.id,true,true)});
 lessonScore(item);
 const exercise=account.data.exercises.find(row=>row.position===Number(parent));
 if(exercise?.progression?.length){
  dispose.push(mountPrinting($('#print-version'),{exercise,item,t,icon,stop,speed:()=>speed,onError:soundError}))
 }
}
function theory(item,n){
 const unit=texts[n-1],raw=reader.figures[n],translation=li?book.figures[n]:null;
 const fig=n===1?{afterSection:3,title:book.caption,caption:'',systems:[{heading:'',key:'C',chords:examples(1)[0].scores[0]}]}:raw;
 const illustration=()=>{
  const layers=translation?.layers||fig.layers;
  return `<div class="card diagram"><h3>${esc(translation?.title||fig.title)}</h3>
   ${layers?`<table>${layers.map(l=>`<tr><th>${esc(l.label)}</th>${l.cells.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`:''}
   ${fig.systems.map((s,i)=>`<div class="system"><div class="spread">${esc(translation?.headings[i]??s.heading)}${button('play',L.play,'data-figure="'+i+'"','round-play')}</div><div class="staff"></div></div>`).join('')}
   <p>${music(translation?.caption||fig.caption)}</p></div>`
 };
 $('#article').innerHTML=`<article class="reading">
   <p class="lead">${music(unit.goal)}</p>
   <details class="card"><summary>${L.prep}${icon('chevron')}</summary>
   <ol>${unit.preparation.map(s=>`<li>${music(s)}</li>`).join('')}</ol>
   <h3>${L.topics}</h3><ul>${unit.topics.map(s=>`<li>${music(s)}</li>`).join('')}</ul></details>
   ${unit.sections.map((s,i)=>sections([s])+(fig&&fig.afterSection===i+1?illustration():'')).join('')}
   <button class="primary" data-to="e/${item.id}">${L.backToExercise}</button></article>`;
 $$('.system').forEach((el,i)=>{
   const sys=fig.systems[i],events=sys.chords.map(c=>({length:4,end:true,...c,key:sys.key,degree:degree(c.degree)}));
   const score=$('.staff',el),play=$('[data-figure]',el);
   drawScore(score,events,{onTap:j=>{keyboardSound(events[j].notes);markScore(score,j)}});
   let playing=false;
   play.onclick=()=>{
    if(playing)return stop();
    stop();playing=true;play.innerHTML=icon('stop');play.ariaLabel=L.stop;
    perform(events,{speed:()=>speed,loop:()=>false,bass:()=>true,frame:j=>markScore(score,j),finish:()=>{playing=false;play.innerHTML=icon('play');play.ariaLabel=L.play;markScore(score,-1)}}).catch(soundError)
   }
 })
}
function assignments(item,n){
 const unit=texts[n-1];
 $('#article').innerHTML=`<div class="reading"><h2>${L.homework}</h2>
  ${unit.homework.map((h,i)=>`<label class="card assignment"><input data-task="${n+'-'+i}" type="checkbox" ${homework.has(n+'-'+i)?'checked':''}><span><b>${esc(h.title)}</b><span>${music(h.task)}</span></span></label>`).join('')}
  <label class="notes"><b>${L.notes}</b><textarea id="notes" rows="5" maxlength="20000" placeholder="${esc(L.addNote)}">${esc(sync.note(n))}</textarea></label>
  <div class="save-state row"><span id="note-status" role="status"></span><button class="chip" id="save-notes">${t('Сохранить','Save','Guardar','Speichern')}</button></div>
  <div class="spread exercise-footer"><button class="mark" id="done"></button>${n<26?`<button class="primary" data-to="e/${examples(n+1)[0].id}">${L.nextLesson}</button>`:''}</div></div>`;
 const field=$('#notes'),status=$('#note-status');
 let revision=0;
 const update=async immediate=>{
  const version=++revision;
  status.textContent=t('Сохраняю…','Saving…','Guardando…','Speichern…');
  const writing=sync.saveNote(n,field.value);
  if(immediate)await sync.flush();
  const ok=await writing;
  if(version===revision)status.textContent=ok?t('Сохранено','Saved','Guardado','Gespeichert'):t('Не сохранено','Not saved','No guardado','Nicht gespeichert');
 };
 field.oninput=()=>update(false);
 field.onblur=()=>sync.flush();
 $('#save-notes').onclick=()=>update(true);
 $$('[data-task]').forEach(el=>el.onchange=()=>toggleSet(homework,'homework',el.dataset.task));
 const check=()=>{const on=complete.has(n);$('#done').innerHTML=icon('target')+(on?L.completed:L.complete);$('#done').setAttribute('aria-pressed',on)};
 check();$('#done').onclick=()=>{sync.setComplete(n,!complete.has(n)).then(()=>{if(field.isConnected)check()});check();renderRail()}
}
const compactLesson=matchMedia('(orientation:landscape) and (max-height:520px)');
function placeExerciseBar(numbers){
 // Keep the bar outside the animated article in both orientations.
 const page=$('.detail-page');
 page.append(numbers);
 page.style.setProperty('--example-count',numbers.children.length);
 const reveal=()=>{
  const active=$('.current',numbers);
  if(active&&numbers.scrollWidth>numbers.clientWidth)
   numbers.scrollLeft=active.offsetLeft+(active.offsetWidth-numbers.clientWidth)/2
 };
 reveal();
 const resize=window.ResizeObserver&&new ResizeObserver(reveal);
 resize?.observe(numbers);
 const rotate=()=>{
  const playing=compactLesson.matches&&$('#sheet')?.getBoundingClientRect().bottom>0;
  if(playing)requestAnimationFrame(()=>{
    if(!numbers.isConnected||!compactLesson.matches)return;
    const sheet=$('#sheet'),safe=parseFloat(getComputedStyle(root).paddingTop)||0;
    const y=sheet.getBoundingClientRect().top;
    if(y<safe)window.scrollBy(0,y-safe-3)
  })
 };
 compactLesson.addEventListener?.('change',rotate);
 dispose.push(()=>{resize?.disconnect();compactLesson.removeEventListener?.('change',rotate)})
}
function details(){
 const [,id,sub]=route.split('/'),item=byID.get(id),n=item.topic;
 const title=n?book.titles[n-1]:item.titles[li];
 const tool=(name,label,target)=>button(name,label,'data-to="e/'+id+(sub===target?'':'/'+target)+'" aria-pressed="'+(target===sub)+'"');
 const actions=n?`<div class="tools">${tool('book',L.theory,'theory')+tool('tasks',L.homework,'tasks')+bookmark(basename(item))}</div>`:`<div class="tools">${bookmark(basename(item))}</div>`;
 root.innerHTML=`<div class="detail-page">
  ${button('menu',L.menuLabel,'id="menu"','mobile-menu')}
  <button class="return row" data-back>${icon('left')}<span>${sub?L.backToExercise:sectionName(backTo)}</span></button>
  ${actions}<h1>${esc(title)}</h1><div id="article"></div></div>`;
 $('[data-back]').onclick=back;
 if(n&&sub==='theory')theory(item,n);
 else if(n&&sub==='tasks')assignments(item,n);
 else{
  practice(item,n);
  const numbers=$('.numbers',root);
  if(numbers)placeExerciseBar(numbers)
 }
}
function settings(){
 const themes=[['paper',t('Бумага','Paper','Papel','Papier')],['graphite',t('Графит','Graphite','Grafito','Graphit')],['sage',t('Шалфей','Sage','Salvia','Salbei')]];
 root.innerHTML=header(L.settings)+`<div class="preferences">
 <section class="rows">
 <div class="setting spread">${L.language}${picker('language',L.language,[['auto',L.automatic],['ru','Русский'],['en','English'],['es','Español'],['de','Deutsch']],profile)}</div>
 <div class="setting"><div class="spread">${L.scoreSize}<button id="resetZoom" class="chip">${L.resetSize}</button></div><div class="row"><input type="range" min="65" max="125" id="zoom" aria-label="${L.scoreSize}" value="${Math.round(zoom*100)}"><output id="percentage"></output></div><div id="sample"></div></div></section>
 <section><h2 class="theme-label" id="theme-label">${L.appearance}</h2>
 <div class="rows" id="theme" role="group" aria-labelledby="theme-label">
 ${themes.map(([id,name])=>`<button type="button" class="theme-choice" value="${id}" aria-pressed="${id===document.documentElement.dataset.theme}"><span class="swatch" data-theme="${id}" aria-hidden="true"></span>${name}${icon('check')}</button>`).join('')}
 </div></section>
 <div class="card info"><h2>Sequences</h2>
 <p>${t('В приложении использованы звуки рояля Yamaha C5 из библиотеки','This app uses Yamaha C5 grand piano sounds from','La aplicación utiliza sonidos del piano de cola Yamaha C5 de la biblioteca','Die App verwendet Klänge des Yamaha C5-Flügels aus der Bibliothek')} <a href="https://github.com/sfzinstruments/SalamanderGrandPiano" target="_blank" rel="noopener">Salamander Grand Piano V3</a>.</p>
 <p class="credits">${t('Автор записей —','Recordings by','Grabaciones de','Aufnahmen von')} Alexander Holm · <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a><br>${t('В отдельных фрагментах изменены высота и длительность звука.','Pitch and duration have been adjusted in the excerpts.','Se han ajustado el tono y la duración de los fragmentos.','Tonhöhe und Dauer der Ausschnitte wurden angepasst.')}</p>
 <p>${t('Особая благодарность С.А.','Special thanks to S.A.','Un agradecimiento especial a S.A.','Besonderer Dank gilt S.A.')}</p></div></div>`;

 $('#language').onchange=e=>{profile=e.target.value;save('lang',profile);setLanguage();render()};
 for(const choice of $$('#theme button'))choice.onclick=()=>{theme=choice.value;save('theme',theme);setTheme()};
 function set(){zoom=+$('#zoom').value/100;$('#percentage').textContent=$('#zoom').value+'%';drawScore($('#sample'),seq[0].scores[0],{onTap:i=>{markScore($('#sample'),i);keyboardSound(seq[0].scores[0][i].notes)}})}
 set();$('#zoom').oninput=()=>{set();save('zoom',zoom)};$('#resetZoom').onclick=()=>{$('#zoom').value=100;set();save('zoom',zoom)}
}
function render(){
 stop();dispose.splice(0).forEach(f=>f?.());
 if(!menuItems().some(([v])=>v===route)&&!(detail()&&byID.has(route.split('/')[1])))route='contents';
 root.className=detail()?'in-lesson':route;
 renderRail();root.inert=false;
 if(detail())details();
 else if(route==='contents')topicPage();
 else if(route==='progressions'||route==='favorites')progressions();
 else if(route==='glossary')glossary();
 else if(route==='settings')settings();
 else if(route==='access'&&account.api.isOwner){
  root.innerHTML=header(sectionName('access'))+'<div id="account-access"></div>';
  const content=$('#account-access');
  account.mountAccess(content,account.api);
  $('.page-heading h1',content)?.remove();
 }
 else{
  root.innerHTML=header(sectionName(route))+'<div id="module"></div>';
  dispose.push(({modes:mountModes,chords:mountChords,builder:mountBuilder})[route]($('#module'),context()))
 }
 document.title=(detail()?byID.get(route.split('/')[1])?.titles[li]:sectionName(route))+' · Sequences';
}
document.addEventListener('click',e=>{
 if(!account)return;
 const target=e.target.closest('button');
 if(!target||target.disabled)return;
 if(target.id==='menu'){menu(true);return}
 if(target.dataset.railTopic){
  const n=Number(target.dataset.railTopic),current=detail()&&byID.get(route.split('/')[1]);
  go('e/'+(current?.topic===n?current:examples(n)[0]).id,false,false,true);
  return
 }
 if(target.dataset.to){go(target.dataset.to);return}
 if(target.dataset.fav){
  const id=target.dataset.fav;
  sync.setFavorite(id,!favorites.has(id));
  if(route==='favorites')render();else target.outerHTML=bookmark(id)
 }
});
document.addEventListener('keydown',e=>{if(!account)return;if(e.key==='Escape'&&!$('dialog[open]')){if(menuOpen||detail())back();else stop()}});
let start;
document.addEventListener('touchstart',e=>{
 if(!account)return;
 const p=e.touches[0];
 start=e.touches.length===1&&!e.target.closest('input,textarea,select,.bld,dialog,.numbers,summary')?[p.clientX,p.clientY]:null
},{passive:true});
document.addEventListener('touchend',e=>{
 if(!start||e.touches.length)return;
 const x=e.changedTouches[0].clientX-start[0],y=e.changedTouches[0].clientY-start[1];
 if(Math.abs(x)>Math.max(76,Math.abs(y)*1.8)){
  if(menuOpen&&x<0)menu(false);
  else if(detail()&&(x<0||start[0]<26))back();
  else if(!detail()&&start[0]<26&&x>0&&innerWidth<930)menu(true)
 }
 start=null
},{passive:true});

function bookNumbers(){return Array.from({length:book.titles.length},(_,i)=>i+1)}
function writeFailure(error,{kind}){
 if(error.authExpired||error.status===401){account.expired();return}
 if(kind==='favorite'){
  if(route==='favorites')render();
  else for(const b of $$('[data-fav]'))b.outerHTML=bookmark(b.dataset.fav)
 }
 if(kind==='complete')renderRail();
 toast(t('Не удалось сохранить. Проверьте соединение и повторите.','Could not save. Check your connection and retry.','No se pudo guardar. Revise la conexión e inténtelo de nuevo.','Speichern fehlgeschlagen. Verbindung prüfen und erneut versuchen.'))
}
async function signOut(e){
 const b=e.currentTarget;
 b.disabled=true;
 if(!await sync.flush()){
  b.disabled=false;
  if(account)toast(t('Остались несохранённые изменения. Повторите сохранение перед выходом.','Unsaved changes. Retry saving before signing out.','Guarde los cambios antes de salir.','Vor dem Abmelden bitte erneut speichern.'));
  return
 }
 if(account)await account.logout();
}
function initialRoute(data){
 const hash=location.hash;
 if(hash.startsWith('#/'))return hash.slice(2);
 const match=/^#lesson-(\d+)$/.exec(hash);
 if(match){
  const n=data.lessons.find(row=>String(row.id)===match[1])?.position;
  if(examples(n).length)return 'e/'+examples(n)[0].id
 }
 return ({'#modes':'modes','#reference':'chords','#library':'progressions','#favorites':'favorites','#access':'access'})[hash]||'contents'
}
function beforeLeave(e){
 if(!sync?.pending())return;
 sync.flush();e.preventDefault();e.returnValue=''
}
function flushOnHide(){if(document.hidden)sync?.flush()}
function disposeStudio(){
 account=null;
 stop();turn?.cancel();clearTimeout(timer);
 dispose.splice(0).forEach(f=>f?.());
 sync?.dispose();sync=null;
 seq=reader=book=texts=allTranslations=mainList=groups=byID=null;
 window.removeEventListener('beforeunload',beforeLeave);
 document.removeEventListener('visibilitychange',flushOnHide);
 root.replaceChildren();rail.replaceChildren()
}
export function mountStudio(session){
 root=$('#main');rail=$('#rail');
 account=session;uid=session.user.id;
 ({seq,reader,allTranslations}=session.edition);
 sync=createSync({...session,seq,onError:writeFailure});
 favorites=sync.favorites;complete=sync.complete;
 profile=load('lang','ru');theme=load('theme','paper');
 speed=Math.min(112,Math.max(36,Number(load('speed',60))||60));zoom=Number(load('zoom',1))||1;
 setTheme();setLanguage();
 byID=new Map(seq.map(x=>[x.id,x]));
 mainList=seq.filter(e=>!e.id.endsWith('m'));
 groups=Object.fromEntries(bookNumbers().map(n=>[n,mainList.filter(e=>e.topic===n)]));
 played=new Set(load('played',[]));homework=new Set(load('homework',[]));
 route=initialRoute(session.data);
 if(detail()&&byID.get(route.split('/')[1])?.genre)backTo='progressions';
 render();
 try{history.replaceState({route,backTo},'',location.pathname+'#/'+route)}catch{}
 matchMedia('(min-width:930px)').addEventListener?.('change',()=>{if(account){menu(false);rail.inert=innerWidth<930;root.inert=false}});
 document.addEventListener('visibilitychange',flushOnHide);
 window.addEventListener('beforeunload',beforeLeave);
 window.showSequencesOpening?.();
 return disposeStudio
}
