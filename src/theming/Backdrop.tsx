import { useTheme } from './engine.ts';
import './backdrop.css';

/** The theme's own scene, still and silent behind everything. Themes without one show plain paper. */
export function Backdrop() {
  const { Scene } = useTheme();
  return Scene ? (
    <div className="scene" aria-hidden="true">
      <Scene />
    </div>
  ) : null;
}
