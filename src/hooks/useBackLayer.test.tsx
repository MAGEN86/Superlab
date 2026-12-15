import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { popLayer, setLayerOpener, type BackLayer } from '../services/backLayers';
import { useBackLayer } from './useBackLayer';

/** A small App: screens + layers on one back stack, like App.tsx. */
function Harness() {
  const [screenName, setScreenName] = useState('home');
  useEffect(() => {
    const stack: ({ view: string } | { layer: BackLayer })[] = [];
    const off = setLayerOpener((layer) => {
      stack.push({ layer });
      window.history.pushState({ layer: true }, '');
    });
    (window as unknown as { go: (v: string) => void }).go = (v) => {
      setScreenName((cur) => {
        stack.push({ view: cur });
        return v;
      });
      window.history.pushState({}, '');
    };
    const onPop = () => {
      const top = stack.pop();
      if (top && 'layer' in top) {
        if (popLayer(top.layer) === 'skip') window.history.back();
        return;
      }
      if (top) setScreenName(top.view);
    };
    window.addEventListener('popstate', onPop);
    return () => {
      off();
      window.removeEventListener('popstate', onPop);
    };
  }, []);
  return screenName === 'hall' ? <Hall /> : <p>screen: {screenName}</p>;
}

function Hall() {
  const [picking, setPicking] = useState(false);
  useBackLayer(picking, () => setPicking(false));
  const go = (window as unknown as { go: (v: string) => void }).go;
  return picking ? (
    <div>
      <p>picker</p>
      <button onClick={() => setPicking(false)}>close</button>
      <button onClick={() => go('creator')}>create</button>
    </div>
  ) : (
    <div>
      <p>hall</p>
      <button onClick={() => setPicking(true)}>pick</button>
    </div>
  );
}

const back = () => act(() => window.history.back());

describe('useBackLayer (the phone back button inside a screen)', () => {
  afterEach(() => window.history.go(-window.history.length));

  it('"back" closes the picker first, then leaves the hall', async () => {
    render(<Harness />);
    act(() => (window as unknown as { go: (v: string) => void }).go('hall'));
    fireEvent.click(screen.getByText('pick'));
    expect(screen.getByText('picker')).toBeInTheDocument();
    await back();
    await waitFor(() => expect(screen.getByText('hall')).toBeInTheDocument());
    await back();
    await waitFor(() => expect(screen.getByText('screen: home')).toBeInTheDocument());
  });

  it("closing it with the screen's own button takes its entry away – the next back leaves the hall", async () => {
    render(<Harness />);
    act(() => (window as unknown as { go: (v: string) => void }).go('hall'));
    fireEvent.click(screen.getByText('pick'));
    fireEvent.click(screen.getByText('close'));
    await waitFor(() => expect(screen.getByText('hall')).toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 50)); // the entry's own history.back
    expect(screen.getByText('hall')).toBeInTheDocument();
    await back();
    await waitFor(() => expect(screen.getByText('screen: home')).toBeInTheDocument());
  });

  it('leaving the screen with the picker open: back returns to the hall, then home (no dead press)', async () => {
    render(<Harness />);
    act(() => (window as unknown as { go: (v: string) => void }).go('hall'));
    fireEvent.click(screen.getByText('pick'));
    fireEvent.click(screen.getByText('create'));
    expect(screen.getByText('screen: creator')).toBeInTheDocument();
    await back();
    await waitFor(() => expect(screen.getByText('hall')).toBeInTheDocument());
    await back();
    await waitFor(() => expect(screen.getByText('screen: home')).toBeInTheDocument());
  });
});
