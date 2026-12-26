import { apiRequest, ApiClientError, errorMessage } from '../lib/api.js';
import { escapeHtml } from '../lib/html.js';
import { isVerifiedSession, displayEmail } from '../lib/session.js';
import { withNext } from '../lib/next.js';
import { CHECK_ICON } from '../components/icons.js';

function lessonLink(slug) {
  return `/lessons/${encodeURIComponent(slug)}`;
}

function dashboardHtml(course, session) {
  const allLessons = course.modules.flatMap((module) => module.lessons.map((lesson) => ({ ...lesson, moduleTitle: module.title }))).map((lesson, index) => ({ ...lesson, order: index + 1 }));
  const completed = allLessons.filter((lesson) => lesson.completed);
  const nextSlug = course.nextLessonSlug || (completed.length === allLessons.length ? course.firstLessonSlug : null);
  const nextEntry = nextSlug ? allLessons.find((lesson) => lesson.slug === nextSlug) || null : null;
  const allDone = completed.length === allLessons.length && allLessons.length > 0;
  const percentage = allLessons.length > 0 ? Math.round((completed.length / allLessons.length) * 100) : 0;

  let continueBody;
  if (nextEntry && !allDone) {
    continueBody = `
      <p class="font-label text-label-sm text-primary">Up next · Lesson ${nextEntry.order} of ${allLessons.length}</p>
      <h2 class="mt-xs font-headline text-headline-sm text-ink sm:text-headline-md">${escapeHtml(nextEntry.title)}</h2>
      <p class="mt-sm max-w-prose font-body text-body-md text-muted">${escapeHtml(nextEntry.summary)}</p>
      <div class="mt-lg flex flex-wrap items-center gap-md">
        <a href="${lessonLink(nextEntry.slug)}" data-link class="btn-primary">Continue learning</a>
        <a href="/#course-outline" data-link class="btn-secondary">See course outline</a>
      </div>`;
  } else {
    continueBody = `
      <p class="font-label text-label-sm text-primary">Course complete</p>
      <h2 class="mt-xs font-headline text-headline-sm text-ink sm:text-headline-md">You finished all ${escapeHtml(String(course.totalLessons))} lessons.</h2>
      <p class="mt-sm max-w-prose font-body text-body-md text-muted">Your saved progress is complete. Revisit any lesson whenever you want a refresher; nothing is locked and nothing expires.</p>
      <div class="mt-lg flex flex-wrap items-center gap-md">
        <a href="${lessonLink(course.firstLessonSlug)}" data-link class="btn-primary">Review Lesson 1</a>
        <a href="/#course-outline" data-link class="btn-secondary">See course outline</a>
      </div>`;
  }

  const finishedHtml = completed.length === 0
    ? `<div class="rounded-md border border-border bg-surface-variant p-md">
         <p class="font-label text-label-md text-ink">No lessons completed yet.</p>
         <p class="mt-xs max-w-prose font-body text-body-sm text-muted">Start with Lesson 1: ${escapeHtml(allLessons[0]?.title || 'Your First C Program')}. A lesson is marked complete once you pass Predict, Apply, and Explain.</p>
       </div>`
    : `<ol class="flex flex-col">
         ${allLessons.filter((lesson) => lesson.completed).map((lesson) => `
           <li class="border-b border-border last:border-b-0">
             <a href="${lessonLink(lesson.slug)}" data-link class="flex min-h-[44px] items-center justify-between gap-md rounded-md px-sm py-sm hover:bg-surface-variant">
               <span>
                 <span class="block font-label text-label-md text-ink">${escapeHtml(lesson.title)}</span>
                 <span class="block font-body text-body-sm text-muted">${escapeHtml(lesson.moduleTitle)}</span>
               </span>
               <span class="inline-flex shrink-0 items-center gap-xs rounded-xs bg-primary-tint px-xs py-1 font-label text-label-sm text-success">${CHECK_ICON}Completed</span>
             </a>
           </li>`).join('')}
       </ol>`;

  return `
    <div class="mx-auto max-w-container px-md py-xl md:px-margin md:py-2xl">
      <div class="mb-lg flex flex-col gap-sm sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="font-label text-label-sm text-primary">Signed in as ${escapeHtml(displayEmail(session))}</p>
          <h1 class="mt-xs font-headline text-[30px] leading-tight text-ink sm:text-headline-lg">Your dashboard</h1>
        </div>
        <p class="font-body text-body-sm text-muted">Saved progress is available on any device.</p>
      </div>

      <section aria-labelledby="continue-title" class="rounded-lg border border-border bg-primary-tint p-lg md:p-xl">
        <h2 id="continue-title" class="sr-only">Continue learning</h2>
        ${continueBody}
      </section>

      <div class="mt-lg grid grid-cols-1 items-start gap-lg lg:grid-cols-12">
        <section aria-labelledby="progress-title" class="panel lg:col-span-5">
          <h2 id="progress-title" class="font-headline text-headline-sm text-ink">Course progress</h2>
          <p class="mt-sm font-body text-body-md text-ink"><strong>${completed.length} of ${allLessons.length}</strong> lessons complete</p>
          <div class="mt-sm h-3 w-full overflow-hidden rounded-full border border-border bg-surface-variant" role="progressbar" aria-label="Lessons completed" aria-valuemin="0" aria-valuemax="${allLessons.length}" aria-valuenow="${completed.length}">
            <div class="h-full bg-primary" style="width: ${percentage}%"></div>
          </div>
          <p class="mt-sm font-body text-body-sm text-muted">Progress is saved only when the server confirms your Predict, Apply, and Explain steps for a lesson.</p>
        </section>

        <section aria-labelledby="finished-title" class="panel lg:col-span-7">
          <h2 id="finished-title" class="mb-sm font-headline text-headline-sm text-ink">Finished lessons</h2>
          ${finishedHtml}
        </section>
      </div>
    </div>`;
}

