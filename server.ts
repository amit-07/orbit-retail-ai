import 'dotenv/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const isProduction = process.env.NODE_ENV === 'production';

const ISSUE_TYPES = new Set([
  'Order',
  'Delivery',
  'Payment',
  'Return or refund',
  'Product',
  'Other',
]);
const PRIORITIES = new Set(['Low', 'Medium', 'High']);
const STATUSES = new Set(['Open', 'In progress', 'Resolved']);
const MIN_TEXT_LENGTH = 10;
const MAX_TEXT_LENGTH = 2000;
const MAX_IMAGE_BYTES = 500 * 1024;
const TICKET_ID_REGEX = /^ORB-\d{4,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const IMAGE_DATA_URL_REGEX =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/;

type UserRole = 'customer' | 'admin';

interface ProfileRecord {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  created_at: string;
}

interface TicketRow {
  id: string;
  user_id: string;
  customer_name: string;
  customer_email: string;
  type: string;
  priority: string;
  description: string;
  image_data: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

interface TicketMessageRow {
  id: string;
  ticket_id: string;
  author_id: string;
  author_role: 'customer' | 'admin';
  author_name: string;
  body: string;
  created_at: string;
}

interface AuthenticatedRequest extends Request {
  user?: ProfileRecord;
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function getSupabaseUrlRaw(): string {
  return stripQuotes(process.env.SUPABASE_URL || '');
}

function getSupabaseUrl(): string {
  const raw = getSupabaseUrlRaw();
  if (!raw) return '';

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    // Strip accidentally pasted Supabase API subpaths (e.g. /rest/v1, /auth/v1, /rest/v1/profiles)
    const strippedPath = parsed.pathname
      .replace(/\/(rest|auth|storage|functions|graphql|realtime)\/v1(\/.*)?$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.origin}${strippedPath}`;
  } catch {
    return raw.replace(/\/+$/, '');
  }
}

function getSupabaseUrlIssue(): string | null {
  const raw = getSupabaseUrlRaw();
  if (!raw) return null;

  if (/^postgres(ql)?:\/\//i.test(raw)) {
    return 'SUPABASE_URL looks like a Postgres connection string. Use your project URL (https://<project-ref>.supabase.co) instead.';
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'SUPABASE_URL must start with https:// (for example, https://<project-ref>.supabase.co).';
    }
    if (/^supabase\.com$/i.test(parsed.hostname) && parsed.pathname.startsWith('/dashboard')) {
      return 'SUPABASE_URL looks like a dashboard URL. Use your Project URL from Project Settings → API / Data API.';
    }
  } catch {
    return 'SUPABASE_URL is not a valid URL. Use https://<project-ref>.supabase.co.';
  }

  return null;
}

function classifySupabaseKey(
  raw: string,
): 'empty' | 'publishable' | 'non_service_jwt' | 'ok' {
  const key = stripQuotes(raw);
  if (!key) return 'empty';
  if (key.startsWith('sb_publishable_')) return 'publishable';

  const parts = key.split('.');
  if (parts.length === 3 && key.startsWith('eyJ')) {
    try {
      const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf-8');
      const payload = JSON.parse(payloadJson) as { role?: string };
      if (payload.role && payload.role !== 'service_role') {
        return 'non_service_jwt';
      }
    } catch {
      // Ignore parse error; let Supabase validate it
    }
  }
  return 'ok';
}

function getSupabaseSecretKey(): string {
  const secretKey = stripQuotes(process.env.SUPABASE_SECRET_KEY || '');
  const serviceRoleKey = stripQuotes(process.env.SUPABASE_SERVICE_ROLE_KEY || '');

  if (classifySupabaseKey(secretKey) === 'ok') return secretKey;
  if (classifySupabaseKey(serviceRoleKey) === 'ok') return serviceRoleKey;
  return secretKey || serviceRoleKey;
}

function getSupabaseKeyIssue(): string | null {
  const key = getSupabaseSecretKey();
  const kind = classifySupabaseKey(key);
  if (kind === 'empty' || kind === 'ok') return null;

  if (kind === 'publishable') {
    return 'SUPABASE_SECRET_KEY is still set to a publishable (public) key (sb_publishable_...). Replace it with your Secret key (sb_secret_...) or legacy service_role key from Supabase Project Settings → API Keys.';
  }

  return 'The configured Supabase key is not a service_role key. Replace SUPABASE_SECRET_KEY with your sb_secret_... or service_role key from Supabase Project Settings → API Keys.';
}

function getAdminEmail(): string {
  return stripQuotes(process.env.ADMIN_EMAIL || 'admin@gmail.com').toLowerCase();
}

function getMissingSecrets(): string[] {
  const missing: string[] = [];
  if (!getSupabaseUrlRaw()) missing.push('SUPABASE_URL');
  if (!getSupabaseSecretKey()) missing.push('SUPABASE_SECRET_KEY');
  return missing;
}

function isSupabaseConfigured(): boolean {
  return (
    getMissingSecrets().length === 0 &&
    !getSupabaseUrlIssue() &&
    !getSupabaseKeyIssue()
  );
}

let cachedAdminClient: SupabaseClient | null = null;
let cachedClientSignature = '';

function getAdminClient(): SupabaseClient {
  const url = getSupabaseUrl();
  const key = getSupabaseSecretKey();
  const signature = `${url}|${key}`;

  if (!cachedAdminClient || cachedClientSignature !== signature) {
    cachedAdminClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    cachedClientSignature = signature;
  }

  return cachedAdminClient;
}

function createEphemeralClient(): SupabaseClient {
  return createClient(getSupabaseUrl(), getSupabaseSecretKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function getSchemaSql(): string {
  const sqlPath = path.resolve(__dirname, 'supabase', 'schema.sql');
  if (fs.existsSync(sqlPath)) {
    return fs.readFileSync(sqlPath, 'utf-8');
  }
  return '';
}

let schemaInitialized = false;
let schemaInitAttempted = false;
let schemaInitError: string | null = null;

async function ensureSchemaIfDatabaseUrlPresent(): Promise<void> {
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  if (!databaseUrl) {
    schemaInitAttempted = true;
    return;
  }

  const sql = getSchemaSql();
  if (!sql) {
    schemaInitAttempted = true;
    return;
  }

  const pool = new pg.Pool({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
    max: 1,
    connectionTimeoutMillis: 10000,
  });

  try {
    await pool.query(sql);
    schemaInitialized = true;
    schemaInitError = null;
    console.log('Supabase schema verified via DATABASE_URL.');
  } catch (err) {
    schemaInitError = 'Could not automatically initialize database tables.';
    console.error('Automatic schema initialization failed:', err);
  } finally {
    schemaInitAttempted = true;
    await pool.end().catch(() => {});
  }
}

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: string; message?: string };
  if (errObj.code === '42P01' || errObj.code === 'PGRST205') return true;
  const msg = String(errObj.message || '');
  return /relation .* does not exist|could not find the table/i.test(msg);
}

interface SchemaCheckResult {
  ready: boolean;
  issue: string | null;
}

async function checkSchemaReady(): Promise<SchemaCheckResult> {
  if (!isSupabaseConfigured()) return { ready: false, issue: null };
  if (schemaInitialized) return { ready: true, issue: null };

  try {
    const supabase = getAdminClient();
    const { error } = await supabase.from('profiles').select('id').limit(1);
    if (error) {
      if (isMissingTableError(error)) {
        return { ready: false, issue: null };
      }
      const msg = String(error.message || '');
      console.error('[checkSchemaReady]', error.code, msg);
      if (/invalid path/i.test(msg) || error.code === 'PGRST125') {
        return {
          ready: false,
          issue:
            'SUPABASE_URL appears to include an invalid path. Use your root project URL (https://<project-ref>.supabase.co) with no extra suffix.',
        };
      }
      if (/invalid api key|jwt|unauthorized|forbidden/i.test(msg)) {
        return {
          ready: false,
          issue:
            'Supabase rejected the API key. Check that SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) is set correctly in Secrets.',
        };
      }
      return {
        ready: false,
        issue: 'Could not reach your Supabase tables. Verify SUPABASE_URL and your API key in Secrets.',
      };
    }
    schemaInitialized = true;
    return { ready: true, issue: null };
  } catch (err) {
    console.error('[checkSchemaReady]', err);
    return {
      ready: false,
      issue: 'Could not connect to Supabase. Verify SUPABASE_URL and your API key in Secrets.',
    };
  }
}

function serializeTicket(row: TicketRow, messages: TicketMessageRow[]) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.customer_name,
    email: row.customer_email,
    type: row.type,
    priority: row.priority,
    description: row.description,
    ...(row.image_data ? { image: row.image_data } : {}),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messages: messages.map((m) => ({
      id: m.id,
      from: m.author_role === 'admin' ? 'agent' : 'customer',
      authorName: m.author_name,
      text: m.body,
      at: m.created_at,
    })),
  };
}

function sortTicketsForQueue(tickets: ReturnType<typeof serializeTicket>[]) {
  const statusRank: Record<string, number> = {
    Open: 0,
    'In progress': 1,
    Resolved: 2,
  };
  const priorityRank: Record<string, number> = {
    High: 0,
    Medium: 1,
    Low: 2,
  };

  return [...tickets].sort((a, b) => {
    const sDiff = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9);
    if (sDiff !== 0) return sDiff;
    const pDiff = (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9);
    if (pDiff !== 0) return pDiff;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

async function fetchTicketsWithMessages(
  supabase: SupabaseClient,
  filterUserId?: string,
) {
  let query = supabase
    .from('tickets')
    .select(
      'id, user_id, customer_name, customer_email, type, priority, description, image_data, status, created_at, updated_at',
    )
    .order('updated_at', { ascending: false });

  if (filterUserId) {
    query = query.eq('user_id', filterUserId);
  }

  const { data: ticketRows, error: ticketError } = await query;
  if (ticketError) {
    throw ticketError;
  }

  const rows = (ticketRows || []) as TicketRow[];
  if (rows.length === 0) return [];

  const ticketIds = rows.map((r) => r.id);
  const { data: messageRows, error: messageError } = await supabase
    .from('ticket_messages')
    .select('id, ticket_id, author_id, author_role, author_name, body, created_at')
    .in('ticket_id', ticketIds)
    .order('created_at', { ascending: true });

  if (messageError) {
    throw messageError;
  }

  const grouped = new Map<string, TicketMessageRow[]>();
  for (const msg of (messageRows || []) as TicketMessageRow[]) {
    const list = grouped.get(msg.ticket_id) || [];
    list.push(msg);
    grouped.set(msg.ticket_id, list);
  }

  return rows.map((row) => serializeTicket(row, grouped.get(row.id) || []));
}

async function fetchSingleTicketWithMessages(
  supabase: SupabaseClient,
  ticketId: string,
) {
  const { data: row, error: ticketError } = await supabase
    .from('tickets')
    .select(
      'id, user_id, customer_name, customer_email, type, priority, description, image_data, status, created_at, updated_at',
    )
    .eq('id', ticketId)
    .maybeSingle();

  if (ticketError) throw ticketError;
  if (!row) return null;

  const { data: messageRows, error: messageError } = await supabase
    .from('ticket_messages')
    .select('id, ticket_id, author_id, author_role, author_name, body, created_at')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true });

  if (messageError) throw messageError;

  return serializeTicket(row as TicketRow, (messageRows || []) as TicketMessageRow[]);
}

async function upsertProfile(
  supabase: SupabaseClient,
  user: { id: string; email?: string; user_metadata?: Record<string, unknown> },
  preferredName?: string,
): Promise<ProfileRecord> {
  const email = (user.email || '').trim().toLowerCase();
  const isAdmin = email === getAdminEmail();
  const expectedRole: UserRole = isAdmin ? 'admin' : 'customer';

  const { data: existing, error: fetchError } = await supabase
    .from('profiles')
    .select('id, email, name, role, created_at')
    .eq('id', user.id)
    .maybeSingle();

  if (fetchError) throw fetchError;

  if (existing) {
    const existingProfile = existing as ProfileRecord;
    // Keep admin role aligned with configured ADMIN_EMAIL
    if (isAdmin && existingProfile.role !== 'admin') {
      const { data: updated, error: updateError } = await supabase
        .from('profiles')
        .update({ role: 'admin' })
        .eq('id', user.id)
        .select('id, email, name, role, created_at')
        .single();
      if (updateError) throw updateError;
      return updated as ProfileRecord;
    }
    return existingProfile;
  }

  const metadataName =
    typeof user.user_metadata?.name === 'string'
      ? user.user_metadata.name.trim()
      : '';
  const fallbackName = email.split('@')[0] || 'Customer';
  const name = (preferredName || metadataName || fallbackName).slice(0, 100);

  const { data: inserted, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      email,
      name,
      role: expectedRole,
    })
    .select('id, email, name, role, created_at')
    .single();

  if (insertError) throw insertError;
  return inserted as ProfileRecord;
}

function validateImagePayload(image: unknown): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  if (image === undefined || image === null || image === '') {
    return { valid: true, value: null };
  }
  if (typeof image !== 'string') {
    return { valid: false, value: null, error: 'Invalid image attachment.' };
  }
  const match = IMAGE_DATA_URL_REGEX.exec(image);
  if (!match) {
    return {
      valid: false,
      value: null,
      error: 'Only PNG, JPG, WebP, or GIF images are allowed.',
    };
  }
  const base64Body = match[2];
  const padding = base64Body.endsWith('==')
    ? 2
    : base64Body.endsWith('=')
      ? 1
      : 0;
  const decodedBytes = Math.floor((base64Body.length * 3) / 4) - padding;
  if (decodedBytes > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      value: null,
      error: 'Attached image exceeds the 500 KB maximum size.',
    };
  }
  return { valid: true, value: image };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function handleDatabaseError(res: Response, error: unknown, context: string) {
  console.error(`[${context}]`, error);
  if (isMissingTableError(error)) {
    res.status(503).json({
      code: 'SCHEMA_MISSING',
      error:
        'Database tables have not been created yet. Run supabase/schema.sql in your Supabase SQL Editor or set DATABASE_URL.',
    });
    return;
  }
  res.status(500).json({
    error: 'A server error occurred while communicating with the database.',
  });
}

function requireConfigured(_req: Request, res: Response, next: NextFunction) {
  if (!isSupabaseConfigured()) {
    res.status(503).json({
      code: 'SUPABASE_NOT_CONFIGURED',
      error: `Missing Supabase secrets: ${getMissingSecrets().join(', ')}.`,
      missingSecrets: getMissingSecrets(),
    });
    return;
  }
  next();
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  if (!isSupabaseConfigured()) {
    res.status(503).json({
      code: 'SUPABASE_NOT_CONFIGURED',
      error: `Missing Supabase secrets: ${getMissingSecrets().join(', ')}.`,
    });
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  try {
    const supabase = getAdminClient();
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
      return;
    }

    const profile = await upsertProfile(supabase, data.user);
    req.user = profile;
    next();
  } catch (err) {
    handleDatabaseError(res, err, 'requireAuth');
  }
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access is required for this action.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Attempt automatic table setup if DATABASE_URL is provided
  await ensureSchemaIfDatabaseUrlPresent();

  // --- Health & Setup ---
  app.get('/api/health', async (_req, res) => {
    const missingSecrets = getMissingSecrets();
    const urlIssue = getSupabaseUrlIssue();
    const keyIssue = getSupabaseKeyIssue();
    const secretsValid = missingSecrets.length === 0 && !urlIssue && !keyIssue;
    const schemaCheck = secretsValid
      ? await checkSchemaReady()
      : { ready: false, issue: null };

    res.json({
      configured: secretsValid && !schemaCheck.issue,
      schemaReady: schemaCheck.ready,
      missingSecrets,
      urlIssue: urlIssue || keyIssue || schemaCheck.issue,
      autoSchemaAttempted: schemaInitAttempted,
      autoSchemaError: schemaInitError,
      hasDatabaseUrl: Boolean((process.env.DATABASE_URL || '').trim()),
    });
  });

  app.get('/api/setup/sql', (_req, res) => {
    const sql = getSchemaSql();
    res.json({ sql });
  });

  // --- Auth Routes ---
  app.post('/api/auth/signup', requireConfigured, async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Please enter your full name (2–100 characters).' });
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({
        error: 'Password must be between 8 and 128 characters.',
      });
      return;
    }

    try {
      const supabaseAdmin = getAdminClient();
      const schemaCheck = await checkSchemaReady();
      if (!schemaCheck.ready) {
        res.status(503).json({
          code: schemaCheck.issue ? 'SUPABASE_CONNECTION_ERROR' : 'SCHEMA_MISSING',
          error:
            schemaCheck.issue ||
            'Database tables have not been created yet. Run supabase/schema.sql in your Supabase SQL Editor or set DATABASE_URL.',
        });
        return;
      }

      const { data: created, error: createError } =
        await supabaseAdmin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { name },
        });

      if (createError || !created.user) {
        const msg = createError?.message || '';
        const status = (createError as { status?: number } | null)?.status;
        if (/already|exists|registered/i.test(msg)) {
          res.status(409).json({
            error: 'An account with this email already exists. Please sign in instead.',
          });
          return;
        }
        console.error('[signup:createUser]', {
          status,
          code: (createError as { code?: string } | null)?.code,
          message: msg,
        });
        if (/invalid path/i.test(msg)) {
          res.status(503).json({
            code: 'SUPABASE_URL_INVALID',
            error:
              'SUPABASE_URL appears to include an invalid path. Set it to your root project URL (https://<project-ref>.supabase.co) with no /rest/v1 or /auth/v1 suffix.',
          });
          return;
        }
        if (
          status === 401 ||
          status === 403 ||
          /invalid api key|not authorized|user not allowed/i.test(msg)
        ) {
          res.status(503).json({
            code: 'SUPABASE_KEY_INVALID',
            error:
              'Server could not create accounts with the configured Supabase key. Verify SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) in Secrets.',
          });
          return;
        }
        res.status(400).json({
          error: 'Could not create your account. Please check your details and try again.',
        });
        return;
      }

      const profile = await upsertProfile(supabaseAdmin, created.user, name);

      // Sign in immediately on a separate non-persisting client for instant access
      const authClient = createEphemeralClient();
      const { data: sessionData, error: signInError } =
        await authClient.auth.signInWithPassword({ email, password });

      if (signInError || !sessionData.session) {
        console.error('[signup:signIn]', signInError);
        res.status(201).json({
          requiresLogin: true,
          message: 'Account created. Please sign in with your email and password.',
        });
        return;
      }

      res.status(201).json({
        accessToken: sessionData.session.access_token,
        user: {
          id: profile.id,
          email: profile.email,
          name: profile.name,
          role: profile.role,
        },
      });
    } catch (err) {
      handleDatabaseError(res, err, 'signup');
    }
  });

  app.post('/api/auth/login', requireConfigured, async (req, res) => {
    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!EMAIL_REGEX.test(email) || !password) {
      res.status(400).json({ error: 'Please enter a valid email and password.' });
      return;
    }

    try {
      const schemaCheck = await checkSchemaReady();
      if (!schemaCheck.ready) {
        res.status(503).json({
          code: schemaCheck.issue ? 'SUPABASE_CONNECTION_ERROR' : 'SCHEMA_MISSING',
          error:
            schemaCheck.issue ||
            'Database tables have not been created yet. Run supabase/schema.sql in your Supabase SQL Editor or set DATABASE_URL.',
        });
        return;
      }

      const authClient = createEphemeralClient();
      const { data: sessionData, error: signInError } =
        await authClient.auth.signInWithPassword({ email, password });

      if (signInError || !sessionData.session || !sessionData.user) {
        const msg = signInError?.message || '';
        const status = (signInError as { status?: number } | null)?.status;
        if (/invalid path/i.test(msg)) {
          console.error('[login:signIn]', { status, message: msg });
          res.status(503).json({
            code: 'SUPABASE_URL_INVALID',
            error:
              'SUPABASE_URL appears to include an invalid path. Set it to your root project URL (https://<project-ref>.supabase.co) with no /rest/v1 or /auth/v1 suffix.',
          });
          return;
        }
        if (/invalid api key/i.test(msg)) {
          console.error('[login:signIn]', { status, message: msg });
          res.status(503).json({
            code: 'SUPABASE_KEY_INVALID',
            error:
              'Invalid Supabase API key. Verify SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) in Secrets.',
          });
          return;
        }
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const supabaseAdmin = getAdminClient();
      const profile = await upsertProfile(supabaseAdmin, sessionData.user);

      res.json({
        accessToken: sessionData.session.access_token,
        user: {
          id: profile.id,
          email: profile.email,
          name: profile.name,
          role: profile.role,
        },
      });
    } catch (err) {
      handleDatabaseError(res, err, 'login');
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const profile = req.user!;
    res.json({
      user: {
        id: profile.id,
        email: profile.email,
        name: profile.name,
        role: profile.role,
      },
    });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  // --- Customer Ticket Routes (owner-scoped) ---
  app.get('/api/tickets', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const supabase = getAdminClient();
      const tickets = await fetchTicketsWithMessages(supabase, req.user!.id);
      res.json({ tickets });
    } catch (err) {
      handleDatabaseError(res, err, 'GET /api/tickets');
    }
  });

  app.post('/api/tickets', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const type = typeof req.body?.type === 'string' ? req.body.type : '';
    const priority =
      typeof req.body?.priority === 'string' ? req.body.priority : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (!ISSUE_TYPES.has(type)) {
      res.status(400).json({ error: 'Please select a valid issue type.' });
      return;
    }
    if (!PRIORITIES.has(priority)) {
      res.status(400).json({ error: 'Please select a valid priority.' });
      return;
    }
    if (description.length < MIN_TEXT_LENGTH || description.length > MAX_TEXT_LENGTH) {
      res.status(400).json({
        error: `Description must be between ${MIN_TEXT_LENGTH} and ${MAX_TEXT_LENGTH.toLocaleString()} characters.`,
      });
      return;
    }

    const imageCheck = validateImagePayload(req.body?.image);
    if (!imageCheck.valid) {
      res.status(400).json({ error: imageCheck.error });
      return;
    }

    try {
      const supabase = getAdminClient();
      const now = new Date().toISOString();

      const { data: inserted, error: insertError } = await supabase
        .from('tickets')
        .insert({
          user_id: user.id,
          customer_name: user.name,
          customer_email: user.email,
          type,
          priority,
          description,
          image_data: imageCheck.value,
          status: 'Open',
          created_at: now,
          updated_at: now,
        })
        .select(
          'id, user_id, customer_name, customer_email, type, priority, description, image_data, status, created_at, updated_at',
        )
        .single();

      if (insertError) throw insertError;

      const ticket = serializeTicket(inserted as TicketRow, []);
      res.status(201).json({ ticket });
    } catch (err) {
      handleDatabaseError(res, err, 'POST /api/tickets');
    }
  });

  app.post(
    '/api/tickets/:id/messages',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const ticketId = String(req.params.id || '').trim();
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

      if (!TICKET_ID_REGEX.test(ticketId)) {
        res.status(400).json({ error: 'Invalid ticket ID.' });
        return;
      }
      if (text.length < MIN_TEXT_LENGTH || text.length > MAX_TEXT_LENGTH) {
        res.status(400).json({
          error: `Follow-up must be between ${MIN_TEXT_LENGTH} and ${MAX_TEXT_LENGTH.toLocaleString()} characters.`,
        });
        return;
      }

      try {
        const supabase = getAdminClient();
        const { data: existing, error: lookupError } = await supabase
          .from('tickets')
          .select('id, user_id, status')
          .eq('id', ticketId)
          .maybeSingle();

        if (lookupError) throw lookupError;
        if (!existing || existing.user_id !== user.id) {
          res.status(404).json({ error: 'Ticket not found.' });
          return;
        }

        const now = new Date().toISOString();
        const { error: msgError } = await supabase.from('ticket_messages').insert({
          ticket_id: ticketId,
          author_id: user.id,
          author_role: 'customer',
          author_name: user.name,
          body: text,
          created_at: now,
        });
        if (msgError) throw msgError;

        const nextStatus = existing.status === 'Resolved' ? 'Open' : existing.status;
        const { error: updateError } = await supabase
          .from('tickets')
          .update({ status: nextStatus, updated_at: now })
          .eq('id', ticketId)
          .eq('user_id', user.id);
        if (updateError) throw updateError;

        const ticket = await fetchSingleTicketWithMessages(supabase, ticketId);
        res.status(201).json({ ticket });
      } catch (err) {
        handleDatabaseError(res, err, 'POST /api/tickets/:id/messages');
      }
    },
  );

  // --- Admin Queue Routes (admin role required) ---
  app.get(
    '/api/admin/tickets',
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const supabase = getAdminClient();
        const allTickets = await fetchTicketsWithMessages(supabase);
        res.json({ tickets: sortTicketsForQueue(allTickets) });
      } catch (err) {
        handleDatabaseError(res, err, 'GET /api/admin/tickets');
      }
    },
  );

  app.post(
    '/api/admin/tickets/:id/messages',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      const admin = req.user!;
      const ticketId = String(req.params.id || '').trim();
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

      if (!TICKET_ID_REGEX.test(ticketId)) {
        res.status(400).json({ error: 'Invalid ticket ID.' });
        return;
      }
      if (text.length < MIN_TEXT_LENGTH || text.length > MAX_TEXT_LENGTH) {
        res.status(400).json({
          error: `Reply must be between ${MIN_TEXT_LENGTH} and ${MAX_TEXT_LENGTH.toLocaleString()} characters.`,
        });
        return;
      }

      try {
        const supabase = getAdminClient();
        const { data: existing, error: lookupError } = await supabase
          .from('tickets')
          .select('id')
          .eq('id', ticketId)
          .maybeSingle();

        if (lookupError) throw lookupError;
        if (!existing) {
          res.status(404).json({ error: 'Ticket not found.' });
          return;
        }

        const now = new Date().toISOString();
        const { error: msgError } = await supabase.from('ticket_messages').insert({
          ticket_id: ticketId,
          author_id: admin.id,
          author_role: 'admin',
          author_name: admin.name || 'Orbit Retail Support',
          body: text,
          created_at: now,
        });
        if (msgError) throw msgError;

        const { error: updateError } = await supabase
          .from('tickets')
          .update({ status: 'In progress', updated_at: now })
          .eq('id', ticketId);
        if (updateError) throw updateError;

        const ticket = await fetchSingleTicketWithMessages(supabase, ticketId);
        res.status(201).json({ ticket });
      } catch (err) {
        handleDatabaseError(res, err, 'POST /api/admin/tickets/:id/messages');
      }
    },
  );

  app.patch(
    '/api/admin/tickets/:id/status',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      const ticketId = String(req.params.id || '').trim();
      const status = typeof req.body?.status === 'string' ? req.body.status : '';

      if (!TICKET_ID_REGEX.test(ticketId)) {
        res.status(400).json({ error: 'Invalid ticket ID.' });
        return;
      }
      if (!STATUSES.has(status)) {
        res.status(400).json({ error: 'Invalid status value.' });
        return;
      }

      try {
        const supabase = getAdminClient();
        const now = new Date().toISOString();
        const { data: updated, error: updateError } = await supabase
          .from('tickets')
          .update({ status, updated_at: now })
          .eq('id', ticketId)
          .select('id')
          .maybeSingle();

        if (updateError) throw updateError;
        if (!updated) {
          res.status(404).json({ error: 'Ticket not found.' });
          return;
        }

        const ticket = await fetchSingleTicketWithMessages(supabase, ticketId);
        res.json({ ticket });
      } catch (err) {
        handleDatabaseError(res, err, 'PATCH /api/admin/tickets/:id/status');
      }
    },
  );

  // Unknown API routes return JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Frontend Vite middleware in dev, static dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Generic error handler (avoid leaking stack traces)
  app.use(
    (
      err: Error & { type?: string },
      _req: Request,
      res: Response,
      _next: NextFunction,
    ) => {
      if (err?.type === 'entity.too.large') {
        res.status(413).json({
          error: 'Request payload is too large. Please upload an image under 500 KB.',
        });
        return;
      }
      console.error('[express-error]', err);
      res.status(500).json({ error: 'Unexpected server error.' });
    },
  );

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Orbit Retail Support server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
