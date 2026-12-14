import { Router } from 'express'
import { z } from 'zod'
import { db } from '../db/index.js'
import { config } from '../config.js'
import { verifyPassword } from '../lib/password.js'
import { writeAudit } from '../lib/audit.js'
import { requireAuth, requireCsrf, clientIp, generateToken, hashToken, SESSION_COOKIE } from '../middleware/auth.js'
import { asyncHandler } from '../middleware/error.js'

const router = Router()

const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256)
})

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body)
    const rows = await db.query(
      'SELECT u.id, u.username, u.password_hash, u.full_name, u.language, u.is_active, r.code AS role_code, r.name_vi AS role_name_vi, r.name_zh AS role_name_zh, r.permissions FROM users u JOIN roles r ON r.id = u.role_id WHERE lower(u.username) = lower($1)',
      [body.username.trim()]
    )
    const user = rows[0]
    if (!user || !verifyPassword(body.password, String(user.password_hash))) {
      await writeAudit({
        entityType: 'auth',
        entityId: body.username,
        action: 'LOGIN_FAILED',
        ipAddress: clientIp(req)
      })
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Tên đăng nhập hoặc mật khẩu không đúng / 用户名或密码错误'
      })
      return
    }
    if (!user.is_active) {
      res.status(403).json({ error: 'ACCOUNT_DISABLED', message: 'Tài khoản đã bị vô hiệu hóa / 账号已被禁用' })
      return
    }

    const token = generateToken()
    const csrfToken = generateToken()
    const expiresAt = new Date(Date.now() + config.session.ttlHours * 3600 * 1000)
    await db.query(
      'INSERT INTO sessions (id, token_hash, csrf_token, user_id, ip_address, user_agent, expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [generateToken(), hashToken(token), csrfToken, Number(user.id), clientIp(req), req.header('user-agent') || null, expiresAt.toISOString()]
    )
    await db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [Number(user.id)])
    await writeAudit({
      entityType: 'auth',
      entityId: Number(user.id),
      action: 'LOGIN',
      userId: Number(user.id),
      userName: String(user.username),
      ipAddress: clientIp(req)
    })

    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.session.cookieSecure,
      maxAge: config.session.ttlHours * 3600 * 1000,
      path: '/'
    })

    res.json({
      user: {
        id: Number(user.id),
        username: String(user.username),
        fullName: String(user.full_name),
        language: String(user.language || 'vi'),
        role: {
          code: String(user.role_code),
          nameVi: String(user.role_name_vi),
          nameZh: String(user.role_name_zh)
        },
        permissions: Array.isArray(user.permissions) ? user.permissions : []
      },
      csrfToken
    })
  })
)

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = (req as unknown as { cookies?: Record<string, string> }).cookies?.[SESSION_COOKIE]
    if (token) {
      await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)])
    }
    res.clearCookie(SESSION_COOKIE, { path: '/' })
    res.json({ ok: true })
  })
)

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!
    res.json({
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        language: user.language,
        role: { code: user.roleCode },
        permissions: user.permissions
      },
      csrfToken: user.csrfToken
    })
  })
)

router.post(
  '/language',
  requireAuth,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const schema = z.object({ language: z.enum(['vi', 'zh']) })
    const body = schema.parse(req.body)
    await db.query('UPDATE users SET language = $1, updated_at = now() WHERE id = $2', [body.language, req.user!.id])
    await writeAudit({
      entityType: 'user',
      entityId: req.user!.id,
      action: 'UPDATE_LANGUAGE',
      fieldName: 'language',
      oldValue: req.user!.language,
      newValue: body.language,
      userId: req.user!.id,
      userName: req.user!.username
    })
    res.json({ ok: true, language: body.language })
  })
)

export default router