export async function mountDashboard(root, ctx) {
  const { session, signal, isCurrent } = ctx;
  if (!isVerifiedSession(session)) {
    const target = session?.user?.email ? `/verify?email=${encodeURIComponent(session.user.email)}&next=%2Fdashboard` : withNext('/login', '/dashboard');
    ctx.navigate(target, { replace: true });
    return;
  }

  root.innerHTML = `
    <div class="mx-auto max-w-container px-md py-xl md:px-margin md:py-2xl">
      <p class="font-body text-body-md text-muted" role="status">Loading your dashboard...</p>
    </div>`;

  try {
    const course = await apiRequest('/api/course', { signal });
    if (!isCurrent()) return;
    root.innerHTML = dashboardHtml(course, session);
  } catch (error) {
    if (error?.name === 'AbortError' || !isCurrent()) return;
    if (error instanceof ApiClientError && error.code === 'AUTH_REQUIRED') {
      ctx.navigate(withNext('/login', '/dashboard'), { replace: true });
      return;
    }
    if (error instanceof ApiClientError && error.code === 'EMAIL_NOT_VERIFIED') {
      const email = session?.user?.email || '';
      ctx.navigate(`/verify?${new URLSearchParams({ email, next: '/dashboard' }).toString()}`, { replace: true });
      return;
    }
    root.innerHTML = `
      <div class="mx-auto max-w-container px-md py-xl md:px-margin md:py-2xl">
        <div class="panel">
          <div class="feedback-error" role="alert">
            <p class="font-label text-label-md">We could not load your dashboard.</p>
            <p class="mt-xs font-body text-body-sm text-ink">${escapeHtml(errorMessage(error, 'Check your connection and try again.'))}</p>
          </div>
          <button type="button" data-retry class="btn-secondary mt-md">Try again</button>
        </div>
      </div>`;
    root.querySelector('[data-retry]')?.addEventListener('click', () => mountDashboard(root, ctx));
  }
}
