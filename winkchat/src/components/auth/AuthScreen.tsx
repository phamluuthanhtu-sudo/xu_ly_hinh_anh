'use client'

import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MessageCircle, Phone, Mail, AtSign } from 'lucide-react'
import { useAuthStore } from '@/store/auth'

type Mode = 'login' | 'register'

/** Detect what kind of identifier the user typed (phone / Gmail / username). */
function detectKind(v: string): 'phone' | 'email' | 'username' | null {
  const t = v.trim()
  if (!t) return null
  if (/^[0+\d][\d\s.\-()]{8,14}$/.test(t)) return 'phone'
  if (t.includes('@')) return 'email'
  if (/^[a-zA-Z0-9_]{3,20}$/.test(t)) return 'username'
  return null
}

const KIND_META: Record<'phone' | 'email' | 'username', { icon: typeof Phone; label: string }> = {
  phone: { icon: Phone, label: 'Số điện thoại' },
  email: { icon: Mail, label: 'Gmail' },
  username: { icon: AtSign, label: 'Tên đăng nhập' },
}

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('login')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const login = useAuthStore((s) => s.login)
  const register = useAuthStore((s) => s.register)

  const kind = useMemo(() => detectKind(identifier), [identifier])

  const switchMode = (m: Mode) => {
    setMode(m)
    setError(null)
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      if (mode === 'login') {
        await login(identifier.trim(), password)
      } else {
        await register(identifier.trim(), password, name.trim())
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="wc-panel flex min-h-dvh flex-col items-center justify-center px-8">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="w-full max-w-[320px]"
      >
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="wc-bg-green flex h-20 w-20 items-center justify-center rounded-2xl shadow-lg shadow-[#07C160]/25">
            <MessageCircle size={44} className="text-white" strokeWidth={1.8} />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-black/85 dark:text-white/90">WinkChat</h1>
            <p className="mt-1 text-sm text-neutral-500">Nhắn tin &amp; kết nối mọi lúc, mọi nơi</p>
          </div>
        </div>

        {/* Mode tabs */}
        <div className="mb-6 grid grid-cols-2 rounded-xl bg-black/5 p-1 dark:bg-white/10">
          {(
            [
              ['login', 'Đăng nhập'],
              ['register', 'Đăng ký'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                mode === m ? 'wc-panel text-[#07C160] shadow-sm' : 'text-neutral-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="identifier" className="flex items-center justify-between">
              <span>SĐT / Gmail / Tên đăng nhập</span>
              {kind && (
                <span className="flex items-center gap-1 text-[11px] font-normal text-[#07C160]">
                  {(() => {
                    const Icon = KIND_META[kind].icon
                    return <Icon size={12} />
                  })()}
                  {KIND_META[kind].label}
                </span>
              )}
            </Label>
            <div className="relative">
              <Input
                id="identifier"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="09xx…, email hoặc username"
                required
                autoCapitalize="none"
                autoCorrect="off"
                inputMode={kind === 'phone' ? 'tel' : 'text'}
                className="h-11"
              />
            </div>
          </div>

          {mode === 'register' && (
            <div className="space-y-1.5">
              <Label htmlFor="name">Tên hiển thị</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Nguyễn Minh"
                autoCapitalize="words"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="password">Mật khẩu</Label>
            <Input
              id="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tối thiểu 6 ký tự"
              required
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/50 dark:text-red-400">
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={submitting || !identifier.trim() || !password}
            className="wc-bg-green h-11 w-full text-base font-semibold text-white hover:bg-[#06ad56] active:bg-[#059a4c]"
          >
            {submitting ? 'Đang xử lý...' : mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
          </Button>

          {mode === 'register' && (
            <p className="text-center text-xs leading-5 text-neutral-400">
              Đăng ký bằng số điện thoại, Gmail hoặc tên đăng nhập — mật khẩu tối thiểu 6 ký tự.
            </p>
          )}
        </form>

        {mode === 'login' && (
          <div className="mt-8 rounded-xl bg-black/[0.03] p-4 text-center text-xs leading-5 text-neutral-500 dark:bg-white/5">
            <p className="font-medium text-neutral-600 dark:text-neutral-300">Tài khoản demo (mật khẩu: 123456)</p>
            <p className="mt-1">minhnguyen · 0901234567 · minhnguyen@gmail.com</p>
            <p className="mt-0.5">hoặc thuha · quocbao · linhchi · hoangnam · maianh</p>
          </div>
        )}
      </motion.div>
    </div>
  )
}
