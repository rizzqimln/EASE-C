import { apiRequest, errorMessage } from '../lib/api.js';
import { escapeHtml } from '../lib/html.js';
import { isVerifiedSession } from '../lib/session.js';
import { FIRST_LESSON_PATH } from '../lib/constants.js';
import { CHECK_ICON } from '../components/icons.js';

const SAMPLE = `#include <stdio.h>

int main(void) {
    printf("Hello, C!\\n");
    return 0;
}`;

const STEPS = [
  { name: 'Predict', text: 'Read a short C program and choose what you think it will print before running anything.' },
  { name: 'Apply', text: 'Edit the program on a paper-like editor, run it, and check it against several inputs, including unseen ones.' },
  { name: 'Explain', text: 'Answer one focused question about why the code behaves the way it does.' },
  { name: 'Review', text: 'A quick warm-up question from an earlier lesson. It helps recall and never blocks progress.' },
];

function lessonHref(slug) {
  return `/lessons/${encodeURIComponent(slug)}`;
}

function outlineHtml(course, member) {
  const firstLesson = course.modules
    .flatMap((module) => module.lessons)
    .find((lesson) => lesson.slug === course.firstLessonSlug) || course.modules[0]?.lessons[0] || null;
  let number = 0;
  const modules = course.modules.map((module, moduleIndex) => {
    const lessons = module.lessons.map((lesson) => {
      number += 1;
      const status = member && lesson.completed ? 'Completed' : '';
      const meta = [`Lesson ${number}`, `${lesson.estimatedMinutes} min`];
      return `
        <li class="border-b border-border last:border-b-0">
          <a href="${lessonHref(lesson.slug)}" data-link class="flex min-h-[44px] items-start justify-between gap-md rounded-md px-sm py-sm transition-colors duration-150 hover:bg-surface-variant">
            <span class="min-w-0">
              <span class="block font-label text-label-md text-ink">${escapeHtml(lesson.title)}</span>
              <span class="mt-xs block font-body text-body-sm text-muted">${escapeHtml(lesson.summary)}</span>
              <span class="mt-xs block font-body text-body-sm text-muted">${meta.join(' · ')}</span>
            </span>
            ${status ? `<span class="inline-flex shrink-0 items-center gap-xs rounded-xs bg-primary-tint px-xs py-1 font-label text-label-sm text-success">${CHECK_ICON}${status}</span>` : ''}
          </a>
        </li>`;
    }).join('');
    return `
      <section aria-labelledby="module-${moduleIndex}" class="py-md first:pt-0 last:pb-0">
        <h3 id="module-${moduleIndex}" class="font-headline text-headline-sm text-ink">${moduleIndex + 1}. ${escapeHtml(module.title)}</h3>
        <ol class="mt-sm">${lessons}</ol>
      </section>`;
  }).join('');

  return `
    <div class="mb-md flex flex-col gap-sm border-b border-border pb-lg md:flex-row md:items-end md:justify-between">
      <div class="max-w-prose">
        <h2 class="font-headline text-headline-sm text-ink sm:text-headline-md">The ${escapeHtml(String(course.totalLessons))}-lesson course outline</h2>
        <p class="mt-sm font-body text-body-md text-muted">Five modules, three lessons each. Start with printing text and work steadily through choices, loops, functions, arrays, and pointers.</p>
      </div>
      <p class="note self-start whitespace-nowrap">Lesson 1 is open with no sign-in required.</p>
    </div>
    <div class="mb-lg flex flex-col gap-md rounded-md border border-border bg-primary-tint p-md sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="font-label text-label-sm text-primary">Start here · Lesson 1</p>
        <p class="mt-xs font-headline text-headline-sm text-ink">${escapeHtml(firstLesson?.title || 'Your First C Program')}</p>
        <p class="mt-xs font-body text-body-sm text-muted">${escapeHtml(firstLesson?.summary || 'Open the first lesson to read, predict, edit, and run your first C program.')}</p>
      </div>
      <a href="${FIRST_LESSON_PATH}" data-link class="btn-primary shrink-0">${member ? 'Open Lesson 1' : 'Try the first lesson'}</a>
    </div>
    <div class="flex flex-col divide-y divide-border">${modules}</div>`;
}

