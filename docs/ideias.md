# Ideias para depois

Ideias para evoluir o projeto. A lista histórica inclui recursos que já chegaram ao simulador.

## Preparar o planeta para a chegada dos humanos

A primeira frota chega a um planeta desconhecido antes da tripulação humana. A base recebe
uma bolsa inicial de sementes de trigo e uma missão: mapear a região, tornar o primeiro
canteiro cultivável e construir a infraestrutura que sustentará a colônia. As descobertas
aparecem no diário da missão, junto aos objetivos e às receitas liberadas.

1. **Explorar e voltar à base.** Adicionar aos scripts uma ação `goTo(x, y)` que percorre
   casas conhecidas pelo próprio robô, um passo por tick. Se o caminho for bloqueado, o robô
   tenta outra rota conhecida. Se nenhuma existir, o script recebe um resultado que permite
   escolher o que fazer em seguida. Mapas compartilhados podem habilitar novos caminhos.
2. **Encontrar água e sementes.** Rios bloqueiam a passagem até a construção de uma ponte.
   O robô pode captar água da margem com um recipiente e usar a água para regar à mão. O trigo
   vem na bolsa inicial e também pode ser coletado perto da base. Espécies adicionais aparecem
   em regiões mais distantes. A geração por semente deve garantir acesso à água, ao trigo e
   a solo cultivável a partir da margem inicial, antes de exigir qualquer ponte.
3. **Construir a primeira área com oxigênio.** Fabricar segmentos de parede e fechar um
   contorno completo no terreno perto da base. Um quadrado de 3 × 3 com centro livre é o
   menor exemplo. Qualquer forma fechada funciona, desde que o interior esteja separado do
   exterior também nas diagonais. Só o interior ganha oxigênio, e o mapa destaca essa área.
4. **Plantar e colher.** Dentro da área pressurizada, o robô ara a terra, planta e rega. O
   cultivo avança com os ticks enquanto houver oxigênio e umidade suficientes. Colher trigo
   rende alimento e sementes para o próximo ciclo.
5. **Descobrir receitas de fabricação.** Analisar amostras trazidas da exploração libera
   receitas na base. A análise do trigo habilita bomba e encanamentos. Uma bomba
   ligada ao rio alimenta canteiros conectados pelos tubos. A ponte é construída na margem
   com 8 madeiras e 8 pedras da carga do robô. Ela vira parte do mapa
   navegável conforme os robôs descobrem a travessia e abre acesso a novos recursos e sementes.
6. **Preparar a chegada.** A primeira colheita libera a meta de irrigação automática. Com a
   irrigação em funcionamento, a missão passa a pedir uma reserva de alimento e uma segunda
   área pressurizada. Quando essas metas são atingidas, a tripulação autoriza o pouso.

### Inventário por pilhas

Cada compartimento tem um número limitado de espaços, e cada tipo de item tem um limite
por pilha. Por exemplo, até 4 madeiras ocupam um espaço. Ao pegar mais madeira, o jogo
completa primeiro a pilha existente. Com 5 madeiras, são usados dois espaços, um com 4 e
outro com 1. Se faltar espaço, a sobra continua no chão. Ferramentas ocupam um espaço cada,
e o painel mostra a quantidade de cada pilha e o total de espaços usados. A primeira bolsa
de trigo pode ficar na base, liberando a carga do robô durante as missões de coleta.

### Consultar receitas por material

Nos scripts, `recipe('madeira')` lista as receitas descobertas que usam madeira como
ingrediente. Cada resultado informa o item produzido, a quantidade produzida, todos os
ingredientes com suas quantidades e a estação necessária, quando houver. A consulta pode
ser usada em qualquer lugar e não gasta materiais nem avança o relógio por si só.

Por exemplo, com as receitas correspondentes descobertas, `print(recipe('madeira'))`
poderia mostrar:

- **Ponte ×1** — 8 madeiras e 8 pedras. Construção na margem do rio.
- **Segmento de parede de oxigênio ×8** — 2 madeiras e 2 pedras. Fabricação na bancada da base.

Se o material for válido e ainda não houver receita
descoberta que o use, a função retorna uma lista vazia. Se o nome do material for inválido,
o script recebe uma mensagem que identifica o nome informado.

### Missões iniciais

1. **Execute seu primeiro script.** Abrir o editor, rodar `print('Olá, planeta!')` e ver a
   mensagem no diário. Em seguida, adicionar `forward()` e avançar um tick para ver o robô
   se mover. O cenário inicial reserva uma casa livre à frente dele.
2. **Junte materiais.** Encontrar gravetos e pedras soltas perto da base, coletá-los por
   script e entregá-los. A missão apresenta o inventário e mostra quando uma pilha enche.
3. **Fabrique as primeiras ferramentas.** Usar os gravetos e pedras para fabricar um machado
   e uma picareta. A missão ensina a consultar `recipe('graveto')` e pede que o jogador use uma ferramenta
   para obter material para a estrutura pressurizada.
