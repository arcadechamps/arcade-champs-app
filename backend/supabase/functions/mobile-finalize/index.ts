// mobile-finalize Edge Function (FR-105). Called every few minutes by the pg_cron job mobile_finalize.
// It only finishes sessions whose time is over; calling it more often changes nothing, so it needs no secret.
import { realDeps } from '../_shared/deps.ts';
import { finalizeDue } from '../_shared/finalize.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const deps = realDeps();
  const result = await finalizeDue(deps, 10);
  deps.log('finalize_due', result);
  return new Response(JSON.stringify(result), { headers: { 'content-type': 'application/json' } });
});
