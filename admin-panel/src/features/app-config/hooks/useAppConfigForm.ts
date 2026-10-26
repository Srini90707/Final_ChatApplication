import { useState, useEffect } from 'react'
import { AppConfig } from '@/types'
import { useAppConfig, useUpdateAppConfig } from './useAppConfig'

export function useAppConfigForm() {
  const { data: config, isLoading } = useAppConfig()
  const updateMutation = useUpdateAppConfig()

  const [formState, setFormState] = useState<AppConfig | null>(null)
  const [successBanner, setSuccessBanner] = useState(false)

  useEffect(() => {
    if (config) {
      setFormState(config)
    }
  }, [config])

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!formState) return

    try {
      await updateMutation.mutateAsync(formState)
      setSuccessBanner(true)
      const timer = setTimeout(() => setSuccessBanner(false), 4000)
      return () => clearTimeout(timer)
    } catch {
      // Error handled by mutation
    }
  }

  const updateField = <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => {
    setFormState((prev) => (prev ? { ...prev, [key]: value } : null))
  }

  const updateFeature = <K extends keyof AppConfig['features']>(
    key: K,
    value: AppConfig['features'][K]
  ) => {
    setFormState((prev) =>
      prev ? { ...prev, features: { ...prev.features, [key]: value } } : null
    )
  }

  return {
    config: formState,
    isLoading: isLoading || !formState,
    isSaving: updateMutation.isPending,
    successBanner,
    handleSave,
    updateField,
    updateFeature,
  }
}
