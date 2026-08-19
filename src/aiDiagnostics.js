const Anthropic = require('@anthropic-ai/sdk');

const CLAUDE_MODEL = 'claude-3-5-sonnet-20241022';
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

async function diagnoseVariance({ trialBalance, bookBalance, reconciledBankBalance, variance, hint, stateRules }) {
  if (variance === 0) {
    return { summary: '3-Way Balance Verified.', recommendedAction: 'No action required.' };
  }

  const prompt = `You are an escrow-account reconciliation expert.

A 3-way reconciliation produced a variance. Analyze it and respond with ONLY a JSON object.

Jurisdiction: ${stateRules.stateName} (${stateRules.statuteReference})
Trial Balance: $${trialBalance}
Book Balance: $${bookBalance}
Reconciled Bank Balance: $${reconciledBankBalance}
Variance: $${variance} (${hint?.direction})
Direction hint: ${hint?.hint || 'n/a'}

Respond with strictly this JSON shape:
{"summary": "<one sentence root cause>", "recommended_action": "<one sentence corrective step>"}`;

  try {
    const response = await client.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 300,
      temperature: 0.1,
      messages: [{ role: 'user', content: prompt }]
    });

    const text = response.content[0]?.text || '';
    const parsed = safeExtractJson(text);
    if (parsed && parsed.summary && parsed.recommended_action) {
      return { summary: parsed.summary, recommendedAction: parsed.recommended_action };
    }
    return fallback(variance, hint);
  } catch (err) {
    console.error('[AI] Claude diagnostics failed:', err.message);
    return fallback(variance, hint);
  }
}

function safeExtractJson(text) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

function fallback(variance, hint) {
  return {
    summary: `Variance of $${variance} detected (${hint?.direction || 'unknown'}).`,
    recommendedAction: hint?.hint || 'Investigate outstanding items and bank fees.'
  };
}

module.exports = { diagnoseVariance };
