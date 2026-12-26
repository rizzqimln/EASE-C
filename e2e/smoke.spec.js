import { test, expect } from '@playwright/test';

const API = 'http://127.0.0.1:3001';
const AUTH_STORAGE_KEY = 'sb-127-auth-token';
const FIRST_LESSON = 'your-first-c-program';
const SECOND_LESSON = 'reading-compiler-messages';

const defaultErrors = [];
test.beforeEach(async ({ page, request }) => {
  defaultErrors.length = 0;
  page.on('pageerror', (error) => defaultErrors.push(error.message));
  const reset = await request.post(`${API}/__reset`);
  expect(reset.ok()).toBeTruthy();
});

test.afterEach(() => {
  expect(defaultErrors).toEqual([]);
});

async function control(request, body) {
  const res = await request.post(`${API}/__control`, { data: body });
  expect(res.ok()).toBeTruthy();
}

function sessionFor({
  id = '11111111-1111-4111-8111-111111111111',
  email = 'learner@example.com',
  confirmedAt = '2026-01-02T03:04:05.000Z',
  accessToken = 'e2e-member-token',
} = {}) {
  return {
    access_token: accessToken,
    token_type: 'bearer',
    expires_in: 86400,
    expires_at: Math.floor(Date.now() / 1000) + 86400,
    refresh_token: 'e2e-refresh-token',
    user: {
      id,
      aud: 'authenticated',
      role: 'authenticated',
      email,
      email_confirmed_at: confirmedAt,
      phone: '',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: {},
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
  };
}

async function seedSession(page, options = {}) {
  await page.addInitScript(({ key, session }) => {
    try {
      window.localStorage.setItem(key, JSON.stringify(session));
    } catch {
      // The first about:blank frame has no storage; the real page origin does.
    }
  }, { key: AUTH_STORAGE_KEY, session: sessionFor(options) });
}

async function interceptAuth(page, handlers) {
  await page.route('**/auth/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const key = url.pathname.split('/').filter(Boolean).at(-1);
    const handler = handlers[key];
    if (!handler) {
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ msg: `Unhandled auth request ${key}` }) });
      return;
    }
    const result = handler(route.request(), url) || { status: 200, body: {} };
    await route.fulfill({
      status: result.status ?? 200,
      contentType: 'application/json',
      body: JSON.stringify(result.body ?? {}),
    });
  });
}

async function selectChoice(page, step, value) {
  await page.locator(`input[name="${step}-choice"][value="${value}"]`).check();
}

async function passPredict(page) {
  await selectChoice(page, 'predict', 'hello-c');
  await page.getByRole('button', { name: 'Check prediction' }).click();
  await expect(page.locator('#step-panel')).toContainText('Correct');
  await page.getByRole('button', { name: 'Go to Apply' }).click();
}

async function passApply(page, code) {
  await page.locator('#code-editor').fill(code);
  await page.locator('#check-code').click();
  await expect(page.locator('#workbench-feedback')).toContainText('Checks passed');
}

async function passExplain(page) {
  await page.getByRole('button', { name: 'Continue to Explain' }).click();
  await expect(page.locator('#step-heading')).toContainText('Step 3: Explain');
  await selectChoice(page, 'explain', 'finished');
  await page.getByRole('button', { name: 'Check explanation' }).click();
  await expect(page.locator('#step-panel')).toContainText('Correct');
}

async function openFirstLesson(page, token) {
  await page.goto(`/lessons/${FIRST_LESSON}`);
  await expect(page.getByRole('heading', { name: 'Your First C Program', level: 1 })).toBeVisible();
  await expect(page.locator('#step-rail')).toContainText('Predict');
}

