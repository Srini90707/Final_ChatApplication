import React from 'react'
import { Smartphone } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { sanitizeSnippet } from '@/lib/sanitize'

interface MobilePushPreviewProps {
  title?: string
  body?: string
}

export const MobilePushPreview: React.FC<MobilePushPreviewProps> = ({ title, body }) => {
  return (
    <Card className="flex flex-col justify-between">
      <CardHeader>
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-orange-500" /> Mobile Push Preview
        </CardTitle>
        <CardDescription className="text-xs">
          Live simulation of lock screen banner presentation
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center justify-center py-6">
        <div className="w-full max-w-xs rounded-2xl border-4 border-stone-800 bg-stone-900 p-4 text-white shadow-xl">
          <div className="flex justify-between text-[11px] text-stone-400 mb-3 font-mono">
            <span>09:41</span>
            <span>5G 100%</span>
          </div>

          <div className="rounded-xl bg-stone-800/90 border border-stone-700/80 p-3 shadow-lg">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <div className="flex items-center gap-1.5">
                <div className="w-4 h-4 rounded bg-orange-500 flex items-center justify-center text-[10px] font-bold text-white shadow-xs">
                  C
                </div>
                <span className="font-semibold text-white tracking-wide">ChatApp</span>
              </div>
              <span className="text-[10px] text-stone-400">now</span>
            </div>
            <h5 className="text-xs font-bold text-stone-100 line-clamp-1">
              {title ? sanitizeSnippet(title, 50) : 'Notification Title'}
            </h5>
            <p className="text-[11px] text-stone-300 mt-1 line-clamp-3 leading-relaxed">
              {body ? sanitizeSnippet(body, 150) : 'Your announcement message will preview here.'}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
