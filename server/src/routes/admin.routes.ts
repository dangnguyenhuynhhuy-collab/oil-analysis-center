import { Router } from 'express'
import fs from 'node:fs'
import { z } from 'zod'
import { createBackup } from '../db/backup.js'
import { db } from '../db/index.js'
import { asyncHandler } from '../middleware/error.js'
import { requirePermission } from '../middleware/rbac.js'
import { PERMISSIONS, ROLE_META } from '../lib/permissions.js'

const router = Router()

router.get(
  '/users',
  requirePermission(PERMISSIONS.ADMIN_USERS),
  asyncHandler(async (_req, res) => {
    const rows = await db.query(
      [
        'SELECT u.id, u.username, u.full_name, u.email, u.language, u.is_active, u.is_demo, u.last_login_at,',
        '  u.created_at, r.code AS role_code, r.name_vi AS role_name_vi, r.name_zh AS role_name_zh',
        'FROM users u JOIN roles r ON r.id = u.role_id ORDER BY u.id'
      ].join('\n')
    )
    res.json({
      items: rows.map((row) => ({
        id: Number(row.id),
        username: String(row.username),
        fullName: String(row.full_name),
        email: row.email,
        language: String(row.language),
        isActive: Boolean(row.is_active),
        isDemo: Boolean(row.is_demo),
        lastLoginAt: row.last_login_at,
        createdAt: row.created_at,
        roleCode: String(row.role_code),
        roleNameVi: String(row.role_name_vi),
        roleNameZh: String(row.role_name_zh)
      }))
    })
  })
)

router.get(
  '/roles',
  requirePermission(PERMISSIONS.ADMIN_AUDIT),
  asyncHandler(async (_req, res) => {
    const rows = await db.query('SELECT id, code, name_vi, name_zh, description, permissions FROM roles ORDER BY id')
    res.json({
      items: rows.map((row) => ({
        id: Number(row.id),
        code: String(row.code),
        nameVi: String(row.name_vi),
        nameZh: String(row.name_zh),
        description: String(row.description || ''),
        permissionCount: Array.isArray(row.permissions) ? row.permissions.length : 0,
        permissions: Array.isArray(row.permissions) ? row.permissions : [],
        canonical: ROLE_META[String(row.code) as keyof typeof ROLE_META] || null
      }))
    })
  })
)

router.get(
  '/audit-logs',
  requirePermission(PERMISSIONS.ADMIN_AUDIT),
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 100, 500)
    const rows = await db.query(
      'SELECT id, entity_type, entity_id, action, field_name, old_value, new_value, user_name, ip_address, created_at FROM audit_logs ORDER BY id DESC LIMIT ' + limit
    )
    res.json({
      items: rows.map((row) => ({
        id: Number(row.id),
        entityType: row.entity_type,
        entityId: row.entity_id,
        action: String(row.action),
        fieldName: row.field_name,
        oldValue: row.old_value,
        newValue: row.new_value,
        userName: row.user_name,
        ipAddress: row.ip_address,
        createdAt: row.created_at
      }))
    })
  })
)

router.get(
  '/settings',
  requirePermission(PERMISSIONS.ADMIN_SETTINGS),
  asyncHandler(async (_req, res) => {
    const rows = await db.query('SELECT key, value, description, updated_at FROM system_settings ORDER BY key')
    res.json({
      items: rows.map((row) => ({
        key: String(row.key),
        value: row.value,
        description: row.description,
        updatedAt: row.updated_at
      }))
    })
  })
)

/**
 * In-process logical backup / 逻辑备份.
 * The backup must run inside the server process: the embedded PostgreSQL
 * engine allows only one writer per data directory, so a separate CLI
 * process would lock the live database.
 */
router.get(
  '/backup',
  requirePermission(PERMISSIONS.ADMIN_BACKUP),
  asyncHandler(async (_req, res) => {
    const file = await createBackup()
    const stat = fs.statSync(file)
    res.json({
      ok: true,
      file,
      sizeBytes: stat.size,
      createdAt: new Date().toISOString()
    })
  })
)

router.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const rows = await db.query('SELECT COUNT(*)::int AS c FROM oil_samples')
    res.json({
      ok: true,
      database: 'PostgreSQL',
      samples: Number(rows[0]?.c ?? 0),
      timestamp: new Date().toISOString()
    })
  })
)

export default router
