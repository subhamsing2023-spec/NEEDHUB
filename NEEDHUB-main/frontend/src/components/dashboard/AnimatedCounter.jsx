import { useEffect, useState } from 'react';

export default function AnimatedCounter({ value }) {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [count, setCount] = useState(0);

  useEffect(() => {
    let frameId;
    let startedAt;
    const duration = 700;
    const animate = (timestamp) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setCount(target);
        return;
      }

      if (startedAt === undefined) startedAt = timestamp;
      const progress = Math.min((timestamp - startedAt) / duration, 1);
      setCount(Math.round(target * (1 - ((1 - progress) ** 3))));
      if (progress < 1) frameId = window.requestAnimationFrame(animate);
    };

    frameId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frameId);
  }, [target]);

  return <strong className="stat-count">{count.toLocaleString()}</strong>;
}
