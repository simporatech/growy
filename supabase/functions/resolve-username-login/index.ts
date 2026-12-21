import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function normalizeIdentifier(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (clean.startsWith('@') && !clean.slice(1).includes('@')) {
    return clean.slice(1);
  }
  return clean;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return jsonResponse({ error: 'Server configuration error' }, 500);
  }

  let body: { username?: unknown; password?: unknown } = {};
  try {
    body = (await req.json()) as { username?: unknown; password?: unknown };
  } catch {
    return jsonResponse({ error: 'Invalid username or password' }, 401);
  }

  const rawUsername = typeof body.username === 'string' ? body.username : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const normalized = normalizeIdentifier(rawUsername);

  if (!normalized || !password) {
    return jsonResponse({ error: 'Invalid username or password' }, 401);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

  // Resolve username -> user_id -> email strictly server-side (zero email leaks to anon)
  const { data: subRow, error: subErr } = await supabaseAdmin
    .from('user_subscriptions')
    .select('user_id')
    .eq('username', normalized)
    .maybeSingle<{ user_id: string }>();

  let emailToTry: string | null = null;

  if (!subErr && subRow?.user_id) {
    const { data: authUserData, error: userErr } = await supabaseAdmin.auth.admin.getUserById(
      subRow.user_id
    );
    if (!userErr && authUserData?.user?.email) {
      emailToTry = authUserData.user.email;
    }
  } else if (normalized.includes('@')) {
    // Fallback for any newly signed-up user whose email hasn't been backfilled into user_subscriptions yet
    const { data: listData } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const found = (listData?.users ?? []).find(
      (u) => u.email?.trim().toLowerCase() === normalized
    );
    if (found) {
      const { data: existingSub } = await supabaseAdmin
        .from('user_subscriptions')
        .select('username')
        .eq('user_id', found.id)
        .maybeSingle<{ username: string | null }>();
      // Only allow raw email fallback if user hasn't set a different custom username
      if (!existingSub?.username || existingSub.username.toLowerCase() === normalized) {
        emailToTry = found.email ?? null;
      }
    }
  }

  if (!emailToTry) {
    return jsonResponse({ error: 'Invalid username or password' }, 401);
  }

  // Verify credentials using anon client so we get a real user session
  const supabaseAnon = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: signInData, error: signInErr } = await supabaseAnon.auth.signInWithPassword({
    email: emailToTry,
    password,
  });

  if (signInErr || !signInData.session || !signInData.user) {
    // Preserve unconfirmed email message if specifically relevant
    if (signInErr?.message?.toLowerCase().includes('email not confirmed')) {
      return jsonResponse({ error: 'Email not confirmed' }, 403);
    }
    return jsonResponse({ error: 'Invalid username or password' }, 401);
  }

  return jsonResponse({
    ok: true,
    session: {
      access_token: signInData.session.access_token,
      refresh_token: signInData.session.refresh_token,
    },
    user: {
      id: signInData.user.id,
      email: signInData.user.email,
      user_metadata: signInData.user.user_metadata,
    },
  });
});

