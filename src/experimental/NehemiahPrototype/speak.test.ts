import { afterEach, describe, expect, it, vi } from 'vitest'
import { speak, stopSpeaking } from './speak'

class Utterance {
  lang = ''
  rate = 1
  text: string
  constructor(text: string) { this.text = text }
}

afterEach(() => vi.unstubAllGlobals())

describe('voz', () => {
  it('não quebra sem speechSynthesis', () => {
    vi.stubGlobal('window', {})
    expect(() => { speak('oito pedras', true); stopSpeaking() }).not.toThrow()
  })

  it('fica calado quando o som está desligado', () => {
    const synth = { speak: vi.fn(), cancel: vi.fn() }
    vi.stubGlobal('window', { speechSynthesis: synth })
    speak('oito', false)
    expect(synth.speak).not.toHaveBeenCalled()
  })

  it('cancela a fala anterior e fala o texto intacto em pt-BR', () => {
    const synth = { speak: vi.fn(), cancel: vi.fn() }
    vi.stubGlobal('window', { speechSynthesis: synth })
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
    speak('Guarda-roupa: x pedras', true)
    expect(synth.cancel).toHaveBeenCalledBefore(synth.speak)
    expect(synth.speak.mock.calls[0][0]).toMatchObject({ text: 'Guarda-roupa: x pedras', lang: 'pt-BR' })
  })
})