4. **Traga água do rio.** Encontrar uma margem, captar água e usar `goTo(x, y)` para voltar
   à base pelo caminho já visto. A missão ensina a consultar as coordenadas da base.
5. **Produza o primeiro alimento.** Guiar a construção e a ativação da primeira área com
   oxigênio. Depois, usar a bolsa inicial para arar, plantar, regar e colher trigo.

Após a primeira colheita, o diário passa a mostrar objetivos abertos. O jogador pode escolher
entre investigar amostras, cruzar o rio ou automatizar a irrigação, conforme os materiais e as
receitas que já tiver. Cada objetivo informa o resultado esperado, e o jogador decide a ordem
e escreve os próprios scripts para alcançá-lo.

## Modos de jogo futuros

### Sandbox solo

Um mundo aberto e sem condição de vitória, onde o jogador pode experimentar ações, testar scripts e automatizar uma frota pelo tempo que quiser. O mapa pode gerar novas regiões conforme os robôs avançam. Cenários diferentes permitem começar com uma base pequena, com muitos recursos ou com o mapa coberto de gelo.

- Permitir colocar e remover gelo em cenários editáveis. Um mapa de gelo que se estende conforme a exploração pode servir para testar rotas longas com o movimento sem custo de bateria que o gelo já oferece.
- Combinar gelo, areia e outros terrenos para criar rotas com custos diferentes. O jogador pode escolher entre percorrer um caminho curto pela areia, fazer um desvio pelo gelo ou organizar pontos de recarga.
- Deixar o jogador dividir tarefas entre robôs coletores, exploradores e de apoio, trocar os papéis durante a sessão e experimentar estratégias sem pressão de tempo ou de pontuação.

### Competitivo com frotas programáveis

Uma partida entre jogadores no mesmo mapa, inspirada em battle royale. Os robôs exploram, coletam, melhoram equipamentos e disputam espaço por meio de scripts. Vence a frota que somar mais pontos até o fim da rodada. O jogador escolhe entre especializar robôs como coletores, batedores, lutadores ou unidades de apoio, ou escrever scripts que troquem de função conforme a situação.

- Dar pontos por coletar recursos, revelar casas inéditas para a própria frota e derrubar robôs adversários. Definir pesos que deixem exploração, economia e combate como caminhos para disputar a liderança.
- Permitir armas e armaduras virtuais com melhorias obtidas durante a partida. Uma frota pode investir em proteção, em alcance ou em robôs leves que evitem confronto e sigam explorando.
- Fazer o robô derrubado reaparecer em outra região, com recuperação parcial do progresso. Uma possibilidade é preservar o script e a pontuação já obtida, restaurar parte da bateria e perder parte da carga e das melhorias daquele robô.
- Tratar bateria como parte da estratégia. Scripts podem poupar energia escolhendo rotas pelo gelo, alternar patrulha e recarga ou tentar reduzir temporariamente a energia de robôs rivais. O adversário pode responder desviando a rota, recuando ou mandando outro robô assumir a tarefa.
- Variar o terreno e a distribuição dos recursos entre partidas. Um mapa aberto de gelo favorece expedições longas, enquanto regiões de areia valorizam rotas eficientes, recargas e trabalho em equipe.

Essas ideias ficam para desenvolvimento futuro. A duração das rodadas, os pesos da pontuação, o que se mantém após reaparecer e as regras de edição de terreno em partidas competitivas ficam para prototipagem.

## Lista histórica de ideias

1. **Comando `ir x,y`**: o robô calcula sozinho o caminho até a posição, desviando dos obstáculos
   (busca em largura; o `Grid` já tem uma BFS para a RN11 que pode ser reaproveitada).
2. **Comando `explorar`**: o robô anda sozinho até a fronteira mais próxima do que ainda é
   desconhecido, até revelar o mapa inteiro. Combina com vários robôs dividindo a exploração.
3. **Objetivos**: amostras escondidas no mapa escuro, com contador de coletadas (vira um mini-jogo).
4. **Bateria**: cada passo gasta energia; o comando é rejeitado quando ela acaba.
5. **Persistência** (`JsonFileFleetRepository`) e **desfazer/histórico**: mostram para que serve a
   porta de repositório da camada de aplicação.
6. **Outra interface (API HTTP ou web)**: trocar só a camada `presentation`, provando que o resto
   da Clean Architecture não muda.

## Implementado depois desta lista

- Missões simples e estatísticas de exploração, itens e melhorias na interface web.
- Terrenos de areia (passos custam 2 de bateria) e gelo (passos não gastam bateria), gerados no mundo.
- Mensagens entre robôs próximos, com histórico curto enquanto o servidor estiver ligado.
- Planejamento de rotas pela interface, usando apenas casas livres já conhecidas pelo robô.
- Nome e cor personalizados para cada robô, guardados no navegador.

Replay, editor de cenários, desafios de programação e novos tipos de robôs continuam fora do escopo atual.
