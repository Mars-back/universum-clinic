import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const pattern =
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?!?: .+$/;

const mode = process.argv[2];
const value = process.argv[3];

let messages;

if (mode === '--file') {
  messages = [readFileSync(value, 'utf8').split(/\r?\n/)[0]];
} else {
  messages = execFileSync('git', ['log', '--no-merges', '--format=%s', value], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .filter(Boolean);
}

for (const message of messages) {
  if (!pattern.test(message)) {
    console.error(`Неправильна назва коміту: ${message}`);
    process.exitCode = 1;
  }
}

if (!process.exitCode) {
  console.log('Conventional Commits: OK');
}
