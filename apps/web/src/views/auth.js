import { supabase, authConfigured } from '../lib/supabase.js';
import { authErrorMessage, emailLooksValid } from '../lib/authMessages.js';
import { nextFromUrl, safeNextPath, withNext } from '../lib/next.js';
import { isVerifiedSession } from '../lib/session.js';
import { escapeHtml } from '../lib/html.js';
import { FIRST_LESSON_PATH } from '../lib/constants.js';

function authShell({ title, intro, body, note = '' }) {
  return `
    <div class="mx-auto max-w-[520px] px-md py-xl md:py-3xl">
      <div class="panel md:p-xl">
        <p class="mb-xs font-label text-label-sm text-primary">Free account · no payment details</p>
        <h1 class="font-headline text-[28px] leading-tight text-ink sm:text-headline-md">${escapeHtml(title)}</h1>
        <p class="mt-sm font-body text-body-md text-muted">${intro}</p>
        ${body}
        ${note}
      </div>
    </div>`;
}

function unavailableHtml() {
  return `
    <div class="feedback-error" role="alert">
      <p class="font-label text-label-md">Accounts are not connected in this preview.</p>
      <p class="mt-xs font-body text-body-sm text-ink">You can still try the first lesson without an account.</p>
      <a href="${FIRST_LESSON_PATH}" data-link class="btn-secondary mt-md">Try the first lesson</a>
    </div>`;
}

function showError(form, message) {
  const box = form.querySelector('[data-form-error]');
  if (!box) return;
  box.textContent = message;
  box.hidden = !message;
}

function setBusy(form, busy, busyLabel) {
  const button = form.querySelector('button[type="submit"]');
  if (!button) return;
  if (!button.dataset.label) button.dataset.label = button.textContent;
  button.disabled = busy;
  button.textContent = busy ? busyLabel : button.dataset.label;
  form.setAttribute('aria-busy', busy ? 'true' : 'false');
}

function errorBoxHtml() {
  return `<div data-form-error role="alert" hidden class="feedback-error font-body text-body-sm"></div>`;
}

function navigateTo(ctx, path, options) {
  ctx.navigate(safeNextPath(path, '/dashboard'), options);
}

export function mountSignup(root, ctx) {
  if (!authConfigured) {
    root.innerHTML = `<div class="mx-auto max-w-[520px] px-md py-xl md:py-3xl"><div class="panel">${unavailableHtml()}</div></div>`;
    return;
  }
  const next = nextFromUrl(window.location, '/dashboard');
  const loginHref = withNext('/login', next);

  root.innerHTML = authShell({
    title: 'Create your free account',
    intro: 'Save your finished lessons and keep learning on any device. All you need is an email and a password.',
    body: `
      <form id="signup-form" class="mt-lg flex flex-col gap-md" novalidate>
        ${errorBoxHtml()}
        <div>
          <label class="field-label" for="signup-email">Email</label>
          <input class="field" id="signup-email" name="email" type="email" autocomplete="email" required aria-describedby="signup-email-error" />
          <p class="field-error" id="signup-email-error" hidden></p>
        </div>
        <div>
          <label class="field-label" for="signup-password">Password</label>
          <input class="field" id="signup-password" name="password" type="password" autocomplete="new-password" minlength="10" required aria-describedby="signup-password-help signup-password-error" />
          <p class="field-help" id="signup-password-help">At least 10 characters. Accounts are free and need no payment details.</p>
          <p class="field-error" id="signup-password-error" hidden></p>
        </div>
        <button type="submit" class="btn-primary">Create free account</button>
        <p class="font-body text-body-sm text-muted">Already have an account? <a class="link" href="${loginHref}" data-link>Log in</a></p>
      </form>`,
  });

  const form = root.querySelector('#signup-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showError(form, '');
    const email = form.email.value.trim();
    const password = form.password.value;
    const emailError = form.querySelector('#signup-email-error');
    const passwordError = form.querySelector('#signup-password-error');
    emailError.hidden = true;
    passwordError.hidden = true;
    form.email.setAttribute('aria-invalid', 'false');
    form.password.setAttribute('aria-invalid', 'false');

    let valid = true;
    if (!emailLooksValid(email)) {
      emailError.textContent = 'Enter a valid email address, such as name@example.com.';
      emailError.hidden = false;
      form.email.setAttribute('aria-invalid', 'true');
      valid = false;
    }
    if (password.length < 10) {
      passwordError.textContent = 'Use at least 10 characters for your password.';
      passwordError.hidden = false;
      form.password.setAttribute('aria-invalid', 'true');
      valid = false;
    }
    if (!valid) {
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }

    setBusy(form, true, 'Creating account...');
    try {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      if (data.session?.user?.email_confirmed_at) {
        ctx.setSession?.(data.session);
        navigateTo(ctx, next, { replace: true });
      } else {
        const params = new URLSearchParams({ email });
        if (next !== '/dashboard') params.set('next', next);
        ctx.navigate(`/verify?${params.toString()}`, { replace: true });
      }
    } catch (error) {
      showError(form, authErrorMessage(error, 'We could not create your account. Try again.'));
      setBusy(form, false);
    }
  });
}

