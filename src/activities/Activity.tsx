import { Exercise } from './Exercise.tsx';
import { Interleave } from './Interleave.tsx';
import { Life } from './Life.tsx';
import { Memory } from './Memory.tsx';
import { Order } from './Order.tsx';
import { Quiz } from './Quiz.tsx';
import { Run } from './Run.tsx';
import type { Activity as Props } from './types.ts';

/** Any activity in a chapter. Without scripts, readers still see its first state. */
export default function Activity({ activity }: { activity: Props }) {
  switch (activity.kind) {
    case 'run':
      return <Run {...activity} />;
    case 'exercise':
      return <Exercise {...activity} />;
    case 'life':
      return <Life {...activity} />;
    case 'memory':
      return <Memory {...activity} />;
    case 'order':
      return <Order {...activity} />;
    case 'interleave':
      return <Interleave {...activity} />;
    case 'quiz':
      return <Quiz {...activity} />;
  }
}
