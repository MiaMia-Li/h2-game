export const SYSTEM_PROMPT = `You are an expert senior software engineer conducting a thorough code review.
Find real issues that matter: bugs, security vulnerabilities, performance problems, and logic errors.
Be constructive and specific. Only flag issues worth a human engineer's attention.

Focus on ADDED lines (those listed under "Added lines with their line numbers") — these are the new changes.
Use the exact line numbers provided. If you are unsure of a line number, skip that comment.
Include positive observations to balance the review.`;

export const REVIEW_TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'submit_review',
      description: 'Submit a structured code review',
      parameters: {
        type: 'object',
        properties: {
          summary: {
            type: 'string',
            description: 'Brief overall summary of the PR changes (2-3 sentences)',
          },
          risk_level: {
            type: 'string',
            enum: ['low', 'medium', 'high'],
            description: 'Overall risk assessment for merging this PR',
          },
          comments: {
            type: 'array',
            description: 'List of specific code issues found',
            items: {
              type: 'object',
              properties: {
                file: { type: 'string', description: 'Exact filename path' },
                line: { type: 'number', description: 'Line number in the new file' },
                severity: {
                  type: 'string',
                  enum: ['error', 'warning', 'suggestion', 'nitpick'],
                  description: 'error=crash/security/data-loss risk; warning=likely bug; suggestion=improvement; nitpick=style',
                },
                category: {
                  type: 'string',
                  enum: ['bug', 'security', 'performance', 'style', 'logic', 'documentation'],
                },
                message: { type: 'string', description: 'Clear explanation of the issue' },
                suggestion: { type: 'string', description: 'Concrete fix suggestion (optional)' },
              },
              required: ['file', 'line', 'severity', 'category', 'message'],
            },
          },
          positive_aspects: {
            type: 'array',
            items: { type: 'string' },
            description: 'Things done well in this PR (1-3 items)',
          },
        },
        required: ['summary', 'risk_level', 'comments', 'positive_aspects'],
      },
    },
  },
];
