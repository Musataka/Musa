import pg from 'pg'

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 12,
  idleTimeoutMillis: 30000
})

export const query = (text, params) => pool.query(text, params)
export const many = async (text, params) => (await pool.query(text, params)).rows
export const one = async (text, params) => (await pool.query(text, params)).rows[0] ?? null

export default pool
