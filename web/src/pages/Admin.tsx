import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useI18n } from '../i18n'
import { formatDate } from '../lib/format'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/EmptyState'

type AdminUser = {
  id: number
  username: string
  fullName: string
  email: string | null
  language: string
  isActive: boolean
  isDemo: boolean
  lastLoginAt: string | null
  createdAt: string
  roleCode: string
  roleNameVi: string
  roleNameZh: string
}

type AdminRole = {
  id: number
  code: string
  nameVi: string
  nameZh: string
  description: string
  permissionCount: number
  permissions: string[]
}

type AuditLog = {
  id: number
  entityType: string | null
  entityId: string | null
  action: string
  fieldName: string | null
  oldValue: string | null
  newValue: string | null
  userName: string | null
  ipAddress: string | null
  createdAt: string
}

type Setting = {
  key: string
  value: unknown
  description: string | null
  updatedAt: string
}

const TABS = ['users', 'roles', 'audit', 'settings'] as const
type Tab = (typeof TABS)[number]

export function Admin() {
  const { t, language } = useI18n()
  const [tab, setTab] = useState<Tab>('users')
  const [users, setUsers] = useState<AdminUser[]>([])
  const [roles, setRoles] = useState<AdminRole[]>([])
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [settings, setSettings] = useState<Setting[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    const loaders = [
      api<{ items: AdminUser[] }>('/admin/users').then((d) => setUsers(d.items)).catch(() => setUsers([])),
      api<{ items: AdminRole[] }>('/admin/roles').then((d) => setRoles(d.items)).catch(() => setRoles([])),
      api<{ items: AuditLog[] }>('/admin/audit-logs').then((d) => setLogs(d.items)).catch(() => setLogs([])),
      api<{ items: Setting[] }>('/admin/settings').then((d) => setSettings(d.items)).catch(() => setSettings([]))
    ]
    void Promise.all(loaders).finally(() => setLoading(false))
  }, [])

  const tabLabel: Record<Tab, string> = {
    users: t('admin.users'),
    roles: t('admin.roles'),
    audit: t('admin.audit'),
    settings: t('admin.settings')
  }

  return (
    <div>
      <PageHeader title={t('admin.title')} subtitle={t('admin.subtitle')} />

      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={
              tab === item
                ? 'btn bg-navy-800 text-white'
                : 'btn border border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
            }
          >
            {tabLabel[item]}
          </button>
        ))}
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">{t('loading')}</div>
        ) : tab === 'users' ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th>{t('admin.username')}</th>
                  <th>{t('admin.fullName')}</th>
                  <th>{t('admin.role')}</th>
                  <th>{t('admin.status')}</th>
                  <th>{t('admin.lastLogin')}</th>
                </tr>
              </thead>
              <tbody className="table-body">
                {users.map((user) => (
                  <tr key={user.id}>
                    <td className="font-mono text-xs font-semibold text-navy-800">{user.username}</td>
                    <td>
                      {user.fullName}
                      {user.isDemo && (
                        <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">DEMO</span>
                      )}
                    </td>
                    <td>{language === 'zh' ? user.roleNameZh : user.roleNameVi}</td>
                    <td>
                      <span className={user.isActive ? 'text-emerald-600' : 'text-slate-400'}>
                        {user.isActive ? t('admin.active') : t('admin.inactive')}
                      </span>
                    </td>
                    <td>{user.lastLoginAt ? formatDate(user.lastLoginAt) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tab === 'roles' ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th>{t('admin.role')}</th>
                  <th>{t('admin.description')}</th>
                  <th className="text-right">{t('admin.permissionCount')}</th>
                </tr>
              </thead>
              <tbody className="table-body">
                {roles.map((role) => (
                  <tr key={role.id}>
                    <td>
                      <span className="font-semibold text-navy-900">{language === 'zh' ? role.nameZh : role.nameVi}</span>
                      <span className="ml-2 font-mono text-xs text-slate-400">{role.code}</span>
                    </td>
                    <td className="max-w-xl whitespace-normal text-slate-600">{role.description}</td>
                    <td className="text-right tabular-nums">{role.permissionCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tab === 'audit' ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th>{t('admin.action')}</th>
                  <th>{t('admin.entity')}</th>
                  <th>{t('admin.oldValue')}</th>
                  <th>{t('admin.newValue')}</th>
                  <th>{t('admin.fullName')}</th>
                  <th>{t('admin.lastLogin')}</th>
                </tr>
              </thead>
              <tbody className="table-body">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="font-mono text-xs font-semibold text-navy-800">{log.action}</td>
                    <td className="text-xs">
                      {log.entityType}
                      {log.entityId ? ' #' + log.entityId : ''}
                    </td>
                    <td className="max-w-xs truncate text-xs text-slate-500">{log.oldValue ?? '—'}</td>
                    <td className="max-w-xs truncate text-xs text-slate-700">{log.newValue ?? '—'}</td>
                    <td className="text-xs">{log.userName ?? '—'}</td>
                    <td className="text-xs">{formatDate(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  <th>{t('admin.key')}</th>
                  <th>{t('admin.value')}</th>
                  <th>{t('admin.description')}</th>
                </tr>
              </thead>
              <tbody className="table-body">
                {settings.map((setting) => (
                  <tr key={setting.key}>
                    <td className="font-mono text-xs font-semibold text-navy-800">{setting.key}</td>
                    <td className="max-w-md truncate font-mono text-xs text-slate-600">
                      {typeof setting.value === 'string' ? setting.value : JSON.stringify(setting.value)}
                    </td>
                    <td className="max-w-md whitespace-normal text-xs text-slate-500">{setting.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && tab === 'users' && users.length === 0 && <EmptyState />}
      </div>
    </div>
  )
}
