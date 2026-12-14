import { useEffect, useState } from 'react';
import { useAuth } from '../../features/auth/AuthContext';
import { useCatalog } from '../../features/catalog/CatalogContext';

const ARCH_PATH = 'M 499,779 A 525,525 0 1 1 1024,1304 L 1024,1051 A 272,272 0 1 0 752,779 Z';

const DEPTH_SLICES = Array.from({ length: 13 }, (_, idx) => {
  const depth = 12 - idx;
  let shade = 'front';
  if (depth > 0 && depth <= 4) shade = 'edge-1';
  else if (depth > 4 && depth <= 9) shade = 'edge-2';
  else if (depth > 9) shade = 'back';
  return { depth, z: -(depth * 1.65), shade };
});

export default function BrandPreloader({
  compact = false,
  exiting = false,
  label = 'HẢI PREMIUM',
}) {
  return (
    <div
      className={`hp-preloader ${compact ? 'hp-preloader--compact' : 'hp-preloader--full'} ${exiting ? 'is-exiting' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="hp-preloader__rig">
        <div className="hp-preloader__logo3d" aria-hidden="true">
          <div className="hp-preloader__part hp-preloader__arch">
            {DEPTH_SLICES.map(({ depth, z, shade }) => (
              <svg
                key={`a-${depth}`}
                className={`hp-preloader__slice hp-preloader__slice--${shade}`}
                viewBox="490 245 1060 1400"
                style={{ transform: `translateZ(${z}px)` }}
              >
                <path d={ARCH_PATH} />
              </svg>
            ))}
          </div>

          <div className="hp-preloader__part hp-preloader__bar">
            {DEPTH_SLICES.map(({ depth, z, shade }) => (
              <svg
                key={`b-${depth}`}
                className={`hp-preloader__slice hp-preloader__slice--${shade}`}
                viewBox="490 245 1060 1400"
                style={{ transform: `translateZ(${z}px)` }}
              >
                <rect x="510" y="1387" width="1028" height="253" />
              </svg>
            ))}
          </div>

          <div className="hp-preloader__text">
            <span className="hp-preloader__t1">HAI</span>
            <span className="hp-preloader__t2">PREMIUM APPS</span>
            <span className="hp-preloader__t3">BẢN QUYỀN GIÁ RẺ</span>
          </div>
        </div>

        <span className="hp-preloader__impact" aria-hidden="true" />
        <span className="hp-preloader__shadow" aria-hidden="true" />
      </div>

      <div className="hp-preloader__foot">
        <div className="hp-preloader__track" aria-hidden="true">
          <div className="hp-preloader__fill" />
        </div>
        <span className="hp-preloader__label">{label}</span>
      </div>
    </div>
  );
}

export function InitialPreloader() {
  const { loading: authLoading } = useAuth();
  const { blockingLoad: catalogLoading } = useCatalog();
  const [minElapsed, setMinElapsed] = useState(false);
  const [maxElapsed, setMaxElapsed] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const minTimer = window.setTimeout(() => setMinElapsed(true), reduced ? 240 : 1800);
    const maxTimer = window.setTimeout(() => setMaxElapsed(true), reduced ? 600 : 3200);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  const readyToDismiss = (minElapsed && !authLoading && !catalogLoading) || maxElapsed;

  useEffect(() => {
    if (readyToDismiss) setExiting(true);
  }, [readyToDismiss]);

  useEffect(() => {
    if (!exiting) return undefined;
    const unmountTimer = window.setTimeout(() => setDone(true), 680);
    return () => window.clearTimeout(unmountTimer);
  }, [exiting]);

  if (done) return null;
  return <BrandPreloader exiting={exiting} label="HẢI PREMIUM" />;
}
