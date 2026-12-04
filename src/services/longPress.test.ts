import { describe, expect, it } from 'vitest';
import { allowsMenu, blockLongPressMenus, blockPinchZoom } from './longPress';

describe('blockLongPressMenus', () => {
  it("stops the browser's long-press menu on pictures and text, but not in typing fields or the admin page", () => {
    document.body.innerHTML = '<img id="pic" alt="" /><p id="text">שלום</p><input id="field" /><div class="allow-select"><span id="admin">a@b.c</span></div>';
    blockLongPressMenus();
    const press = (id: string) => {
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      document.getElementById(id)!.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(press('pic')).toBe(true);
    expect(press('text')).toBe(true);
    expect(press('field')).toBe(false);
    expect(press('admin')).toBe(false);
    expect(allowsMenu(null)).toBe(false);
  });
});

describe('blockPinchZoom', () => {
  it('stops two-finger pinches and Safari zoom gestures, but never one-finger scrolling', () => {
    document.body.innerHTML = '<div id="page"></div>';
    blockPinchZoom();
    const page = document.getElementById('page')!;
    const fire = (event: Event) => {
      page.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const touchMove = (fingers: number) => {
      const event = new Event('touchmove', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'touches', { value: { length: fingers } });
      return event;
    };
    expect(fire(touchMove(2))).toBe(true);
    expect(fire(touchMove(1))).toBe(false);
    expect(fire(new Event('gesturestart', { bubbles: true, cancelable: true }))).toBe(true);
    expect(fire(new Event('gesturechange', { bubbles: true, cancelable: true }))).toBe(true);
  });
});
