// src/test/setup.js
import '@testing-library/jest-dom'

// Los tests del server corren con `@vitest-environment node`: ahí no hay DOM y
// los mocks de navegador se saltean.
const hasDom = typeof window !== 'undefined'

// Mock de variables de entorno para testing
if (hasDom) Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(), // deprecated
    removeListener: vi.fn(), // deprecated
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})

// Mock de localStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
}
global.localStorage = localStorageMock

// Mock de scrollIntoView
if (hasDom) Element.prototype.scrollIntoView = vi.fn()
