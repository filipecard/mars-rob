# Mars Rob

[![CI](https://github.com/filipecard/mars-rob/actions/workflows/ci.yml/badge.svg)](https://github.com/filipecard/mars-rob/actions/workflows/ci.yml)

Robôs programáveis numa malha quadrada, com obstáculos sorteados e mapa escuro: cada robô
só conhece o que já viu, e os robôs podem trocar mapas entre si. Eles recebem ordens de texto
ou rodam scripts numa linguagem própria, e andam juntos no ritmo de um relógio (ticks).
Dá para usar pela linha de comando ou por uma interface web.
É um projeto de estudo de **TypeScript**, **Clean Architecture** e **TDD**.

## Como rodar

Requer Node.js 24 (veja `.nvmrc`).

```bash
npm install
npm run dev          # linha de comando
```

Interface web (mapa e script de cada robô, relógio e diário dos eventos):

```bash
npm run web:install  # dependências do frontend (pasta web/)
npm run serve        # API + WebSocket em http://localhost:3000
npm run web:dev      # em outro terminal: frontend em http://localhost:5173
```

Ou, numa porta só: `npm run web:build` e depois `npm run serve` (o servidor entrega o
frontend compilado em http://localhost:3000). Outra porta: `npm run dev -- --servidor --porta 8080`.

Na interface web, **Salvar** baixa o estado do mundo em um arquivo JSON com nome automático.
**Carregar** abre o seletor para restaurar um arquivo. O mundo carregado fica pausado.
Os scripts que estavam em execução são restaurados a partir do início.

## Configuração

Tudo fica em `mars-rob.config.json` (para usar outro arquivo: `npm run dev -- --config outro.json`):

```json
{
  "limite": 15,
  "robos": 3,
  "obstaculos": { "quantidade": 4, "tamanhoMaximo": 4 },
  "semente": null
}
```

| Chave                      | O que faz                                                            | Padrão |
| -------------------------- | -------------------------------------------------------------------- | ------ |
| `limite`                   | a malha vai de `-limite` a `limite` nos dois eixos                   | `15`   |
| `robos`                    | quantos robôs: de 1 até limite ÷ 3 (limite 15: 5; 18: 6; 21: 7)      | `1`    |
| `obstaculos.quantidade`    | quantos obstáculos sortear                                           | `4`    |
| `obstaculos.tamanhoMaximo` | cada obstáculo tem de 1 até este número de casas                     | `4`    |
| `semente`                  | `null` sorteia um mapa novo a cada execução; um número repete o mapa | `null` |

Os obstáculos são sorteados ao iniciar, com formatos variados (reta, L, T, Z, quadrado...).
O sorteio garante que eles **nunca bloqueiam o caminho**: a origem e os cantos ficam livres e
o robô sempre consegue chegar a qualquer casa livre, inclusive aos 4 lados da malha.
A semente usada aparece na tela; coloque-a em `"semente"` para repetir o mesmo mapa.

## Comandos

Os robôs têm IDs 1, 2, 3... O robô 1 nasce na origem (0,0); os outros nascem em casas livres
sorteadas (com a mesma semente do mapa), sem encostar em outro robô. Todos começam olhando para o Norte.
A tela inicial só diz quantos robôs há; para saber onde um robô está, use `mapa ID` ou a ordem vazia `ID:`.

Cada linha digitada tem uma ou mais **ordens**, separadas por espaço. Cada ordem entra na fila do seu robô:

| Ordem         | Efeito                                                         | Exemplo  |
| ------------- | -------------------------------------------------------------- | -------- |
| `ID:COMANDOS` | o robô `ID` executa os comandos                                | `1:NNDE` |
| `DE>PARA`     | o robô `DE` envia o mapa dele para o robô `PARA` (lado a lado) | `1>2`    |

Exemplo: `1:NN 2:DE 1>2` move o robô 1 e gira o robô 2 ao mesmo tempo; depois o 1 envia o mapa para o 2.
Cada letra (e cada envio de mapa) gasta **1 tick**, e todos os robôs agem no mesmo tick, em ordem de ID.
Se um passo bateria na borda, num obstáculo ou em outro robô, o robô para ali e o resto daquela ordem
é descartado; os passos já dados continuam valendo, e as outras ordens seguem normalmente.

Letras dos comandos:

| Letra | Efeito                   |
| ----- | ------------------------ |
| `N`   | um passo para a frente   |
| `S`   | um passo para trás       |
| `L`   | um passo para a direita  |
| `O`   | um passo para a esquerda |
| `D`   | gira 90° para a direita  |
| `E`   | gira 90° para a esquerda |

Exemplo: `1:DNNE` gira o robô 1 para o Leste, anda 2 casas e volta a olhar para o Norte.

Comandos do sistema:

| Comando     | Efeito                                                                 |
| ----------- | ---------------------------------------------------------------------- |
| `mapa ID`   | mostra o mapa do robô `ID`                                             |
| `script ID` | as próximas linhas são um script para o robô `ID`, até uma linha `fim` |
| `ticks N`   | avança até N ticks (para scripts que ainda estão rodando)              |
| `parar ID`  | para o programa do robô `ID`                                           |
| `apagar ID` | apaga o mapa do robô `ID` (ele volta a conhecer só o 3x3 em volta)     |
| `sair`      | encerra o programa                                                     |

Depois de cada linha de ordens ou de um script, a CLI roda os ticks até todos os robôs pararem
(no máximo 1000) e mostra o que aconteceu e onde cada robô ficou.

## Scripts dos robôs

Os scripts usam uma linguagem parecida com JavaScript, com laços, condições, funções e sensores.
A referência completa está em [docs/linguagem.md](docs/linguagem.md). Exemplo na CLI (a saída depende do mapa sorteado):

```
> script 1
... while (front().isEmpty) {
...   forward()
... }
... print('parei diante de', type(front()))
... fim
Robô 1 diz: parei diante de obstacle
Robô 1: posição atual (X: 0, Y: 4) para o Norte
```

O mapa começa **escuro** e **cada robô tem o seu**: ele só enxerga a casa onde está e 1 casa em volta
(inclusive diagonais), e o mapa dele revela apenas o que ele já viu pelo caminho. Quando dois robôs estão
lado a lado (vizinhos pelos lados, sem diagonal), um pode enviar o mapa para o outro com `DE>PARA`; para
trocar nos dois sentidos, use `1>2 2>1`. No mapa, `^ > v <` é o dono do mapa (para onde ele olha), um número
é outro robô (só aparece enquanto estiver na visão; nenhum robô sabe onde o outro está até encontrá-lo), `#` é obstáculo, `.` é casa livre e `?` é desconhecido.

## Biblioteca de ações e mecânicas

Combine sensores, que consultam o estado sem gastar ticks, com ações executadas pelo relógio da simulação. A maioria das ações devolve `true` ou `false`, então o script pode decidir o próximo passo quando falta espaço, energia ou material.

| Quero…                               | O que já posso usar                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mover e orientar o robô**          | `forward()`, `backward()`, `stepLeft()`, `stepRight()`, `turnLeft()`, `turnRight()` e `face(x, y)`. Use `goTo(x, y)` para seguir uma rota conhecida ou `goNextTo(x, y)` para parar ao lado do alvo.                                                                                                                                                                                                                             |
| **Explorar o mapa escuro**           | `front()`, `back()`, `left()`, `right()` e `see()` consultam a visão. `cellAt(x, y)` consulta o mapa, `nearestUnknown()` indica uma frente de exploração alcançável e `explored()` conta as casas conhecidas. `forgetMap()` reinicia a memória do robô.                                                                                                                                                                         |
| **Procurar e recolher itens**        | `nearestItem(tipo)` busca um tipo conhecido e alcançável. `analyze()` lista o que está sob o robô e `analyze(x, y)` consulta outra casa. Uma pilha aparece como **▤** no mapa. `collect()` pega a primeira unidade e `collect('log')` ou `collect(2)` escolhe por tipo ou índice.                                                                                                                                               |
| **Gerenciar carga e armazém**        | `inventory()` e `warehouseItems()` devolvem listas de unidades. `cargo()` e `maxCargo()` mostram a ocupação e a capacidade total. Na base, `unload()` deposita o que couber, `withdraw(tipoOuÍndice)` retira itens e `warehouse()` mostra o estoque e a capacidade. `discard()` e `discardWarehouse()` aceitam tipo e quantidade ou um índice. Por índice, a unidade escolhida fica sob o robô. `discardAll()` esvazia a carga. |
| **Equipar, minerar e cortar**        | Selecione uma ferramenta com `hold('pickaxe')`, `hold('axe')` ou pelo atalho de 1 a 5. Confira a mão com `heldItem()`. Localize jazidas com `nearestOre()` e use `mine()` ou `chop()` diante do alvo com a ferramenta de nível adequado. O material que não cabe na carga fica no chão sob o robô.                                                                                                                              |
| **Pesquisar, fabricar e melhorar**   | `recipe(material)` consulta as receitas descobertas. `craft(produto)` fabrica na base ou, quando a receita permite, numa estação instalada com `buildWorkbench()`. `research('wheat')` libera receitas de irrigação na base. `canUpgrade(tipo)`, `level(tipo)` e `upgrade(tipo)` permitem consultar e comprar melhorias.                                                                                                        |
| **Cruzar rios e captar água**        | `captureWater()` capta água na margem. Com madeira na mão, `buildBridge()` usa 8 troncos e 8 pedras da carga para cruzar uma casa de rio. `breakBridge()` remove a ponte livre à frente.                                                                                                                                                                                                                                        |
| **Pressurizar e cultivar**           | Com um cilindro na mão, `oxygenate()` constrói uma parede na casa sob o robô. Feche um contorno para criar uma área com oxigênio. Dentro dela, use `till()`, `plant('wheatSeed')` ou `plant('beanSeed')`, `water()` e `harvest()`. `buildPump()` e `layPipe()` permitem irrigar canteiros ligados à rede.                                                                                                                       |
| **Economizar bateria**               | Leia `battery()` e `maxBattery()` antes de sair. Um passo no gelo custa 0, em terreno comum custa 1 e na areia custa 2. Use `wait()` para recuperar energia solar ao longo dos ticks ou `recharge()` na base.                                                                                                                                                                                                                   |
| **Coordenar vários robôs**           | `shareMap(id)` envia o mapa a um robô vizinho pelo lado. Na web, robôs próximos também podem trocar mensagens. Cada robô tem seu próprio programa, então um pode explorar enquanto outro coleta, cultiva ou abastece a base.                                                                                                                                                                                                    |
| **Acompanhar e controlar um script** | `self` informa ID, posição e orientação do robô. `print(...)` mostra resultados no diário ou na CLI. `stop()` encerra o script sem gastar tick.                                                                                                                                                                                                                                                                                 |

Os índices das listas começam em **0**. `collect(2)` pega a terceira unidade da pilha no momento da ação. Depois de coletar ou descartar, consulte a lista novamente se precisar usar outro índice.

### Exemplos de combinações

**Coletar um tronco conhecido e voltar à base.** O robô só inicia o retorno se conseguir chegar ao tronco e recolhê-lo.

```js
let alvo = nearestItem('log');
if (alvo != null && goTo(alvo.position.x, alvo.position.y) && collect('log')) {
  let origem = base();
  if (goTo(origem.x, origem.y)) {
    unload();
  }
}
```

**Percorrer uma pilha e escolher o que pegar.** Cada unidade da pilha aparece na lista e pode ser usada para decidir a coleta.

```js
let pilha = analyze();
for (let i = 0; i < pilha.length; i++) {
  if (pilha[i] == 'stone') {
    collect(i);
    break;
  }
}
```

Na interface web, pause ou avance o relógio tick a tick, ajuste a velocidade e acompanhe o diário e a saída dos scripts. O mapa também permite selecionar coordenadas para usar no editor e planejar rotas. O painel de missões guia os primeiros passos da colônia, e a busca de receitas ajuda a descobrir o que fabricar com os materiais disponíveis.

A [referência da linguagem](docs/linguagem.md) detalha os argumentos, retornos e requisitos dos comandos. As propostas de sandbox e competitivo estão em [docs/ideias.md](docs/ideias.md).

As regras completas e os critérios de aceite estão em [docs/requisitos.md](docs/requisitos.md).

## Arquitetura

```
src/
├── domain/          # regras de negócio puras
│   ├── entities/    #   Fleet e Robot
│   ├── script/      #   a linguagem: lexer, parser e interpretador (pausa a cada ação)
│   ├── simulation/  #   Simulation (relógio), programas de ordens e sensores do script
│   └── ...          #   Grid, Obstacle, Position, Command, Order, gerador de obstáculos
├── application/     # casos de uso (ExecuteOrders, LoadScript, AdvanceClock, StopProgram, Describe*),
│                    # DTOs e a porta SimulationRepository
├── infrastructure/  # repositório em memória, arquivo de configuração e sorteio com semente
├── presentation/
│   ├── cli/         #   argumentos, laço de comandos, mapa e formatação da saída
│   └── http/        #   API HTTP, WebSocket e o relógio da interface web
└── main.ts          # composition root: o único lugar que liga todas as camadas
web/                 # frontend React + Vite (usa os tipos dos DTOs do backend)
```

As dependências apontam para dentro. O `eslint-plugin-boundaries` garante isso: a
apresentação, por exemplo, não pode importar o domínio, e o domínio não importa nada de fora.

## Scripts

| Script                  | O que faz                                                      |
| ----------------------- | -------------------------------------------------------------- |
| `npm run dev`           | roda o CLI direto do TypeScript                                |
| `npm run serve`         | sobe a API + WebSocket da interface web                        |
| `npm run web:dev`       | frontend em modo desenvolvimento (Vite)                        |
| `npm run web:build`     | compila o frontend para `web/dist/`                            |
| `npm run web:test`      | testes de lógica do frontend                                   |
| `npm run build`         | compila para `dist/`                                           |
| `npm start`             | roda a versão compilada                                        |
| `npm test`              | roda os testes                                                 |
| `npm run test:coverage` | testes com cobertura (mínimo de 90%)                           |
| `npm run lint`          | ESLint (inclui as regras de camadas)                           |
| `npm run typecheck`     | checagem de tipos                                              |
| `npm run format`        | formata com Prettier                                           |
| `npm run check`         | tudo o que o CI roda: lint, tipos, formatação, testes e builds |

O CI (GitHub Actions) roda os mesmos passos do `npm run check` em cada push na `main` e em cada pull request.
