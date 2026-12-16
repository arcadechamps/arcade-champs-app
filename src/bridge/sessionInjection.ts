// Implements: FR-012, ADR-003. The page's own supabase client reads this key from localStorage.
import { safeJson } from './commands';

export function buildSessionInjection(session: unknown, projectRef: string): string {
  if (!/^[a-z0-9-]+$/.test(projectRef)) throw new Error('Invalid project ref');
  const key = `sb-${projectRef}-auth-token`;
  const value = JSON.stringify(session);
  return `try{window.localStorage.setItem(${safeJson(key)},${safeJson(value)});}catch(e){}true;`;
}
