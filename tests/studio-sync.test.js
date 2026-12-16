import test from 'node:test';
import assert from 'node:assert/strict';
import {LibraryAPI} from '../site/api.js';
import {createSync} from '../site/studio/sync.js';

function fixture() {
  const user = {id: 'member'};
  const data = {
    lessons: [{id: 55, position: 2}, {id: 10, position: 1}],
    exercises: [
      {id: 'style', position: 800, library_section: 'genres', genre: 'rock'},
      {id: 'second', position: 42, lesson_id: 55},
      {id: 'first', position: 31, lesson_id: 10},
    ],
    progress: [
      {user_id: user.id, lesson_id: 55, completed: true, notes: 'First note'},
      {user_id: 'another', lesson_id: 55, completed: false, notes: 'Private'},
    ],
    favorites: [
      {user_id: user.id, exercise_id: 'second'},
      {user_id: 'another', exercise_id: 'first'},
      {user_id: user.id, exercise_id: 'style'},
    ]
  };
  const seq = [
    {id: '31', topic: 1}, {id: '42', topic: 2}, {id: '42m', topic: 2},
    {id: '800', genre: 'rock'}, {id: '800m', genre: 'rock'}
  ];
  const api = new LibraryAPI({});
  api.session = {};
  api.membership = {user_id: user.id, active: true};
  const calls = [], errors = [];
  api.request = async (path, opts) => {
    calls.push({path, ...opts});
    return opts.prefer?.includes('return=representation') ? [opts.body] : null;
  };
  const sync = createSync({api, user, data, seq, onError: (e, item) => errors.push([e, item])});
  return {sync, api, calls, errors};
}

test('maps stable keys, isolates member data and shares bookmarks between variants', async () => {
  const {sync, calls} = fixture();
  assert.deepEqual([...sync.complete], [2]);
  assert.equal(sync.note(2), 'First note');
  assert.deepEqual([...sync.favorites], ['42', '800']);
  const off = sync.setFavorite('42m', false);
  assert.equal(sync.favorites.has('42'), false);
  assert.equal(await off, true);
  await sync.setFavorite('31', true);
  await sync.setFavorite('800m', false);
  assert.equal(calls[0].method, 'DELETE');
  assert.equal(calls[0].path, '/rest/v1/favorites?user_id=eq.member&exercise_id=eq.second');
  assert.deepEqual(calls[1].body, {user_id: 'member', exercise_id: 'first'});
  assert.match(calls[2].path, /exercise_id=eq.style$/);
  assert.ok(calls.every(call => call.auth));
});

test('flush sends the latest draft only, without overwriting unrelated progress fields', async () => {
  const {sync, calls} = fixture();
  const writing = sync.saveNote(2, 'Edited');
  const latest = sync.saveNote(2, '');
  assert.equal(sync.note(2), '');
  assert.equal(sync.pending(), true);
  assert.equal(calls.length, 0);
  const marking = sync.setComplete(2, false);
  assert.equal(sync.complete.has(2), false);
  assert.equal(await sync.flush(), true);
  assert.deepEqual(await Promise.all([writing, latest, marking]), [true, true, true]);
  assert.equal(sync.pending(), false);
  assert.deepEqual(calls.map(c => c.body), [
    {user_id: 'member', lesson_id: 55, completed: false},
    {user_id: 'member', lesson_id: 55, notes: ''}
  ]);
  assert.ok(calls.every(c => c.prefer === 'resolution=merge-duplicates,return=representation'));
});

test('note autosaves after idle, independently of other topics', async () => {
  const {sync, calls} = fixture();
  assert.deepEqual(await Promise.all([
    sync.saveNote(1, 'A'), sync.saveNote(2, 'B'), sync.saveNote(1, 'C')
  ]), [true, true, true]);
  assert.equal(calls.length, 2);
  assert.equal(sync.note(1), 'C');
  assert.equal(sync.note(2), 'B');
});

test('serializes changes and rolls back only the latest unconfirmed toggle', async () => {
  const {sync, api, errors} = fixture();
  const first = Promise.withResolvers(), second = Promise.withResolvers();
  let count = 0;
  api.favorite = () => ++count === 1 ? first.promise : second.promise;
  const add = sync.setFavorite('31', true);
  const remove = sync.setFavorite('31', false);
  await Promise.resolve();
  assert.equal(count, 1);
  first.resolve();
  assert.equal(await add, true);
  assert.equal(sync.favorites.has('31'), false);
  second.reject(new Error('Offline'));
  assert.equal(await remove, false);
  assert.equal(sync.favorites.has('31'), true);
  assert.deepEqual(errors[0][1], {kind: 'favorite', id: '31'});
  assert.equal(await sync.setComplete(2, false), true);
});

test('a late acknowledgement cannot replace a newer draft, and retry retains edited text', async () => {
  const {api, sync, errors, calls} = fixture();
  const first = Promise.withResolvers(), original = api.request;
  api.request = () => first.promise;
  const p1 = sync.saveNote(2, 'Older');
  const flush = sync.flush();
  await Promise.resolve();
  const p2 = sync.saveNote(2, 'Newer');
  first.resolve([{user_id: 'member', lesson_id: 55, notes: 'Older'}]);
  assert.equal(await p1, true);
  assert.equal(await flush, false);
  assert.equal(sync.note(2), 'Newer');
  api.request = async () => [];
  assert.equal(await sync.flush(), false);
  assert.equal(await p2, false);
  assert.equal(sync.pending(), true);
  assert.equal(sync.note(2), 'Newer');
  assert.deepEqual(errors[0][1], {kind: 'note', id: 2});
  api.request = original;
  assert.equal(await sync.flush(), true);
  assert.equal(calls[0].body.notes, 'Newer');
  assert.equal(sync.pending(), false);
});

test('session replacement, revocation and disposal prevent queued writes', async () => {
  for (const change of [api => api.epoch++, api => api.membership.user_id = 'new',
    api => api.membership.active = false, api => api.session = null]) {
    const {api, sync, calls, errors} = fixture();
    const done = sync.setComplete(1, true);
    const note = sync.saveNote(1, 'Draft');
    change(api);
    assert.equal(await sync.flush(), false);
    assert.deepEqual(await Promise.all([done, note]), [false, false]);
    assert.equal(sync.complete.has(1), false);
    assert.equal(calls.length, 0);
    assert.ok(errors[0][0].authExpired);
    sync.dispose();
    assert.equal(sync.note(1), '');
  }
  const {sync, calls, errors} = fixture();
  const note = sync.saveNote(2, 'Draft'), done = sync.setComplete(2, false);
  sync.dispose();
  assert.deepEqual(await Promise.all([note, done]), [false, false]);
  assert.equal(sync.pending(), false);
  assert.equal(calls.length + errors.length, 0);
  assert.equal(sync.complete.size + sync.favorites.size, 0);
});