test('landing page shows the free course, hides the mobile menu until opened, and fits 360px', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Learn C one calm step at a time.' })).toBeVisible();
  await expect(page.locator('#hero-title').locator('..').getByRole('link', { name: 'Try the first lesson' })).toBeVisible();
  await expect(page.locator('#outline-body section')).toHaveCount(5);
  await expect(page.locator('#outline-body ol a[data-link]')).toHaveCount(15);
  await expect(page.locator('#outline-body')).toContainText('4. Functions, arrays, and strings');
  await expect(page.locator('#outline-body')).toContainText('Arrays and Indexing from Zero');
  await expect(page.locator('body')).toContainText('Free to learn, no paywall');
  expect(await page.locator('body').innerText()).not.toMatch(/pricing|per month|upgrade now|paid plan/i);
  await expect(page.locator('#mobile-menu')).toBeHidden();

  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/');
  await expect(page.locator('#outline-body section')).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.locator('#mobile-menu-btn').click();
  await expect(page.locator('#mobile-menu')).toBeVisible();
  await expect(page.locator('#mobile-menu')).toContainText('Try the first lesson');
  await page.keyboard.press('Escape');
  await expect(page.locator('#mobile-menu')).toBeHidden();

  await page.goto(`/lessons/${FIRST_LESSON}`);
  await expect(page.getByRole('heading', { name: 'Your First C Program', level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('guest can work through lesson 1, retry mistakes, and sees no saved progress', async ({ page }) => {
  await openFirstLesson(page);

  // Predict: wrong answer gives feedback and allows a retry.
  await selectChoice(page, 'predict', 'nothing');
  await page.getByRole('button', { name: 'Check prediction' }).click();
  await expect(page.locator('#step-panel')).toContainText('Not quite yet');
  await selectChoice(page, 'predict', 'hello-c');
  await page.getByRole('button', { name: 'Check prediction' }).click();
  await expect(page.locator('#step-panel')).toContainText('Correct');
  await page.getByRole('button', { name: 'Go to Apply' }).click();
  await expect(page.locator('#step-heading')).toContainText('Step 2: Apply');

  // Hints escalate and then the hint button is hidden.
  await page.locator('#hint-btn').click();
  await expect(page.locator('#hints')).toContainText('Hint 1:');
  await expect(page.locator('#hint-count')).toHaveText('1 of 3 hints shown.');
  await page.locator('#hint-btn').click();
  await page.locator('#hint-btn').click();
  await expect(page.locator('#hints')).toContainText('Hint 3:');
  await expect(page.locator('#hint-btn')).toBeHidden();

  // Compile error keeps the learner's code in the editor.
  const broken = '#include <stdio.h>\nint main(void) { MOCK_COMPILE\n';
  await page.locator('#code-editor').fill(broken);
  await page.locator('#check-code').click();
  await expect(page.locator('#workbench-feedback')).toContainText('The code did not compile');
  await expect(page.locator('#workbench-feedback')).toContainText('semicolon');
  await expect(page.locator('#code-editor')).toHaveValue(broken);
  await expect(page.locator('#output-box')).toContainText("expected ';'");

  // Run code shows output and updates the runs-left counter.
  const goodCode = '#include <stdio.h>\n\nint main(void) {\n    printf("Hello, EASE-C!\\n");\n    printf("C is learnable in small steps.\\n");\n    return 0;\n}';
  await page.locator('#code-editor').fill(goodCode);
  await page.locator('#run-code').click();
  await expect(page.locator('#output-box')).toContainText('Hello, EASE-C!');
  await expect(page.locator('#runs-left')).toHaveText('Runs left today: 19');

  // Check code passes and continues to Explain.
  await page.locator('#check-code').click();
  await expect(page.locator('#workbench-feedback')).toContainText('Checks passed');
  await expect(page.locator('#workbench-feedback')).toContainText('including the unseen ones');
  await expect(page.locator('#output-box')).toContainText('All 2 tests passed.');
  await expect(page.locator('#runs-left')).toHaveText('Runs left today: 17');
  await passExplain(page);

  const callout = page.locator('#completion-callout');
  await expect(callout).toContainText('You finished this lesson as a guest');
  await expect(callout).toContainText('Accounts are free and need no payment details.');
  await expect(callout).not.toContainText('saved to your account');
  const signupLink = callout.getByRole('link', { name: 'Create free account' });
  await expect(signupLink).toHaveAttribute('href', `/signup?next=%2Flessons%2F${FIRST_LESSON}`);

  // Guest progress lives only in page state.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your First C Program', level: 1 })).toBeVisible();
  await expect(page.locator('#completion-callout')).toBeEmpty();
  await expect(page.locator('#step-panel')).not.toContainText('Correct');
});

test('protected lessons ask guests to create a free account and preserve the next path', async ({ page }) => {
  await page.goto(`/lessons/${SECOND_LESSON}`);
  await expect(page.getByRole('heading', { name: 'This lesson is part of the free course' })).toBeVisible();
  await expect(page.locator('main')).toContainText('Create a free account to save your progress and keep learning.');
  await expect(page.locator('main')).toContainText('Accounts are free and need no payment details.');
  const signup = page.locator('main').getByRole('link', { name: 'Create free account' });
  await expect(signup).toHaveAttribute('href', `/signup?next=%2Flessons%2F${SECOND_LESSON}`);
  const login = page.locator('main').getByRole('link', { name: 'Log in' });
  await expect(login).toHaveAttribute('href', `/login?next=%2Flessons%2F${SECOND_LESSON}`);
  await expect(page.locator('main').getByRole('link', { name: 'Try the first lesson without an account' })).toHaveAttribute('href', `/lessons/${FIRST_LESSON}`);

  await signup.click();
  await expect(page).toHaveURL(new RegExp('/signup\\?next='));
  await expect(page.getByRole('heading', { name: 'Create your free account' })).toBeVisible();
  const parsed = new URL(page.url());
  expect(parsed.searchParams.get('next')).toBe(`/lessons/${SECOND_LESSON}`);
  await expect(page.locator('main form').getByRole('link', { name: 'Log in' })).toHaveAttribute('href', `/login?next=%2Flessons%2F${SECOND_LESSON}`);
});

test('signup, verification, login, and reset forms show friendly states', async ({ page, request }) => {
  const handlers = {};
  await interceptAuth(page, handlers);
  await page.goto(`/signup?next=%2Flessons%2F${SECOND_LESSON}`);
  await expect(page.getByRole('heading', { name: 'Create your free account' })).toBeVisible();

  await page.getByRole('button', { name: 'Create free account' }).click();
  await expect(page.locator('#signup-email-error')).toBeVisible();
  await expect(page.locator('#signup-email-error')).toContainText('Enter a valid email address');
  await expect(page.locator('#signup-password-error')).toBeVisible();
  await expect(page.locator('#signup-password-error')).toContainText('at least 10 characters');

  await page.locator('#signup-email').fill('learner@example.com');
  await page.locator('#signup-password').fill('longenough1');
  handlers.signup = () => ({
    status: 200,
    body: {
      id: '44444444-4444-4444-8444-444444444444',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'learner@example.com',
      email_confirmed_at: null,
      app_metadata: { provider: 'email' },
      user_metadata: {},
      created_at: '2026-01-01T00:00:00.000Z',
    },
  });
  await page.getByRole('button', { name: 'Create free account' }).click();
  await expect(page).toHaveURL(/\/verify\?/);
  const verifyUrl = new URL(page.url());
  expect(verifyUrl.searchParams.get('email')).toBe('learner@example.com');
  expect(verifyUrl.searchParams.get('next')).toBe(`/lessons/${SECOND_LESSON}`);
  await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeVisible();
  await expect(page.locator('#verify-email')).toHaveValue('learner@example.com');

  await page.locator('#verify-token').fill('123');
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.locator('[data-form-error]')).toContainText('six-digit code');
  handlers.verify = () => ({ status: 403, body: { code: 'otp_expired', msg: 'Token has expired or is invalid' } });
  await page.locator('#verify-token').fill('000000');
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.locator('[data-form-error]')).toContainText('That code is not correct or has expired. Check the six digits or send a new code.');
  await expect(page).toHaveURL(/\/verify\?/);

  handlers.token = () => ({ status: 400, body: { code: 'invalid_credentials', msg: 'Invalid login credentials' } });
  await page.goto('/login');
  await page.locator('#login-email').fill('learner@example.com');
  await page.locator('#login-password').fill('wrong-password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.locator('[data-form-error]')).toContainText('That email or password did not match. Check both and try again.');

  // Existing-account errors are not revealed by the reset form.
  handlers.recover = () => ({ status: 400, body: { code: 'user_not_found', msg: 'User not found' } });
  await page.goto('/reset');
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await page.locator('#reset-email').fill('nobody@example.com');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.locator('#reset-done')).toBeVisible();
  await expect(page.locator('#reset-done')).toContainText('If an account exists for that email, a reset link is on its way.');
  await expect(page.locator('#reset-fields')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Send another link' })).toBeVisible();
});

test('member lands on dashboard, completes a lesson, and progress persists', async ({ page }) => {
  await interceptAuth(page, {});
  await seedSession(page, {});
  await page.goto('/');
  await expect(page.locator('header')).toContainText('learner@example.com');
  await expect(page.locator('nav[aria-label="Primary navigation"]')).toContainText('Dashboard');
  await expect(page.locator('nav[aria-label="Primary navigation"]').getByRole('button', { name: 'Log out' })).toBeVisible();
  await expect(page.locator('#hero-title').locator('..').getByRole('link', { name: 'Continue learning' })).toBeVisible();
  await expect(page.locator('#hero-title').locator('..').getByRole('link', { name: 'Continue learning' })).toHaveAttribute('href', '/dashboard');

  await openFirstLesson(page);
  await passPredict(page);
  await passApply(page, '#include <stdio.h>\nint main(void) { return 0; }\n');
  await expect(page.locator('#workbench-feedback')).toContainText('This step is saved to your account.');
  await passExplain(page);
  const callout = page.locator('#completion-callout');
  await expect(callout).toContainText('Lesson complete: saved to your account');
  await expect(callout.getByRole('link', { name: 'Next lesson: Reading Compiler Messages' })).toHaveAttribute('href', `/lessons/${SECOND_LESSON}`);
  await expect(callout.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/dashboard');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your First C Program', level: 1 })).toBeVisible();
  await expect(page.locator('#completion-callout')).toContainText('Lesson complete: saved to your account');
  await expect(page.locator('#step-panel')).toContainText('Correct');

  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Your dashboard' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Course progress' }).locator('..')).toContainText('1 of 15 lessons complete');
  await expect(page.locator('main')).toContainText('Up next · Lesson 2 of 15');
  await expect(page.locator('main').getByRole('link', { name: 'Continue learning' })).toHaveAttribute('href', `/lessons/${SECOND_LESSON}`);
  await expect(page.locator('main').getByRole('link', { name: /Your First C Program/ })).toBeVisible();

  await page.route('**/auth/v1/logout*', (route) => route.fulfill({ status: 204, body: '' }));
  await page.goto('/');
  await page.locator('nav[aria-label="Primary navigation"]').getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('nav[aria-label="Primary navigation"]')).toContainText('Create account');
  await expect(page.locator('nav[aria-label="Primary navigation"]')).not.toContainText('Dashboard');
});

