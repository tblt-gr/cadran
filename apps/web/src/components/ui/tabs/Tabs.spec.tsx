import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tabs } from './Tabs';

afterEach(cleanup);

const pair = [
  { id: 'a', label: 'Alpha', content: <p>first</p> },
  { id: 'b', label: 'Beta', content: <p>second</p> },
];

function renderTabs() {
  render(
    <Tabs
      label="Colonnes"
      tabs={[
        { id: 'a', label: 'Alpha', content: <input aria-label="first" type="checkbox" /> },
        { id: 'b', label: 'Beta', content: <input aria-label="second" type="checkbox" /> },
        { id: 'c', label: 'Gamma', content: <p>third</p> },
      ]}
    />,
  );
}

describe('Tabs', () => {
  it('exposes a tablist with one selected tab and a roving tabindex', () => {
    renderTabs();
    const tabs = screen.getAllByRole('tab');
    expect(screen.getByRole('tablist', { name: 'Colonnes' })).toBeTruthy();
    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual([
      'true',
      'false',
      'false',
    ]);
    expect(tabs.map((tab) => tab.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    expect(screen.getByRole('tabpanel', { name: 'Alpha' })).toBeTruthy();
  });

  it('moves with the arrow keys, wrapping, Home and End, focusing the new tab', () => {
    renderTabs();
    const [alpha, beta, gamma] = screen.getAllByRole('tab') as HTMLElement[];
    alpha!.focus();
    fireEvent.keyDown(alpha!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(beta);
    expect(beta!.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(beta!, { key: 'End' });
    expect(document.activeElement).toBe(gamma);
    fireEvent.keyDown(gamma!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(alpha);
    fireEvent.keyDown(alpha!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(gamma);
    fireEvent.keyDown(gamma!, { key: 'Home' });
    expect(document.activeElement).toBe(alpha);
  });

  it('keeps every panel mounted so a checked box survives a tab change', () => {
    renderTabs();
    fireEvent.click(screen.getByLabelText('first'));
    fireEvent.click(screen.getByRole('tab', { name: 'Beta' }));
    expect(screen.getByLabelText('first').closest('[hidden]')).not.toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Alpha' }));
    expect((screen.getByLabelText('first') as HTMLInputElement).checked).toBe(true);
  });

  it('reports tab changes while keeping its own selection when uncontrolled', () => {
    const onActiveChange = vi.fn();
    render(<Tabs label="Colonnes" onActiveChange={onActiveChange} tabs={pair} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Beta' }));

    expect(onActiveChange).toHaveBeenCalledWith('b');
    expect(screen.getByRole('tab', { name: 'Beta' }).getAttribute('aria-selected')).toBe('true');
  });

  it('follows the owner when controlled, by pointer, keyboard and from outside', () => {
    const onActiveChange = vi.fn();
    function Host() {
      const [active, setActive] = useState('a');
      return (
        <>
          <button onClick={() => setActive('b')} type="button">
            Outside
          </button>
          <Tabs
            activeId={active}
            label="Colonnes"
            onActiveChange={(id) => {
              onActiveChange(id);
              setActive(id);
            }}
            tabs={pair}
          />
        </>
      );
    }
    render(<Host />);
    const alpha = screen.getByRole('tab', { name: 'Alpha' });
    const beta = screen.getByRole('tab', { name: 'Beta' });

    fireEvent.click(screen.getByRole('button', { name: 'Outside' }));
    expect(beta.getAttribute('aria-selected')).toBe('true');
    expect(onActiveChange).not.toHaveBeenCalled();
    fireEvent.keyDown(beta, { key: 'ArrowRight' });
    expect(onActiveChange).toHaveBeenLastCalledWith('a');
    expect(document.activeElement).toBe(alpha);
    expect(alpha.getAttribute('aria-selected')).toBe('true');
  });

  it('does not move on its own when the owner keeps the same tab', () => {
    render(<Tabs activeId="a" label="Colonnes" tabs={pair} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Beta' }));

    expect(screen.getByRole('tab', { name: 'Alpha' }).getAttribute('aria-selected')).toBe('true');
  });

  it('appends a suffix to the tab name', () => {
    render(
      <Tabs label="Colonnes" tabs={[{ id: 'a', label: 'Alpha', suffix: '3', content: null }]} />,
    );
    expect(screen.getByRole('tab', { name: 'Alpha 3' })).toBeTruthy();
  });
});
