import { useEffect, useRef } from 'react';
import { clouds, landscape } from './landscape.ts';
import './scene.css';

/** One picture pixel is this many on screen. */
const SCALE = 4;

/** Painted once for the size of the window, then left alone. Only the clouds move, a pixel at a time. */
export default function PixelScene() {
  const ground = useRef<HTMLCanvasElement>(null);
  const air = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    clouds(air.current!);
    let last = '';
    const draw = () => {
      const w = Math.ceil(innerWidth / SCALE),
        h = Math.ceil(innerHeight / SCALE);
      if (last === (last = `${w}x${h}`)) return;
      landscape(ground.current!, w, h);
    };
    draw();
    addEventListener('resize', draw);
    return () => removeEventListener('resize', draw);
  }, []);
  return (
    <>
      <canvas ref={ground} className="pixel-ground" />
      <canvas ref={air} className="pixel-clouds" />
    </>
  );
}
