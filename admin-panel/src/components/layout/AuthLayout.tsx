import React from 'react'
import { Outlet } from 'react-router-dom'
import { MessageSquare, ShieldCheck } from 'lucide-react'
import { AiShowcaseVisual } from './ai-showcase'

const CURRENT_YEAR = new Date().getFullYear()

export function AuthLayout() {
  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between bg-[#FAFAFA] dark:bg-stone-950 text-stone-900 dark:text-stone-100 overflow-x-hidden selection:bg-[#FF6B1A]/20 selection:text-[#FF6B1A]">
      {/* High-Tech Ambient Micro-Dot Pattern & Aurora Mesh */}
      <div className="absolute inset-0 pointer-events-none select-none z-0 overflow-hidden">
        {/* Subtle Tech Dot Grid */}
        <div
          className="absolute inset-0 opacity-[0.45] dark:opacity-[0.2]"
          style={{
            backgroundImage: 'radial-gradient(#CBD5E1 1.2px, transparent 1.2px)',
            backgroundSize: '28px 28px',
          }}
        />

        {/* Ambient Glowing Aurora Blooms */}
        <div className="absolute -top-24 -left-24 w-[650px] h-[650px] rounded-full bg-[radial-gradient(circle,rgba(255,107,26,0.18)_0%,transparent_70%)] blur-3xl pointer-events-none" />
        <div className="absolute top-1/3 left-1/4 w-[550px] h-[550px] rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.14)_0%,transparent_70%)] blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 right-10 w-[700px] h-[700px] rounded-full bg-[radial-gradient(circle,rgba(251,146,60,0.14)_0%,transparent_70%)] blur-3xl pointer-events-none" />
      </div>

      {/* Top Navigation Bar */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-10 lg:px-12 pt-7 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#FF6B1A] via-[#F97316] to-[#EA580C] text-white flex items-center justify-center shadow-[0_4px_18px_rgba(255,107,26,0.32)]">
            <MessageSquare className="w-5 h-5 fill-white text-white" />
          </div>
          <div className="text-left">
            <span className="text-lg font-extrabold tracking-tight text-[#101828] dark:text-stone-100 leading-none block">
              ChatApp
            </span>
            <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 block mt-0.5">
              Admin Platform
            </span>
          </div>
        </div>

        {/* Operational Status Badge */}
        <div className="hidden sm:inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 backdrop-blur-md bg-white/80 dark:bg-stone-900/80 border border-stone-200/80 dark:border-stone-800 text-xs font-medium text-stone-600 dark:text-stone-300 shadow-xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Operational</span>
          <span className="text-stone-300 dark:text-stone-700">•</span>
          <span className="text-stone-400 font-mono text-[11px]">US-East</span>
        </div>
      </header>

      {/* Main Unified Content Area */}
      <main className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-10 lg:px-12 my-auto py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Side: Rich AI Communication Showcase */}
          <div className="lg:col-span-7 flex items-center justify-center w-full">
            <AiShowcaseVisual />
          </div>

          {/* Right Side: Elevated Login Card */}
          <div className="lg:col-span-5 flex items-center justify-center lg:justify-start w-full">
            <Outlet />
          </div>
        </div>
      </main>

      {/* Subtle Aligned Footer */}
      <footer className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-10 lg:px-12 py-6 border-t border-stone-200/60 dark:border-stone-800/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-500 dark:text-stone-400">
        <div className="flex items-center gap-3">
          <span>&copy; {CURRENT_YEAR} ChatApp Enterprise. All rights reserved.</span>
          <span className="text-stone-300 dark:text-stone-700 hidden sm:inline">•</span>
          <span className="hidden sm:inline font-mono">v1.0.0</span>
        </div>

        <div className="flex items-center gap-2 text-stone-400">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>SOC-2 Type II Certified • 256-bit TLS</span>
        </div>
      </footer>
    </div>
  )
}
