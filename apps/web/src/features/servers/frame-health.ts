import type { Tone } from '@/components/ui/state-dot'

// how far the frame time runs over its budget, 1000 / target fps
export const frameHealth = (
  frameMs: number,
  targetFps: number
): Extract<Tone, 'ok' | 'watch' | 'bad'> => {
  const ratio = frameMs / (1000 / targetFps)
  if (ratio <= 1.1) return 'ok'
  if (ratio <= 1.5) return 'watch'
  return 'bad'
}
