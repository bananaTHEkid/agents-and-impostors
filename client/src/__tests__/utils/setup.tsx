import '@testing-library/jest-dom/vitest'; // Extends Vitest's expect with jest-dom matchers
import { beforeEach, vi } from 'vitest';

window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});