export function mountLogin(root, ctx, { session } = {}) {
  if (!authConfigured) {
    root.innerHTML = `<div class="mx-auto max-w-[520px] px-md py-xl md:py-3xl"><div class="panel">${unavailableHtml()}</div></div>`;
    return;
  }
  const next = nextFromUrl(window.location, '/dashboard');
  if (isVerifiedSession(session)) {
    ctx.navigate(next, { replace: true });
    return;
  }
  const signupHref = withNext('/signup', next);
  const verifyHref = withNext('/verify', next);
  const resetHref = withNext('/reset', next);

  root.innerHTML = authShell({
    title: 'Log in to EASE-C',
    intro: 'Pick up from your saved progress on any device.',
    body: `
      <form id="login-form" class="mt-lg flex flex-col gap-md" novalidate>
        ${errorBoxHtml()}
        <div>
          <label class="field-label" for="login-email">Email</label>
          <input class="field" id="login-email" name="email" type="email" autocomplete="email" required />
        </div>
        <div>
          <label class="field-label" for="login-password">Password</label>
          <input class="field" id="login-password" name="password" type="password" autocomplete="current-password" required />
        </div>
        <button type="submit" class="btn-primary">Log in</button>
        <div class="flex flex-wrap items-center justify-between gap-sm font-body text-body-sm">
          <a class="link" href="${resetHref}" data-link>Forgot password?</a>
          <a class="link text-secondary hover:text-ink" href="${verifyHref}" data-link>Confirm your email</a>
        </div>
        <p class="font-body text-body-sm text-muted">New to EASE-C? <a class="link" href="${signupHref}" data-link>Create a free account</a>. Accounts need no payment details.</p>
      </form>`,
  });

  const form = root.querySelector('#login-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showError(form, '');
    const email = form.email.value.trim();
    const password = form.password.value;
    if (!email || !password) {
      showError(form, 'Enter your email and password.');
      (!email ? form.email : form.password).focus();
      return;
    }
    setBusy(form, true, 'Logging in...');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        if (String(error.message || '').toLowerCase().includes('email not confirmed')) {
          const params = new URLSearchParams({ email });
          if (next !== '/dashboard') params.set('next', next);
          ctx.navigate(`/verify?${params.toString()}`);
          return;
        }
        throw error;
      }
      if (!isVerifiedSession(data.session)) {
        const params = new URLSearchParams({ email });
        if (next !== '/dashboard') params.set('next', next);
        ctx.navigate(`/verify?${params.toString()}`);
        return;
      }
      ctx.setSession?.(data.session);
      navigateTo(ctx, next, { replace: true });
    } catch (error) {
      showError(form, authErrorMessage(error, 'We could not log you in. Try again.'));
      setBusy(form, false);
    }
  });
}

