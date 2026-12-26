# Fase do muro ligada ao progresso do aluno

## Por quê
A fase funciona, mas não registra nada: o professor não vê e a trilha não anda.

## Caminhos considerados
- **A. Botão no app depois do PIN (escolhido):** aluno já identificado, sem outro login.
- B. PIN dentro da fase: o link direto serviria à turma, mas duplica a entrada.
- C. Lembrar o último aluno no aparelho: em tablet compartilhado grava no nome errado.

## Desenho
- Em "Preparar Aventura", com aluno na fila, aparece o botão "Muro dos Números".
  A navegação é interna, para não perder quem está logado.
- Etapa 1 conta como `add_simple` (Soma até 10). Etapa 3 conta como `add_two_digits`.
  A etapa 2 é contagem e não conta.
- Acerto = concluir a etapa sem errar. Se errou antes, registra um erro.
- Cada etapa é salva quando termina, mesmo que a criança saia depois.
- Quem registra: o primeiro aluno da fila (o nome aparece no botão).
- Pelo link direto, sem login, a fase continua igual e não salva nada.

## Fora do escopo
Login dentro da fase, novas regiões, pontos e estrelas pela fase.
