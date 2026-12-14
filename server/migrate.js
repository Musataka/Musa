import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pool from './db.js'

const here = path.dirname(fileURLToPath(import.meta.url))

async function main() {
  const sql = await fs.readFile(path.join(here, 'schema.sql'), 'utf8')
  await pool.query(sql)
  console.log('[migrate] schema applied')
  await pool.end()
}

main().catch((err) => {
  console.error('[migrate] failed:', err.message)
  process.exit(1)
})
