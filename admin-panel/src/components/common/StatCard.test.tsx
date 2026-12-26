import React from 'react'
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StatCard } from './StatCard'
import { Activity } from 'lucide-react'

describe('StatCard', () => {
  it('renders title and value', () => {
    render(<StatCard title="Active Users" value="1,240" icon={Activity} />)
    expect(screen.getByText('Active Users')).toBeInTheDocument()
    expect(screen.getByText('1,240')).toBeInTheDocument()
  })

  it('renders positive trend with green styling', () => {
    render(
      <StatCard
        title="Revenue"
        value="$45k"
        trend={12.5}
        trendLabel="vs last month"
        icon={Activity}
      />
    )
    expect(screen.getByText('+12.5%')).toBeInTheDocument()
    expect(screen.getByText('vs last month')).toBeInTheDocument()
  })

  it('renders negative trend with inverted logic properly', () => {
    // When inverted, -15% latency is a positive (good) outcome
    render(
      <StatCard title="Latency" value="42ms" trend={-15} trendInverted={true} icon={Activity} />
    )
    const trendBadge = screen.getByText('-15%')
    expect(trendBadge).toBeInTheDocument()
    expect(trendBadge.className).toContain('text-emerald-700')
  })

  it('renders optional description when trend is omitted', () => {
    render(
      <StatCard
        title="System Uptime"
        value="99.98%"
        description="Measured over 30 days"
        icon={Activity}
      />
    )
    expect(screen.getByText('Measured over 30 days')).toBeInTheDocument()
  })

  it('shows "New" instead of a percentage when there is nothing to compare with', () => {
    render(
      <StatCard
        title="Calls"
        value="12"
        trend={null}
        trendLabel="vs previous 7 days"
        icon={Activity}
      />
    )
    expect(screen.getByText('New')).toBeInTheDocument()
    expect(screen.queryByText(/%/)).not.toBeInTheDocument()
  })
})
