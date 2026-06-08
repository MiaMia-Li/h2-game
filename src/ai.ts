import OpenAI from 'openai';
import type { ReviewResult } from './types.js';
import { SYSTEM_PROMPT, REVIEW_TOOLS } from './prompt.js';

const MAX_DIFF_CHARS = 12_000;

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function analyzeFiles(formattedDiffs: string[]): Promise<ReviewResult> {
  const combined = formattedDiffs.join('\n\n---\n\n');
  const diffText =
    combined.length > MAX_DIFF_CHARS
      ? combined.slice(0, MAX_DIFF_CHARS) + '\n\n[... diff truncated — too large to review fully ...]'
      : combined;

  const response = await client.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: `Review the following code changes:\n\n${diffText}` },
    ],
    tools: REVIEW_TOOLS,
    tool_choice: { type: 'function', function: { name: 'submit_review' } },
    temperature: 0.2,
  });

  const toolCall = response.choices[0]?.message?.tool_calls?.[0];
  if (!toolCall) throw new Error('AI returned no structured review');

  const raw = JSON.parse(toolCall.function.arguments);
  return {
    summary: raw.summary,
    riskLevel: raw.risk_level,
    comments: (raw.comments ?? []).map((c: any) => ({
      file: c.file,
      line: c.line,
      severity: c.severity,
      category: c.category,
      message: c.message,
      suggestion: c.suggestion,
    })),
    positiveAspects: raw.positive_aspects ?? [],
  };
}
