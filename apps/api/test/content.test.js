import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContentStore } from '../src/services/content.js';
import { validateStructure } from '../../../scripts/validate-content.js';

const contentDir = fileURLToPath(new URL('../content', import.meta.url));

test('content structure is complete for all 15 lessons', () => {
  const { errors, lessons, course } = validateStructure();
  assert.deepEqual(errors, []);
  assert.equal(course.modules.length, 5);
  assert.equal(lessons.length, 15);
  for (const module of course.modules) assert.equal(module.lessons.length, 3);

  const lesson3 = lessons.find((entry) => entry.slug === 'program-structure-and-comments');
  const lesson13 = lessons.find((entry) => entry.slug === 'addresses-and-the-address-operator');
  assert.ok(lesson3.publicLesson.idea.workedExample.code.includes('/*'));
  assert.ok(lesson3.publicLesson.idea.workedExample.code.includes('//'));
  assert.ok(lesson13.publicLesson.idea.diagram.lines.join('\n').includes('&steps'));

  for (const [index, entry] of lessons.entries()) {
    const { publicLesson, privateLesson } = entry;
    const keys = [];
    const collect = (value) => {
      if (Array.isArray(value)) value.forEach(collect);
      else if (value && typeof value === 'object') {
        for (const [key, child] of Object.entries(value)) {
          keys.push(key);
          collect(child);
        }
      }
    };
    collect(publicLesson);
    for (const forbidden of ['referenceSolution', 'expectedOutput', 'hidden', 'feedback', 'answers']) {
      assert.equal(keys.includes(forbidden), false, `${entry.slug} leaks ${forbidden}`);
    }
    if (index === 0) {
      assert.equal(publicLesson.review, null);
      assert.equal(Object.hasOwn(privateLesson.answers, 'review'), false);
    } else {
      assert.ok(publicLesson.review?.source?.slug, `${entry.slug} needs a review source`);
      assert.ok(privateLesson.answers.review?.correct, `${entry.slug} needs a review answer key`);
    }
    const samples = privateLesson.tests.filter((item) => !item.hidden);
    const hidden = privateLesson.tests.filter((item) => item.hidden);
    assert.ok(samples.length >= 1);
    assert.ok(hidden.length >= 1);
    assert.equal(privateLesson.tests.at(-1).hidden, true);
  }
});

test('content store keeps hidden tests out of sample tests and orders lessons', () => {
  const store = createContentStore(path.resolve(contentDir));
  assert.equal(store.orderedSlugs.length, 15);
  assert.equal(store.orderedSlugs[0], 'your-first-c-program');

  for (const slug of store.orderedSlugs) {
    const privateLesson = store.getPrivateLesson(slug);
    const samples = store.getSampleTests(slug);
    const expectedSamples = privateLesson.tests.filter((item) => !item.hidden).length;
    assert.equal(samples.length, expectedSamples);
    for (const sample of samples) {
      assert.equal(sample.hidden, undefined);
      assert.equal(privateLesson.tests[sample.index].hidden, false);
    }
  }

  const order = store.getOrder('your-first-c-program');
  assert.equal(order.number, 1);
  assert.equal(order.total, 15);
  assert.equal(order.module.slug, 'getting-started');
  assert.equal(order.nextLesson.slug, 'reading-compiler-messages');
  assert.equal(store.getOrder('walking-an-array-with-a-pointer').nextLesson, null);
  assert.equal(store.hasLesson('not-a-lesson'), false);
});
