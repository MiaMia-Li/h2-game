export interface ReviewComment {
  file: string;
  line: number;
  severity: 'error' | 'warning' | 'suggestion' | 'nitpick';
  category: 'bug' | 'security' | 'performance' | 'style' | 'logic' | 'documentation';
  message: string;
  suggestion?: string;
}

export interface ReviewResult {
  summary: string;
  riskLevel: 'low' | 'medium' | 'high';
  comments: ReviewComment[];
  positiveAspects: string[];
}

export interface FileDiff {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
  addedLines: Map<number, string>;
}
