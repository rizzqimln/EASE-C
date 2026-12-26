import '@fontsource/fraunces/500-italic.css';
import '@fontsource/fraunces/600.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import './styles.css';

import { supabase, authConfigured } from './lib/supabase.js';
import { escapeHtml } from './lib/html.js';
import { headerHtml, footerHtml, mountHeader } from './components/header.js';
import { mountLanding } from './views/landing.js';
import { mountLesson } from './views/lesson.js';
import { mountDashboard } from './views/dashboard.js';
import { mountSignup, mountLogin, mountVerify, mountReset } from './views/auth.js';

let session = null;
let authReady = false;
let recoveryMode = hasRecoveryParams();
let suppressAuthRender = false;
let renderId = 0;
let activeController = null;

function hasRecoveryParams() {
  if (typeof window === 'undefined') return false;
  const query = new URLSearchParams(window.location.search);
  if (query.get('type') === 'recovery') return true;
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return hash.get('type') === 'recovery';
}

function normalizedPath() {
  const raw = window.location.pathname || '/';
  return raw.length > 1 ? raw.replace(/\/+$/, '') : '/';
}

const ROUTE_TITLES = {
  landing: 'EASE-C: Learn C one calm step at a time',
  signup: 'Create your free account - EASE-C',
  login: 'Log in - EASE-C',
  verify: 'Confirm your email - EASE-C',
  reset: 'Reset your password - EASE-C',
  dashboard: 'Your dashboard - EASE-C',
  lesson: 'Lesson - EASE-C',
};

function resolveRoute(path) {
  if (path === '/') return { name: 'landing' };
  if (path === '/signup') return { name: 'signup' };
  if (path === '/login') return { name: 'login' };
  if (path === '/verify') return { name: 'verify' };
  if (path === '/reset') return { name: 'reset' };
  if (path === '/dashboard') return { name: 'dashboard' };
  const match = /^\/lessons\/([^/]+)$/.exec(path);
  if (match) {
    try {
      return { name: 'lesson', slug: decodeURIComponent(match[1]) };
    } catch {
      return { name: 'landing', fallback: true };
    }
  }
  return { name: 'landing', fallback: true };
}

function showUnexpectedError(main, controller, onRetry) {
  main.innerHTML = `
    <div class="mx-auto max-w-container px-md py-xl md:px-margin">
      <div class="panel max-w-[680px]">
        <div class="feedback-error" role="alert">
          <p class="font-label text-label-md">Something went wrong on this page.</p>
          <p class="mt-xs font-body text-body-sm text-ink">Try loading it again. Your saved progress is safe.</p>
        </div>
        <button type="button" data-retry class="btn-primary mt-md">Try again</button>
      </div>
    </div>`;
  main.querySelector('[data-retry]')?.addEventListener('click', onRetry, { signal: controller.signal });
}

async function render({ focus = false } = {}) {
  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  const id = ++renderId;

  let path = normalizedPath();
  let route = resolveRoute(path);
  if (route.fallback) {
    window.history.replaceState({}, '', '/');
    path = '/';
    route = resolveRoute(path);
  }

  document.title = ROUTE_TITLES[route.name] || ROUTE_TITLES.landing;
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="flex min-h-screen flex-col">
      ${headerHtml({ path, session })}
      <main id="main" tabindex="-1" class="flex-1"></main>
      ${footerHtml({ session })}
    </div>`;

  const main = app.querySelector('#main');
  const ctx = {
    session,
    signal: controller.signal,
    navigate,
    isCurrent: () => id === renderId && !controller.signal.aborted,
    setSession(nextSession) {
      session = nextSession ?? null;
    },
    setRecovery(value) {
      recoveryMode = Boolean(value);
    },
  };

  mountHeader({
    signal: controller.signal,
    onLogout: handleLogout,
  });

  try {
    switch (route.name) {
      case 'lesson':
        if (!route.slug) {
          navigate('/', { replace: true });
          return;
        }
        await mountLesson(main, ctx, { slug: route.slug });
        break;
      case 'signup':
        mountSignup(main, ctx);
        break;
      case 'login':
        mountLogin(main, ctx, { session });
        break;
      case 'verify':
        mountVerify(main, ctx, { session });
        break;
      case 'reset':
        mountReset(main, ctx, { session, recovery: recoveryMode });
        break;
      case 'dashboard':
        await mountDashboard(main, ctx);
        break;
      default:
        await mountLanding(main, ctx);
    }
  } catch (error) {
    if (error?.name === 'AbortError' || id !== renderId) return;
    showUnexpectedError(main, controller, () => render());
  }

  if (id === renderId) {
    if (focus) {
      main.focus({ preventScroll: true });
      window.scrollTo({ top: 0, left: 0 });
    }
    const hash = window.location.hash;
    if (hash && hash.length > 1) {
      let target = null;
      try {
        target = document.getElementById(decodeURIComponent(hash.slice(1)));
      } catch {
        target = null;
      }
      target?.scrollIntoView({ block: 'start' });
    }
  }
}

function navigate(href, { replace = false, focus = true } = {}) {
  let url;
  try {
    url = new URL(href, window.location.origin);
  } catch {
    return;
  }
  if (url.origin !== window.location.origin) {
    window.location.assign(url.href);
    return;
  }
  let pathname = url.pathname;
  if (pathname.length > 1) pathname = pathname.replace(/\/+$/, '');
  const nextUrl = `${pathname}${url.search}${url.hash}`;
  if (replace) window.history.replaceState({}, '', nextUrl);
  else window.history.pushState({}, '', nextUrl);
  render({ focus: !url.hash });
}

async function handleLogout() {
  suppressAuthRender = true;
  try {
    if (supabase) await supabase.auth.signOut();
  } catch {
    // Clear the local view even when the network is unavailable.
  }
  suppressAuthRender = false;
  session = null;
  recoveryMode = false;
  navigate('/', { replace: true });
}

document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const anchor = event.target.closest('a[data-link]');
  if (!anchor) return;
  const href = anchor.getAttribute('href');
  if (!href) return;
  let url;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return;
  }
  if (url.origin !== window.location.origin) return;
  event.preventDefault();
  if (anchor.target === '_blank') {
    window.open(url.href, '_blank', 'noopener');
    return;
  }
  navigate(url.href);
});

window.addEventListener('popstate', () => {
  render({ focus: false });
});

async function init() {
  if (authConfigured && supabase) {
    supabase.auth.onAuthStateChange((event, newSession) => {
      const previous = session;
      session = newSession ?? null;
      if (event === 'PASSWORD_RECOVERY') recoveryMode = true;
      if (event === 'SIGNED_OUT') recoveryMode = false;
      if (!authReady || suppressAuthRender) return;
      const path = normalizedPath();
      const authRoute = ['/login', '/signup', '/verify', '/reset'].includes(path);
      if (authRoute) return;
      if (event === 'SIGNED_OUT') render({ focus: false });
      else if (event === 'SIGNED_IN' && !previous) render({ focus: false });
    });
    try {
      const { data } = await supabase.auth.getSession();
      session = data?.session ?? null;
    } catch {
      session = null;
    }
  }
  authReady = true;
  if (hasRecoveryParams()) recoveryMode = true;
  await render();
}

init().catch(() => {
  const app = document.getElementById('app');
  app.innerHTML = `<div class="mx-auto max-w-container px-md py-xl"><div class="panel"><div class="feedback-error" role="alert"><p class="font-label text-label-md">EASE-C could not start.</p><p class="mt-xs font-body text-body-sm text-ink">Reload the page to try again.</p></div></div></div>`;
});
