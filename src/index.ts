import { getPRFiles, postReview } from './github.js';
import { analyzeFiles } from './ai.js';
import { parseDiff, formatDiffForAI } from './parser.js';

async function main() {
  console.log('🤖 Starting AI Code Review...');

  const rawFiles = await getPRFiles();
  console.log(`📂 ${rawFiles.length} files changed`);

  const fileDiffs = parseDiff(rawFiles);
  if (fileDiffs.length === 0) {
    console.log('No text diffs to review (binary files only)');
    return;
  }

  const formattedDiffs = fileDiffs.map(formatDiffForAI);

  console.log('🧠 Calling GPT-4o...');
  const result = await analyzeFiles(formattedDiffs);
  console.log(`✅ ${result.comments.length} comments | risk=${result.riskLevel}`);

  console.log('💬 Posting review to GitHub...');
  await postReview(result, rawFiles.length);
  console.log('✅ Done.');
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});
