import React, { useState } from 'react'
import { User, Save, CheckCircle2, ShieldCheck } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { AdminUser } from '@/types'
import { formatDate } from '@/lib/formatters'

interface ProfileFormCardProps {
  user: AdminUser | null
}

export const ProfileFormCard: React.FC<ProfileFormCardProps> = ({ user }) => {
  const [profileSuccess, setProfileSuccess] = useState(false)

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault()
    setProfileSuccess(true)
    const timer = setTimeout(() => setProfileSuccess(false), 4000)
    return () => clearTimeout(timer)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <User className="w-4 h-4 text-orange-500" /> Administrator Profile
        </CardTitle>
        <CardDescription className="text-xs">
          Account identity and granted system permissions
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleProfileSave} className="space-y-4">
          {profileSuccess && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Profile updated successfully.
            </div>
          )}

          <div className="flex items-center gap-4 pb-4 border-b border-border">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                className="w-16 h-16 rounded-full object-cover ring-2 ring-orange-500/20"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-600 font-bold text-lg flex items-center justify-center">
                {user?.name?.slice(0, 2).toUpperCase() || 'AD'}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                  {user?.name}
                </h3>
                <Badge
                  variant="outline"
                  className="text-xs bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-400 border-orange-200"
                >
                  <ShieldCheck className="w-3 h-3 mr-1" /> {user?.role || 'SUPER_ADMIN'}
                </Badge>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">{user?.email}</p>
              <p className="text-[11px] text-stone-400 mt-1">
                Member since: {formatDate(user?.createdAt)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
                Display Name
              </label>
              <Input defaultValue={user?.name || 'Naru Srinivasa'} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
                Contact Email
              </label>
              <Input defaultValue={user?.email || 'admin@chatapp.io'} disabled />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" size="sm" className="gap-1.5 shadow-orange-btn">
              <Save className="w-3.5 h-3.5" /> Save Profile Details
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
