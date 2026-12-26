import { apiRequest, ApiClientError, errorMessage } from '../lib/api.js';
import { escapeHtml, inline, rich, lineCount } from '../lib/html.js';
import { isVerifiedSession } from '../lib/session.js';
import { withNext } from '../lib/next.js';
import { CHECK_ICON, BOOK_ICON } from '../components/icons.js';

const STEP_KEYS = ['review', 'predict', 'apply', 'explain'];
const REQUIRED_STEPS = ['predict', 'apply', 'explain'];
const STEP_LABELS = { review: 'Review', predict: 'Predict', apply: 'Apply', explain: 'Explain' };
const STEP_TITLES = {
  review: 'Warm-up: Review',
  predict: 'Step 1: Predict',
  apply: 'Step 2: Apply',
  explain: 'Step 3: Explain',
};
const FAILURE_COPY = {
  compile_error: {
    title: 'The code did not compile',
    text: 'The compiler stopped before the program ran. Your code is still in the editor.',
  },
  wrong_output: {
    title: 'Output did not match yet',
    text: 'Your program compiled and ran, but at least one test printed something different. Your code is still in the editor.',
  },
  runtime_error: {
    title: 'The program stopped with a runtime error',
    text: 'It compiled, but one test ended with an error. Common causes are reading past an array or dividing by zero. Your code is still in the editor.',
  },
  timeout: {
    title: 'A test hit the 5-second time limit',
    text: 'A loop probably never reached its stopping condition. Check the loop update and condition. Your code is still in the editor.',
  },
  memory_limit: {
    title: 'A test hit the 512 MB memory limit',
    text: 'The program asked for more memory than the runner allows. Check array sizes and make sure nothing grows without a limit. Your code is still in the editor.',
  },
  output_limit: {
    title: 'A test printed too much output',
    text: 'The runner stopped the program because it printed more than the output limit. Check for a loop that never ends. Your code is still in the editor.',
  },
};

function lessonPath(slug) {
  return `/lessons/${encodeURIComponent(slug)}`;
}

function stepIsDone(state, step) {
  if (step === 'review') return state.reviewPassed;
  return Boolean(state.passed[step]);
}

function activeSteps(lesson) {
  return STEP_KEYS.filter((key) => key !== 'review' || Boolean(lesson.review));
}

function nextStepAfter(lesson, step) {
  if (step === 'review') return 'predict';
  if (step === 'explain') return null;
  const order = activeSteps(lesson);
  const index = order.indexOf(step);
  if (index === -1 || index === order.length - 1) return null;
  return order[index + 1];
}

function nextButtonLabel(next) {
  switch (next) {
    case 'predict': return 'Continue to Predict';
    case 'apply': return 'Go to Apply';
    case 'explain': return 'Continue to Explain';
    case 'review': return 'Try the Review warm-up';
    default: return 'Continue';
  }
}

function mergeProgress(state, progress) {
  if (!progress) return;
  state.progress = { ...state.progress, ...progress };
  if (progress.saved) {
    state.passed.predict = Boolean(progress.predictPassed);
    state.passed.apply = Boolean(progress.codePassed);
    state.passed.explain = Boolean(progress.explainPassed);
  }
}

function emptyFeedbackForPassed() {
  return { passed: true, feedback: 'You passed this step earlier. Your saved progress is intact.', saved: true };
}