test('an unverified session is sent to the email confirmation screen', async ({ page }) => {
  await seedSession(page, {
    id: '33333333-3333-4333-8333-333333333333',
    email: 'new@example.com',
    confirmedAt: null,
    accessToken: 'e2e-unverified-token',
  });
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/verify\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get('email')).toBe('new@example.com');
  expect(url.searchParams.get('next')).toBe('/dashboard');
  await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeVisible();
  await expect(page.locator('#verify-email')).toHaveValue('new@example.com');
});

test('daily limits and runner errors keep the editor and saved progress intact', async ({ page, request }) => {
  await control(request, { guestCap: 1 });
  await openFirstLesson(page);
  const code = '#include <stdio.h>\nint main(void) { return 0; }\n';
  await page.locator('#code-editor').fill(code);
  await page.locator('#run-code').click();
  await expect(page.locator('#output-box')).toContainText('Hello, EASE-C!');
  await expect(page.locator('#runs-left')).toHaveText('Runs left today: 0');

  await page.locator('#run-code').click();
  const feedback = page.locator('#workbench-feedback');
  await expect(feedback).toContainText('Daily run limit reached');
  await expect(feedback).toContainText('Create a free account');
  await expect(feedback).toContainText('Accounts are free and need no payment details.');
  await expect(feedback.getByRole('link', { name: 'Create free account' })).toHaveAttribute('href', `/signup?next=%2Flessons%2F${FIRST_LESSON}`);
  await expect(page.locator('#code-editor')).toHaveValue(code);
  await expect(page.locator('#output-box')).toContainText('Hello, EASE-C!');
  await expect(page.locator('#runs-left')).toHaveText('Runs left today: 0');

  await control(request, {
    runner: 'busy',
    seedProgress: [{ slug: FIRST_LESSON, steps: ['predict', 'code', 'explain'] }],
  });
  const memberPage = await page.context().newPage();
  const memberErrors = [];
  memberPage.on('pageerror', (error) => memberErrors.push(error.message));
  await seedSession(memberPage, {});
  await openFirstLesson(memberPage);
  await expect(memberPage.locator('#completion-callout')).toContainText('Lesson complete: saved to your account');
  const keptCode = '#include <stdio.h>\n/* MOCK_KEEP_ME */\nint main(void) { return 0; }\n';
  await memberPage.locator('#code-editor').fill(keptCode);
  await memberPage.locator('#run-code').click();
  const memberFeedback = memberPage.locator('#workbench-feedback');
  await expect(memberFeedback).toContainText('The code runner is busy');
  await expect(memberFeedback).toContainText('Try again in a moment');
  await expect(memberFeedback).toContainText('about 8 seconds');
  await expect(memberFeedback).not.toContainText('Create a free account');
  await expect(memberPage.locator('#code-editor')).toHaveValue(keptCode);
  await expect(memberPage.locator('#completion-callout')).toContainText('Lesson complete: saved to your account');

  await control(request, { runner: 'normal' });
  await memberPage.locator('#run-code').click();
  await expect(memberPage.locator('#output-box')).toContainText('Hello, EASE-C!');
  await expect(memberPage.locator('#completion-callout')).toContainText('Lesson complete: saved to your account');
  expect(memberErrors).toEqual([]);
  await memberPage.close();
});
