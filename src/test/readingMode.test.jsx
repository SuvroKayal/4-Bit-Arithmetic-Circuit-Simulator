import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import WorkspaceLayout from '../layouts/WorkspaceLayout';

describe('Reading-First Design System & Distraction-Free Reading Mode', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('toggles distraction-free Reading Mode and persists preference', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter>
        <WorkspaceLayout>
          <div>Study Content</div>
        </WorkspaceLayout>
      </MemoryRouter>
    );

    const shell = container.querySelector('.workspace-shell');
    expect(shell).toHaveAttribute('data-reading-mode', 'false');

    const btn = screen.getByRole('button', { name: /toggle distraction-free reading mode/i });
    expect(btn).toHaveAttribute('aria-pressed', 'false');

    await user.click(btn);
    expect(shell).toHaveAttribute('data-reading-mode', 'true');
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('lumen-reading-mode')).toBe('true');
  });
});
