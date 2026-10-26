import React from 'react'

export function ShowcaseTrails() {
  return (
    <svg
      viewBox="0 0 600 520"
      className="absolute inset-0 w-full h-full pointer-events-none select-none overflow-visible"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="scGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#FF6B1A" stopOpacity="0.25" />
        </linearGradient>
        <linearGradient id="scGrad2" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.25" />
        </linearGradient>
        <linearGradient id="scGrad3" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#FF6B1A" stopOpacity="0.25" />
        </linearGradient>
        <linearGradient id="scGrad4" x1="100%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.25" />
        </linearGradient>

        <filter id="scGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Primary Communication Arcs to Center (300, 260) */}
      <path d="M 100 110 Q 180 180 300 260" stroke="url(#scGrad1)" strokeWidth="2" strokeDasharray="4 4" />
      <path d="M 500 120 Q 420 180 300 260" stroke="url(#scGrad2)" strokeWidth="2" strokeDasharray="4 4" />
      <path d="M 110 400 Q 190 330 300 260" stroke="url(#scGrad3)" strokeWidth="2" strokeDasharray="4 4" />
      <path d="M 490 390 Q 410 330 300 260" stroke="url(#scGrad4)" strokeWidth="2" strokeDasharray="4 4" />

      {/* Gentle Cross Network Curvature */}
      <path d="M 100 110 Q 300 60 500 120" stroke="rgba(255, 107, 26, 0.2)" strokeWidth="1.5" strokeDasharray="2 3" />
      <path d="M 110 400 Q 300 450 490 390" stroke="rgba(96, 165, 250, 0.2)" strokeWidth="1.5" strokeDasharray="2 3" />

      {/* Traveling Live Glowing Particles */}
      <circle r="4" fill="#38BDF8" filter="url(#scGlow)">
        <animateMotion dur="2.6s" repeatCount="indefinite" path="M 100 110 Q 180 180 300 260" />
      </circle>
      <circle r="4" fill="#FF9D36" filter="url(#scGlow)">
        <animateMotion dur="3.2s" repeatCount="indefinite" path="M 300 260 Q 420 180 500 120" />
      </circle>
      <circle r="4" fill="#A78BFA" filter="url(#scGlow)">
        <animateMotion dur="2.9s" repeatCount="indefinite" path="M 110 400 Q 190 330 300 260" />
      </circle>
      <circle r="4.5" fill="#34D399" filter="url(#scGlow)">
        <animateMotion dur="2.4s" repeatCount="indefinite" path="M 300 260 Q 410 330 490 390" />
      </circle>
    </svg>
  )
}
