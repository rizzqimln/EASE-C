import fs from 'node:fs';
import path from 'node:path';

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function readLessons(dir) {
  if (!fs.existsSync(dir)) return new Map();
  const map = new Map();
  for (const name of fs.readdirSync(dir).sort()) {
    if (!name.endsWith('.json')) continue;
    const lesson = readJson(path.join(dir, name));
    map.set(lesson.slug, lesson);
  }
  return map;
}

export function createContentStore(contentDir) {
  const publicDir = path.join(contentDir, 'en');
  const privateDir = path.join(contentDir, 'private', 'en');
  const course = readJson(path.join(publicDir, 'course.json'));
  const lessons = readLessons(path.join(publicDir, 'lessons'));
  const privateLessons = readLessons(path.join(privateDir, 'lessons'));
  const orderedSlugs = course.modules.flatMap((module) => module.lessons);

  function getLesson(slug) {
    return lessons.get(slug) || null;
  }

  function getPrivateLesson(slug) {
    return privateLessons.get(slug) || null;
  }

  function getCourse() {
    return course;
  }

  function getOrder(slug) {
    const index = orderedSlugs.indexOf(slug);
    if (index === -1) return null;
    let module = null;
    for (const entry of course.modules) {
      if (entry.lessons.includes(slug)) {
        module = entry;
        break;
      }
    }
    const nextSlug = orderedSlugs[index + 1] || null;
    return {
      number: index + 1,
      total: orderedSlugs.length,
      module,
      nextSlug,
      nextLesson: nextSlug ? { slug: nextSlug, title: lessons.get(nextSlug)?.title || nextSlug } : null,
    };
  }

  function getSampleTests(slug) {
    const privateLesson = getPrivateLesson(slug);
    if (!privateLesson) return [];
    return privateLesson.tests
      .map((test, index) => ({ test, index }))
      .filter(({ test }) => !test.hidden)
      .map(({ test, index }) => ({ index, input: test.input, expectedOutput: test.expectedOutput }));
  }

  return {
    getCourse,
    getLesson,
    getPrivateLesson,
    getOrder,
    getSampleTests,
    hasLesson: (slug) => lessons.has(slug),
    orderedSlugs,
    allSlugs: () => orderedSlugs.slice(),
  };
}

export function loadContentStore(config) {
  return createContentStore(config.contentDir);
}
