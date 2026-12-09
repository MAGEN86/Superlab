import { afterEach, describe, expect, it } from 'vitest';
import { getLang, setLang } from './index';
import { finishLangSwitch, getPendingLang, subscribeLangSwitch, switchLang } from './switchLang';

describe('switchLang', () => {
  afterEach(() => {
    finishLangSwitch();
    setLang('he');
  });

  it('switches at once when no curtain is on the page', () => {
    setLang('he');
    switchLang('en');
    expect(getLang()).toBe('en');
    expect(getPendingLang()).toBeNull();
  });

  it('with a curtain: waits for it – the language changes only when the curtain says so', () => {
    setLang('he');
    let calls = 0;
    const stop = subscribeLangSwitch(() => calls++);
    switchLang('en');
    expect(getPendingLang()).toBe('en');
    expect(getLang()).toBe('he');
    switchLang('en'); // a second tap while the curtain is down is ignored
    expect(calls).toBe(1);
    finishLangSwitch();
    expect(getPendingLang()).toBeNull();
    stop();
  });
});
