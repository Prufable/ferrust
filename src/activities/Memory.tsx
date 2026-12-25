import { useState } from 'react';
import type { MemoryStep } from '../lib/chapter.ts';
import { Html } from './Html.tsx';
import { Stepper } from './Life.tsx';
import type { Activity } from './types.ts';

type Props = Extract<Activity, { kind: 'memory' }>;

/** What is on the stack and the heap, one moment at a time. Arrows name the heap block they point to. */
export function Memory({ block, captions }: Props) {
  const [step, setStep] = useState(0);
  const now = block.steps[step];
  return (
    <section className="block" aria-label={block.title ?? 'Memory, step by step'}>
      {block.title && <h3>{block.title}</h3>}
      <div className="memory">
        <Area title="Stack" items={now.stack} />
        <Area title="Heap" items={now.heap} />
      </div>
      <p className="say" aria-live="polite">
        <Html html={captions[step]} />
      </p>
      {block.steps.length > 1 && <Stepper step={step} count={block.steps.length} onStep={setStep} />}
    </section>
  );
}

function Area({ title, items }: { title: string; items: MemoryStep['stack'] }) {
  return (
    <div>
      <h4>{title}</h4>
      {items.length === 0 && <p className="soft">Empty</p>}
      {items.map((item) => (
        <div className={`item ${item.mark ?? ''}`} key={item.name}>
          <span>{item.name}</span>
          <span className="cells">
            {item.cells.map((cell, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: cells never move
              <span className={`cell ${cell.mark ?? ''}`} key={i}>
                {cell.text.replaceAll('->', '→')}
              </span>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}
