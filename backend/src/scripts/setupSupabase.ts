import '../env.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, '../../supabase/schema.sql');

function getProjectRef(supabaseUrl: string): string {
  const host = new URL(supabaseUrl).hostname;
  return host.split('.')[0];
}

export async function runSupabaseSetup() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const accessToken = process.env.SUPABASE_ACCESS_TOKEN;
  const bucketName = process.env.SUPABASE_BUCKET || 'movie-images';

  if (!supabaseUrl || !publishableKey) {
    throw new Error('SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required in .env');
  }

  const projectRef = getProjectRef(supabaseUrl);
  const sql = fs.readFileSync(schemaPath, 'utf8');
  const results: string[] = [];

  // 1. If SUPABASE_ACCESS_TOKEN (Management API PAT: sbp_...) is provided, execute full DDL + Storage bucket creation via Management API
  if (accessToken) {
    const queryRes = await fetch(
      `https://api.supabase.com/v1/projects/${projectRef}/database/query`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: sql }),
      }
    );

    if (!queryRes.ok) {
      const errText = await queryRes.text();
      throw new Error(`Supabase Management API SQL query failed (${queryRes.status}): ${errText}`);
    }
    results.push('Created tables (folders, movies), views, RLS policies, and storage policies via Management API.');

    const bucketRes = await fetch(
      `https://api.supabase.com/v1/projects/${projectRef}/storage/buckets`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: bucketName,
          name: bucketName,
          public: true,
          file_size_limit: 5242880,
          allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
        }),
      }
    );

    if (bucketRes.ok || bucketRes.status === 409) {
      results.push(`Storage bucket "${bucketName}" verified/created via Management API.`);
    } else {
      const bucketErr = await bucketRes.text();
      results.push(`Bucket creation note (${bucketRes.status}): ${bucketErr}`);
    }

    return { ok: true, mode: 'management_api', results };
  }

  // 2. If SUPABASE_SECRET_KEY is provided, we can create the Storage bucket via Storage REST API
  if (secretKey) {
    const adminClient = createClient(supabaseUrl, secretKey);
    const { data: buckets, error: listErr } = await adminClient.storage.listBuckets();
    if (listErr) {
      throw new Error(`Failed to list buckets with secret key: ${listErr.message}`);
    }

    const exists = buckets?.some((b) => b.id === bucketName || b.name === bucketName);
    if (!exists) {
      const { error: createErr } = await adminClient.storage.createBucket(bucketName, {
        public: true,
        fileSizeLimit: 5242880,
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
      });
      if (createErr) {
        throw new Error(`Failed to create bucket "${bucketName}": ${createErr.message}`);
      }
      results.push(`Created storage bucket "${bucketName}" via Storage API.`);
    } else {
      results.push(`Storage bucket "${bucketName}" already exists.`);
    }

    // Check if tables exist
    const { error: tableErr } = await adminClient.from('folders').select('id').limit(1);
    if (tableErr) {
      return {
        ok: false,
        mode: 'secret_key_partial',
        results,
        message:
          'Storage bucket is ready, but tables (folders, movies) do not exist yet. Supabase REST API does not execute DDL with only a secret key—run backend/supabase/schema.sql in Supabase SQL Editor or provide SUPABASE_ACCESS_TOKEN (sbp_...).',
        schemaPath,
      };
    }

    results.push('Tables folders & movies already exist.');
    return { ok: true, mode: 'secret_key', results };
  }

  // 3. Only publishable key provided: verify if schema & bucket are already provisioned
  const client = createClient(supabaseUrl, publishableKey);
  const { error: foldersErr } = await client.from('folders').select('id').limit(1);
  const { error: moviesErr } = await client.from('movies').select('id').limit(1);
  const { data: buckets, error: bucketErr } = await client.storage.listBuckets();

  const bucketReady = !bucketErr && Array.isArray(buckets) && buckets.some((b) => b.id === bucketName);
  if (!foldersErr && !moviesErr) {
    results.push('Tables folders & movies are reachable with publishable key.');
    if (bucketReady) {
      results.push(`Bucket "${bucketName}" is reachable.`);
    } else {
      results.push(`Note: Could not confirm bucket "${bucketName}" via publishable key listBuckets (may require public/RLS policy).`);
    }
    return { ok: true, mode: 'verified_publishable', results };
  }

  return {
    ok: false,
    mode: 'needs_admin_credentials',
    results,
    message:
      'Supabase publishable key (sb_publishable_...) cannot execute DDL (CREATE TABLE) or create Storage buckets. Add SUPABASE_ACCESS_TOKEN (sbp_...) to backend/.env and re-run `npm run setup:supabase`, or paste backend/supabase/schema.sql into the Supabase Dashboard SQL Editor.',
    schemaPath,
  };
}

// Execute when run directly as CLI script
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runSupabaseSetup()
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
      if (!res.ok) process.exitCode = 1;
    })
    .catch((err) => {
      console.error('Setup failed:', err.message);
      process.exitCode = 1;
    });
}
