import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '../App';

describe('LUMEN Light and Dark Theme System', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-mode');
  });

  it('defaults to light theme on public pages and cycles light -> dark -> system without reload', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.themeMode).toBe('light');
    expect(localStorage.getItem('lumen-theme')).toBe('light');

    const toggle = screen.getByRole('button', { name: /color theme: light/i });
    await user.click(toggle);

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.themeMode).toBe('dark');
    expect(localStorage.getItem('lumen-theme')).toBe('dark');

    await user.click(screen.getByRole('button', { name: /color theme: dark/i }));
    expect(document.documentElement.dataset.themeMode).toBe('system');
    expect(localStorage.getItem('lumen-theme')).toBe('system');
  });

  it('persists selected dark theme across /app/* routes', () => {
    localStorage.setItem('lumen-theme', 'dark');
    render(
      <MemoryRouter initialEntries={['/app/circuits']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: /color theme: dark/i })).toBeInTheDocument();
  });
});