export function mountVerify(root, ctx, { session } = {}) {
  if (!authConfigured) {
    root.innerHTML = `<div class="mx-auto max-w-[520px] px-md py-xl md:py-3xl"><div class="panel">${unavailableHtml()}</div></div>`;
    return;
  }
  const params = new URLSearchParams(window.location.search);
  const next = nextFromUrl(window.location, '/dashboard');
  const presetEmail = params.get('email') || '';
  if (isVerifiedSession(session)) {
    ctx.navigate(next, { replace: true });
    return;
  }

  root.innerHTML = authShell({
    title: 'Confirm your email',
    intro: 'Enter the six-digit code we emailed you. It expires after 10 minutes. A correct code signs you in.',
    body: `
      <form id="verify-form" class="mt-lg flex flex-col gap-md" novalidate>
        ${errorBoxHtml()}
        <div>
          <label class="field-label" for="verify-email">Email</label>
          <input class="field" id="verify-email" name="email" type="email" autocomplete="email" required value="${escapeHtml(presetEmail)}" />
        </div>
        <div>
          <label class="field-label" for="verify-token">Six-digit code</label>
          <input class="field font-code tracking-[0.2em]" id="verify-token" name="token" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required aria-describedby="verify-token-help" />
          <p class="field-help" id="verify-token-help">Check your inbox and spam folder for the EASE-C email.</p>
        </div>
        <button type="submit" class="btn-primary">Confirm email</button>
        <div class="flex flex-wrap items-center gap-sm">
          <button type="button" id="resend-btn" class="btn-secondary">Send a new code</button>
          <span id="resend-status" class="font-body text-body-sm text-muted" role="status" aria-live="polite"></span>
        </div>
        <p class="font-body text-body-sm text-muted">Need to start over? <a class="link" href="${withNext('/signup', next)}" data-link>Create a free account</a> or <a class="link" href="${withNext('/login', next)}" data-link>log in</a>.</p>
      </form>`,
  });

  const form = root.querySelector('#verify-form');
  const resendBtn = form.querySelector('#resend-btn');
  const resendStatus = form.querySelector('#resend-status');
  let cooldownTimer = null;

  function startCooldown(seconds) {
    let remaining = seconds;
    resendBtn.disabled = true;
    const tick = () => {
      if (!resendBtn.isConnected) {
        clearInterval(cooldownTimer);
        return;
      }
      if (remaining <= 0) {
        clearInterval(cooldownTimer);
        resendBtn.disabled = false;
        resendBtn.textContent = 'Send a new code';
        resendStatus.textContent = '';
        return;
      }
      resendBtn.textContent = `Send a new code (${remaining}s)`;
      remaining -= 1;
    };
    tick();
    cooldownTimer = setInterval(tick, 1000);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showError(form, '');
    const email = form.email.value.trim();
    const token = form.token.value.trim();
    if (!emailLooksValid(email)) {
      showError(form, 'Enter a valid email address.');
      form.email.focus();
      return;
    }
    if (!/^\d{6}$/.test(token)) {
      showError(form, 'Enter the six-digit code from your email.');
      form.token.focus();
      return;
    }
    setBusy(form, true, 'Checking code...');
    try {
      const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
      if (error) throw error;
      if (!data.session) throw new Error('No session was returned.');
      const target = isVerifiedSession(data.session) ? next : '/verify';
      ctx.setSession?.(data.session);
      navigateTo(ctx, target, { replace: true });
    } catch (error) {
      showError(form, authErrorMessage(error, 'That code did not work. Ask for a new code and try again.'));
      setBusy(form, false);
    }
  });

  resendBtn.addEventListener('click', async () => {
    showError(form, '');
    const email = form.email.value.trim();
    if (!emailLooksValid(email)) {
      showError(form, 'Enter a valid email address first.');
      form.email.focus();
      return;
    }
    resendBtn.disabled = true;
    resendStatus.textContent = 'Sending...';
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email });
      if (error) throw error;
      resendStatus.textContent = 'A new code is on its way.';
      startCooldown(60);
    } catch (error) {
      resendStatus.textContent = '';
      showError(form, authErrorMessage(error, 'We could not send a new code. Try again shortly.'));
      resendBtn.disabled = false;
    }
  });
}

