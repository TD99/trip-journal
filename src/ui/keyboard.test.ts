import { describe, expect, it } from 'vitest';
import { keyboardTracker } from './keyboard.ts';

describe('keyboard', () => {
  it('follows the height, not the focus', () => {
    const track = keyboardTracker();
    expect(track(400, 800, false)).toBe(false);
    expect(track(400, 800, true)).toBe(false); // tapped, the keyboard not up yet
    expect(track(400, 460, true)).toBe(true);
    expect(track(400, 800, true)).toBe(false); // put away, the field still focused
    expect(track(400, 460, true)).toBe(true);
  });

  it('ignores a hardware keyboard and the browser showing its bars', () => {
    const track = keyboardTracker();
    track(400, 800, false);
    expect(track(400, 800, true)).toBe(false);
    expect(track(400, 744, true)).toBe(false);
  });

  it('keeps up when the phone is turned', () => {
    const track = keyboardTracker();
    track(400, 800, false);
    track(400, 460, true);
    expect(track(800, 180, true)).toBe(true);
    expect(track(800, 370, true)).toBe(false);
    expect(track(400, 460, true)).toBe(true);
  });
});
