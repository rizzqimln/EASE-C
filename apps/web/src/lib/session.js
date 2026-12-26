export function isVerifiedSession(session) {
  return Boolean(session?.user?.id && session.user.email_confirmed_at);
}

export function displayEmail(session) {
  return session?.user?.email || '';
}