export function mountReset(root, ctx, { session, recovery = false } = {}) {
  if (!authConfigured) {
    root.innerHTML = `<div class="mx-auto max-w-[520px] px-md py-xl md:py-3xl"><div class="panel">${unavailableHtml()}</div></div>`;
    return;
  }
  const next = nextFromUrl(window.location, '/dashboard');

  if (recovery || session) {
    root.innerHTML = authShell({
      title: 'Choose a new password',
      intro: 'Use at least 10 characters. You will stay signed in on this device.',
      body: `
        <form id="new-password-form" class="mt-lg flex flex-col gap-md" novalidate>
          ${errorBoxHtml()}
          <div>
            <label class="field-label" for="new-password">New password</label>
            <input class="field" id="new-password" name="password" type="password" autocomplete="new-password" minlength="10" required aria-describedby="new-password-help" />
            <p class="field-help" id="new-password-help">At least 10 characters.</p>
          </div>
          <div>
            <label class="field-label" for="confirm-password">Confirm new password</label>
            <input class="field" id="confirm-password" name="confirm" type="password" autocomplete="new-password" minlength="10" required />
          </div>
          <button type="submit" class="btn-primary">Save new password</button>
          <p class="font-body text-body-sm text-muted"><a class="link" href="${withNext('/login', next)}" data-link>Back to log in</a></p>
        </form>`,
    });

    const form = root.querySelector('#new-password-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      showError(form, '');
      const password = form.password.value;
      if (password.length < 10) {
        showError(form, 'Use at least 10 characters for your new password.');
        form.password.focus();
        return;
      }
      if (password !== form.confirm.value) {
        showError(form, 'The two passwords do not match.');
        form.confirm.focus();
        return;
      }
      setBusy(form, true, 'Saving password...');
      try {
        const { data, error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        if (data.session) ctx.setSession?.(data.session);
        ctx.setRecovery?.(false);
        navigateTo(ctx, next, { replace: true });
      } catch (error) {
        showError(form, authErrorMessage(error, 'We could not save your new password. Try again.'));
        setBusy(form, false);
      }
    });
    return;
  }

  root.innerHTML = authShell({
    title: 'Reset your password',
    intro: 'Enter the email on your account. If an account exists for it, we will email you a link to choose a new password.',
    body: `
      <form id="reset-form" class="mt-lg flex flex-col gap-md" novalidate>
        ${errorBoxHtml()}
        <div id="reset-fields">
          <label class="field-label" for="reset-email">Email</label>
          <input class="field" id="reset-email" name="email" type="email" autocomplete="email" required />
        </div>
        <div id="reset-done" role="status" hidden class="feedback-success font-body text-body-sm"></div>
        <button type="submit" class="btn-primary">Send reset link</button>
        <p class="font-body text-body-sm text-muted">Remembered it? <a class="link" href="${withNext('/login', next)}" data-link>Back to log in</a></p>
      </form>`,
  });

  const form = root.querySelector('#reset-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showError(form, '');
    const email = form.email.value.trim();
    if (!emailLooksValid(email)) {
      showError(form, 'Enter a valid email address.');
      form.email.focus();
      return;
    }
    setBusy(form, true, 'Sending link...');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset`,
      });
      const lower = String(error?.message || '').toLowerCase();
      // Account-existence errors are folded into the same generic success message.
      if (error && !lower.includes('user not found') && !lower.includes('does not exist')) throw error;
    } catch (error) {
      showError(form, authErrorMessage(error, 'We could not send the reset email. Try again shortly.'));
      setBusy(form, false);
      return;
    }
    const done = form.querySelector('#reset-done');
    done.textContent = 'If an account exists for that email, a reset link is on its way. Check your inbox and spam folder.';
    done.hidden = false;
    form.querySelector('#reset-fields').hidden = true;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = false;
    submit.textContent = 'Send another link';
  });
}
