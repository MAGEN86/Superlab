import { describe, expect, it } from 'vitest';
import { allowsMenu, blockLongPressMenus } from './longPress';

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
