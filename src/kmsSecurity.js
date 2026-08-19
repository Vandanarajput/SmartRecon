const { KMSClient, EncryptCommand, DecryptCommand } = require('@aws-sdk/client-kms');
const crypto = require('crypto');

const kmsClient = new KMSClient({ region: process.env.AWS_REGION || 'us-east-1' });

function keyArn() {
  const arn = process.env.KMS_KEY_ARN;
  if (!arn) throw new Error('KMS_KEY_ARN is not configured');
  return arn;
}

class KMSSecurityEngine {
  static async encryptField(plaintext) {
    if (plaintext == null || plaintext === '') return null;
    const command = new EncryptCommand({
      KeyId: keyArn(),
      Plaintext: Buffer.from(String(plaintext), 'utf-8')
    });
    const response = await kmsClient.send(command);
    return Buffer.from(response.CiphertextBlob).toString('base64');
  }

  static async decryptField(ciphertextBase64) {
    if (!ciphertextBase64) return null;
    const command = new DecryptCommand({
      CiphertextBlob: Buffer.from(ciphertextBase64, 'base64')
    });
    const response = await kmsClient.send(command);
    return Buffer.from(response.Plaintext).toString('utf-8');
  }

  static generateAuditSignature(tenantId, action, payload, secretKey) {
    if (!secretKey) throw new Error('Audit signing key required');
    const timestamp = Date.now();
    const dataString = `${tenantId}:${action}:${JSON.stringify(payload)}:${timestamp}`;
    const digest = crypto.createHmac('sha256', secretKey).update(dataString).digest('hex');
    return { digest, timestamp };
  }

  static verifyAuditSignature(tenantId, action, payload, timestamp, digest, secretKey) {
    const dataString = `${tenantId}:${action}:${JSON.stringify(payload)}:${timestamp}`;
    const expected = crypto.createHmac('sha256', secretKey).update(dataString).digest('hex');
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(digest, 'hex'));
  }
}

module.exports = KMSSecurityEngine;
