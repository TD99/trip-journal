import { useEffect, useState } from 'react';
import { useSync } from '../data/sync.ts';
import { Icon } from './bits.tsx';

/** Saving is silent; only being offline is worth saying, and that it is over. */
export function Offline() {
  const { online, pending } = useSync();
  const [was, setWas] = useState(!online);
  if (!online && !was) setWas(true);
  useEffect(() => {
    if (!online || !was) return;
    const t = setTimeout(() => setWas(false), 2500);
    return () => clearTimeout(t);
  }, [online, was]);
  return (
    <div className="net" role="status">
      {!online
        ? <span className="net-pill"><Icon name="offline" size={18} />Offline{pending > 0 && <b>{pending} to send</b>}</span>
        : was && <span className="net-pill back"><Icon name="check" size={18} />Back online</span>}
    </div>
  );
}
