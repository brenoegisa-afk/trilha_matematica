/** Destino do botão do aluno na página inicial: só quem já entrou pode escolher um jogo. */
export function studentEntryPath(queuedPlayers: number): '/setup' | '/hub' {
    return queuedPlayers > 0 ? '/hub' : '/setup';
}
