import {startOpening, stopOpening} from './studio/opening.js';

const $=s=>document.querySelector(s);
const screen=$('#auth-loading');
let warning, fade, fallback;
function cancelFade(){
 clearTimeout(fallback);
 fade?.cancel();
 fade=null;
}
export function loading(message='Открываем учебник…'){
 clearTimeout(warning);
 cancelFade();
 $('#gate').hidden=true;screen.hidden=false;
 screen.setAttribute('aria-busy','true');
 startOpening();
 $('#auth-loading-title').textContent=message;
 $('#auth-loading-message').textContent='';$('#auth-loading-actions').hidden=true;
 warning=setTimeout(()=>{$('#auth-loading-message').textContent='Загрузка занимает больше времени, чем обычно. Проверяем соединение…';},10000);
}
export function ready({reveal=false}={}){
 clearTimeout(warning);
 cancelFade();
 const hide=()=>{
  cancelFade();
  screen.hidden=true;
  screen.setAttribute('aria-busy','false');
  stopOpening();
 };
 if(!reveal || !screen.animate || matchMedia('(prefers-reduced-motion: reduce)').matches)return hide();
 const animation=fade=screen.animate([{opacity:1},{opacity:0}],{duration:270,easing:'ease-in-out',fill:'forwards'});
 const finish=()=>{if(fade===animation)hide()};
 animation.onfinish=finish;
 // Background WebViews can pause their animation timeline indefinitely.
 fallback=setTimeout(finish,350);
}
export function login(message=''){
 ready();$('#shell').hidden=true;$('#gate').hidden=false;$('#login-status').textContent=message;
}
export function loadingError(message){
 clearTimeout(warning);cancelFade();stopOpening();
 $('#gate').hidden=true;$('#shell').hidden=true;
 $('#auth-loading').hidden=false;$('#auth-loading').setAttribute('aria-busy','false');
 $('#auth-loading-title').textContent='Не удалось открыть учебник';
 $('#auth-loading-message').textContent=message;
 $('#auth-loading-actions').hidden=false;
}
