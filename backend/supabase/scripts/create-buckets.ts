// One-time setup: creates the three PRIVATE mobile-* storage buckets. Owner: Hamza.
// Run only with Hamza's go-ahead, from a machine that has the service key (never commit it):
//   SUPABASE_URL=https://vppcnlzbpovswfjbdmpm.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//     deno run --allow-env --allow-net backend/supabase/scripts/create-buckets.ts [--dry-run]
// It only creates buckets whose names start with mobile- and never changes an existing bucket.
import { createClient } from 'npm:@supabase/supabase-js@2.120.1';

const BUCKETS = [
  { id: 'mobile-screenshots', fileSizeLimit: 3 * 1024 * 1024, allowedMimeTypes: ['image/png'] },
  { id: 'mobile-telemetry', fileSizeLimit: 128 * 1024, allowedMimeTypes: ['application/gzip'] },
  { id: 'mobile-recordings', fileSizeLimit: 200 * 1024 * 1024, allowedMimeTypes: ['video/webm', 'video/mp4'] },
];

const url = Deno.env.get('SUPABASE_URL');
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
const dry = Deno.args.includes('--dry-run');
const sb = createClient(url, key, { auth: { persistSession: false } });

const { data: existing, error } = await sb.storage.listBuckets();
if (error) throw error;
const names = new Set(existing.map((b) => b.id));
for (const b of BUCKETS) {
  if (!b.id.startsWith('mobile-')) throw new Error('only mobile-* buckets');
  if (names.has(b.id)) {
    console.log(`exists   ${b.id} (left unchanged)`);
    continue;
  }
  if (dry) {
    console.log(`would create ${b.id} (private, max ${b.fileSizeLimit} bytes, ${b.allowedMimeTypes.join(', ')})`);
    continue;
  }
  const { error: e } = await sb.storage.createBucket(b.id, { public: false, fileSizeLimit: b.fileSizeLimit, allowedMimeTypes: b.allowedMimeTypes });
  if (e) throw e;
  console.log(`created  ${b.id}`);
}
