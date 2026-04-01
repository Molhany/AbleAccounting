import { neon } from '@neondatabase/serverless';

const getSql = () => {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is missing');
  return neon(connectionString);
};

export const config = {
  schedule: '@weekly',
};

export const handler = async () => {
  try {
    const sql = getSql();
    const thresholdPercent = Number(process.env.COST_ALERT_THRESHOLD_PERCENT ?? 10);

    const rows = await sql`
      SELECT
        period,
        category,
        budget_amount::float AS budget_amount,
        actual_amount::float AS actual_amount,
        created_at
      FROM cost_entries
      WHERE created_at >= NOW() - INTERVAL '7 days'
      ORDER BY created_at DESC
    `;

    const alerts = rows
      .map((row) => {
        const overPercent =
          row.budget_amount > 0
            ? ((row.actual_amount - row.budget_amount) / row.budget_amount) * 100
            : 0;
        return { ...row, overPercent };
      })
      .filter((row) => row.overPercent > thresholdPercent);

    const summary = {
      generatedAt: new Date().toISOString(),
      thresholdPercent,
      reviewedCount: rows.length,
      alertCount: alerts.length,
      alerts: alerts.map((row) => ({
        period: row.period,
        category: row.category,
        budget: row.budget_amount,
        actual: row.actual_amount,
        overPercent: Number(row.overPercent.toFixed(2)),
      })),
    };

    const webhook = process.env.DIGEST_WEBHOOK_URL ?? '';
    if (webhook) {
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(summary),
      });
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(summary),
    };
  } catch (error) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Failed to generate weekly digest', details: String(error) }),
    };
  }
};
