export function authErrorMessage(error, fallback = 'Something went wrong. Try again.') {
  const code = String(error?.code || '').toLowerCase();
  const message = String(error?.message || '');
  const lower = message.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'That email or password did not match. Check both and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirm your email with the six-digit code before logging in.';
  }
  if (lower.includes('already registered') || lower.includes('already exists') || code.includes('user_already_exists')) {
    return 'That email already has an account. Log in instead.';
  }
  if (lower.includes('password should be') || lower.includes('password is too short') || code.includes('weak_password')) {
    return 'Use a password with at least 10 characters.';
  }
  if (lower.includes('expired') || lower.includes('invalid') && (lower.includes('token') || lower.includes('otp'))) {
    return 'That code is not correct or has expired. Check the six digits or send a new code.';
  }
  if (lower.includes('rate limit') || lower.includes('too many') || error?.status === 429 || code.includes('rate_limit')) {
    return 'Too many attempts right now. Wait a minute and try again.';
  }
  if (lower.includes('unable to validate email') || lower.includes('invalid email') || lower.includes('email address is invalid')) {
    return 'Enter a valid email address.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Could not reach the account service. Check your connection and try again.';
  }
  return message || fallback;
}

export function emailLooksValid(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
