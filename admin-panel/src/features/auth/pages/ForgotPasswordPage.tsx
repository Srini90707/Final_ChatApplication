import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, CheckCircle2, Mail, Lock, Eye, EyeOff, AlertCircle, KeyRound } from 'lucide-react'
import {
  forgotPasswordSchema,
  ForgotPasswordFormValues,
  resetPasswordSchema,
  ResetPasswordFormValues,
} from '../schemas'
import { useAuth } from '../hooks/useAuth'
import { ROUTES } from '@/config/routes'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

type Step = 'email' | 'reset' | 'success'

export function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>('email')
  const [verifiedEmail, setVerifiedEmail] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [resetError, setResetError] = useState<string | null>(null)

  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const {
    forgotPassword,
    isSubmittingForgot,
    resetPassword,
    isResettingPassword,
  } = useAuth()

  // Form 1: Email verification
  const emailForm = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  // Form 2: Password reset
  const resetForm = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { code: '', password: '', confirmPassword: '' },
  })

  const onEmailSubmit = async (data: ForgotPasswordFormValues) => {
    setEmailError(null)
    try {
      // Same answer whether or not the address is an admin: the code only arrives if it is.
      await forgotPassword({ email: data.email.trim() })
      setVerifiedEmail(data.email.trim())
      setStep('reset')
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        'Could not send the reset code. Please try again.'
      setEmailError(message)
    }
  }

  const onResetSubmit = async (data: ResetPasswordFormValues) => {
    setResetError(null)
    try {
      await resetPassword({
        email: verifiedEmail,
        code: data.code.trim(),
        newPassword: data.password,
        confirmPassword: data.confirmPassword,
      })
      setStep('success')
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to reset password. Please try again.'
      setResetError(message)
    }
  }

  // --- Step 3: Success Screen ---
  if (step === 'success') {
    return (
      <div className="w-full max-w-[420px] mx-auto space-y-6 text-center animate-in fade-in duration-300">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shadow-sm">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Password reset complete!
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Your password for <strong className="text-foreground">{verifiedEmail}</strong> has been updated successfully.
            You can now sign in with your new password.
          </p>
        </div>
        <Link to={ROUTES.LOGIN} className="block pt-2">
          <Button className="w-full h-11 rounded-xl font-semibold text-sm bg-gradient-to-r from-[#FF6B1A] via-[#F97316] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white shadow-[0_4px_18px_rgba(255,107,26,0.32)]">
            Sign in now
          </Button>
        </Link>
      </div>
    )
  }

  // --- Step 2: New Password & Confirm Password ---
  if (step === 'reset') {
    return (
      <div className="w-full max-w-[420px] mx-auto space-y-7 animate-in fade-in duration-300">
        <div className="space-y-2 text-left">
          <button
            type="button"
            onClick={() => setStep('email')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#667085] hover:text-[#101828] dark:hover:text-stone-200 mb-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to email
          </button>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-[#FF6B1A]">
              <KeyRound className="w-5 h-5" />
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#101828] dark:text-stone-50">
              Set new password
            </h2>
          </div>
          <p className="text-sm text-[#667085] dark:text-stone-400 font-normal">
            If <span className="font-semibold text-foreground">{verifiedEmail}</span> is an admin account,
            we emailed it a 6-digit code (valid for 15 minutes). Enter it and choose a new password.
          </p>
        </div>

        {resetError && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-center gap-2.5 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{resetError}</span>
          </div>
        )}

        <form onSubmit={resetForm.handleSubmit(onResetSubmit)} className="space-y-4">
          {/* Emailed code */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
              Reset Code
            </label>
            <div className="relative">
              <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
              <Input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="6-digit code from the email"
                className="pl-10 tracking-widest"
                error={resetForm.formState.errors.code?.message}
                {...resetForm.register('code')}
              />
            </div>
          </div>

          {/* New Password */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
              New Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
              <Input
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter new password (min. 8 characters)"
                className="pl-10 pr-10"
                error={resetForm.formState.errors.password?.message}
                {...resetForm.register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 transition-colors"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
              <Input
                type={showConfirmPassword ? 'text' : 'password'}
                placeholder="Re-enter your new password"
                className="pl-10 pr-10"
                error={resetForm.formState.errors.confirmPassword?.message}
                {...resetForm.register('confirmPassword')}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 transition-colors"
                tabIndex={-1}
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            className="w-full h-11 rounded-xl font-semibold text-sm bg-gradient-to-r from-[#FF6B1A] via-[#F97316] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white shadow-[0_4px_18px_rgba(255,107,26,0.32)] hover:shadow-[0_6px_22px_rgba(255,107,26,0.4)] hover:-translate-y-0.5 transition-all duration-200"
            isLoading={isResettingPassword}
          >
            Reset Password
          </Button>
        </form>
      </div>
    )
  }

  // --- Step 1: Email Verification ---
  return (
    <div className="w-full max-w-[420px] mx-auto space-y-7 animate-in fade-in duration-300">
      <div className="space-y-2 text-left">
        <Link
          to={ROUTES.LOGIN}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#667085] hover:text-[#101828] dark:hover:text-stone-200 mb-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to sign in
        </Link>
        <h2 className="text-3xl font-extrabold tracking-tight text-[#101828] dark:text-stone-50">
          Reset password
        </h2>
        <p className="text-sm text-[#667085] dark:text-stone-400 font-normal">
          Enter your admin email address and we'll email you a reset code.
        </p>
      </div>

      {emailError && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-center gap-2.5 text-xs text-red-600 dark:text-red-400">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{emailError}</span>
        </div>
      )}

      <form onSubmit={emailForm.handleSubmit(onEmailSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
            Email Address
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <Input
              type="email"
              placeholder="admin@chatapp.io"
              className="pl-10"
              error={emailForm.formState.errors.email?.message}
              {...emailForm.register('email')}
            />
          </div>
        </div>

        <Button
          type="submit"
          className="w-full h-11 rounded-xl font-semibold text-sm bg-gradient-to-r from-[#FF6B1A] via-[#F97316] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white shadow-[0_4px_18px_rgba(255,107,26,0.32)] hover:shadow-[0_6px_22px_rgba(255,107,26,0.4)] hover:-translate-y-0.5 transition-all duration-200"
          isLoading={isSubmittingForgot}
        >
          Send Reset Code
        </Button>
      </form>
    </div>
  )
}
