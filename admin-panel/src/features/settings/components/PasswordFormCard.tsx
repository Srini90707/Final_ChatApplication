import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Lock, Key, CheckCircle2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { changePasswordSchema, ChangePasswordFormValues } from '@/features/auth/schemas'

interface PasswordFormCardProps {
  isChanging: boolean
  onSubmitPassword: (data: ChangePasswordFormValues) => Promise<void>
}

export const PasswordFormCard: React.FC<PasswordFormCardProps> = ({
  isChanging,
  onSubmitPassword,
}) => {
  const [passwordSuccess, setPasswordSuccess] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
  })

  const onFormSubmit = async (data: ChangePasswordFormValues) => {
    try {
      await onSubmitPassword(data)
      setPasswordSuccess(true)
      reset()
      const timer = setTimeout(() => setPasswordSuccess(false), 4000)
      return () => clearTimeout(timer)
    } catch {
      // Error handled by mutation
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Lock className="w-4 h-4 text-orange-500" /> Security & Password
        </CardTitle>
        <CardDescription className="text-xs">
          Update your account password with at least 8 characters
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-4">
          {passwordSuccess && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Password has been updated securely.
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
              Current Password
            </label>
            <Input
              type="password"
              placeholder="••••••••"
              error={errors.currentPassword?.message}
              {...register('currentPassword')}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
                New Password
              </label>
              <Input
                type="password"
                placeholder="••••••••"
                error={errors.newPassword?.message}
                {...register('newPassword')}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
                Confirm New Password
              </label>
              <Input
                type="password"
                placeholder="••••••••"
                error={errors.confirmPassword?.message}
                {...register('confirmPassword')}
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" size="sm" isLoading={isChanging} className="gap-1.5 shadow-orange-btn">
              <Key className="w-3.5 h-3.5" /> Update Password
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
