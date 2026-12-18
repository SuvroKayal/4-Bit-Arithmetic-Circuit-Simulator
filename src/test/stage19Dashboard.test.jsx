import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import HomePage from '../pages/public/HomePage';
import LibraryPage from '../pages/workspace/LibraryPage';
import { markCircuitVisited } from '../utils/progressStore';

describe('Stage 19 — Landing Page & Student Dashboard', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dataset.theme = 'light';
  });

  it('renders minimal pixel-tech landing page without any circuit visuals', () => {
    const { container } = render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /Understand\. Explore\. Master\./i })).toBeInTheDocument();
    const enterLinks = screen.getAllByRole('link', { name: /Enter LUMEN/i });
    expect(enterLinks.length).toBeGreaterThan(0);
    expect(enterLinks[0]).toHaveAttribute('href', '/app/circuits');
    expect(container.querySelector('.pixel-matrix-card')).toBeInTheDocument();
    expect(container.querySelector('.circuit-svg')).toBeNull();
    expect(container.querySelector('.truth-table')).toBeNull();
  });

  it('renders honest Student Dashboard empty state and updates when circuits are visited', () => {
    const { unmount } = render(
      <MemoryRouter>
        <LibraryPage />
      </MemoryRouter>
    );

    expect(screen.getByText('OVERALL PROGRESS')).toBeInTheDocument();
    expect(screen.getByText('CONCEPTS EXPLORED')).toBeInTheDocument();
    expect(screen.getByText(/No recorded attempts yet/i)).toBeInTheDocument();
    expect(screen.getByText('Recommended Starting Point')).toBeInTheDocument();
    unmount();

    markCircuitVisited('mux-4to1');

    render(
      <MemoryRouter>
        <LibraryPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Continue Learning')).toBeInTheDocument();
    expect(screen.getByText(/Visited in this browser session/i)).toBeInTheDocument();
  });
});
