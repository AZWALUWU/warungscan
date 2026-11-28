interface Statement { bind: (...values: unknown[]) => Statement; first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<{ meta: { changes: number } }> }
interface Env { DB: { prepare: (sql: string) => Statement; batch: (statements: Statement[]) => Promise<unknown> }; ASSETS: { fetch: (request: Request) => Promise<Response> }; SESSION_SECRET: string }
type User = { id: string; email: string };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (message: string, status = 400) => json({ error: message }, status);
const id = () => crypto.randomUUID();
const bytes = (s: string) => new TextEncoder().encode(s);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const digest = async (s: string) => hex(await crypto.subtle.digest('SHA-256', bytes(s)));

async function session(request: Request, env: Env): Promise<User | null> {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token || !env.SESSION_SECRET) return null;
  const row = await env.DB.prepare('SELECT u.id,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>datetime(\'now\')').bind(await digest(token)).first<User>();
  return row ?? null;
}

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/api/health' && request.method === 'GET') return json({ ok: true });
  if (url.pathname === '/api/auth/register' && request.method === 'POST') {
    const data = await request.json().catch(() => null) as { email?: string; password?: string } | null;
    const email = data?.email?.trim().toLowerCase() ?? '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !data?.password || data.password.length < 10 || data.password.length > 200) return fail('Email atau password tidak valid. Password minimal 10 karakter.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 210000, hash: 'SHA-256' }, await crypto.subtle.importKey('raw', bytes(data.password), 'PBKDF2', false, ['deriveBits']), 256);
    const passwordHash = `${hex(salt.buffer)}:${hex(hash)}`;
    const userId = id();
    try { await env.DB.prepare('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)').bind(userId, email, passwordHash).run(); }
    catch { return fail('Email sudah terdaftar atau pendaftaran gagal.', 409); }
    return json({ id: userId, email }, 201);
  }
  if (url.pathname === '/api/auth/login' && request.method === 'POST') {
    const data = await request.json().catch(() => null) as { email?: string; password?: string } | null;
    if (!data?.email || !data.password || data.password.length > 200) return fail('Email atau password tidak valid.');
    const user = await env.DB.prepare('SELECT id,email,password_hash FROM users WHERE email=?').bind(data.email.trim().toLowerCase()).first<{ id: string; email: string; password_hash: string }>();
    if (!user) return fail('Email atau password salah.', 401);
    const [saltHex, expected] = user.password_hash.split(':');
    const salt = Uint8Array.from(saltHex.match(/.{2}/g) ?? [], x => parseInt(x, 16));
    const actual = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 210000, hash: 'SHA-256' }, await crypto.subtle.importKey('raw', bytes(data.password), 'PBKDF2', false, ['deriveBits']), 256);
    if (hex(actual) !== expected) return fail('Email atau password salah.', 401);
    const token = `${crypto.randomUUID()}${crypto.randomUUID()}`;
    await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,datetime('now','+30 days'))").bind(await digest(token), user.id).run();
    return json({ token, user: { id: user.id, email: user.email } });
  }
  if (url.pathname.startsWith('/api/')) {
    const user = await session(request, env);
    if (!user) return fail('Sesi tidak valid atau sudah berakhir.', 401);
    if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
      const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(token)).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/categories' && request.method === 'GET') {
      const result = await env.DB.prepare('SELECT id,name FROM categories WHERE user_id IS NULL OR user_id=? ORDER BY user_id,name').bind(user.id).all();
      return json(result.results);
    }
    if (url.pathname === '/api/receipts' && request.method === 'GET') {
      const month = url.searchParams.get('month') ?? '';
      const q = `%${(url.searchParams.get('q') ?? '').slice(0, 100)}%`;
      if (month && !/^\d{4}-\d{2}$/.test(month)) return fail('Format bulan harus YYYY-MM.');
      const rows = await env.DB.prepare("SELECT r.id,r.merchant_name AS store,r.transaction_date AS date,r.total_amount AS total,COALESCE(c.name,'Lainnya') AS category FROM receipts r LEFT JOIN categories c ON c.id=r.category_id WHERE r.user_id=? AND (?='' OR r.transaction_date LIKE ?||'%') AND (?='%%' OR r.merchant_name LIKE ? OR EXISTS(SELECT 1 FROM receipt_items i WHERE i.receipt_id=r.id AND i.name LIKE ?)) ORDER BY r.transaction_date DESC LIMIT 200").bind(user.id, month, month, q, q, q).all();
      return json(rows.results);
    }
    if (url.pathname === '/api/receipts' && request.method === 'POST') {
      const data = await request.json().catch(() => null) as { id?: string; store?: string; date?: string; total?: number; category?: string; items?: { name?: string; price?: number }[] } | null;
      if (!data || typeof data.store !== 'string' || !data.store.trim() || data.store.length > 120 || !/^\d{4}-\d{2}-\d{2}$/.test(data.date ?? '') || !Number.isSafeInteger(data.total) || (data.total ?? 0) <= 0 || (data.items?.length ?? 0) > 100) return fail('Data transaksi tidak valid.');
      if (data.items?.some(i => !i.name?.trim() || i.name.length > 120 || !Number.isSafeInteger(i.price) || (i.price ?? -1) < 0)) return fail('Rincian barang tidak valid.');
      const receiptId = id();
      const category = await env.DB.prepare('SELECT id FROM categories WHERE name=? AND (user_id IS NULL OR user_id=?) LIMIT 1').bind(data.category ?? 'Lainnya', user.id).first<{ id: string }>();
      const statements = [env.DB.prepare('INSERT INTO receipts(id,user_id,merchant_name,transaction_date,total_amount,category_id) VALUES(?,?,?,?,?,?)').bind(receiptId,user.id,data.store.trim(),data.date,data.total,category?.id ?? null), ...(data.items ?? []).map(item => env.DB.prepare('INSERT INTO receipt_items(id,receipt_id,name,price) VALUES(?,?,?,?)').bind(id(),receiptId,item.name!.trim(),item.price!))];
      await env.DB.batch(statements);
      return json({ id: receiptId }, 201);
    }
    const match = url.pathname.match(/^\/api\/receipts\/([\w-]+)$/);
    if (match && request.method === 'DELETE') {
      const result = await env.DB.prepare('DELETE FROM receipts WHERE id=? AND user_id=?').bind(match[1], user.id).run();
      return result.meta.changes ? json({ ok: true }) : fail('Transaksi tidak ditemukan.', 404);
    }
    if (url.pathname === '/api/summary' && request.method === 'GET') {
      const month = url.searchParams.get('month') ?? new Date().toISOString().slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(month)) return fail('Format bulan harus YYYY-MM.');
      const results = await env.DB.prepare("SELECT COALESCE(c.name,'Lainnya') AS category,SUM(r.total_amount) AS total FROM receipts r LEFT JOIN categories c ON c.id=r.category_id WHERE r.user_id=? AND r.transaction_date LIKE ?||'%' GROUP BY category ORDER BY total DESC").bind(user.id, month).all();
      return json(results.results);
    }
    return fail('Endpoint tidak ditemukan.', 404);
  }
  return env.ASSETS.fetch(request);
}

export default { fetch(request: Request, env: Env) { return route(request, env).catch(() => fail('Permintaan gagal diproses.', 500)); } };
