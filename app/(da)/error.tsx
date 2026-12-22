'use client'

import { MessageCard } from '@/components/MessageCard'
import { Button } from '@/components/ui/button'
import { useText } from '@/components/LocaleProvider'

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useText().error
  return (
    <MessageCard title={t.title} text={t.text}>
      <Button onClick={() => reset()} className="w-full">
        {t.retry}
      </Button>
    </MessageCard>
  )
}
