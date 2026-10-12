/**
 * Web Audio API synthesizer for customizable notification sounds.
 * Generates crisp, pleasant tones without needing external audio files.
 */

export interface SoundOption {
  label: string
  value: string
  description: string
}

export const SOUND_OPTIONS: SoundOption[] = [
  { label: '清脆叮咚 (默认)', value: 'chime', description: '轻快双音，清晰醒目' },
  { label: '优雅钟声', value: 'bell', description: '饱满和弦，悦耳沉稳' },
  { label: '轻柔水滴', value: 'drop', description: '水滴落水，安静不扰人' },
  { label: '马林巴木琴', value: 'marimba', description: '木质敲击，温和灵动' },
  { label: '静音', value: 'silent', description: '仅弹窗提示，不播放声音' }
]

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (AudioContextClass) {
        audioCtx = new AudioContextClass()
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume()
    }
    return audioCtx
  } catch (err) {
    console.warn('AudioContext not supported or blocked:', err)
    return null
  }
}

export function playReminderSound(soundType: string = 'chime'): void {
  if (soundType === 'silent') {
    return
  }

  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime

  switch (soundType) {
    case 'bell': {
      // Elegant chord: C5 (523.25), E5 (659.25), G5 (783.99), C6 (1046.5)
      const freqs = [523.25, 659.25, 783.99, 1046.5]
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()

        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, now)

        const volume = 0.15 / (idx + 1)
        gain.gain.setValueAtTime(0, now)
        gain.gain.linearRampToValueAtTime(volume, now + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2)

        osc.connect(gain)
        gain.connect(ctx.destination)

        osc.start(now)
        osc.stop(now + 1.25)
      })
      break
    }

    case 'drop': {
      // Soft water droplet pitch envelope
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(900, now)
      osc.frequency.exponentialRampToValueAtTime(400, now + 0.18)

      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(0.25, now + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(now)
      osc.stop(now + 0.4)
      break
    }

    case 'marimba': {
      // Gentle marimba woody double tap
      const notes = [659.25, 783.99] // E5 -> G5
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        const startTime = now + idx * 0.12

        osc.type = 'triangle'
        osc.frequency.setValueAtTime(freq, startTime)

        gain.gain.setValueAtTime(0, startTime)
        gain.gain.linearRampToValueAtTime(0.2, startTime + 0.01)
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4)

        osc.connect(gain)
        gain.connect(ctx.destination)

        osc.start(startTime)
        osc.stop(startTime + 0.45)
      })
      break
    }

    case 'chime':
    default: {
      // Crisp 2-tone Ding-Dong: 587.33 Hz (D5) -> 880 Hz (A5)
      const notes = [
        { freq: 587.33, start: now, duration: 0.35 },
        { freq: 880.0, start: now + 0.14, duration: 0.6 }
      ]

      notes.forEach(({ freq, start, duration }) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()

        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, start)

        gain.gain.setValueAtTime(0, start)
        gain.gain.linearRampToValueAtTime(0.22, start + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)

        osc.connect(gain)
        gain.connect(ctx.destination)

        osc.start(start)
        osc.stop(start + duration + 0.05)
      })
      break
    }
  }
}
