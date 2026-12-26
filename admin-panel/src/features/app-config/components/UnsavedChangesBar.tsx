import React from 'react'
import { AlertTriangle, CheckCircle2, Save, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { parseApiError } from '@/lib/error-handler'

interface UnsavedChangesBarProps {
  isDirty: boolean
  isSaving: boolean
  justSaved: boolean
  saveError: unknown
  onSave: () => void
  onDiscard: () => void
}

/** Sticks to the bottom of the page while there is something to save, or a save result to show. */
export function UnsavedChangesBar({
  isDirty,
  isSaving,
  justSaved,
  saveError,
  onSave,
  onDiscard,
}: UnsavedChangesBarProps) {
  if (!isDirty && !justSaved && !saveError) return null

  return (
    <div className="sticky bottom-4 z-20 mx-auto flex max-w-3xl flex-wrap items-center gap-3 rounded-2xl border border-border bg-card/95 px-4 py-3 shadow-soft-hover backdrop-blur">
      {saveError ? (
        <p
          role="alert"
          className="flex flex-1 items-center gap-2 text-sm text-rose-700 dark:text-rose-400"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> Not saved:{' '}
          {parseApiError(saveError)}
        </p>
      ) : isDirty ? (
        <p className="flex-1 text-sm font-medium text-foreground">You have unsaved changes.</p>
      ) : (
        <p
          role="status"
          className="flex flex-1 items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Configuration saved.
        </p>
      )}

      {isDirty && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onDiscard}
            disabled={isSaving}
            className="gap-1.5"
          >
            <Undo2 className="h-3.5 w-3.5" /> Discard
          </Button>
          <Button type="button" size="sm" onClick={onSave} isLoading={isSaving} className="gap-1.5">
            <Save className="h-3.5 w-3.5" /> Save changes
          </Button>
        </div>
      )}
    </div>
  )
}
