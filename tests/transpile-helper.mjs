import { build } from 'rolldown'
export function transpile(source) {
  // Synchronous wrapper is impossible with rolldown's async build; use a
  // pre-built promise cache pattern instead: transform via oxc directly.
  return source // replaced below
}
