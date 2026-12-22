import type { ReactNode } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

/** A full page with one message, for errors and unknown addresses. */
export function MessageCard({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm text-center">
        <CardHeader>
          <CardTitle className="text-center text-lg">{title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {text}
          </p>
          {children}
        </CardContent>
      </Card>
    </div>
  )
}
