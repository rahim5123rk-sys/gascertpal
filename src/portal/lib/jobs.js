/**
 * Job rules the portal shares with its tests.
 *
 * Small, but the kind of logic worth asserting: it decides what gets written
 * to a column the form cannot fully represent.
 */

/**
 * Who the job is assigned to, without losing the rest of a team.
 *
 * The web form offers a single worker, which is all the job view needs to
 * show, but jobs.assigned_to is an array and the app can put several people on
 * one job. Rebuilding the array from the dropdown would therefore unassign
 * everyone except the first worker the moment someone edited a job on the web
 * to fix a title.
 *
 * So: an unchanged selection keeps the original array verbatim, a changed one
 * replaces it, and a job with nobody on it goes to whoever is booking — an
 * unassigned job appears on nobody's list.
 */
export function resolveAssignees({selected, original, fallback}) {
  const existing = Array.isArray(original) ? original.filter(Boolean) : null;

  if (existing && existing.length > 0 && selected === existing[0]) {
    return existing;
  }
  if (selected) return [selected];
  if (existing && existing.length > 0) return existing;
  return fallback ? [fallback] : [];
}
