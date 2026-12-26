import { escapeHtml } from '../lib/html.js';
import { isVerifiedSession, displayEmail } from '../lib/session.js';
import { withNext } from '../lib/next.js';
import { FIRST_LESSON_PATH } from '../lib/constants.js';

const MENU_ICON = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>`;
const CLOSE_ICON = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

function navCurrent(path, target) {
  return path === target ? ' aria-current="page"' : '';
}

function navClass(base, path, target) {
  return path === target ? `${base} bg-surface-variant text-ink` : base;
}

export function headerHtml({ path, session }) {
  const member = isVerifiedSession(session);
  const onFirstLesson = path === FIRST_LESSON_PATH;
  const next = path.startsWith('/lessons/') || path === '/dashboard' ? path : '/dashboard';
  const loginHref = withNext('/login', next);
  const signupHref = withNext('/signup', next);

  const desktopNav = member
    ? `
      <nav aria-label="Primary navigation" class="hidden items-center gap-sm md:flex">
        <a href="/dashboard" data-link data-nav="dashboard"${navCurrent(path, '/dashboard')} class="${navClass('btn-quiet', path, '/dashboard')}">Dashboard</a>
        <button type="button" data-logout class="btn-secondary">Log out</button>
      </nav>`
    : `
      <nav aria-label="Primary navigation" class="hidden items-center gap-sm md:flex">
        <a href="${loginHref}" data-link data-nav="login"${navCurrent(path, '/login')} class="${navClass('btn-quiet', path, '/login')}">Log in</a>
        <a href="${signupHref}" data-link data-nav="signup"${navCurrent(path, '/signup')} class="${navClass('btn-secondary', path, '/signup')}">Create account</a>
        ${onFirstLesson ? '' : `<a href="${FIRST_LESSON_PATH}" data-link class="btn-primary">Try the first lesson</a>`}
      </nav>`;

  const mobileNav = member
    ? `
        <a href="/dashboard" data-link${navCurrent(path, '/dashboard')} class="btn-primary">Dashboard</a>
        <button type="button" data-logout class="btn-secondary">Log out</button>`
    : `
        ${onFirstLesson ? '' : `<a href="${FIRST_LESSON_PATH}" data-link class="btn-primary">Try the first lesson</a>`}
        <a href="${signupHref}" data-link${navCurrent(path, '/signup')} class="btn-secondary">Create account</a>
        <a href="${loginHref}" data-link${navCurrent(path, '/login')} class="btn-quiet justify-start px-md">Log in</a>`;

  const accountLine = member
    ? `<p class="hidden font-body text-body-sm text-muted lg:block">${escapeHtml(displayEmail(session))}</p>`
    : '';

  return `
  <header class="sticky top-0 z-30 border-b border-border bg-surface">
    <div class="mx-auto flex min-h-[68px] max-w-container items-center justify-between gap-md px-md md:px-margin">
      <a href="/" data-link class="rounded-sm py-xs font-headline text-headline-sm text-ink" aria-label="EASE-C home">EASE-C</a>
      <div class="flex items-center gap-md">
        ${accountLine}
        ${desktopNav}
        <button type="button" id="mobile-menu-btn" aria-label="Open navigation menu" aria-expanded="false" aria-controls="mobile-menu" class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-border bg-surface p-sm text-ink hover:bg-surface-variant md:hidden">
          ${MENU_ICON}
        </button>
      </div>
    </div>
    <nav id="mobile-menu" aria-label="Mobile navigation" hidden class="flex flex-col gap-sm border-t border-border bg-surface px-md py-md md:hidden">
      ${mobileNav}
    </nav>
  </header>`;
}

export function footerHtml({ session } = {}) {
  const member = isVerifiedSession(session);
  const links = member
    ? `
        <a href="/dashboard" data-link class="link">Dashboard</a>
        <a href="/#course-outline" data-link class="link text-secondary hover:text-ink">Course outline</a>`
    : `
        <a href="${FIRST_LESSON_PATH}" data-link class="link">Try the first lesson</a>
        <a href="/signup" data-link class="link text-secondary hover:text-ink">Create account</a>
        <a href="/login" data-link class="link text-secondary hover:text-ink">Log in</a>`;
  return `
  <footer class="border-t border-border bg-surface">
    <div class="mx-auto flex max-w-container flex-col gap-md px-md py-lg sm:flex-row sm:items-center sm:justify-between md:px-margin">
      <div>
        <span class="font-headline text-headline-sm text-ink">EASE-C</span>
        <p class="mt-xs max-w-prose font-body text-body-sm text-muted">Free browser-based C workbook. All 15 lessons are free; accounts need no payment details.</p>
      </div>
      <nav aria-label="Footer navigation" class="flex flex-wrap items-center gap-md">
        ${links}
      </nav>
    </div>
  </footer>`;
}

export function mountHeader({ onLogout, signal }) {
  const btn = document.getElementById('mobile-menu-btn');
  const menu = document.getElementById('mobile-menu');
  if (btn && menu) {
    const iconOpen = btn.innerHTML;
    const setOpen = (open) => {
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
      btn.innerHTML = open ? CLOSE_ICON : iconOpen;
    };
    btn.addEventListener('click', () => setOpen(menu.hidden), { signal });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !menu.hidden) {
        setOpen(false);
        btn.focus();
      }
    }, { signal });
  }
  document.querySelectorAll('[data-logout]').forEach((button) => {
    button.addEventListener('click', onLogout, { signal });
  });
}
