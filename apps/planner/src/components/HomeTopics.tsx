import { HOME_TOPICS, HOME_TOPIC_LABEL } from '../lib/areas'
import type { HomeTopic } from '../lib/types'
import { cn } from '../lib/utils'
import { SelectBox } from './form'

const colors: Record<HomeTopic, string> = {
  contract: 'bg-emerald-100 text-emerald-900',
  loan: 'bg-sky-100 text-sky-900',
  furniture: 'bg-violet-100 text-violet-900',
  move: 'bg-amber-100 text-amber-900',
}

export function HomeBadge({ topic }: { topic: HomeTopic }) {
  return <span className={cn('mr-1.5 inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-1.5 py-0.5 align-middle text-xs font-semibold', colors[topic])}>{HOME_TOPIC_LABEL[topic]}</span>
}

export function HomeFilter({ value, onChange }: { value?: HomeTopic; onChange: (topic?: HomeTopic) => void }) {
  return <div role="group" aria-label="신혼집 주제 필터" className="flex flex-wrap items-center gap-1.5 max-[375px]:gap-1">
    {([undefined, ...HOME_TOPICS]).map(topic => (
      <button key={topic ?? 'all'} type="button" aria-pressed={topic === value} onClick={() => onChange(topic)}
        className={cn('inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-lg border px-1.5 text-[13px] max-[375px]:px-1 sm:gap-1.5 sm:px-2.5 sm:text-sm font-medium',
          topic === value ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted')}>
        {topic && <span aria-hidden className={cn('size-2 rounded-full max-[375px]:hidden', colors[topic], 'bg-current', topic === value && 'text-white')} />}
        {topic ? HOME_TOPIC_LABEL[topic] : '전체'}
      </button>
    ))}
  </div>
}

export function HomeTopicSelect({ value, onChange }: { value: HomeTopic; onChange: (v: HomeTopic) => void }) {
  return <SelectBox label="신혼집 주제" value={value} onChange={v => onChange(v as HomeTopic)}
    options={HOME_TOPICS.map(k => ({ value: k, label: HOME_TOPIC_LABEL[k] }))} />
}
