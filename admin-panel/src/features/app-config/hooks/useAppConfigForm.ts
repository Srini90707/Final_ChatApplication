import { useEffect, useMemo, useState } from 'react'
import { AppConfig } from '@/types'
import { useAppConfig, useUpdateAppConfig } from './useAppConfig'

const SAVED_BANNER_MS = 4000

/**
 * Edits a local copy of the configuration. Changes reach the server only on Save; until then the
 * page shows them as unsaved, offers Discard, and warns before the tab is closed.
 */
export function useAppConfigForm() {
  const query = useAppConfig()
  const updateMutation = useUpdateAppConfig()
  const saved = query.data

  // Local edits over the server copy. null = no edits: the form shows the server's values, and
  // a background refetch can never wipe edits in progress (they live here until Save/Discard).
  const [edits, setEdits] = useState<AppConfig | null>(null)
  const [justSaved, setJustSaved] = useState(false)
  const draft = edits ?? saved ?? null

  const isDirty = useMemo(
    () => Boolean(edits && saved && JSON.stringify(edits) !== JSON.stringify(saved)),
    [edits, saved]
  )

  useEffect(() => {
    if (!isDirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isDirty])

  useEffect(() => {
    if (!justSaved) return
    const timer = window.setTimeout(() => setJustSaved(false), SAVED_BANNER_MS)
    return () => window.clearTimeout(timer)
  }, [justSaved])

  const handleSave = async (event?: React.FormEvent) => {
    event?.preventDefault()
    if (!draft || !isDirty) return
    updateMutation.reset()
    try {
      await updateMutation.mutateAsync(draft) // stores the server's copy in the query cache
      setEdits(null)
      setJustSaved(true)
    } catch {
      // Shown through saveError; the draft is kept so nothing typed is lost.
    }
  }

  const updateField = <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => {
    setEdits((prev) => {
      const base = prev ?? saved
      return base ? { ...base, [key]: value } : prev
    })
  }

  const updateFeature = <K extends keyof AppConfig['features']>(
    key: K,
    value: AppConfig['features'][K]
  ) => {
    setEdits((prev) => {
      const base = prev ?? saved
      return base ? { ...base, features: { ...base.features, [key]: value } } : prev
    })
  }

  const discard = () => {
    setEdits(null)
    updateMutation.reset()
  }

  return {
    config: draft,
    isLoading: query.isPending,
    loadError: query.error,
    retryLoad: () => void query.refetch(),
    isSaving: updateMutation.isPending,
    saveError: updateMutation.error,
    isDirty,
    justSaved,
    handleSave,
    discard,
    updateField,
    updateFeature,
  }
}
