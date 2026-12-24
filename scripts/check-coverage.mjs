import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const summaryPath = path.resolve('coverage/karukolpo-frontend/coverage-summary.json');
const ciSummaryOut = path.resolve('coverage/ci-summary.md');

if (!existsSync(summaryPath)) {
  console.error(`[check-coverage] Missing coverage summary at ${summaryPath}`);
  process.exit(1);
}

const summary = JSON.parse(readFileSync(summaryPath, 'utf8'));
const METRICS = ['statements', 'branches', 'functions', 'lines'];
const total = summary.total;

const failingFiles = [];
const passingFiles = [];

for (const [filePath, data] of Object.entries(summary)) {
  if (filePath === 'total') continue;
  const relPath = path.relative(process.cwd(), filePath);
  const failedMetrics = [];
  for (const metric of METRICS) {
    const pct = data[metric]?.pct ?? 0;
    if (pct < 100) {
      failedMetrics.push(`${metric}: ${pct}% (${data[metric].covered}/${data[metric].total})`);
    }
  }
  if (failedMetrics.length > 0) {
    failingFiles.push({ relPath, data, failedMetrics });
  } else {
    passingFiles.push({ relPath, data });
  }
}

const allPassed =
  failingFiles.length === 0 &&
  METRICS.every((m) => (total[m]?.pct ?? 0) === 100);

const badge = allPassed
  ? '![Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)'
  : '![Coverage](https://img.shields.io/badge/coverage-BELOW%20100%25-red)';

const lines = [
  `## ${allPassed ? '✅' : '❌'} Test Coverage Gate (100% Required)`,
  '',
  badge,
  '',
  '| Metric | Covered | Total | Percentage | Gate |',
  '| :--- | ---: | ---: | ---: | :---: |',
  ...METRICS.map((m) => {
    const d = total[m];
    const ok = (d?.pct ?? 0) === 100;
    return `| ${m[0].toUpperCase() + m.slice(1)} | ${d.covered} | ${d.total} | **${d.pct}%** | ${ok ? '✅ 100%' : '❌ < 100%'} |`;
  }),
  '',
];

if (failingFiles.length > 0) {
  lines.push(`### ❌ Files Below 100% Coverage (${failingFiles.length})`);
  lines.push('');
  lines.push('| File | Statements | Branches | Functions | Lines |');
  lines.push('| :--- | ---: | ---: | ---: | ---: |');
  for (const f of failingFiles) {
    const d = f.data;
    lines.push(
      `| \`${f.relPath}\` | ${d.statements.pct}% | ${d.branches.pct}% | ${d.functions.pct}% | ${d.lines.pct}% |`
    );
  }
  lines.push('');
}

if (passingFiles.length > 0) {
  lines.push(`<details><summary>✅ Passing Files at 100% (${passingFiles.length})</summary>`);
  lines.push('');
  lines.push('| File | Statements | Branches | Functions | Lines |');
  lines.push('| :--- | ---: | ---: | ---: | ---: |');
  for (const f of passingFiles) {
    const d = f.data;
    lines.push(
      `| \`${f.relPath}\` | ${d.statements.pct}% | ${d.branches.pct}% | ${d.functions.pct}% | ${d.lines.pct}% |`
    );
  }
  lines.push('');
  lines.push('</details>');
  lines.push('');
}

writeFileSync(ciSummaryOut, lines.join('\n'), 'utf8');

if (!allPassed) {
  console.error('\n[check-coverage] FAILED: 100% per-file test coverage is required.');
  for (const f of failingFiles) {
    console.error(`  - ${f.relPath}: ${f.failedMetrics.join(', ')}`);
  }
  console.error('');
  process.exit(1);
}

console.log(
  `\n[check-coverage] PASSED: All ${passingFiles.length} files are at 100% coverage across all metrics.\n`
);
