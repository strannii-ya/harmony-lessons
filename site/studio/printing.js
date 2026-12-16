import {compileExercise, defaultBass} from '../bass.js';
import {KEYS} from '../music.js';
import {keyLabel} from '../key-labels.js';
import {renderScore, clearScores} from '../notation.js';
import {Player} from '../audio.js';

// Reuse the web player's decoded piano samples across exercises.
const piano = new Player();
let active;
export function stopPrinting() { active?.(); }

export function mountPrinting(host, {exercise, item, t, icon, stop, speed, onError}) {
  const variant = item.id.endsWith('m') ? exercise?.theory?.minor_variant : exercise;
  if (!variant?.progression?.length) return Object.assign(() => {}, {stop: () => {}});
  const source = variant === exercise ? exercise : {...exercise, ...variant};
  const mode = source.mode === 'minor' ? 'minor' : 'major';
  const card = document.createElement('details');
  card.className = 'card analysis printing';
  card.innerHTML = `<summary>${t('Ноты для печати','Printable score','Partitura para imprimir','Noten zum Ausdrucken')}${icon('chevron')}</summary>
    <div class="print-toolbar">
      <label class="picker"><select aria-label="${t('Тональность','Key','Tonalidad','Tonart')}"></select>${icon('chevron')}</label>
      <label class="picker"><select aria-label="${t('Фактура','Texture','Textura','Satzweise')}">
        <option value="chords">${t('Аккорды','Chords','Acordes','Akkorde')}</option>
        <option value="arpeggio">${t('Арпеджио','Arpeggios','Arpegios','Arpeggien')}</option>
      </select>${icon('chevron')}</label>
      <button type="button" class="chip" data-print-voice>${t('Обращения правой руки','Right-hand inversions','Inversiones de la mano derecha','Umkehrungen rechts')}</button>
      <button type="button" class="chip" data-print-bass>${t('Бас','Bass','Bajo','Bass')}</button>
    </div>
    <h2 class="print-title"></h2><div class="print-score"></div>
    <div class="print-actions">
      <button type="button" class="icon-btn round-play" data-print-play></button>
      <button type="button" class="primary" data-print-page>${t('Печать','Print','Imprimir','Drucken')}</button>
    </div>`;
  host.append(card);
  const $ = sel => card.querySelector(sel);
  const [key, pattern] = card.querySelectorAll('select');
  const play = $('[data-print-play]'), print = $('[data-print-page]');
  const voice = $('[data-print-voice]'), bass = $('[data-print-bass]');
  const staff = $('.print-score');
  const mainKey = document.querySelector('#key');
  for (const tonic of KEYS[mode]) key.add(new Option(keyLabel(tonic, mode), tonic));
  const selectKey = () => {
    key.selectedIndex = mainKey?.selectedIndex ?? ((item.initialShift % 12) + 12) % 12;
  };
  selectKey();
  let score, playing = false, generation = 0;
  let inversions = true, showBass = defaultBass(source);
  function display(isPlaying) {
    playing = isPlaying;
    play.innerHTML = icon(playing ? 'stop' : 'play');
    play.setAttribute('aria-label', playing ? t('Остановить','Stop','Detener','Stopp') :
      t('Воспроизвести','Play','Reproducir','Abspielen'));
    play.setAttribute('aria-pressed', playing);
    if (!playing) staff.querySelector('.playing')?.classList.remove('playing');
  }
  function halt() {
    if (active !== halt) return;
    active = null;
    generation++;
    piano.stop();
    display(false);
  }
  function draw() {
    halt();
    voice.setAttribute('aria-pressed', inversions);
    bass.setAttribute('aria-pressed', showBass);
    $('.print-title').textContent = t(...item.titles) + ' · ' + keyLabel(key.value, mode);
    try {
      score = compileExercise(source, {mode, tonic: key.value, pattern: pattern.value, inversions});
      renderScore(staff, score, {showBass});
      play.disabled = print.disabled = false;
    } catch {
      clearScores();
      staff.setAttribute('role', 'status');
      staff.textContent = t('Не удалось построить ноты. Выберите другую фактуру или тональность.',
        'Try another texture or key.', 'Prueba otra textura o tonalidad.', 'Bitte eine andere Satzweise oder Tonart wählen.');
      play.disabled = print.disabled = true;
    }
  }
  display(false);
  card.ontoggle = () => { if (card.open) draw(); else halt(); };
  voice.onclick = () => { inversions = !inversions; draw(); };
  bass.onclick = () => { showBass = !showBass; draw(); };
  key.onchange = pattern.onchange = draw;
  function followKey() {
    selectKey();
    if (card.open) draw();
  }
  mainKey?.addEventListener('change', followKey);
  print.onclick = () => { halt(); window.print(); };
  play.onclick = async () => {
    if (playing) return halt();
    stop();
    stopPrinting();
    active = halt;
    const token = ++generation;
    display(true);
    try {
      await piano.play(score, {
        bpm: speed(),
        onChord(index) {
          if (token !== generation) return;
          const current = staff.querySelector('.playing');
          if (current?.dataset.scoreBar === String(index)) return;
          current?.classList.remove('playing');
          staff.querySelector(`[data-score-bar="${index}"]`)?.classList.add('playing');
        },
        onStop() {
          if (token !== generation) return;
          active = null;
          display(false);
        }
      });
    } catch (error) {
      if (token !== generation) return;
      halt();
      onError(error);
    }
  };
  function cleanup() {
    halt();
    card.ontoggle = null;
    mainKey?.removeEventListener('change', followKey);
    clearScores();
  }
  cleanup.stop = halt;
  return cleanup;
}
