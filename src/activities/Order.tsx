import { useState } from 'react';
import { progress } from '../progress/store.ts';
import { Html } from './Html.tsx';
import type { Activity } from './types.ts';

type Props = Extract<Activity, { kind: 'order' }>;

/** A mixed order that is the same on the server and in the browser, and never the right one. */
function mix(count: number, seed: string): number[] {
  const order = [...Array(count).keys()];
  let n = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  for (let i = count - 1; i > 0; i--) {
    n = (n * 1103515245 + 12345) >>> 0;
    const j = n % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.every((v, i) => v === i) ? order.reverse() : order;
}

/** Steps to put in order, by choosing them one after the other. */
export function Order({ block, items }: Props) {
  const [picked, setPicked] = useState<number[]>([]);
  const [missed, setMissed] = useState<number | null>(null);
  const [slips, setSlips] = useState(0);
  const done = picked.length === items.length;

  function pick(i: number) {
    if (i !== picked.length) {
      setMissed(i);
      setSlips(slips + 1);
      return;
    }
    setMissed(null);
    setPicked([...picked, i]);
    if (picked.length + 1 === items.length) progress.answer(block.id, slips === 0);
  }

  return (
    <section className="block" id={block.id} aria-label={block.title}>
      <h3>{block.title}</h3>
      <ol className="steps">
        {mix(items.length, block.id).map((i) => (
          <li key={i}>
            <button type="button" className="pick" disabled={picked.includes(i)} onClick={() => pick(i)}>
              <b className={picked.includes(i) ? 'good' : 'soft'}>{picked.includes(i) ? i + 1 : '·'}</b>
              <Html html={items[i]} />
            </button>
          </li>
        ))}
      </ol>
      <p className="say" role="status">
        {done ? (
          <strong className="good">That is the order.</strong>
        ) : missed !== null ? (
          <span className="bad">Something else happens before that.</span>
        ) : (
          <span className="soft">Choose what happens {picked.length === 0 ? 'first' : 'next'}.</span>
        )}
      </p>
      {done && (
        <div className="row acts">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setPicked([]);
              setSlips(0);
            }}
          >
            Try again
          </button>
        </div>
      )}
    </section>
  );
}
