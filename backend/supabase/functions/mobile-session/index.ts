// mobile-session Edge Function. Owner: Hamza. Spec FR-100 to FR-103. Routes and rules: ../_shared/handler.ts
import { realDeps } from '../_shared/deps.ts';
import { createHandler } from '../_shared/handler.ts';

const handle = createHandler(realDeps());
Deno.serve(handle);
