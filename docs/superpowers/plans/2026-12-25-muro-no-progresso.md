# Muro no progresso — Plano de implementação

**Goal:** a fase do muro, jogada por um aluno que entrou com PIN, registra respostas e avança a trilha.
**Architecture:** regras puras em `wallProgress.ts`; `WallWorld` avisa o fim das etapas 1 e 3; `NehemiahPrototype` grava.
**Spec:** docs/superpowers/specs/2026-12-25-muro-no-progresso-design.md

## Global Constraints
- Etapa 1 = `add_simple`; etapa 3 = `add_two_digits`; etapa 2 não conta.
- Acerto = concluir sem errar. Pelo link sem login, nada é salvo.
- `game_mode` = `trilha` (o banco só aceita trilha, arena, battle e tabuada).

## Review Focus
- Pedra retirada na etapa 3 (passou do total) conta como erro.
- Recarregar a página perde o aluno: a fase não pode gravar em ninguém.
- Jogador sem turma (não entrou com PIN) não pode gerar tentativa.
- A criança precisa conseguir voltar do muro para o app.
- Partida do tabuleiro terminada antes, sem novo login: o perfil local pode estar com o total antigo (não coberto por teste).

### Task 1: regras do registro
- Create `src/experimental/NehemiahPrototype/wallProgress.ts` e `.test.ts`
- `wallStudent(players: Player[]): Player | undefined` — primeiro com `class_id`
- `wallOutcome(player, {stage: 1|3, misses, response, latencyMs}, ids): { attempt: LearningAttempt; nodeMastery }`
- Testes: nó por etapa; erro quando `misses > 0`; dica (`misses >= 2`) não vira evidência independente; sem turma não há aluno.

### Task 2: ligar à tela
- `WallWorld`: prop `onStage(result)`; etapa 1 no `done`, etapa 3 no `finish`; retirar pedra soma um erro.
- `NehemiahPrototype`: grava (perfil + tentativa + store) e mostra "Voltar ao jogo" quando há aluno.
- `Setup`: botão "Muro dos Números" com o nome do aluno, navegação interna.
