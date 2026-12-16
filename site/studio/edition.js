// Only data returned by the existing authenticated library request is used here.
const locales = ['ru', 'en', 'es', 'de'];
const packet = row => row.theory?.sequences_v1;
const byPosition = (a, b) => a.position - b.position;
function check(valid) {
  if (!valid) throw new Error('Не удалось загрузить все материалы курса. Обновите страницу.');
}

/**
 * The database IDs remain the keys for notes and favorites. The reader uses
 * the order of lessons and examples instead. Validate both before linking them.
 * A library without an edition can still use the original reading interface.
 */
export function readEdition({ lessons = [], exercises = [] }) {
  if (!lessons.some(packet) && !exercises.some(packet)) return null;
  const sorted = [...lessons].sort(byPosition);
  const { revision, catalog } = packet(sorted[0] || {}) || {};
  check(revision && catalog?.topicCount === sorted.length);
  const seq = [], seen = new Set();
  const reader = { chapterIDs: [], figures: {}, reading: [] };
  const allTranslations = locales.map(lang => {
    const meta = catalog.languages?.[lang];
    check(Array.isArray(meta?.chapters) && Array.isArray(meta.terms));
    const book = { ...meta, titles: [] };
    if (lang !== 'ru') Object.assign(book, { reading: [], figures: {}, analyses: {} });
    return book;
  });

  function addExamples(rows, refs, topic) {
    check(Array.isArray(refs) && refs.length === rows.length);
    rows.sort(byPosition).forEach((row, i) => {
      const current = packet(row), ref = refs[i];
      check(row.id === ref?.rowId && Number(ref.id) === row.position && current?.revision === revision);
      check(!i || row.position > rows[i - 1].position);
      check(Array.isArray(current.variants) && current.variants.length === ref.count);
      check(ref.count === 1 || ref.count === 2);
      current.variants.forEach(({ item, analyses }, index) => {
        check(item?.id === ref.id + (index ? 'm' : '') && !seen.has(item.id));
        check(item.topic === topic && item.titles?.length === locales.length);
        if (topic === null) check(item.genre === row.genre);
        check(item.scores?.length === 12 && item.scores.every(score => score?.length));
        for (let j = 1; j < locales.length; j++) {
          const entry = analyses?.[locales[j]];
          check(Array.isArray(entry?.sections));
          allTranslations[j].analyses[item.id] = entry;
        }
        seen.add(item.id);
        seq.push(item);
      });
    });
  }

  sorted.forEach((row, i) => {
    const lesson = packet(row), n = i + 1;
    check(lesson?.revision === revision && lesson.rowId === row.id);
    check(row.position === n && lesson.topic === n);
    reader.chapterIDs.push(lesson.chapterIndex);
    locales.forEach((lang, j) => {
      const entry = lesson.languages?.[lang], book = allTranslations[j];
      check(book.chapters[lesson.chapterIndex] && entry?.title);
      check(entry.unit?.sections?.length && entry.unit.homework?.length === 2);
      book.titles.push(entry.title);
      // The first unit is the root of each study book. Russian follow-up
      // units and figures live in the separate Reader object.
      const target = j ? book : reader;
      if (i === 0) Object.assign(book, entry.unit);
      else target.reading.push(entry.unit);
      if (entry.figure) target.figures[n] = entry.figure;
    });
    const rows = exercises.filter(e => e.library_section !== 'genres' && e.lesson_id === row.id);
    check(rows.length > 0);
    addExamples(rows, lesson.examples, n);
  });
  addExamples(exercises.filter(e => e.library_section === 'genres'), catalog.genres, null);
  check(exercises.length === catalog.exerciseCount && seq.length === catalog.variantCount);
  return { seq, reader, allTranslations };
}
