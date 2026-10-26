import React from 'react'
import { PageHeader } from '@/components/layout/PageHeader'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ChangePasswordFormValues } from '@/features/auth/schemas'
import { ProfileFormCard } from '../components/ProfileFormCard'
import { PasswordFormCard } from '../components/PasswordFormCard'
import { ThemeSelectorCard } from '../components/ThemeSelectorCard'

export const SettingsPage: React.FC = () => {
  const { user, changePassword, isChangingPassword } = useAuth()

  const handlePasswordSubmit = async (data: ChangePasswordFormValues) => {
    await changePassword(data)
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="Settings & Admin Profile"
        description="Manage your administrator credentials, password security, and theme preferences."
      />

      <ProfileFormCard user={user} />
      <PasswordFormCard
        isChanging={isChangingPassword}
        onSubmitPassword={handlePasswordSubmit}
      />
      <ThemeSelectorCard />
    </div>
  )
}
