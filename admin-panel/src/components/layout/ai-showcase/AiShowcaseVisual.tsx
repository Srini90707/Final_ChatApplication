import React from 'react'
import { AiShowcaseHub } from './AiShowcaseHub'
import { ShowcaseTrails } from './ShowcaseTrails'
import { LiveChatBubbles } from './LiveChatBubbles'
import { SystemMetricsPill } from './SystemMetricsPill'
import './ai-showcase.css'

export function AiShowcaseVisual() {
  return (
    <div className="relative w-full max-w-[580px] aspect-[1.12/1] mx-auto flex items-center justify-center select-none">
      {/* Dynamic Ambient Background Glow */}
      <div className="absolute inset-2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,107,26,0.22)_0%,rgba(96,165,250,0.16)_45%,transparent_75%)] blur-3xl showcase-glow-shift pointer-events-none" />

      {/* SVG Connecting Paths with Traveling Glowing Particles */}
      <ShowcaseTrails />

      {/* Floating Translucent Live Chat Bubbles & Avatars */}
      <LiveChatBubbles />

      {/* Central 3D Glowing AI Engine Sphere */}
      <AiShowcaseHub />

      {/* Telemetry Metric Pill */}
      <SystemMetricsPill />
    </div>
  )
}
