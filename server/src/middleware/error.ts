import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'

export function notFound(req: Request, res: Response): void {
  res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy tài nguyên / 未找到资源' })
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Dữ liệu không hợp lệ / 数据校验失败',
      issues: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message
      }))
    })
    return
  }
  const message = err instanceof Error ? err.message : 'Unknown error'
  console.error('[error]', req.method, req.originalUrl, message)
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: 'Lỗi hệ thống, vui lòng thử lại / 系统错误，请重试',
    detail: message
  })
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}
