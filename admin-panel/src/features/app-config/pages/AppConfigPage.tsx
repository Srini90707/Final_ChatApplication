import React from 'react'
import { Save, CheckCircle2, ShieldCheck } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Loader } from '@/components/common/Loader'
import { formatDateTime } from '@/lib/formatters'
import { useAppConfigForm } from '../hooks/useAppConfigForm'
import { MaintenanceCard } from '../components/MaintenanceCard'
import { VersionConfigCard } from '../components/VersionConfigCard'
import { FeatureFlagsCard } from '../components/FeatureFlagsCard'
import { MediaLimitsCard } from '../components/MediaLimitsCard'

export const AppConfigPage: React.FC = () => {
  const {
    config,
    isLoading,
    isSaving,
    successBanner,
    handleSave,
    updateField,
    updateFeature,
  } = useAppConfigForm()

  if (isLoading) {
    return <Loader text="Loading global application configuration..." />
  }

  if (!config) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
        <p className="text-base font-semibold text-[#172033] dark:text-stone-100">
          Unable to load application configuration
        </p>
        <p className="text-sm text-[#64748B] dark:text-stone-400 mt-1 max-w-md">
          The server returned an error or your session may have expired. Please refresh or sign in again.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Application Configuration & Feature Flags"
        description="Toggle live feature availability, manage maintenance windows, and control version compatibility."
        actions={
          <Button onClick={() => handleSave()} isLoading={isSaving} className="gap-2 shadow-orange-btn">
            <Save className="w-4 h-4" /> Save Configuration
          </Button>
        }
      />

      {successBanner && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300 animate-in fade-in">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <p className="font-medium">
            System configuration successfully updated and propagated to mobile client sync servers!
          </p>
        </div>
      )}

      <form onSubmit={(e) => handleSave(e)} className="space-y-6">
        <MaintenanceCard
          maintenanceMode={config.maintenanceMode}
          maintenanceMessage={config.maintenanceMessage}
          onModeChange={(checked) => updateField('maintenanceMode', checked)}
          onMessageChange={(msg) => updateField('maintenanceMessage', msg)}
        />

        <VersionConfigCard
          minVersion={config.minSupportedAppVersion}
          forceUpdate={config.forceUpdate}
          onMinVersionChange={(ver) => updateField('minSupportedAppVersion', ver)}
          onForceUpdateChange={(force) => updateField('forceUpdate', force)}
        />

        <FeatureFlagsCard
          features={config.features}
          onToggleFeature={(key, val) => updateFeature(key, val)}
        />

        <MediaLimitsCard
          mediaUploadLimitMb={config.features.mediaUploadLimitMb}
          maxGroupMembers={config.features.maxGroupMembers}
          onMediaLimitChange={(mb) => updateFeature('mediaUploadLimitMb', mb)}
          onGroupLimitChange={(max) => updateFeature('maxGroupMembers', max)}
        />

        <div className="flex items-center justify-between text-xs text-stone-500 px-1">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            Last modified by: <strong className="text-stone-900 dark:text-stone-100">{config.lastUpdatedBy}</strong>
          </span>
          <span>{formatDateTime(config.updatedAt)}</span>
        </div>
      </form>
    </div>
  )
}
