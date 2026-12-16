// Sequences — port of OpeningMotion.swift and OpeningView.swift.
// All poses are absolute functions of elapsed time, including contact between voices.
const chords = [[5,4,3],[5,3.5,2.5],[5.5,4.5,3],[5,4,3]];
const beats = [.40,1.04,1.68], radius = .49 * .94;
const jumps = [
  [null,[.104,.325],[.135,.387]],
  [[.095,.325],[.147,.387],[.174,.420]],
  [[.105,.320],[.135,.367],[.165,.394]]
];
function progress(t, a, b) {
  const p = Math.min(1, Math.max(0,(t-a)/(b-a)));
  return p*p*(3-2*p);
}
function pose(voice, step, t) {
  const start = chords[step][voice], end = chords[step+1][voice];
  const jump = jumps[step][voice];
  if (t<=0 || !jump) return {y:start,h:1};
  const [up,down] = jump;
  if (t >= down+.135) return {y:end,h:1};
  function support(at) {
    if (!voice) return Infinity;
    const lower = pose(voice-1,step,at);
    return lower.y - radius*lower.h - .04;
  }
  const pulse = (a,b,c) => progress(t,a,b)-progress(t,b,c);
  const crouch = start===end ? 0 : pulse(up-.095, up-.034, up);
  const landing = pulse(down-.008,down+.024,down+.074);
  const bounce = pulse(down+.036,down+.083,down+.135);
  const stretch = pulse(up,up+.036,down-.04);
  const h = 1-.31*crouch+.14*stretch-.27*landing+.045*bounce;
  let bottom = start+radius;
  if (t>=down) bottom = end+radius-.095*bounce;
  else if (t>up) {
    const from = Math.min(bottom,support(up));
    bottom = from+(end+radius-from)*(t-up)/(down-up)-68*(t-up)*(down-t);
  }
  return {y:Math.min(bottom,support(t))-radius*h,h};
}

const leaves = [
  [-113.5,-22.55,-18,35,.10], [-113.5,-22.55,-69,30,.30], [-31,32.4,105,14,.76],
  [42,-8.6,49,22,1.05], [123,14.2,115,33,.79]
];


// The first and last chords coincide. Only the music repeats, so the
// lettering and leaves stay in place as authentication advances.
const cycle = 2.48;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const art = document.querySelector('#auth-loading .opening-art');
const notes = art.querySelectorAll('.opening-note');
const vine = art.querySelector('.opening-vine');
const vineLength = vine.getTotalLength();
vine.style.strokeDasharray = vineLength+' '+(vineLength+2);
const sprouts = leaves.map((_,i) => {
  const el = document.createElementNS(art.namespaceURI,'use');
  el.setAttribute('href','#welcome-leaf');
  if (i===2 || i===4) el.setAttribute('fill','#b3662b');
  art.querySelector('.opening-leaves').append(el);
  return el;
});
let start = null, frame;
function paint(elapsed) {
  const t = elapsed % cycle;
  const p = (a,b) => progress(elapsed,a,b);
  const lag = t - .34;
  const d = lag - beats[lag>=beats[2] ? 2 : lag>=beats[1] ? 1 : 0];
  const sway = d>0 ? Math.sin(24*d)*Math.exp(-7*d) : 0;
  sprouts.forEach((el,i)=>{
    const [x,y,angle,size,a] = leaves[i];
    const growth = p(a,a+.43), curl = p(a+.22,a+.4)-p(a+.4,a+.68);
    const sign = Math.sign(angle), h = size*(growth+.08*curl);
    const rot = angle+sign*(8*curl-Math.min(23,Math.abs(angle))*(1-growth)+7*sway);
    el.setAttribute('transform',`translate(${x} ${y}) rotate(${rot}) scale(${sign*h*(.30+.70*growth)} ${h})`);
  });
  vine.style.strokeDashoffset = (1-p(.48,1.12))*vineLength;
  vine.style.visibility = elapsed<=.48?'hidden':'visible';
  const step = t>=beats[2] ? 2 : t>=beats[1] ? 1 : 0;
  notes.forEach((el,i)=>{
    const {y,h} = pose(i,step,t-beats[step]);
    el.setAttribute('transform',`translate(0 ${y}) scale(${1/Math.sqrt(h)} ${.94*h})`);
  });
}

function draw() {
  if (reduced.matches) return paint(cycle);
  paint((performance.now()-start)/1000);
  frame = requestAnimationFrame(draw);
}

export function startOpening() {
  if (start !== null) return;
  start = performance.now();
  draw();
}

export function stopOpening() {
  cancelAnimationFrame(frame);
  start = null;
  paint(cycle);
}

// Count the time already spent loading towards the first musical phrase.
export function firstPhrase() {
  const left = start === null || reduced.matches ? 0 : cycle*1000 - (performance.now()-start);
  if (left > 0) return new Promise(resolve => setTimeout(resolve,left));
}

reduced.addEventListener?.('change', () => {
  if (start === null) return;
  cancelAnimationFrame(frame);
  draw();
});
startOpening();
