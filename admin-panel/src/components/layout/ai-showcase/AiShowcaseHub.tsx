import React from 'react'
import { Sparkles, Bot } from 'lucide-react'

export function AiShowcaseHub() {
  return (
    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none select-none">
      {/* Outer Rotating Orbital Ring 1 */}
      <div className="absolute w-72 h-72 sm:w-80 sm:h-80 rounded-full border border-sky-400/25 border-dashed showcase-spin-slow pointer-events-none">
        <span className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-sky-400 shadow-[0_0_14px_#38BDF8]" />
        <span className="absolute bottom-8 right-10 w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_10px_#F59E0B]" />
      </div>

      {/* Counter-rotating Orbital Ring 2 */}
      <div className="absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full border border-violet-400/30 showcase-spin-reverse pointer-events-none">
        <span className="absolute bottom-1 left-1/3 w-3 h-3 rounded-full bg-violet-400 shadow-[0_0_12px_#A78BFA]" />
        <span className="absolute top-8 right-6 w-2.5 h-2.5 rounded-full bg-[#FF6B1A] shadow-[0_0_10px_#FF6B1A]" />
      </div>

      {/* Outer Multi-Color Glow Aura */}
      <div className="absolute w-52 h-52 rounded-full bg-gradient-to-tr from-[#FF6B1A]/35 via-amber-400/30 to-sky-400/35 blur-2xl showcase-glow-shift" />

      {/* Central 3D Glowing AI Sphere */}
      <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-gradient-to-br from-white/95 via-sky-50 to-[#FED7AA] p-1.5 backdrop-blur-xl border border-white shadow-[0_16px_50px_rgba(255,107,26,0.35)] showcase-orb-pulse flex items-center justify-center">
        {/* Inner Core */}
        <div className="relative w-full h-full rounded-full bg-gradient-to-tr from-[#EA580C] via-[#FF6B1A] to-[#38BDF8] p-0.5 shadow-inner flex items-center justify-center overflow-hidden">
          {/* Glass Glare Highlight */}
          <div className="absolute top-1.5 left-2.5 w-14 h-7 rounded-full bg-white/40 blur-xs rotate-[-30deg]" />

          {/* Central AI Brand & Intelligence Icon */}
          <div className="flex flex-col items-center justify-center text-white z-10">
            <div className="relative">
              <Bot className="w-9 h-9 text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)]" />
              <Sparkles className="w-4 h-4 text-amber-200 absolute -top-1.5 -right-2 animate-pulse" />
            </div>
            <span className="mt-1 text-[10px] font-extrabold uppercase tracking-widest text-sky-100 drop-shadow">
              AI ENGINE
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
