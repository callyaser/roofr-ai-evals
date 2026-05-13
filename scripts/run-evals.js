#!/usr/bin/env node
/**
 * run-evals.js
 *
 * Wrapper around `promptfoo eval` that prints a human-readable summary
 * of pass/fail results after the run completes. Useful for CI output
 * and for quick local sanity checks.
 *
 * Usage:
 *   node scripts/run-evals.js
 *
 * Requirements:
 *   ANTHROPIC_API_KEY must be set in your environment.
 *   Run `npm install` first.
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const RESULTS_PATH = path.join(__dirname, '..', 'eval-results', 'latest.json');

function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('ERROR: ANTHROPIC_API_KEY is not set.');
    console.error('Export it before running: export ANTHROPIC_API_KEY=sk-ant-...');
    process.exit(1);
  }

  console.log('Running Promptfoo eval suite...\n');

  try {
    execSync('npx promptfoo eval --no-cache', {
      stdio: 'inherit',
      cwd: path.join(__dirname, '..'),
    });
  } catch (err) {
    console.error('\nEval run failed. Check the output above for details.');
    process.exit(1);
  }

  if (!fs.existsSync(RESULTS_PATH)) {
    console.warn('\nNo results file found. Did the eval complete?');
    return;
  }

  const results = JSON.parse(fs.readFileSync(RESULTS_PATH, 'utf8'));
  const { results: testResults } = results;

  if (!testResults || !Array.isArray(testResults)) {
    console.warn('Results file format unexpected — check promptfoo version.');
    return;
  }

  let passed = 0;
  let failed = 0;
  const failures = [];

  for (const result of testResults) {
    const allPassed = result.gradingResult?.pass ?? false;
    if (allPassed) {
      passed++;
    } else {
      failed++;
      failures.push({
        description: result.testCase?.description ?? 'Unknown test',
        reason: result.gradingResult?.reason ?? 'No reason provided',
      });
    }
  }

  const total = passed + failed;
  const pct = total > 0 ? Math.round((passed / total) * 100) : 0;

  console.log('\n═══════════════════════════════════════');
  console.log('  Eval Results Summary');
  console.log('═══════════════════════════════════════');
  console.log(`  Total tests : ${total}`);
  console.log(`  Passed      : ${passed}`);
  console.log(`  Failed      : ${failed}`);
  console.log(`  Pass rate   : ${pct}%`);
  console.log('═══════════════════════════════════════\n');

  if (failures.length > 0) {
    console.log('Failed tests:\n');
    for (const f of failures) {
      console.log(`  ✗ ${f.description}`);
      console.log(`    ${f.reason}\n`);
    }
  }

  // Exit with non-zero code if any tests failed — makes this usable in CI
  process.exit(failed > 0 ? 1 : 0);
}

main();
