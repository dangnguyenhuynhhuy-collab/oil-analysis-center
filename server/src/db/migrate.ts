import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { db } from './index.js'
import { config } from '../config.js'
import { hashPassword } from '../lib/password.js'
import { ROLE_META, ROLE_PERMISSIONS, type RoleCode } from '../lib/permissions.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/**
 * Guarantees that at least one administrator exists so a freshly created
 * (empty) database can still be accessed and populated. The bootstrap
 * account is a real system account, never demo data.
 */
/**
 * The four canonical roles are part of the schema, not of the demo data, so
 * they must exist in every installation (including an empty database).
 */
export async function ensureRoles(): Promise<void> {
  for (const code of Object.keys(ROLE_META) as RoleCode[]) {
    const meta = ROLE_META[code]
    await db.query(
      'INSERT INTO roles (code, name_vi, name_zh, description, permissions) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (code) DO UPDATE SET name_vi = EXCLUDED.name_vi, name_zh = EXCLUDED.name_zh, description = EXCLUDED.description, permissions = EXCLUDED.permissions, updated_at = now()',
      [code, meta.name_vi, meta.name_zh, meta.description_vi, JSON.stringify(ROLE_PERMISSIONS[code])]
    )
  }
}

export async function ensureBootstrapAdmin(): Promise<void> {
  const rows = await db.query('SELECT COUNT(*)::int AS c FROM users')
  if (Number(rows[0]?.c ?? 0) > 0) return

  const username = process.env.BOOTSTRAP_ADMIN_USERNAME || 'admin'
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || 'Oac@2026'
  await ensureRoles()
  const roleRows = await db.query("SELECT id FROM roles WHERE code = 'ADMIN'")
  const roleId = Number(roleRows[0]?.id)
  if (!roleId) throw new Error('Role ADMIN is missing, run the migration first')

  await db.query(
    'INSERT INTO users (username, password_hash, full_name, email, role_id, language, is_active, is_demo) VALUES ($1,$2,$3,$4,$5,$6,TRUE,FALSE)',
    [username, hashPassword(password), 'Quản trị hệ thống', null, roleId, 'vi']
  )
  await db.query(
    "INSERT INTO system_settings (key, value, description) VALUES ('dataset_mode', $1, 'Chế độ dữ liệu / 数据模式') ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = now()",
    [JSON.stringify({ mode: 'EMPTY' }), JSON.stringify({ mode: 'EMPTY' })]
  )
  console.log('[db] bootstrap administrator created: ' + username)
}

export async function runMigration(): Promise<void> {
  const schemaPath = path.resolve(__dirname, 'schema.sql')
  const sql = fs.readFileSync(schemaPath, 'utf8')
  await db.exec(sql)

  const tables = [
    'roles', 'users', 'sessions', 'factories', 'departments', 'production_lines',
    'equipment', 'sampling_points', 'oil_master', 'oil_standards', 'test_plans',
    'oil_samples', 'laboratory_results', 'result_revisions', 'abnormality_records',
    'corrective_actions', 'attachments', 'audit_logs', 'ai_analysis_history',
    'system_settings'
  ]
  const rows = await db.query(
    'SELECT table_name FROM information_schema.tables WHERE table_schema = $1',
    ['public']
  )
  const existing = new Set(rows.map((r) => String(r.table_name)))
  const missing = tables.filter((t) => !existing.has(t))
  if (missing.length) {
    throw new Error('Migration incomplete, missing tables: ' + missing.join(', '))
  }
  console.log('[db] migration complete. tables=' + tables.length + ' engine=' + db.engine)
  // keep one single abnormality code format in every installation: ABN-YYYYMM-NNNN
  await db.query(
    "UPDATE abnormality_records a SET code = 'ABN-' || substr(a.code, 5, 6) || '-' || right('000' || substr(a.code, 12), 4) " +
      "WHERE a.code ~ '^ABN-\\d{6}-\\d+$' AND length(substr(a.code, 12)) <> 4 AND NOT EXISTS (" +
      "SELECT 1 FROM abnormality_records b WHERE b.code = 'ABN-' || substr(a.code, 5, 6) || '-' || right('000' || substr(a.code, 12), 4))"
  )
  // the permission catalogue is part of the schema: keep the four canonical
  // roles in sync with lib/permissions.ts on every migration
  await ensureRoles()
}

if (process.argv[1] && process.argv[1].endsWith('migrate.ts')) {
  runMigration()
    .then(async () => {
      await db.close()
      process.exit(0)
    })
    .catch(async (err) => {
      console.error('[db] migration failed', err)
      await db.close().catch(() => undefined)
      process.exit(1)
    })
}

export const dataDir = config.db.dataDir
