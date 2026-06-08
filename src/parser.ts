import type { FileDiff } from './types.js';

export function parseDiff(files: any[]): FileDiff[] {
  return files
    .filter(f => f.patch)
    .map(f => ({
      filename: f.filename,
      status: f.status,
      additions: f.additions,
      deletions: f.deletions,
      patch: f.patch,
      addedLines: extractAddedLines(f.patch ?? ''),
    }));
}

function extractAddedLines(patch: string): Map<number, string> {
  const result = new Map<number, string>();
  let currentNewLine = 0;

  for (const line of patch.split('\n')) {
    const hunkMatch = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunkMatch) {
      currentNewLine = parseInt(hunkMatch[1], 10) - 1;
      continue;
    }
    if (line.startsWith('+') && !line.startsWith('+++')) {
      currentNewLine++;
      result.set(currentNewLine, line.slice(1));
    } else if (!line.startsWith('-')) {
      currentNewLine++;
    }
  }

  return result;
}

export function formatDiffForAI(file: FileDiff): string {
  const lines: string[] = [
    `File: ${file.filename} (${file.status}, +${file.additions} -${file.deletions})`,
    '',
    'Added lines (line number → content):',
  ];

  for (const [lineNum, content] of file.addedLines) {
    lines.push(`  L${lineNum}: ${content}`);
  }

  if (file.patch) {
    lines.push('', 'Full unified diff:', file.patch);
  }

  return lines.join('\n');
}
