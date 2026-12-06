import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePitch} from '../site/theory-visual-model.js';
import {contextualAccidental} from '../site/theory-score.js';

test('unbarred contextual staves cancel only prior alterations of the same letter and octave', () => {
  const upper = new Map(), lower = new Map();
  const signs = (state, pitches) => pitches.map(p => contextualAccidental(parsePitch(p), state));
  assert.deepEqual(signs(upper, ['D#5', 'F#4', 'D4', 'C5', 'F#4']), ['#', '#', '', '', '#']);
  assert.deepEqual(signs(lower, ['D5', 'Ab3']), ['', 'b']);
  assert.deepEqual(signs(upper, ['D5', 'D5', 'A3', 'F4']), ['n', '', '', 'n']);
  assert.deepEqual(signs(lower, ['A3', 'A3']), ['n', '']);
  assert.deepEqual(signs(upper, ['Gb4', 'G#4', 'G4']), ['b', '#', 'n']);
  assert.deepEqual(signs(new Map(), ['G4']), ['']);
});
