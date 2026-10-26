import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, Lock, Mail, AlertCircle, Shield } from 'lucide-react'
import { loginSchema, LoginFormValues } from '../schemas'
import { useAuth } from '../hooks/useAuth'
import { ROUTES } from '@/config/routes'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

export function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const { login, isLoggingIn, loginError } = useAuth()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: true },
  })

  const onSubmit = async (data: LoginFormValues) => {
    try {
      await login(data)
    } catch {
      // loginError handled in hook
    }
  }

  return (
    <div className="w-full max-w-[440px] mx-auto rounded-3xl p-7 sm:p-9 backdrop-blur-2xl bg-white/95 dark:bg-stone-900/95 border border-stone-200/90 dark:border-stone-800 shadow-[0_24px_50px_-12px_rgba(0,0,0,0.09),0_0_24px_rgba(255,107,26,0.06)] space-y-6 text-left">
      {/* Header with Security Badge */}
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 border border-orange-200/60 dark:border-orange-800/60 text-[11px] font-semibold text-[#EA580C] dark:text-orange-400 mb-1">
          <Shield className="w-3 h-3" />
          <span>Admin Portal</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#101828] dark:text-stone-50">
          Welcome back
        </h2>
        <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
          Enter your credentials to access the management portal.
        </p>
      </div>

      {loginError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive animate-in fade-in">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <p>{loginError}</p>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
            Email address
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400 pointer-events-none" />
            <Input
              type="email"
              placeholder="Enter your email"
              className="pl-10 h-11 border-stone-200 dark:border-stone-800 focus:border-[#FF6B1A] focus:ring-1 focus:ring-[#FF6B1A]/40 transition-all rounded-xl"
              error={errors.email?.message}
              {...register('email')}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
              Password
            </label>
            <Link
              to={ROUTES.FORGOT_PASSWORD}
              className="text-xs font-medium text-[#FF6B1A] hover:text-[#EA580C] dark:hover:text-orange-400 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400 pointer-events-none" />
            <Input
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your password"
              className="pl-10 pr-10 h-11 border-stone-200 dark:border-stone-800 focus:border-[#FF6B1A] focus:ring-1 focus:ring-[#FF6B1A]/40 transition-all rounded-xl"
              error={errors.password?.message}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center">
          <input
            id="rememberMe"
            type="checkbox"
            className="h-4 w-4 rounded border-stone-300 dark:border-stone-700 text-[#FF6B1A] focus:ring-[#FF6B1A]/40 accent-[#FF6B1A]"
            {...register('rememberMe')}
          />
          <label htmlFor="rememberMe" className="ml-2 block text-xs text-stone-600 dark:text-stone-400 cursor-pointer">
            Remember this session for 30 days
          </label>
        </div>

        <Button
          type="submit"
          className="w-full h-11 rounded-xl font-semibold text-sm bg-gradient-to-r from-[#FF6B1A] via-[#F97316] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white shadow-[0_6px_20px_rgba(255,107,26,0.36)] hover:shadow-[0_8px_25px_rgba(255,107,26,0.44)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
          isLoading={isLoggingIn}
        >
          Sign in to Dashboard
        </Button>
      </form>
    </div>
  )
}