export async function mountLanding(root, { session, signal, isCurrent }) {
  const member = isVerifiedSession(session);

  root.innerHTML = `
    <div class="mx-auto max-w-container px-md py-xl md:px-margin md:py-3xl">
      <section aria-labelledby="hero-title" class="grid grid-cols-1 items-start gap-lg lg:grid-cols-12 lg:gap-xl">
        <div class="panel md:p-xl lg:col-span-6">
          <p class="mb-sm font-label text-label-sm text-primary">Free, browser-based C workbook</p>
          <h1 id="hero-title" class="font-headline text-[32px] leading-[1.1] tracking-[-0.01em] text-ink sm:text-headline-lg lg:text-headline-display">
            Learn C one calm step at a time.
          </h1>
          <p class="mt-md max-w-prose font-body text-body-lg text-muted">
            A free C workbook for beginners. Read real code, predict what it prints, edit it on paper-style panels, and get plain-language feedback. No installation, no terminal setup, and no paywall.
          </p>
          <div class="mt-lg flex flex-wrap items-center gap-md">
            <a href="${member ? '/dashboard' : FIRST_LESSON_PATH}" data-link class="btn-primary">${member ? 'Continue learning' : 'Try the first lesson'}</a>
            <a href="#course-outline" class="btn-secondary">See all 15 lessons</a>
          </div>
        </div>

        <div class="flex flex-col gap-md lg:col-span-6">
          <div class="panel">
            <div class="mb-md flex items-center justify-between gap-sm border-b border-border pb-sm">
              <span class="font-label text-label-md text-ink">Lesson 1 sample: main.c</span>
              <span class="font-body text-body-sm text-muted">6 lines</span>
            </div>
            <pre class="inline-code-panel mb-md"><code>${escapeHtml(SAMPLE)}</code></pre>
            <div class="panel-quiet">
              <p class="mb-xs font-label text-label-sm text-muted">Program output</p>
              <pre class="font-code text-code-md text-ink"><code>Hello, C!</code></pre>
            </div>
          </div>
          <div class="margin-note">
            <div class="mb-xs w-12 border-t-2 border-tertiary" aria-hidden="true"></div>
            <p class="note">Tutor note: Every C program begins inside main(). The <code>\\n</code> at the end moves the cursor to a fresh line.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="why-title" class="mt-xl md:mt-2xl">
        <div class="panel grid grid-cols-1 items-start gap-lg md:p-xl lg:grid-cols-12">
          <div class="lg:col-span-5">
            <h2 id="why-title" class="font-headline text-headline-sm text-ink sm:text-headline-md">Why C feels hard at first, and how we slow it down</h2>
          </div>
          <div class="flex max-w-prose flex-col gap-md lg:col-span-7">
            <p class="font-body text-body-md text-ink">Many people open a C tutorial, hit a wall of compiler setup and black terminal windows, and assume the language is not for them. In reality, C is a small language with clear rules.</p>
            <p class="font-body text-body-md text-muted">EASE-C runs in your browser on calm paper panels. You read short programs before writing your own, test ideas safely, and see plain-language feedback whenever output does not match. Every lesson takes about 5 to 10 minutes, so it fits between classes or after work.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="how-title" class="mt-xl md:mt-2xl">
        <div class="panel md:p-xl">
          <div class="mb-lg max-w-prose">
            <h2 id="how-title" class="font-headline text-headline-sm text-ink sm:text-headline-md">How every lesson works</h2>
            <p class="mt-sm font-body text-body-md text-muted">Each lesson follows Predict, Apply, and Explain so you understand what a program does before you change it. From Lesson 2 onward, an optional Review warm-up opens the lesson.</p>
          </div>
          <ol class="grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-4">
            ${STEPS.map((step, index) => `
              <li class="rounded-md border border-border bg-surface-variant p-md">
                <div class="flex items-center gap-sm">
                  <span class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface font-label text-label-sm text-ink">${index + 1}</span>
                  <span class="font-label text-label-md text-ink">${step.name}</span>
                </div>
                <p class="mt-sm font-body text-body-sm text-muted">${step.text}</p>
              </li>`).join('')}
          </ol>
        </div>
      </section>

      <section id="course-outline" aria-labelledby="outline-title" class="mt-xl scroll-mt-24 md:mt-2xl">
        <div class="panel md:p-xl">
          <h2 id="outline-title" class="sr-only">Course outline</h2>
          <div id="outline-body" aria-live="polite">
            <p class="font-body text-body-md text-muted">Loading course outline...</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="free-title" class="mt-xl md:mt-2xl">
        <div class="panel flex flex-col justify-between gap-lg md:flex-row md:items-center md:p-xl">
          <div class="max-w-prose">
            <h2 id="free-title" class="font-headline text-headline-sm text-ink sm:text-headline-md">Free to learn, no paywall</h2>
            <p class="mt-sm font-body text-body-md text-muted">All 15 lessons, exercises, and checks are free. You can complete Lesson 1 as a guest right away. When you want to save finished lessons and pick up on any device, create a free account with an email and password. Accounts need no payment details.</p>
          </div>
          <div class="flex shrink-0 flex-wrap items-center gap-sm">
            ${member
              ? `<a href="/dashboard" data-link class="btn-primary">Open dashboard</a>`
              : `<a href="/signup" data-link class="btn-primary">Create free account</a>`}
          </div>
        </div>
      </section>
    </div>`;

  const outlineBody = root.querySelector('#outline-body');
  try {
    const course = await apiRequest('/api/course', { signal });
    if (!isCurrent()) return;
    outlineBody.innerHTML = outlineHtml(course, member);
  } catch (error) {
    if (error?.name === 'AbortError' || !isCurrent()) return;
    outlineBody.innerHTML = `
      <div class="feedback-error" role="alert">
        <p class="font-label text-label-md">We could not load the course outline.</p>
        <p class="mt-xs font-body text-body-sm text-ink">${escapeHtml(errorMessage(error, 'Check your connection and try again.'))}</p>
        <button type="button" data-retry class="btn-secondary mt-md">Try again</button>
      </div>`;
    outlineBody.querySelector('[data-retry]')?.addEventListener('click', () => mountLanding(root, { session, signal, isCurrent }));
  }
}
