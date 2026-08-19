const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
const { Pool } = require('pg');
const BAI2Parser = require('./bai2Parser');

const s3Client = new S3Client({ region: process.env.AWS_REGION || 'us-east-1' });
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

module.exports.handler = async (event) => {
  const results = [];

  for (const record of event.Records || []) {
    const bucket = record.s3.bucket.name;
    const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, ' '));

    try {
      const response = await s3Client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      const fileBuffer = await streamToBuffer(response.Body);
      const parsedData = BAI2Parser.parse(fileBuffer);

      const tenantId = extractTenantFromKey(key);
      if (tenantId) {
        await recordIngestion(tenantId, key, parsedData);
      }

      console.log(`[BAI2] Ingested ${key}: ${parsedData.accounts.length} accounts, tenant=${tenantId || 'unknown'}`);
      results.push({ key, accounts: parsedData.accounts.length, status: 'OK' });
    } catch (err) {
      console.error(`[BAI2] Failed to ingest ${key}:`, err);
      results.push({ key, status: 'ERROR', error: err.message });
    }
  }

  return { processed: results.length, results };
};

// Expected S3 key convention: tenants/<tenantId>/bai2/<filename>.bai
function extractTenantFromKey(key) {
  const match = key.match(/^tenants\/([0-9a-f-]{36})\//i);
  return match ? match[1] : null;
}

async function recordIngestion(tenantId, key, parsedData) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenantId]);

    await client.query(
      `INSERT INTO tenant_usage_metrics (tenant_id, metric_type, billable_units)
       VALUES ($1, 'BAI2_INGEST', $2)`,
      [tenantId, parsedData.accounts.length || 1]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

function streamToBuffer(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(Buffer.concat(chunks)));
  });
}
