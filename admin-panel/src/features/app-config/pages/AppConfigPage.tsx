import React from 'react'
import { Save, ShieldCheck } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Loader } from '@/components/common/Loader'
import { ServerFeatureState } from '@/components/common/ServerFeatureState'
import { formatDateTime } from '@/lib/formatters'
import { useAppConfigForm } from '../hooks/useAppConfigForm'
import { MaintenanceCard } from '../components/MaintenanceCard'
import { VersionConfigCard } from '../components/VersionConfigCard'
import { FeatureFlagsCard } from '../components/FeatureFlagsCard'
import { MediaLimitsCard } from '../components/MediaLimitsCard'
import { UnsavedChangesBar } from '../components/UnsavedChangesBar'

export const AppConfigPage: React.FC = () => {
  const form = useAppConfigForm()
  const { config } = form

  const header = (
    <PageHeader
      title="App configuration"
      description="Maintenance windows, version requirements and feature availability."
      actions={
        config && (
          <Button
            onClick={() => void form.handleSave()}
            isLoading={form.isSaving}
            disabled={!form.isDirty}
            className="gap-2 shadow-orange-btn"
          >
            <Save className="w-4 h-4" /> Save
          </Button>
        )
      }
    />
  )

  if (form.isLoading) return <Loader text="Loading configuration…" />
  if (!config) {
    return (
      <div className="space-y-6">
        {header}
        <ServerFeatureState
          feature="App configuration"
          error={form.loadError}
          onRetry={form.retryLoad}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {header}

      <form onSubmit={(e) => void form.handleSave(e)} className="space-y-6">
        <MaintenanceCard
          maintenanceMode={config.maintenanceMode}
          maintenanceMessage={config.maintenanceMessage}
          onModeChange={(checked) => form.updateField('maintenanceMode', checked)}
          onMessageChange={(msg) => form.updateField('maintenanceMessage', msg)}
        />
        <VersionConfigCard
          minVersion={config.minSupportedAppVersion}
          forceUpdate={config.forceUpdate}
          onMinVersionChange={(ver) => form.updateField('minSupportedAppVersion', ver)}
          onForceUpdateChange={(force) => form.updateField('forceUpdate', force)}
        />
        <FeatureFlagsCard
          features={config.features}
          onToggleFeature={(key, val) => form.updateFeature(key, val)}
        />
        <MediaLimitsCard
          mediaUploadLimitMb={config.features.mediaUploadLimitMb}
          maxGroupMembers={config.features.maxGroupMembers}
          onMediaLimitChange={(mb) => form.updateFeature('mediaUploadLimitMb', mb)}
          onGroupLimitChange={(max) => form.updateFeature('maxGroupMembers', max)}
        />

        <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" aria-hidden />
            Last changed by <strong className="text-foreground">{config.lastUpdatedBy}</strong>
          </span>
          <span>{formatDateTime(config.updatedAt)}</span>
        </div>
      </form>

      <UnsavedChangesBar
        isDirty={form.isDirty}
        isSaving={form.isSaving}
        justSaved={form.justSaved}
        saveError={form.saveError}
        onSave={() => void form.handleSave()}
        onDiscard={form.discard}
      />
    </div>
  )
}
