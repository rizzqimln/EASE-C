export function todayUtc(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export async function getRunsUsed(supabase, subject, now = new Date()) {
  const { data, error } = await supabase
    .from('runner_usage')
    .select('runs_used')
    .eq('subject', subject)
    .eq('day_utc', todayUtc(now))
    .maybeSingle();
  if (error) throw error;
  return data?.runs_used ?? 0;
}

export async function runsRemaining(supabase, subject, cap, now = new Date()) {
  const used = await getRunsUsed(supabase, subject, now);
  return Math.max(0, cap - used);
}

export async function claimRunnerRuns(supabase, { subject, amount, cap }) {
  const { data, error } = await supabase.rpc('claim_runner_runs', {
    p_subject: subject,
    p_amount: amount,
    p_cap: cap,
  });
  if (error) throw error;
  return data === true;
}

export async function releaseRunnerRuns(supabase, { subject, amount }) {
  if (!Number.isInteger(amount) || amount <= 0) return;
  const { error } = await supabase.rpc('release_runner_runs', {
    p_subject: subject,
    p_amount: amount,
  });
  if (error) throw error;
}