function diagramHtml(idea) {
  let html = '';
  if (idea.diagram && Array.isArray(idea.diagram.lines) && idea.diagram.lines.length > 0) {
    html += `
      <figure class="panel-quiet">
        <figcaption class="mb-xs font-label text-label-sm text-muted">${escapeHtml(idea.diagram.caption || 'Diagram')}</figcaption>
        <pre class="overflow-x-auto font-code text-code-md leading-relaxed text-ink"><code>${escapeHtml(idea.diagram.lines.join('\n'))}</code></pre>
      </figure>`;
  }
  if (idea.traceTable && Array.isArray(idea.traceTable.rows) && idea.traceTable.rows.length > 0) {
    const headers = idea.traceTable.headers || [];
    html += `
      <figure class="overflow-x-auto">
        <figcaption class="mb-xs font-label text-label-sm text-muted">${escapeHtml(idea.traceTable.caption || 'Trace table')}</figcaption>
        <table class="w-full border-collapse text-left font-code text-code-sm">
          <thead>
            <tr>${headers.map((header) => `<th scope="col" class="border border-border bg-surface-variant px-sm py-xs font-label text-label-sm text-ink">${inline(header)}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${idea.traceTable.rows.map((row) => `<tr>${row.map((cell) => `<td class="border border-border px-sm py-xs text-ink">${inline(cell)}</td>`).join('')}</tr>`).join('')}
          </tbody>
        </table>
      </figure>`;
  }
  return html;
}

function ideaHtml(lesson) {
  const idea = lesson.idea;
  return `
    <article class="panel" aria-labelledby="idea-heading">
      <p class="font-label text-label-sm text-primary">Idea and worked example</p>
      <h2 id="idea-heading" class="mt-xs font-headline text-headline-sm text-ink">The idea</h2>
      <div class="mt-sm flex max-w-prose flex-col gap-sm font-body text-body-md text-ink">
        ${idea.paragraphs.map((paragraph) => `<p>${rich(paragraph)}</p>`).join('')}
      </div>
      ${diagramHtml(idea)}
      <div class="mt-md border-t border-border pt-md">
        <p class="font-label text-label-sm text-muted">Worked example</p>
        <h3 class="mb-sm mt-xs font-headline text-headline-sm text-ink">${escapeHtml(idea.workedExample.filename)}</h3>
        <pre class="inline-code-panel"><code>${escapeHtml(idea.workedExample.code)}</code></pre>
        <div class="panel-quiet mt-sm">
          <p class="mb-xs font-label text-label-sm text-muted">Program output</p>
          <pre class="whitespace-pre-wrap font-code text-code-md text-ink"><code>${escapeHtml(idea.workedExample.output)}</code></pre>
        </div>
      </div>
      <div class="margin-note mt-md">
        <div class="mb-xs w-12 border-t-2 border-tertiary" aria-hidden="true"></div>
        <p class="note">${rich(idea.note)}</p>
      </div>
    </article>`;
}

function stepRailHtml(lesson, state) {
  const keys = activeSteps(lesson);
  return keys.map((key, index) => {
    const active = state.activeStep === key;
    const done = stepIsDone(state, key);
    const marker = key === 'review' ? 'W' : String(REQUIRED_STEPS.indexOf(key) + 1);
    const label = STEP_LABELS[key];
    const warm = key === 'review' ? ' <span class="font-body text-body-sm font-normal text-muted">(Warm-up)</span>' : '';
    const connector = index > 0 ? '<span class="hidden h-px w-4 bg-border sm:inline-block" aria-hidden="true"></span>' : '';
    return `${connector}
      <button type="button" class="step-button" data-step-btn="${key}" aria-current="${active ? 'step' : 'false'}" data-done="${done}">
        <span class="step-marker">${done ? CHECK_ICON : `<span aria-hidden="true">${marker}</span>`}</span>
        <span class="${active ? 'step-active-label' : ''}">${label}${warm}</span>
        <span class="sr-only">${done ? ', passed' : ''}${active ? ', current step' : ''}</span>
      </button>`;
  }).join('');
}

function outlineListHtml(course, currentSlug) {
  let number = 0;
  return course.modules.map((module, moduleIndex) => `
    <div>
      <h3 class="mb-xs font-label text-label-sm text-ink">${moduleIndex + 1}. ${escapeHtml(module.title)}</h3>
      <ol class="flex flex-col gap-xs">
        ${module.lessons.map((lesson) => {
          number += 1;
          const current = lesson.slug === currentSlug;
          return `<li>
            <a href="${lessonPath(lesson.slug)}" data-link class="flex min-h-[44px] items-center justify-between gap-sm rounded-sm px-sm py-xs font-body text-body-sm ${current ? 'border border-primary bg-primary-tint text-ink' : 'text-muted hover:bg-surface-variant hover:text-ink'}">
              <span>${number}. ${escapeHtml(lesson.title)}${current ? ' (Current)' : ''}</span>
              ${lesson.completed ? `<span class="inline-flex shrink-0 items-center gap-xs font-label text-label-sm text-success">${CHECK_ICON}Done</span>` : ''}
            </a>
          </li>`;
        }).join('')}
      </ol>
    </div>`).join('');
}

function blockedHtml(code, message, { email = '', slug }) {
  const path = lessonPath(slug);
  if (code === 'AUTH_REQUIRED') {
    return `
      <div class="mx-auto max-w-container px-md py-xl md:px-margin md:py-2xl">
        <div class="panel max-w-[680px] md:p-xl">
          <p class="font-label text-label-sm text-primary">Free account</p>
          <h1 class="mt-xs font-headline text-[30px] leading-tight text-ink sm:text-headline-lg">This lesson is part of the free course</h1>
          <p class="mt-md font-body text-body-lg text-ink">Create a free account to save your progress and keep learning.</p>
          <p class="mt-sm font-body text-body-md text-muted">All 15 lessons, exercises, and checks are free. Accounts are free and need no payment details. Lesson 1 stays open without an account.</p>
          <div class="mt-lg flex flex-wrap gap-md">
            <a href="${withNext('/signup', path)}" data-link class="btn-primary">Create free account</a>
            <a href="${withNext('/login', path)}" data-link class="btn-secondary">Log in</a>
          </div>
          <p class="mt-md font-body text-body-sm text-muted"><a class="link" href="/lessons/your-first-c-program" data-link>Try the first lesson without an account</a></p>
        </div>
      </div>`;
  }
  if (code === 'EMAIL_NOT_VERIFIED') {
    const query = new URLSearchParams();
    if (email) query.set('email', email);
    query.set('next', path);
    return `
      <div class="mx-auto max-w-container px-md py-xl md:px-margin md:py-2xl">
        <div class="panel max-w-[680px] md:p-xl">
          <p class="font-label text-label-sm text-primary">One more step</p>
          <h1 class="mt-xs font-headline text-[30px] leading-tight text-ink sm:text-headline-lg">Confirm your email before continuing</h1>
          <p class="mt-md font-body text-body-md text-muted">Enter the six-digit code we emailed you. A correct code signs you in and brings you back to this lesson.</p>
          <a href="/verify?${query.toString()}" data-link class="btn-primary mt-lg">Enter verification code</a>
        </div>
      </div>`;
  }
  if (code === 'NOT_FOUND') {
    return `
      <div class="mx-auto max-w-container px-md py-xl md:px-margin md:py-2xl">
        <div class="panel max-w-[680px] md:p-xl">
          <h1 class="font-headline text-[30px] leading-tight text-ink sm:text-headline-lg">Lesson not found</h1>
          <p class="mt-md font-body text-body-md text-muted">That lesson address does not match one of the 15 lessons. Open the course outline on the home page to pick a lesson.</p>
          <a href="/" data-link class="btn-primary mt-lg">Back to the course outline</a>
        </div>
      </div>`;
  }
  return null;
}

function apiErrorTitle(code) {
  switch (code) {
    case 'DAILY_RUN_LIMIT': return 'Daily run limit reached';
    case 'RUNNER_BUSY': return 'The code runner is busy';
    case 'RUNNER_MONTHLY_LIMIT': return 'Monthly runner allowance reached';
    case 'RUNNER_UNAVAILABLE': return 'The code runner is unavailable';
    case 'AUTH_REQUIRED': return 'Log in to keep going';
    case 'EMAIL_NOT_VERIFIED': return 'Confirm your email first';
    case 'NETWORK_ERROR': return 'Connection problem';
    default: return 'That did not work';
  }
}

async function loadLessonView(root, ctx, slug) {
  const { signal, isCurrent, session } = ctx;
  const member = isVerifiedSession(session);
  root.innerHTML = `
    <div class="mx-auto max-w-container px-md py-lg md:px-margin md:py-xl">
      <p class="font-body text-body-md text-muted" role="status">Loading lesson...</p>
    </div>`;

  let data;
  try {
    data = await apiRequest(`/api/lessons/${encodeURIComponent(slug)}`, { signal });
  } catch (error) {
    if (error?.name === 'AbortError' || !isCurrent()) return;
    const apiError = error instanceof ApiClientError ? error : new ApiClientError(0, 'NETWORK_ERROR', errorMessage(error));
    const blocked = blockedHtml(apiError.code, apiError.message, { email: session?.user?.email || '', slug });
    if (blocked) {
      root.innerHTML = blocked;
      return;
    }
    root.innerHTML = `
      <div class="mx-auto max-w-container px-md py-xl md:px-margin md:py-2xl">
        <div class="panel max-w-[680px]">
          <div class="feedback-error" role="alert">
            <p class="font-label text-label-md">We could not load this lesson.</p>
            <p class="mt-xs font-body text-body-sm text-ink">${escapeHtml(apiError.message)}</p>
          </div>
          <div class="mt-md flex flex-wrap gap-sm">
            <button type="button" data-retry class="btn-primary">Try again</button>
            <a href="/" data-link class="btn-secondary">Back to home</a>
          </div>
        </div>
      </div>`;
    root.querySelector('[data-retry]')?.addEventListener('click', () => loadLessonView(root, ctx, slug));
    return;
  }
  if (!isCurrent()) return;

  const lesson = data.lesson;
  const order = activeSteps(lesson);
  const state = {
    data,
    lesson,
    member,
    progress: { ...data.progress },
    passed: {
      predict: Boolean(data.progress?.predictPassed),
      apply: Boolean(data.progress?.codePassed),
      explain: Boolean(data.progress?.explainPassed),
    },
    reviewPassed: false,
    activeStep: lesson.review ? 'review' : 'predict',
    code: lesson.apply.starterCode,
    hintsShown: 0,
    selected: { predict: null, explain: null, review: null },
    results: { predict: null, explain: null, review: null },
    stepError: null,
    pending: null,
    output: null,
    feedback: null,
    apiError: null,
    runsRemaining: null,
    outlineCourse: null,
    outlineError: null,
  };
  if (member) {
    for (const key of ['predict', 'explain']) {
      if (state.passed[key]) state.results[key] = emptyFeedbackForPassed();
    }
  }

  document.title = `${lesson.title} - EASE-C`;
  const path = lessonPath(lesson.slug);

  root.innerHTML = `
    <div class="mx-auto max-w-container px-md py-lg md:px-margin md:py-xl">
      <div class="mb-md flex flex-wrap items-center justify-between gap-sm">
        <button type="button" id="outline-toggle" aria-expanded="false" aria-controls="outline-panel" class="btn-secondary">
          ${BOOK_ICON}
          <span>Course outline</span>
        </button>
        <p class="font-body text-body-sm text-muted">Lesson ${data.position.number} of ${data.position.total} · ${escapeHtml(data.module.title)} · about ${lesson.estimatedMinutes} min</p>
      </div>

      <section id="outline-panel" hidden aria-label="Course outline" class="panel mb-lg">
        <div class="mb-sm flex items-center justify-between gap-md">
          <h2 class="font-headline text-headline-sm text-ink">15-lesson course outline</h2>
          <button type="button" id="outline-close" aria-label="Close course outline" class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-border bg-surface px-sm text-ink hover:bg-surface-variant">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
        </div>
        <div id="outline-body" class="grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-3">
          <p class="font-body text-body-md text-muted">Loading course outline...</p>
        </div>
      </section>

      <header class="panel md:p-xl">
        <p class="font-label text-label-sm text-primary">${escapeHtml(data.module.title)}</p>
        <h1 class="mt-xs font-headline text-[30px] leading-tight text-ink sm:text-headline-md">${escapeHtml(lesson.title)}</h1>
        <p class="mt-sm max-w-prose font-body text-body-md text-muted">${escapeHtml(lesson.summary)}</p>
        <nav id="step-rail" aria-label="Lesson steps" class="mt-md flex flex-wrap items-center gap-sm border-t border-border pt-md"></nav>
      </header>

      <div id="completion-callout" class="mt-lg"></div>

      <div class="mt-lg grid grid-cols-1 items-start gap-lg lg:grid-cols-12">
        <div class="flex flex-col gap-md lg:col-span-5">
          ${ideaHtml(lesson)}
          <section id="step-panel" class="panel" aria-labelledby="step-heading"></section>
        </div>

        <aside aria-label="Practice workbench" class="panel flex flex-col gap-md lg:sticky lg:top-[84px] lg:col-span-7 lg:max-h-[calc(100vh-108px)] lg:overflow-y-auto lg:shadow-workbench">
          <div class="flex flex-wrap items-start justify-between gap-sm border-b border-border pb-sm">
            <div>
              <label for="code-editor" class="block font-label text-label-md text-ink">main.c</label>
              <p id="editor-help" class="mt-xs font-body text-body-sm text-muted">Tab moves focus. This is a plain text editor, and paste is allowed.${lesson.apply.runInput ? ' Run uses a sample input chosen by this lesson.' : ''}</p>
            </div>
            <button type="button" id="reset-code" class="btn-secondary">Reset code</button>
          </div>

          <div class="flex overflow-hidden rounded-md border border-border bg-surface focus-within:outline focus-within:outline-[3px] focus-within:outline-primary focus-within:outline-offset-2">
            <div id="line-numbers" aria-hidden="true" class="w-10 shrink-0 select-none overflow-hidden border-r border-border bg-surface-variant px-sm py-md text-right font-code text-code-md leading-[1.55] text-muted"></div>
            <textarea id="code-editor" aria-label="C code editor for main.c" aria-describedby="editor-help" rows="14" wrap="off" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" class="min-h-[300px] w-full resize-y overflow-auto whitespace-pre border-0 bg-surface p-md font-code text-code-md leading-[1.55] text-ink focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-surface-variant"></textarea>
          </div>

          <div class="flex flex-wrap items-center gap-sm">
            <button type="button" id="run-code" class="btn-secondary">Run code</button>
            <button type="button" id="check-code" class="btn-primary">Check code</button>
            <span id="runs-left" class="ml-auto font-body text-body-sm text-muted" aria-live="polite"></span>
          </div>

          <div id="workbench-feedback" aria-live="polite"></div>

          <div class="panel-quiet">
            <p class="mb-xs font-label text-label-sm text-muted">Output</p>
            <pre id="output-box" tabindex="-1" aria-live="polite" class="whitespace-pre-wrap break-words font-code text-code-md text-ink">Press Run code to see what your program prints, or Check code to test it.</pre>
          </div>

          <div class="border-t border-border pt-md">
            <div class="flex flex-wrap items-center justify-between gap-sm">
              <h2 class="font-headline text-headline-sm text-ink">Hints</h2>
              <button type="button" id="hint-btn" class="btn-secondary">Show hint</button>
            </div>
            <div id="hints" tabindex="-1" class="mt-sm flex flex-col gap-sm"></div>
            <p id="hint-count" class="mt-xs font-body text-body-sm text-muted" aria-live="polite"></p>
          </div>
        </aside>
      </div>
    </div>`;

  const el = {
    outlineToggle: root.querySelector('#outline-toggle'),
    outlinePanel: root.querySelector('#outline-panel'),
    outlineClose: root.querySelector('#outline-close'),
    outlineBody: root.querySelector('#outline-body'),
    stepRail: root.querySelector('#step-rail'),
    stepPanel: root.querySelector('#step-panel'),
    completion: root.querySelector('#completion-callout'),
    editor: root.querySelector('#code-editor'),
    lineNumbers: root.querySelector('#line-numbers'),
    resetCode: root.querySelector('#reset-code'),
    runCode: root.querySelector('#run-code'),
    checkCode: root.querySelector('#check-code'),
    runsLeft: root.querySelector('#runs-left'),
    workbenchFeedback: root.querySelector('#workbench-feedback'),
    outputBox: root.querySelector('#output-box'),
    hintBtn: root.querySelector('#hint-btn'),
    hints: root.querySelector('#hints'),
    hintCount: root.querySelector('#hint-count'),
  };

  function syncLineNumbers() {
    const count = lineCount(state.code);
    el.lineNumbers.textContent = Array.from({ length: count }, (_, index) => index + 1).join('\n');
    el.lineNumbers.scrollTop = el.editor.scrollTop;
  }

  function updateRunsLeft() {
    el.runsLeft.textContent = state.runsRemaining === null ? '' : `Runs left today: ${state.runsRemaining}`;
  }

  function updateButtons() {
    const running = state.pending === 'run';
    const checking = state.pending === 'check';
    const busy = running || checking;
    el.runCode.disabled = busy;
    el.checkCode.disabled = busy;
    el.resetCode.disabled = busy;
    el.editor.disabled = busy;
    el.runCode.textContent = running ? 'Running...' : 'Run code';
    el.checkCode.textContent = checking ? 'Checking...' : 'Check code';
  }

  function updateRail() {
    el.stepRail.innerHTML = stepRailHtml(lesson, state);
  }

  function completionHtml() {
    const requiredDone = state.passed.predict && state.passed.apply && state.passed.explain;
    if (requiredDone && state.member) {
      if (!state.progress.completed) return '';
      const next = data.nextLesson;
      const primary = next
        ? `<a href="${lessonPath(next.slug)}" data-link class="btn-primary">Next lesson: ${escapeHtml(next.title)}</a>`
        : `<a href="/dashboard" data-link class="btn-primary">Open dashboard</a>`;
      return `
        <section class="feedback-success" role="status">
          <p class="font-label text-label-md">Lesson complete: saved to your account</p>
          <p class="mt-xs font-body text-body-sm text-ink">You passed Predict, Apply, and Explain. This lesson stays complete when you come back.</p>
          <div class="mt-sm flex flex-wrap gap-sm">
            ${primary}
            <a href="/dashboard" data-link class="btn-secondary">Dashboard</a>
          </div>
        </section>`;
    }
    if (requiredDone && !state.member) {
      return `
        <section class="rounded-md border border-border bg-primary-tint p-md" role="status">
          <p class="font-label text-label-md text-ink">You finished this lesson as a guest</p>
          <p class="mt-xs max-w-prose font-body text-body-sm text-ink">Create a free account to save your progress and keep learning. Accounts are free and need no payment details. Guest progress is not saved.</p>
          <div class="mt-sm flex flex-wrap gap-sm">
            <a href="${withNext('/signup', path)}" data-link class="btn-primary">Create free account</a>
            <a href="${withNext('/login', path)}" data-link class="btn-secondary">Log in</a>
          </div>
        </section>`;
    }
    return '';
  }

  function updateCompletion() {
    el.completion.innerHTML = completionHtml();
  }

  function accountLinks() {
    return `
      <div class="mt-sm flex flex-wrap gap-sm">
        <a href="${withNext('/signup', path)}" data-link class="btn-primary">Create free account</a>
        <a href="${withNext('/login', path)}" data-link class="btn-secondary">Log in</a>
      </div>`;
  }

  function nextActionHtml(step) {
    const next = nextStepAfter(lesson, step);
    if (!next) return '';
    return `<button type="button" data-goto="${next}" class="btn-primary">${nextButtonLabel(next)}</button>`;
  }

  function conceptPanelHtml(step) {
    const def = lesson[step];
    const result = state.results[step];
    const selected = state.selected[step];
    const isReview = step === 'review';
    const source = isReview ? def.source : null;
    let context = '';
    if (isReview && source) {
      context = `<p class="mt-xs font-body text-body-sm text-muted">Warm-up from <a class="link" href="${lessonPath(source.slug)}" data-link>${escapeHtml(source.title)}</a>. This does not block lesson completion.</p>`;
    }
    const heading = `
      <div class="flex flex-wrap items-start justify-between gap-sm">
        <div>
          <p class="font-label text-label-sm text-primary">${isReview ? 'Optional warm-up' : 'Check your understanding'}</p>
          <h2 id="step-heading" tabindex="-1" class="mt-xs font-headline text-headline-sm text-ink">${STEP_TITLES[step]}</h2>
        </div>
      </div>
      ${context}`;

    if (result?.passed) {
      const back = isReview && source
        ? `<p class="font-body text-body-sm text-ink">If this felt shaky, <a class="link" href="${lessonPath(source.slug)}" data-link>revisit ${escapeHtml(source.title)}</a>.</p>`
        : '';
      return `
        <article>
          ${heading}
          <p class="mt-md max-w-prose font-body text-body-md text-ink">${rich(def.question)}</p>
          <div class="feedback-success mt-md" role="status">
            <p class="font-label text-label-md">Correct</p>
            <p class="mt-xs font-body text-body-sm text-ink">${rich(result.feedback)}</p>
          </div>
          ${back ? `<div class="mt-sm">${back}</div>` : ''}
          <div class="mt-md">${nextActionHtml(step)}</div>
        </article>`;
    }

    const options = def.options.map((option) => {
      const id = `${step}-${option.id}`;
      return `
        <label class="choice-row" for="${escapeHtml(id)}">
          <input type="radio" id="${escapeHtml(id)}" name="${step}-choice" value="${escapeHtml(option.id)}" ${selected === option.id ? 'checked' : ''} />
          <span class="font-body text-body-md text-ink">${inline(option.label)}</span>
        </label>`;
    }).join('');

    const failed = result && !result.passed ? `
      <div class="feedback-error mt-md" role="alert">
        <p class="font-label text-label-md">Not quite yet</p>
        <p class="mt-xs font-body text-body-sm text-ink">${rich(result.feedback)}</p>
        ${isReview && source ? `<p class="mt-xs font-body text-body-sm text-ink"><a class="link text-accent-text" href="${lessonPath(source.slug)}" data-link>Revisit ${escapeHtml(source.title)}</a></p>` : ''}
      </div>` : '';

    const error = state.stepError ? `
      <div class="feedback-error mt-md" role="alert">
        <p class="font-body text-body-sm text-ink">${escapeHtml(state.stepError.message)}</p>
        ${state.stepError.code === 'AUTH_REQUIRED' ? `<p class="mt-xs font-body text-body-sm"><a class="link text-primary" href="${withNext('/login', path)}" data-link>Log in</a></p>` : ''}
      </div>` : '';

    return `
      <article>
        ${heading}
        <p class="mt-md max-w-prose font-body text-body-md text-ink">${rich(def.question)}</p>
        <form class="mt-md" novalidate>
          <div class="flex flex-col gap-sm" role="radiogroup" aria-label="${isReview ? 'Review question choices' : 'Answer choices'}" aria-describedby="step-form-error">
            ${options}
          </div>
          ${failed}
          ${error}
          <p id="step-form-error" class="field-error" hidden></p>
          <div class="mt-md flex flex-wrap items-center gap-sm">
            <button type="submit" class="btn-primary">${isReview ? 'Check warm-up' : step === 'predict' ? 'Check prediction' : 'Check explanation'}</button>
            ${isReview ? '<button type="button" data-goto="predict" class="btn-quiet">Skip to Predict</button>' : ''}
          </div>
        </form>
      </article>`;
  }

  function applyPanelHtml() {
    const apply = lesson.apply;
    const heading = `
      <p class="font-label text-label-sm text-primary">${state.passed.apply ? 'Practice passed' : 'Check your understanding'}</p>
      <h2 id="step-heading" tabindex="-1" class="mt-xs font-headline text-headline-sm text-ink">Step 2: Apply</h2>`;
    if (state.passed.apply) {
      const lastFeedback = state.feedback?.kind === 'check' && state.feedback.result.passed ? state.feedback.result : null;
      const testCount = lastFeedback ? lastFeedback.tests.length : (data.sampleTests?.length || 0);
      return `
        <article>
          ${heading}
          <div class="feedback-success mt-md" role="status">
            <p class="font-label text-label-md">Code checks passed</p>
            <p class="mt-xs font-body text-body-sm text-ink">${lastFeedback ? `Your program passed all ${testCount} tests for this lesson.` : 'Your saved progress shows that your code passed the tests for this lesson.'} Your work stays in the editor if you want to keep experimenting.</p>
          </div>
          <div class="mt-md">${nextActionHtml('apply')}</div>
        </article>`;
    }
    return `
      <article>
        ${heading}
        <div class="mt-md max-w-prose font-body text-body-md text-ink">${rich(apply.prompt)}</div>
        <p class="mt-md font-body text-body-sm text-muted">Edit <code>main.c</code> in the workbench. Use <strong>Run code</strong> to inspect the output, then <strong>Check code</strong> to test your program against several inputs, including unseen ones.</p>
      </article>`;
  }

  function renderStep() {
    const step = state.activeStep;
    el.stepPanel.innerHTML = step === 'apply' ? applyPanelHtml() : conceptPanelHtml(step);
    updateRail();

    if (step === 'apply') return;
    const form = el.stepPanel.querySelector('form');
    if (!form) return;
    form.addEventListener('change', (event) => {
      if (event.target?.name === `${step}-choice`) {
        state.selected[step] = event.target.value;
      }
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const choice = form.querySelector(`input[name="${step}-choice"]:checked`)?.value || null;
      const inlineError = form.querySelector('#step-form-error');
      if (!choice) {
        inlineError.textContent = 'Choose an answer first.';
        inlineError.hidden = false;
        form.querySelector(`input[name="${step}-choice"]`)?.focus();
        return;
      }
      inlineError.hidden = true;
      submitStep(step, choice, form);
    });
  }

  async function submitStep(step, choice, form) {
    if (state.pending) return;
    state.selected[step] = choice;
    state.pending = step;
    state.stepError = null;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = 'Checking...';
    try {
      const response = await apiRequest(`/api/lessons/${encodeURIComponent(lesson.slug)}/steps/${step}`, {
        method: 'POST',
        body: { answer: choice },
        signal,
      });
      if (!isCurrent()) return;
      state.pending = null;
      state.stepError = null;
      mergeProgress(state, response.progress);
      state.results[step] = { passed: Boolean(response.passed), feedback: response.feedback };
      if (response.passed) {
        if (step === 'review') state.reviewPassed = true;
        else state.passed[step] = true;
      }
      renderStep();
      updateCompletion();
      const heading = el.stepPanel.querySelector('#step-heading');
      heading?.focus({ preventScroll: true });
    } catch (error) {
      if (error?.name === 'AbortError' || !isCurrent()) return;
      state.pending = null;
      const apiError = error instanceof ApiClientError ? error : new ApiClientError(0, 'NETWORK_ERROR', errorMessage(error));
      state.stepError = { message: apiError.message, code: apiError.code };
      renderStep();
    }
  }

  function setActiveStep(step, { focus = true } = {}) {
    if (!activeSteps(lesson).includes(step)) return;
    state.activeStep = step;
    state.stepError = null;
    renderStep();
    if (focus) el.stepPanel.querySelector('#step-heading')?.focus({ preventScroll: false });
  }

  function renderHints() {
    const hints = lesson.apply.hints || [];
    el.hints.innerHTML = hints.slice(0, state.hintsShown).map((hint, index) => `
      <p class="note self-start">Hint ${index + 1}: ${rich(hint)}</p>`).join('');
    el.hintBtn.hidden = state.hintsShown >= hints.length;
    el.hintBtn.textContent = state.hintsShown === 0 ? 'Show hint' : 'Show next hint';
    el.hintCount.textContent = hints.length === 0
      ? 'No hints for this lesson.'
      : state.hintsShown >= hints.length
        ? `All ${hints.length} hints shown.`
        : `${state.hintsShown} of ${hints.length} hints shown.`;
  }

  function runOutputText(result) {
    const parts = [];
    if (result.kind === 'timeout') parts.push('Time limit reached (5 seconds).');
    if (result.kind === 'output_limit') parts.push('Output limit reached. The program was stopped after printing too much.');
    const stdout = typeof result.stdout === 'string' ? result.stdout.replace(/\n+$/, '') : '';
    const stderr = typeof result.stderr === 'string' ? result.stderr.replace(/\n+$/, '') : '';
    if (stdout) parts.push(stdout);
    if (stderr) parts.push(stderr);
    if (result.kind === 'ok' && !stdout && !stderr) parts.push('(no output)');
    if (result.kind === 'error' && !stderr) {
      parts.push(result.exitCode !== null && result.exitCode !== undefined ? `The program exited with code ${result.exitCode}.` : 'The program stopped with an error.');
    }
    return parts.join('\n\n') || 'The program produced no output.';
  }

  function checkOutputText(result) {
    if (result.compilerMessage) return result.compilerMessage.replace(/\n+$/, '');
    if (result.passed) return `All ${result.tests.length} tests passed.`;
    const failed = result.tests.find((test) => !test.passed);
    if (!failed) return 'The checks did not pass. Review the feedback above.';
    if (failed.hidden) return 'An unseen test did not pass. Its input and expected output stay hidden.';
    return `Sample test ${failed.index + 1} did not pass. Review expected and actual output in the feedback above.`;
  }

  function renderOutput() {
    if (!state.output) {
      el.outputBox.textContent = 'Press Run code to see what your program prints, or Check code to test it.';
      return;
    }
    el.outputBox.textContent = state.output.kind === 'run'
      ? runOutputText(state.output.result)
      : checkOutputText(state.output.result);
  }

  function testDetailsHtml(result) {
    if (!Array.isArray(result.tests) || result.tests.length === 0) return '';
    const items = result.tests.map((test) => {
      if (test.hidden) {
        return test.passed
          ? `<li class="font-body text-body-sm text-ink">Unseen test: Passed.</li>`
          : `<li class="rounded-sm border border-border bg-surface p-sm">
               <p class="font-label text-label-sm text-error">Unseen test: Did not pass</p>
               <p class="mt-xs font-body text-body-sm text-ink">Its input and expected output stay hidden. Make sure your code handles every valid input, not only the samples.</p>
             </li>`;
      }
      if (test.passed) {
        return `<li class="font-body text-body-sm text-ink">Sample test ${test.index + 1}: Passed.</li>`;
      }
      return `
        <li class="rounded-sm border border-border bg-surface p-sm">
          <p class="font-label text-label-sm text-error">Sample test ${test.index + 1}: Did not pass</p>
          <dl class="mt-sm grid grid-cols-1 gap-sm sm:grid-cols-2">
            <div class="sm:col-span-2">
              <dt class="font-label text-label-sm text-muted">Input</dt>
              <dd><pre class="mt-xs whitespace-pre-wrap break-words rounded-xs border border-border bg-surface-variant p-sm font-code text-code-sm text-ink">${escapeHtml(test.input || '(empty)')}</pre></dd>
            </div>
            <div>
              <dt class="font-label text-label-sm text-muted">Expected output</dt>
              <dd><pre class="mt-xs whitespace-pre-wrap break-words rounded-xs border border-border bg-surface-variant p-sm font-code text-code-sm text-ink">${escapeHtml(test.expectedOutput || '(empty)')}</pre></dd>
            </div>
            <div>
              <dt class="font-label text-label-sm text-error">Actual output</dt>
              <dd><pre class="mt-xs whitespace-pre-wrap break-words rounded-xs border border-error bg-surface p-sm font-code text-code-sm text-ink">${escapeHtml(test.actualOutput || '(no output)')}</pre></dd>
            </div>
            ${test.stderr ? `<div class="sm:col-span-2">
              <dt class="font-label text-label-sm text-muted">Error output</dt>
              <dd><pre class="mt-xs whitespace-pre-wrap break-words rounded-xs border border-border bg-surface-variant p-sm font-code text-code-sm text-ink">${escapeHtml(test.stderr)}</pre></dd>
            </div>` : ''}
          </dl>
        </li>`;
    }).join('');
    return `<ul class="mt-sm flex flex-col gap-sm">${items}</ul>`;
  }

  function checkFeedbackHtml(result) {
    if (result.passed) {
      return `
        <div class="feedback-success" tabindex="-1" role="status">
          <p class="font-label text-label-md">Checks passed</p>
          <p class="mt-xs font-body text-body-sm text-ink">Your code passed all ${result.tests.length} tests, including the unseen ones.${state.member ? ' This step is saved to your account.' : ''}</p>
        </div>`;
    }
    const copy = FAILURE_COPY[result.failureKind] || {
      title: 'A test did not pass',
      text: 'Your code is still in the editor. Read the feedback, adjust your program, and check again.',
    };
    const tip = result.failureKind === 'compile_error' && result.tip ? `
      <div class="margin-note mt-sm">
        <div class="mb-xs w-12 border-t-2 border-tertiary" aria-hidden="true"></div>
        <p class="note">Tip: ${rich(result.tip)}</p>
      </div>` : '';
    return `
      <div class="feedback-error" tabindex="-1" role="alert">
        <p class="font-label text-label-md">${escapeHtml(copy.title)}</p>
        <p class="mt-xs font-body text-body-sm text-ink">${copy.text}</p>
        ${tip}
        ${testDetailsHtml(result)}
      </div>`;
  }

  function workbenchErrorHtml(error) {
    const guestLimit = error.code === 'DAILY_RUN_LIMIT' && !state.member;
    const resetNote = error.resetAt ? `<p class="mt-xs font-body text-body-sm text-ink">Runs reset at 00:00 UTC. Next reset: ${escapeHtml(new Date(error.resetAt).toLocaleString())}.</p>` : '';
    const retryNote = error.code === 'RUNNER_BUSY' && error.retryAfter != null
      ? `<p class="mt-xs font-body text-body-sm text-ink">You can try again in about ${escapeHtml(String(error.retryAfter))} seconds.</p>`
      : '';
    const authLinks = error.code === 'AUTH_REQUIRED'
      ? `<div class="mt-sm flex flex-wrap gap-sm"><a href="${withNext('/login', path)}" data-link class="btn-secondary">Log in</a><a href="${withNext('/signup', path)}" data-link class="btn-secondary">Create free account</a></div>`
      : '';
    return `
      <div class="feedback-error" tabindex="-1" role="alert">
        <p class="font-label text-label-md">${apiErrorTitle(error.code)}</p>
        <p class="mt-xs font-body text-body-sm text-ink">${escapeHtml(error.message)}</p>
        ${resetNote}
        ${retryNote}
        ${guestLimit ? `<p class="mt-xs font-body text-body-sm text-ink">Accounts are free and need no payment details.</p>${accountLinks()}` : ''}
        ${authLinks}
      </div>`;
  }

  function renderFeedback({ focus = false } = {}) {
    let html = '';
    if (state.apiError) html = workbenchErrorHtml(state.apiError);
    else if (state.feedback?.kind === 'check') html = checkFeedbackHtml(state.feedback.result);
    el.workbenchFeedback.innerHTML = html;
    if (focus) el.workbenchFeedback.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
  }

  function apiErrorFrom(error) {
    if (error instanceof ApiClientError) {
      return { code: error.code, message: error.message, resetAt: error.resetAt, retryAfter: error.retryAfter };
    }
    return { code: 'UNKNOWN', message: errorMessage(error), resetAt: null, retryAfter: null };
  }

  async function handleRun() {
    if (state.pending) return;
    state.pending = 'run';
    state.apiError = null;
    updateButtons();
    try {
      const result = await apiRequest(`/api/lessons/${encodeURIComponent(lesson.slug)}/run`, {
        method: 'POST',
        body: { code: state.code, input: lesson.apply.runInput || '' },
        signal,
      });
      if (!isCurrent()) return;
      state.pending = null;
      state.output = { kind: 'run', result };
      state.feedback = null;
      if (Number.isInteger(result.runsRemaining)) state.runsRemaining = result.runsRemaining;
      updateButtons();
      updateRunsLeft();
      renderFeedback();
      renderOutput();
    } catch (error) {
      if (error?.name === 'AbortError' || !isCurrent()) return;
      state.pending = null;
      state.apiError = apiErrorFrom(error);
      updateButtons();
      renderFeedback({ focus: true });
    }
  }

  async function handleCheck() {
    if (state.pending) return;
    state.pending = 'check';
    state.apiError = null;
    updateButtons();
    try {
      const result = await apiRequest(`/api/lessons/${encodeURIComponent(lesson.slug)}/check`, {
        method: 'POST',
        body: { code: state.code },
        signal,
      });
      if (!isCurrent()) return;
      state.pending = null;
      mergeProgress(state, result.progress);
      if (result.passed) state.passed.apply = true;
      state.output = { kind: 'check', result };
      state.feedback = { kind: 'check', result };
      if (Number.isInteger(result.runsRemaining)) state.runsRemaining = result.runsRemaining;
      updateButtons();
      updateRunsLeft();
      renderFeedback({ focus: true });
      renderOutput();
      updateCompletion();
      updateRail();
      if (state.activeStep === 'apply') renderStep();
    } catch (error) {
      if (error?.name === 'AbortError' || !isCurrent()) return;
      state.pending = null;
      state.apiError = apiErrorFrom(error);
      updateButtons();
      renderFeedback({ focus: true });
    }
  }

  function resetCode() {
    if (state.pending) return;
    state.code = lesson.apply.starterCode;
    state.output = null;
    state.feedback = null;
    state.apiError = null;
    el.editor.value = state.code;
    syncLineNumbers();
    renderOutput();
    renderFeedback();
    updateButtons();
    el.editor.focus();
  }

  function setOutline(open) {
    el.outlinePanel.hidden = !open;
    el.outlineToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function renderOutline() {
    if (state.outlineCourse) {
      el.outlineBody.innerHTML = outlineListHtml(state.outlineCourse, lesson.slug);
    } else if (state.outlineError) {
      el.outlineBody.innerHTML = `
        <div class="sm:col-span-2 lg:col-span-3">
          <p class="font-body text-body-sm text-error">${escapeHtml(state.outlineError)}</p>
          <button type="button" id="outline-retry" class="btn-secondary mt-sm">Try again</button>
        </div>`;
      el.outlineBody.querySelector('#outline-retry')?.addEventListener('click', loadOutline);
    }
  }

  async function loadOutline() {
    state.outlineError = null;
    el.outlineBody.innerHTML = '<p class="font-body text-body-md text-muted">Loading course outline...</p>';
    try {
      const course = await apiRequest('/api/course', { signal });
      if (!isCurrent()) return;
      state.outlineCourse = course;
      state.outlineError = null;
      renderOutline();
    } catch (error) {
      if (error?.name === 'AbortError' || !isCurrent()) return;
      state.outlineError = errorMessage(error, 'The course outline is unavailable right now.');
      renderOutline();
    }
  }

  el.editor.value = state.code;
  syncLineNumbers();
  updateRail();
  renderStep();
  renderHints();
  renderOutput();
  renderFeedback();
  updateButtons();
  updateRunsLeft();
  updateCompletion();
  loadOutline();

  el.stepRail.addEventListener('click', (event) => {
    const button = event.target.closest('[data-step-btn]');
    if (!button) return;
    setActiveStep(button.dataset.stepBtn);
  });

  el.stepPanel.addEventListener('click', (event) => {
    const goto = event.target.closest('[data-goto]');
    if (goto) setActiveStep(goto.dataset.goto);
  });


  el.editor.addEventListener('input', () => {
    state.code = el.editor.value;
    syncLineNumbers();
  });
  el.editor.addEventListener('scroll', () => {
    el.lineNumbers.scrollTop = el.editor.scrollTop;
  });
  el.runCode.addEventListener('click', handleRun);
  el.checkCode.addEventListener('click', handleCheck);
  el.resetCode.addEventListener('click', resetCode);
  el.hintBtn.addEventListener('click', () => {
    const total = (lesson.apply.hints || []).length;
    if (state.hintsShown >= total) return;
    state.hintsShown += 1;
    renderHints();
    if (state.hintsShown >= total) el.hints.focus({ preventScroll: true });
  });

  el.outlineToggle.addEventListener('click', () => setOutline(el.outlinePanel.hidden));
  el.outlineClose.addEventListener('click', () => {
    setOutline(false);
    el.outlineToggle.focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !el.outlinePanel.hidden) {
      setOutline(false);
      el.outlineToggle.focus();
    }
  }, { signal });
}

export async function mountLesson(root, ctx, { slug }) {
  await loadLessonView(root, ctx, slug);
}
