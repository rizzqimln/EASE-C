const COLUMNS = 'lesson_slug,predict_passed_at,code_passed_at,explain_passed_at,completed_at';

export function emptyProgress(saved = false) {
  return { predictPassed: false, codePassed: false, explainPassed: false, completed: false, completedAt: null, saved };
}

export function normalizeProgress(row) {
  if (!row) return emptyProgress(true);
  return {
    predictPassed: Boolean(row.predict_passed_at),
    codePassed: Boolean(row.code_passed_at),
    explainPassed: Boolean(row.explain_passed_at),
    completed: Boolean(row.completed_at),
    completedAt: row.completed_at || null,
    saved: true,
  };
}

export async function getAllProgress(supabase, userId) {
  const { data, error } = await supabase.from('lesson_progress').select(COLUMNS).eq('user_id', userId);
  if (error) throw error;
  const map = new Map();
  for (const row of data || []) map.set(row.lesson_slug, normalizeProgress(row));
  return map;
}

export async function getLessonProgress(supabase, userId, slug) {
  const { data, error } = await supabase
    .from('lesson_progress')
    .select(COLUMNS)
    .eq('user_id', userId)
    .eq('lesson_slug', slug)
    .maybeSingle();
  if (error) throw error;
  return normalizeProgress(data);
}

export async function recordLessonStep(supabase, userId, slug, step) {
  const { error } = await supabase.rpc('record_lesson_step', {
    p_user_id: userId,
    p_lesson_slug: slug,
    p_step: step,
  });
  if (error) throw error;
  return getLessonProgress(supabase, userId, slug);
}
