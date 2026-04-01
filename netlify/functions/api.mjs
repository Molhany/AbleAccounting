import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', ...corsHeaders },
  body: JSON.stringify(body),
});

const getSql = () => {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is missing');
  }
  return neon(connectionString);
};

const getSecret = () => process.env.ADMIN_SECRET ?? 'able-accounting-secret';
const hashPassword = (password) =>
  crypto.createHash('sha256').update(`${getSecret()}::${password}`).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('hex');
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[0-9][0-9\s\-()]{7,19}$/;
const isValidEmail = (value) => EMAIL_REGEX.test(String(value).trim());
const isValidPhone = (value) => PHONE_REGEX.test(String(value).trim());

const base64UrlEncode = (value) =>
  Buffer.from(value).toString('base64').replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

const base64UrlDecode = (value) => {
  const normalized = value.replaceAll('-', '+').replaceAll('_', '/');
  const padded = normalized + '==='.slice((normalized.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString();
};

const signToken = (payload) => {
  const payloadJson = JSON.stringify(payload);
  const encodedPayload = base64UrlEncode(payloadJson);
  const signature = crypto.createHmac('sha256', getSecret()).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${signature}`;
};

const verifyToken = (token) => {
  if (!token || !token.includes('.')) return false;
  const [encodedPayload, signature] = token.split('.');
  const expected = crypto.createHmac('sha256', getSecret()).update(encodedPayload).digest('base64url');
  if (expected !== signature) return false;
  try {
    const payload = JSON.parse(base64UrlDecode(encodedPayload));
    if (Number(payload.exp) <= Date.now()) return false;
    return payload;
  } catch {
    return false;
  }
};

const requireAuth = (event) => {
  const payload = verifyToken(readBearerToken(event));
  return payload || null;
};

const readBearerToken = (event) => {
  const header = event.headers?.authorization ?? event.headers?.Authorization;
  if (!header) return '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7);
};

const initializeTables = async (sql) => {
  await sql`
    CREATE TABLE IF NOT EXISTS leads (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      service TEXT NOT NULL,
      message TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS admin_users (
      id BIGSERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('owner', 'staff')),
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS appointments (
      id BIGSERIAL PRIMARY KEY,
      date TEXT NOT NULL,
      slot TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      notes TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (date, slot)
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      id BIGSERIAL PRIMARY KEY,
      user_email TEXT NOT NULL,
      refresh_token_hash TEXT UNIQUE NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id BIGSERIAL PRIMARY KEY,
      user_email TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS cost_entries (
      id BIGSERIAL PRIMARY KEY,
      period TEXT NOT NULL,
      category TEXT NOT NULL,
      budget_amount NUMERIC(12,2) NOT NULL,
      actual_amount NUMERIC(12,2) NOT NULL,
      notes TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS partners (
      id BIGSERIAL PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      website TEXT,
      category TEXT,
      logo_url TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS faqs (
      id BIGSERIAL PRIMARY KEY,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      tags TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
};

const ensureOwnerAccount = async (sql) => {
  const ownerEmail = process.env.OWNER_EMAIL;
  const ownerPassword = process.env.OWNER_PASSWORD;
  if (!ownerEmail || !ownerPassword) return;
  const hash = hashPassword(ownerPassword);
  await sql`
    INSERT INTO admin_users (email, password_hash, role)
    VALUES (${ownerEmail}, ${hash}, 'owner')
    ON CONFLICT (email) DO NOTHING
  `;
};

const ensureDefaultPartners = async (sql) => {
  await sql`
    INSERT INTO partners (name, website, category, logo_url)
    VALUES ('MolhanyTech', 'https://molhanytech.com', 'Technology', '')
    ON CONFLICT (name) DO NOTHING
  `;
};

const ensureDefaultFaqs = async (sql) => {
  const countRows = await sql`SELECT COUNT(*)::int AS count FROM faqs`;
  if ((countRows[0]?.count ?? 0) > 0) return;
  await sql`
    INSERT INTO faqs (question, answer, tags)
    VALUES
      ('What services does Able Accounting provide?',
       'Able provides tax planning, bookkeeping, company registration, PRAZ support, payroll compliance, and financial statements.',
       'services,tax,bookkeeping,payroll,praz'),
      ('How can I contact Able Accounting?',
       'You can call 0771 652 047 or email ableconsultantzw@gmail.com. Visit the Contact page for details.',
       'contact,phone,email'),
      ('How do I request a service?',
       'Open Services, choose a service, then click View Details and submit the Request This Service form.',
       'request,service,form')
  `;
};

const getOpenSlots = async (sql, date) => {
  const defaultSlots = ['09:00', '10:30', '12:00', '14:00', '15:30', '17:00'];
  const bookedRows = await sql`SELECT slot FROM appointments WHERE date = ${date}`;
  const booked = new Set(bookedRows.map((row) => row.slot));
  return defaultSlots.filter((slot) => !booked.has(slot));
};

const parsePath = (rawPath) => {
  const path = rawPath ?? '/';
  if (path.endsWith('/insights')) return 'insights';
  if (path.endsWith('/leads')) return 'leads';
  if (path.endsWith('/admin-login')) return 'admin-login';
  if (path.endsWith('/admin-refresh')) return 'admin-refresh';
  if (path.endsWith('/admin-logout')) return 'admin-logout';
  if (path.endsWith('/admin-create-user')) return 'admin-create-user';
  if (path.endsWith('/admin-request-password-reset')) return 'admin-request-password-reset';
  if (path.endsWith('/admin-reset-password')) return 'admin-reset-password';
  if (path.endsWith('/leads-list')) return 'leads-list';
  if (path.endsWith('/appointments-list')) return 'appointments-list';
  if (path.endsWith('/appointments-reschedule')) return 'appointments-reschedule';
  if (path.endsWith('/appointments-cancel')) return 'appointments-cancel';
  if (path.endsWith('/slots')) return 'slots';
  if (path.endsWith('/appointments')) return 'appointments';
  if (path.endsWith('/cost-entry')) return 'cost-entry';
  if (path.endsWith('/cost-summary')) return 'cost-summary';
  if (path.endsWith('/cost-entries')) return 'cost-entries';
  if (path.endsWith('/cost-trends')) return 'cost-trends';
  if (path.endsWith('/cost-alerts')) return 'cost-alerts';
  if (path.endsWith('/partners')) return 'partners';
  if (path.endsWith('/admin-partners')) return 'admin-partners';
  if (path.endsWith('/faqs')) return 'faqs';
  if (path.endsWith('/admin-faqs')) return 'admin-faqs';
  if (path.endsWith('/admin-faqs-update')) return 'admin-faqs-update';
  if (path.endsWith('/admin-faqs-delete')) return 'admin-faqs-delete';
  if (path.endsWith('/chat-answer')) return 'chat-answer';
  if (path.endsWith('/health')) return 'health';
  return 'unknown';
};

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }

  let sql;
  try {
    sql = getSql();
    await initializeTables(sql);
    await ensureOwnerAccount(sql);
    await ensureDefaultPartners(sql);
    await ensureDefaultFaqs(sql);
  } catch (error) {
    return json(500, { error: 'Database connection failed', details: String(error) });
  }

  const path = parsePath(event.path);

  if (event.httpMethod === 'GET' && path === 'health') {
    return json(200, { status: 'ok' });
  }

  if (event.httpMethod === 'POST' && path === 'admin-login') {
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const { email, password } = payload;
      if (!email || !password) {
        return json(400, { error: 'email and password are required' });
      }
      if (!isValidEmail(email)) {
        return json(400, { error: 'Invalid email format' });
      }

      const hash = hashPassword(password);
      const rows = await sql`
        SELECT email, role
        FROM admin_users
        WHERE email = ${email} AND password_hash = ${hash}
        LIMIT 1
      `;
      const user = rows[0];
      if (!user) {
        return json(401, { error: 'Invalid credentials' });
      }

      const accessToken = signToken({
        exp: Date.now() + 1000 * 60 * 15,
        email: user.email,
        role: user.role,
      });
      const refreshToken = randomToken();
      const refreshTokenHash = hashPassword(refreshToken);
      await sql`
        INSERT INTO auth_sessions (user_email, refresh_token_hash, expires_at)
        VALUES (${user.email}, ${refreshTokenHash}, NOW() + INTERVAL '7 days')
      `;
      return json(200, { accessToken, refreshToken, role: user.role, email: user.email });
    } catch {
      return json(400, { error: 'Invalid login payload' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'admin-refresh') {
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const refreshToken = String(payload.refreshToken ?? '');
      if (!refreshToken) return json(400, { error: 'refreshToken is required' });

      const refreshTokenHash = hashPassword(refreshToken);
      const rows = await sql`
        SELECT s.user_email, u.role
        FROM auth_sessions s
        JOIN admin_users u ON u.email = s.user_email
        WHERE s.refresh_token_hash = ${refreshTokenHash}
          AND s.revoked_at IS NULL
          AND s.expires_at > NOW()
        LIMIT 1
      `;
      const session = rows[0];
      if (!session) return json(401, { error: 'Invalid refresh token' });

      const accessToken = signToken({
        exp: Date.now() + 1000 * 60 * 15,
        email: session.user_email,
        role: session.role,
      });
      return json(200, { accessToken, email: session.user_email, role: session.role });
    } catch {
      return json(400, { error: 'Invalid refresh request' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'admin-logout') {
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const refreshToken = String(payload.refreshToken ?? '');
      if (!refreshToken) return json(204, { ok: true });
      await sql`
        UPDATE auth_sessions
        SET revoked_at = NOW()
        WHERE refresh_token_hash = ${hashPassword(refreshToken)}
      `;
      return json(200, { ok: true });
    } catch {
      return json(400, { error: 'Invalid logout request' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'admin-create-user') {
    const payloadToken = requireAuth(event);
    if (!payloadToken || payloadToken.role !== 'owner') {
      return json(403, { error: 'Owner access required' });
    }

    try {
      const payload = JSON.parse(event.body ?? '{}');
      const { email, password, role } = payload;
      if (!email || !password || !['owner', 'staff'].includes(role)) {
        return json(400, { error: 'email, password and role(owner/staff) required' });
      }
      if (!isValidEmail(email)) {
        return json(400, { error: 'Invalid email format' });
      }

      await sql`
        INSERT INTO admin_users (email, password_hash, role)
        VALUES (${email}, ${hashPassword(password)}, ${role})
      `;
      return json(201, { success: true });
    } catch {
      return json(400, { error: 'Could not create user (email may already exist)' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'admin-request-password-reset') {
    const payloadToken = requireAuth(event);
    if (!payloadToken || payloadToken.role !== 'owner') {
      return json(403, { error: 'Owner access required' });
    }
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const email = String(payload.email ?? '');
      if (!email) return json(400, { error: 'email is required' });
      if (!isValidEmail(email)) {
        return json(400, { error: 'Invalid email format' });
      }

      const resetToken = randomToken();
      await sql`
        INSERT INTO password_reset_tokens (user_email, token_hash, expires_at)
        VALUES (${email}, ${hashPassword(resetToken)}, NOW() + INTERVAL '30 minutes')
      `;
      const resetUrl = `${process.env.PUBLIC_APP_URL ?? ''}/?resetToken=${resetToken}&email=${encodeURIComponent(email)}`;
      return json(200, { resetToken, resetUrl });
    } catch {
      return json(400, { error: 'Could not create reset token' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'admin-reset-password') {
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const email = String(payload.email ?? '');
      const resetToken = String(payload.resetToken ?? '');
      const newPassword = String(payload.newPassword ?? '');
      if (!email || !resetToken || !newPassword) {
        return json(400, { error: 'email, resetToken and newPassword are required' });
      }
      if (!isValidEmail(email)) {
        return json(400, { error: 'Invalid email format' });
      }

      const tokenHash = hashPassword(resetToken);
      const rows = await sql`
        SELECT id
        FROM password_reset_tokens
        WHERE user_email = ${email}
          AND token_hash = ${tokenHash}
          AND used_at IS NULL
          AND expires_at > NOW()
        LIMIT 1
      `;
      const tokenRow = rows[0];
      if (!tokenRow) return json(401, { error: 'Invalid or expired reset token' });

      await sql`
        UPDATE admin_users
        SET password_hash = ${hashPassword(newPassword)}
        WHERE email = ${email}
      `;
      await sql`
        UPDATE password_reset_tokens
        SET used_at = NOW()
        WHERE id = ${tokenRow.id}
      `;
      await sql`
        UPDATE auth_sessions
        SET revoked_at = NOW()
        WHERE user_email = ${email}
      `;
      return json(200, { success: true });
    } catch {
      return json(400, { error: 'Could not reset password' });
    }
  }

  if (event.httpMethod === 'GET' && path === 'insights') {
    const rows = await sql`
      SELECT service, COUNT(*)::int AS count
      FROM leads
      GROUP BY service
    `;
    const totalRows = await sql`SELECT COUNT(*)::int AS total FROM leads`;
    const serviceCount = Object.fromEntries(rows.map((row) => [row.service, row.count]));
    return json(200, {
      totalLeads: totalRows[0]?.total ?? 0,
      tax: serviceCount.tax ?? 0,
      bookkeeping: serviceCount.bookkeeping ?? 0,
      payroll: serviceCount.payroll ?? 0,
      formation: serviceCount.formation ?? 0,
    });
  }

  if (event.httpMethod === 'GET' && path === 'leads-list') {
    const token = requireAuth(event);
    if (!token) {
      return json(401, { error: 'Unauthorized' });
    }

    const rows = await sql`
      SELECT id, name, email, phone, service, message, created_at
      FROM leads
      ORDER BY created_at DESC
      LIMIT 100
    `;
    return json(200, { leads: rows });
  }

  if (event.httpMethod === 'GET' && path === 'appointments-list') {
    const token = requireAuth(event);
    if (!token) return json(401, { error: 'Unauthorized' });
    const rows = await sql`
      SELECT id, date, slot, name, email, phone, notes, created_at
      FROM appointments
      ORDER BY date ASC, slot ASC
      LIMIT 200
    `;
    return json(200, { appointments: rows });
  }

  if (event.httpMethod === 'GET' && path === 'slots') {
    const date = event.queryStringParameters?.date;
    if (!date) return json(400, { error: 'date query parameter is required' });
    const slots = await getOpenSlots(sql, date);
    return json(200, { date, slots });
  }

  if (event.httpMethod === 'GET' && path === 'cost-summary') {
    const rows = await sql`
      SELECT
        COALESCE(SUM(budget_amount), 0)::float AS total_budget,
        COALESCE(SUM(actual_amount), 0)::float AS total_actual
      FROM cost_entries
    `;
    const categoryRows = await sql`
      SELECT category, COALESCE(SUM(budget_amount),0)::float AS budget, COALESCE(SUM(actual_amount),0)::float AS actual
      FROM cost_entries
      GROUP BY category
      ORDER BY category ASC
    `;
    return json(200, {
      totalBudget: rows[0]?.total_budget ?? 0,
      totalActual: rows[0]?.total_actual ?? 0,
      variance: (rows[0]?.total_budget ?? 0) - (rows[0]?.total_actual ?? 0),
      categories: categoryRows,
    });
  }

  if (event.httpMethod === 'GET' && path === 'cost-entries') {
    const token = requireAuth(event);
    if (!token) return json(401, { error: 'Unauthorized' });
    const rows = await sql`
      SELECT id, period, category, budget_amount::float AS budget_amount, actual_amount::float AS actual_amount, notes, created_at
      FROM cost_entries
      ORDER BY created_at DESC
      LIMIT 200
    `;
    return json(200, { entries: rows });
  }

  if (event.httpMethod === 'GET' && path === 'cost-trends') {
    const rows = await sql`
      SELECT
        period,
        COALESCE(SUM(budget_amount), 0)::float AS budget_total,
        COALESCE(SUM(actual_amount), 0)::float AS actual_total
      FROM cost_entries
      GROUP BY period
      ORDER BY period ASC
    `;
    return json(200, { trends: rows });
  }

  if (event.httpMethod === 'GET' && path === 'cost-alerts') {
    const thresholdPercent = Number(process.env.COST_ALERT_THRESHOLD_PERCENT ?? 10);
    const rows = await sql`
      SELECT
        id,
        period,
        category,
        budget_amount::float AS budget_amount,
        actual_amount::float AS actual_amount,
        created_at
      FROM cost_entries
      WHERE budget_amount > 0
        AND actual_amount > (budget_amount * (1 + (${thresholdPercent} / 100.0)))
      ORDER BY created_at DESC
      LIMIT 50
    `;
    return json(200, { thresholdPercent, alerts: rows });
  }

  if (event.httpMethod === 'GET' && path === 'partners') {
    const rows = await sql`
      SELECT id, name, website, category, logo_url, created_at
      FROM partners
      ORDER BY created_at DESC
    `;
    return json(200, { partners: rows });
  }

  if (event.httpMethod === 'GET' && path === 'faqs') {
    const rows = await sql`
      SELECT id, question, answer, tags, created_at
      FROM faqs
      ORDER BY created_at DESC
    `;
    return json(200, { faqs: rows });
  }

  if (event.httpMethod === 'POST' && path === 'appointments') {
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const { date, slot, name, email, phone, notes = '' } = payload;
      if (!date || !slot || !name || !email || !phone) {
        return json(400, { error: 'date, slot, name, email and phone are required' });
      }
      if (!isValidEmail(email)) {
        return json(400, { error: 'Invalid email format' });
      }
      if (!isValidPhone(phone)) {
        return json(400, { error: 'Invalid phone format' });
      }

      const slots = await getOpenSlots(sql, date);
      if (!slots.includes(slot)) {
        return json(409, { error: 'Selected slot is no longer available' });
      }

      await sql`
        INSERT INTO appointments (date, slot, name, email, phone, notes)
        VALUES (${date}, ${slot}, ${name}, ${email}, ${phone}, ${notes})
      `;

      const notifyNumber = process.env.WHATSAPP_NOTIFY_NUMBER ?? '';
      const message = encodeURIComponent(
        `New appointment: ${name} on ${date} at ${slot}. Phone: ${phone}`,
      );
      const whatsappUrl = notifyNumber
        ? `https://wa.me/${notifyNumber.replace(/[^\d]/g, '')}?text=${message}`
        : '';
      const mailtoUrl = `mailto:${process.env.NOTIFY_EMAIL ?? ''}?subject=${encodeURIComponent('New Appointment')}&body=${message}`;

      return json(201, { success: true, whatsappUrl, mailtoUrl });
    } catch {
      return json(400, { error: 'Invalid appointment payload' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'cost-entry') {
    const token = requireAuth(event);
    if (!token) return json(401, { error: 'Unauthorized' });
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const period = String(payload.period ?? '');
      const category = String(payload.category ?? '');
      const budgetAmount = Number(payload.budgetAmount ?? 0);
      const actualAmount = Number(payload.actualAmount ?? 0);
      const notes = String(payload.notes ?? '');
      if (!period || !category || !Number.isFinite(budgetAmount) || !Number.isFinite(actualAmount)) {
        return json(400, { error: 'period, category, budgetAmount, actualAmount are required' });
      }

      await sql`
        INSERT INTO cost_entries (period, category, budget_amount, actual_amount, notes)
        VALUES (${period}, ${category}, ${budgetAmount}, ${actualAmount}, ${notes})
      `;

      const thresholdPercent = Number(process.env.COST_ALERT_THRESHOLD_PERCENT ?? 10);
      const overBudgetPercent =
        budgetAmount > 0 ? ((actualAmount - budgetAmount) / budgetAmount) * 100 : 0;
      const overThreshold = overBudgetPercent > thresholdPercent;

      let whatsappUrl = '';
      let mailtoUrl = '';
      if (overThreshold) {
        const notifyNumber = process.env.WHATSAPP_NOTIFY_NUMBER ?? '';
        const alertMessage = `Cost alert: ${category} in ${period} is ${overBudgetPercent.toFixed(1)}% over budget. Budget=${budgetAmount}, Actual=${actualAmount}`;
        const encoded = encodeURIComponent(alertMessage);
        whatsappUrl = notifyNumber
          ? `https://wa.me/${notifyNumber.replace(/[^\d]/g, '')}?text=${encoded}`
          : '';
        mailtoUrl = `mailto:${process.env.NOTIFY_EMAIL ?? ''}?subject=${encodeURIComponent('Cost Alert')}&body=${encoded}`;
      }

      return json(201, { success: true, overThreshold, overBudgetPercent, whatsappUrl, mailtoUrl });
    } catch {
      return json(400, { error: 'Invalid cost entry payload' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'admin-partners') {
    const token = requireAuth(event);
    if (!token) return json(401, { error: 'Unauthorized' });
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const name = String(payload.name ?? '').trim();
      const website = String(payload.website ?? '').trim();
      const category = String(payload.category ?? '').trim();
      const logoUrl = String(payload.logoUrl ?? '').trim();
      if (!name) return json(400, { error: 'name is required' });
      if (website && !/^https?:\/\/.+/i.test(website)) {
        return json(400, { error: 'website must be a valid URL starting with http or https' });
      }
      if (logoUrl && !/^https?:\/\/.+/i.test(logoUrl)) {
        return json(400, { error: 'logoUrl must be a valid URL starting with http or https' });
      }

      await sql`
        INSERT INTO partners (name, website, category, logo_url)
        VALUES (${name}, ${website}, ${category}, ${logoUrl})
        ON CONFLICT (name) DO UPDATE
        SET website = EXCLUDED.website,
            category = EXCLUDED.category,
            logo_url = EXCLUDED.logo_url
      `;
      return json(201, { success: true });
    } catch {
      return json(400, { error: 'Invalid partner payload' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'admin-faqs') {
    const token = requireAuth(event);
    if (!token) return json(401, { error: 'Unauthorized' });
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const question = String(payload.question ?? '').trim();
      const answer = String(payload.answer ?? '').trim();
      const tags = String(payload.tags ?? '').trim();
      if (!question || !answer) return json(400, { error: 'question and answer are required' });

      await sql`
        INSERT INTO faqs (question, answer, tags)
        VALUES (${question}, ${answer}, ${tags})
      `;
      return json(201, { success: true });
    } catch {
      return json(400, { error: 'Invalid faq payload' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'admin-faqs-update') {
    const token = requireAuth(event);
    if (!token) return json(401, { error: 'Unauthorized' });
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const id = Number(payload.id ?? 0);
      const question = String(payload.question ?? '').trim();
      const answer = String(payload.answer ?? '').trim();
      const tags = String(payload.tags ?? '').trim();
      if (!id || !question || !answer) {
        return json(400, { error: 'id, question and answer are required' });
      }
      await sql`
        UPDATE faqs
        SET question = ${question}, answer = ${answer}, tags = ${tags}
        WHERE id = ${id}
      `;
      return json(200, { success: true });
    } catch {
      return json(400, { error: 'Invalid faq update payload' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'admin-faqs-delete') {
    const token = requireAuth(event);
    if (!token) return json(401, { error: 'Unauthorized' });
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const id = Number(payload.id ?? 0);
      if (!id) return json(400, { error: 'id is required' });
      await sql`DELETE FROM faqs WHERE id = ${id}`;
      return json(200, { success: true });
    } catch {
      return json(400, { error: 'Invalid faq delete payload' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'chat-answer') {
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const message = String(payload.message ?? '').trim().toLowerCase();
      if (!message) return json(400, { error: 'message is required' });

      const rows = await sql`
        SELECT id, question, answer, tags
        FROM faqs
        ORDER BY created_at DESC
      `;

      let best = null;
      let bestScore = -1;
      for (const row of rows) {
        const hay = `${row.question} ${row.answer} ${row.tags}`.toLowerCase();
        let score = 0;
        for (const token of message.split(/\s+/)) {
          if (token.length < 3) continue;
          if (hay.includes(token)) score += 1;
        }
        if (score > bestScore) {
          bestScore = score;
          best = row;
        }
      }

      if (!best || bestScore <= 0) {
        return json(200, {
          answer:
            'I could not find that in the knowledge base yet. Please contact Able at 0771 652 047 or ableconsultantzw@gmail.com.',
          source: 'fallback',
          confidence: 0,
        });
      }
      const tokenCount = Math.max(
        1,
        message.split(/\s+/).filter((token) => token.length >= 3).length,
      );
      const confidence = Math.min(1, bestScore / tokenCount);
      return json(200, {
        answer: best.answer,
        source: 'faq',
        faqId: best.id,
        confidence: Number(confidence.toFixed(2)),
      });
    } catch {
      return json(400, { error: 'Invalid chat payload' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'appointments-reschedule') {
    const token = requireAuth(event);
    if (!token) return json(401, { error: 'Unauthorized' });
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const appointmentId = Number(payload.appointmentId ?? 0);
      const date = String(payload.date ?? '');
      const slot = String(payload.slot ?? '');
      if (!appointmentId || !date || !slot) {
        return json(400, { error: 'appointmentId, date and slot are required' });
      }
      const slots = await getOpenSlots(sql, date);
      const currentRow = await sql`SELECT date, slot FROM appointments WHERE id = ${appointmentId} LIMIT 1`;
      const current = currentRow[0];
      const sameSlot = current && current.date === date && current.slot === slot;
      if (!sameSlot && !slots.includes(slot)) {
        return json(409, { error: 'New slot is unavailable' });
      }

      await sql`
        UPDATE appointments
        SET date = ${date}, slot = ${slot}
        WHERE id = ${appointmentId}
      `;
      return json(200, { success: true });
    } catch {
      return json(400, { error: 'Invalid reschedule payload' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'appointments-cancel') {
    const token = requireAuth(event);
    if (!token) return json(401, { error: 'Unauthorized' });
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const appointmentId = Number(payload.appointmentId ?? 0);
      if (!appointmentId) return json(400, { error: 'appointmentId is required' });
      await sql`DELETE FROM appointments WHERE id = ${appointmentId}`;
      return json(200, { success: true });
    } catch {
      return json(400, { error: 'Invalid cancellation payload' });
    }
  }

  if (event.httpMethod === 'POST' && path === 'leads') {
    try {
      const payload = JSON.parse(event.body ?? '{}');
      const { name, email, phone, service, message = '' } = payload;

      if (!name || !email || !phone || !service) {
        return json(400, { error: 'name, email, phone and service are required' });
      }
      if (!isValidEmail(email)) {
        return json(400, { error: 'Invalid email format' });
      }
      if (!isValidPhone(phone)) {
        return json(400, { error: 'Invalid phone format' });
      }

      await sql`
        INSERT INTO leads (name, email, phone, service, message)
        VALUES (${name}, ${email}, ${phone}, ${service}, ${message})
      `;

      const notifyNumber = process.env.WHATSAPP_NOTIFY_NUMBER ?? '';
      const whatsappText = encodeURIComponent(
        `New lead: ${name} | ${service} | ${phone} | ${email}`,
      );
      const whatsappUrl = notifyNumber
        ? `https://wa.me/${notifyNumber.replace(/[^\d]/g, '')}?text=${whatsappText}`
        : '';

      return json(201, { success: true, whatsappUrl });
    } catch {
      return json(400, { error: 'Invalid request payload' });
    }
  }

  return json(404, { error: 'Route not found' });
};
