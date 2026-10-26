import React from 'react'
import { Mic, Video, Sparkles, CheckCheck, User } from 'lucide-react'

export function LiveChatBubbles() {
  return (
    <div className="absolute inset-0 pointer-events-none select-none">
      {/* 1. Top-Left: User Avatar + Real-Time Typing Bubble */}
      <div className="absolute top-[8%] left-[2%] showcase-float-1 flex items-center gap-2.5">
        <div className="relative w-10 h-10 rounded-full bg-gradient-to-tr from-sky-400 to-indigo-600 p-0.5 shadow-lg">
          <div className="w-full h-full rounded-full bg-stone-900 flex items-center justify-center">
            <User className="w-4 h-4 text-sky-200" />
          </div>
          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-white" />
        </div>
        <div className="rounded-2xl rounded-tl-xs px-4 py-2.5 backdrop-blur-xl bg-white/85 dark:bg-stone-900/85 border border-white dark:border-stone-700/60 shadow-[0_10px_28px_rgba(0,0,0,0.08)] flex items-center gap-2">
          <span className="text-xs font-medium text-stone-600 dark:text-stone-300">Elena is typing</span>
          <div className="flex items-center gap-1 ml-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B1A] showcase-dot-1" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B1A] showcase-dot-2" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B1A] showcase-dot-3" />
          </div>
        </div>
      </div>

      {/* 2. Top-Right: AI Smart Translation Bubble + Avatar */}
      <div className="absolute top-[10%] right-[2%] showcase-float-2 flex items-center gap-2.5">
        <div className="rounded-2xl rounded-tr-xs px-4 py-2.5 backdrop-blur-xl bg-white/85 dark:bg-stone-900/85 border border-white dark:border-stone-700/60 shadow-[0_10px_28px_rgba(0,0,0,0.08)] text-left max-w-[210px]">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#EA580C] dark:text-orange-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Translation (EN → ES)</span>
          </div>
          <p className="text-xs font-medium text-stone-800 dark:text-stone-200 mt-0.5 truncate">
            "Everything is operational!"
          </p>
          <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-stone-400">
            <span>Delivered 12ms</span>
            <CheckCheck className="w-3.5 h-3.5 text-sky-500" />
          </div>
        </div>
        <div className="relative w-10 h-10 rounded-full bg-gradient-to-tr from-amber-400 to-[#FF6B1A] p-0.5 shadow-lg">
          <div className="w-full h-full rounded-full bg-stone-900 flex items-center justify-center">
            <User className="w-4 h-4 text-amber-200" />
          </div>
          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-white" />
        </div>
      </div>

      {/* 3. Bottom-Left: Voice Note Waveform Bubble + Avatar */}
      <div className="absolute bottom-[16%] left-[2%] showcase-float-3 flex items-center gap-2.5">
        <div className="relative w-10 h-10 rounded-full bg-gradient-to-tr from-violet-400 to-fuchsia-600 p-0.5 shadow-lg">
          <div className="w-full h-full rounded-full bg-stone-900 flex items-center justify-center">
            <User className="w-4 h-4 text-violet-200" />
          </div>
          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-white" />
        </div>
        <div className="rounded-2xl rounded-bl-xs px-4 py-2.5 backdrop-blur-xl bg-white/85 dark:bg-stone-900/85 border border-white dark:border-stone-700/60 shadow-[0_10px_28px_rgba(0,0,0,0.08)] flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-full bg-[#FF6B1A]/10 flex items-center justify-center text-[#FF6B1A]">
            <Mic className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-center gap-0.5 h-5">
            <span className="w-1 bg-[#FF6B1A] rounded-full showcase-wave-1" />
            <span className="w-1 bg-[#FF6B1A] rounded-full showcase-wave-2" />
            <span className="w-1 bg-sky-500 rounded-full showcase-wave-3" />
            <span className="w-1 bg-[#FF6B1A] rounded-full showcase-wave-4" />
            <span className="w-1 bg-[#FF6B1A] rounded-full showcase-wave-5" />
          </div>
          <span className="text-[11px] font-mono text-stone-500 dark:text-stone-400">0:32</span>
        </div>
      </div>

      {/* 4. Bottom-Right: Video Call Status Bubble + Avatar */}
      <div className="absolute bottom-[16%] right-[2%] showcase-float-1 flex items-center gap-2.5">
        <div className="rounded-2xl rounded-br-xs px-4 py-2.5 backdrop-blur-xl bg-white/85 dark:bg-stone-900/85 border border-white dark:border-stone-700/60 shadow-[0_10px_28px_rgba(0,0,0,0.08)] flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-sky-500/15 flex items-center justify-center text-sky-600 dark:text-sky-400">
            <Video className="w-4 h-4" />
          </div>
          <div className="text-left">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-stone-800 dark:text-stone-100">Encrypted Call</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <span className="text-[10px] text-stone-500 dark:text-stone-400">1080p 60fps • 0% loss</span>
          </div>
        </div>
        <div className="relative w-10 h-10 rounded-full bg-gradient-to-tr from-sky-400 to-emerald-500 p-0.5 shadow-lg">
          <div className="w-full h-full rounded-full bg-stone-900 flex items-center justify-center">
            <User className="w-4 h-4 text-emerald-200" />
          </div>
          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-white" />
        </div>
      </div>
    </div>
  )
}
