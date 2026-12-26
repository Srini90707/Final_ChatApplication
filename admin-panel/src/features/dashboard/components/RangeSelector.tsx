import React from 'react'
import { SegmentedControl } from '@/components/common/SegmentedControl'
import { RANGE_OPTIONS } from '../lib/metrics'

interface RangeSelectorProps {
  value: number
  onChange: (days: number) => void
}

const OPTIONS = RANGE_OPTIONS.map((o) => ({ value: o.days as number, label: o.label }))

export function RangeSelector({ value, onChange }: RangeSelectorProps) {
  return (
    <SegmentedControl
      options={OPTIONS}
      value={value}
      onChange={onChange}
      ariaLabel="Reporting period"
    />
  )
}
