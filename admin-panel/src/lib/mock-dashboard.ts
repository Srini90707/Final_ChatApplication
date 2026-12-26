import { ActivityCounts, DailyActivity, DashboardStats } from '@/types'

/** Deterministic pseudo-random in [0, 1) per seed, so demo charts do not jump on every refresh. */
function seeded(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

function dayActivity(date: Date): DailyActivity {
  const seed = Math.floor(date.getTime() / 86_400_000)
  const weekend = date.getDay() === 0 || date.getDay() === 6
  const base = weekend ? 0.75 : 1
  return {
    date: date.toISOString().slice(0, 10),
    newUsers: Math.round((8 + seeded(seed) * 14) * base),
    messages: Math.round((1800 + seeded(seed + 1) * 900) * base),
    calls: Math.round((90 + seeded(seed + 2) * 60) * base),
  }
}

function series(days: number, endOffset: number): DailyActivity[] {
  const out: DailyActivity[] = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date()
    d.setHours(12, 0, 0, 0)
    d.setDate(d.getDate() - i - endOffset)
    out.push(dayActivity(d))
  }
  return out
}

function sum(rows: DailyActivity[]): ActivityCounts {
  return rows.reduce(
    (acc, r) => ({
      newUsers: acc.newUsers + r.newUsers,
      messages: acc.messages + r.messages,
      calls: acc.calls + r.calls,
    }),
    { newUsers: 0, messages: 0, calls: 0 }
  )
}

/** Demo figures for mock mode only (VITE_USE_MOCK=true). Same shape as the real endpoint. */
export function buildMockDashboardStats(requestedDays: number): DashboardStats {
  const days = Math.max(1, Math.min(90, requestedDays))
  const daily = series(days, 0)
  const current = sum(daily)
  const seed = Math.floor(Date.now() / 30_000)
  return {
    rangeDays: days,
    generatedAt: new Date().toISOString(),
    totals: { users: 12480, messages: 1_284_310, groups: 932, calls: 58_214 },
    current,
    previous: sum(series(days, days)),
    onlineUsers: 140 + Math.round(seeded(seed) * 60),
    daily,
    callOutcomes: [
      { status: 'ENDED', count: Math.round(current.calls * 0.71) },
      { status: 'MISSED', count: Math.round(current.calls * 0.14) },
      { status: 'DECLINED', count: Math.round(current.calls * 0.09) },
      { status: 'CANCELLED', count: Math.round(current.calls * 0.04) },
      { status: 'BUSY', count: Math.round(current.calls * 0.02) },
    ],
    health: {
      status: 'HEALTHY',
      issues: [],
      database: {
        status: 'HEALTHY',
        latencyMs: 3 + Math.round(seeded(seed + 3) * 4),
        product: 'PostgreSQL',
        version: '16.4',
      },
      pool: {
        active: 2 + Math.round(seeded(seed + 4) * 3),
        idle: 6,
        total: 10,
        max: 10,
        waiting: 0,
      },
      jvm: {
        heapUsedMb: 310 + Math.round(seeded(seed + 5) * 120),
        heapMaxMb: 1024,
        cpuPercent: Math.round((6 + seeded(seed + 6) * 18) * 10) / 10,
        uptimeSeconds: 3 * 86_400 + 4 * 3600,
        javaVersion: '21.0.4',
        processors: 4,
      },
      checkedAt: new Date().toISOString(),
    },
  }
}
