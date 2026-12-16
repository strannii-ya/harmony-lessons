// Topic numbers are reading order, not primary keys. Major/minor pairs share a bookmark.
function exerciseKeys(lessons, exercises, seq) {
  const keys = new Map();
  const rows = new Map(exercises.map(row => [String(row.position), row]));
  for (const item of seq) {
    const row = rows.get(item.id);
    if (!row) continue;
    if (item.genre) {
      if (row.genre !== item.genre) continue;
    } else if (row.library_section === 'genres' || row.lesson_id !== lessons.get(item.topic)) continue;
    keys.set(item.id, row.id);
  }
  return keys;
}

function mark(set, id, enabled) {
  if (enabled) set.add(id);
  else set.delete(id);
}

export function createSync({api, user, data, seq, onError = () => {}}) {
  const uid = user.id, epoch = api.epoch;
  const lessons = new Map(data.lessons.map(row => [Number(row.position), row.id]));
  const keys = exerciseKeys(lessons, data.exercises, seq);
  const progress = new Map(data.progress.filter(row => row.user_id === uid).map(row => [row.lesson_id, row]));
  const bookmarked = new Set(data.favorites.filter(row => row.user_id === uid).map(row => row.exercise_id));
  const notes = new Map(), complete = new Set(), favorites = new Set();
  for (const [topic, id] of lessons) {
    const row = progress.get(id);
    if (row?.completed) complete.add(topic);
    notes.set(topic, row?.notes ?? '');
  }
  for (const [item, id] of keys) if (bookmarked.has(id)) favorites.add(item);

  const active = new Set(), drafts = new Map();
  let tail = Promise.resolve(), disposed = false;
  function checkSession() {
    if (disposed || api.epoch !== epoch || !api.session ||
        api.membership?.user_id !== uid || !api.membership.active) {
      throw Object.assign(new Error('Сессия завершена. Войдите снова.'), {authExpired: true});
    }
  }
  function write(kind, id, request, commit, rollback) {
    const task = tail.then(async () => {
      try {
        checkSession();
        await request();
        checkSession();
        commit();
        return true;
      } catch (error) {
        if (!disposed) {
          rollback();
          onError(error, {kind, id});
        }
        return false;
      }
    }).finally(() => active.delete(task));
    active.add(task);
    tail = task;
    return task;
  }

  // PostgREST merge-duplicates updates the submitted fields only. Sending stale
  // notes with "completed" would overwrite a change made in another tab.
  async function patch(topic, field, value) {
    const id = lessons.get(topic);
    if (id == null) throw new Error('Тема недоступна.');
    const rows = await api.saveProgress(uid, id, {[field]: value});
    const row = rows?.[0];
    if (row?.user_id !== uid || row.lesson_id !== id || row[field] !== value) {
      throw new Error('Не удалось подтвердить сохранение. Повторите попытку.');
    }
  }

  function toggler(kind, view, send) {
    const saved = new Set(view), latest = new Map();
    return (id, value) => {
      if (disposed) return Promise.resolve(false);
      mark(view, id, value);
      const task = write(kind, id, () => send(id, value), () => {
        mark(saved, id, value);
        if (latest.get(id) === task) latest.delete(id);
      }, () => {
        if (latest.get(id) !== task) return;
        latest.delete(id);
        mark(view, id, saved.has(id));
      });
      latest.set(id, task);
      return task;
    };
  }
  const setComplete = toggler('complete', complete, (n, value) => patch(n, 'completed', value));
  const favorite = toggler('favorite', favorites, (id, value) => {
    if (!keys.has(id)) throw new Error('Упражнение недоступно.');
    return api.favorite(uid, keys.get(id), value);
  });

  function submit(topic, draft) {
    if (draft.queued) return;
    clearTimeout(draft.timer);
    draft.queued = true;
    write('note', topic, () => patch(topic, 'notes', draft.text), () => {
      notes.set(topic, draft.text);
      if (drafts.get(topic) === draft) drafts.delete(topic);
    }, () => {
      draft.queued = false;
      draft.failed = true;
    }).then(draft.resolve);
  }
  function saveNote(topic, text) {
    if (disposed) return Promise.resolve(false);
    let draft = drafts.get(topic);
    if (draft && !draft.failed && draft.text === text) return draft.promise;
    if (!draft && notes.get(topic) === text) return Promise.resolve(true);
    if (!draft || draft.queued || draft.failed) {
      draft = {};
      draft.promise = new Promise(resolve => { draft.resolve = resolve; });
      drafts.set(topic, draft);
    }
    draft.text = text;
    clearTimeout(draft.timer);
    draft.timer = setTimeout(() => submit(topic, draft), 450);
    return draft.promise;
  }
  async function flush() {
    for (const [topic, draft] of drafts) submit(topic, draft);
    const results = await Promise.all(active);
    return results.every(Boolean) && !drafts.size && !active.size;
  }
  function dispose() {
    disposed = true;
    for (const draft of drafts.values()) {
      clearTimeout(draft.timer);
      draft.resolve(false);
    }
    drafts.clear();
    notes.clear();
    complete.clear();
    favorites.clear();
  }
  return {
    complete, favorites, setComplete,
    setFavorite: (id, value) => favorite(String(id).replace(/m$/, ''), value),
    note: topic => drafts.get(topic)?.text ?? notes.get(topic) ?? '',
    saveNote, flush, dispose, pending: () => Boolean(drafts.size || active.size)
  };
}
