import { execFileSync } from 'node:child_process'

const changes = execFileSync(
  'git',
  ['status', '--porcelain', 'packages/database/migrations'],
  { encoding: 'utf8' }
)

if (changes) {
  console.error(`Migrations are out of date:\n${changes}`)
  process.exit(1)
}
