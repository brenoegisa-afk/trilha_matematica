const synth = () => (typeof window === 'undefined' ? undefined : window.speechSynthesis)

export function stopSpeaking(): void {
  synth()?.cancel()
}

export function speak(text: string, enabled: boolean): void {
  const voice = synth()
  if (!enabled || !voice) return
  voice.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'pt-BR'
  utterance.rate = 0.95
  voice.speak(utterance)
}
