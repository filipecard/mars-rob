// Referência da linguagem dos robôs: alimenta o painel de ajuda e o autocomplete.
// Mesmo conteúdo de docs/linguagem.md (um teste na raiz confere se nada ficou de fora).

export type EntryKind =
  | 'action'
  | 'sensor'
  | 'function'
  | 'keyword'
  | 'cellField'
  | 'selfField'
  | 'positionField'
  | 'listMember';

export interface Entry {
  name: string;
  kind: EntryKind;
  // Como aparece na ajuda, ex.: "shareMap(id)"
  signature: string;
  description: string;
  // Funções: quantos argumentos recebe (o autocomplete põe o cursor dentro dos parênteses)
  params?: number;
}

export const ENTRIES: readonly Entry[] = [
  {
    name: 'hold',
    kind: 'action',
    signature: 'hold(itemOuAtalho)',
    description:
      'Põe um item disponível na mão ou seleciona um atalho de 1 a 5.',
    params: 1,
  },
  {
    name: 'heldItem',
    kind: 'sensor',
    signature: 'heldItem()',
    description: 'Informa o item na mão do robô ou null.',
    params: 0,
  },
  {
    name: 'craft',
    kind: 'action',
    signature: 'craft(produto)',
    description:
      'Fabrica na base com itens do armazém ou sobre uma estação com itens da carga.',
    params: 1,
  },
  {
    name: 'buildWorkbench',
    kind: 'action',
    signature: 'buildWorkbench()',
    description:
      'Instala na casa livre à frente uma estação fabricada na base com craft("workbench").',
    params: 0,
  },
  {
    name: 'research',
    kind: 'action',
    signature: 'research(material)',
    description: 'Analisa uma amostra do armazém na base e libera receitas.',
    params: 1,
  },
  {
    name: 'plant',
    kind: 'action',
    signature: 'plant(semente)',
    description: 'Planta trigo ou feijão no canteiro sob o robô.',
    params: 1,
  },
  {
    name: 'recipe',
    kind: 'sensor',
    signature: 'recipe(material)',
    description: 'Lista as receitas descobertas que usam o material.',
    params: 1,
  },
  {
    name: 'captureWater',
    kind: 'action',
    signature: 'captureWater()',
    description: 'Capta uma unidade de água da margem do rio.',
    params: 0,
  },
  {
    name: 'buildOxygen',
    kind: 'action',
    signature: 'buildOxygen()',
    description:
      'Usa um cilindro para criar uma parede de oxigênio na casa limpa sob o robô.',
    params: 0,
  },
  {
    name: 'oxygenate',
    kind: 'action',
    signature: 'oxygenate()',
    description:
      'Cria uma parede de oxigênio na casa limpa sob o robô e consome um cilindro.',
    params: 0,
  },
  {
    name: 'till',
    kind: 'action',
    signature: 'till()',
    description: 'Ara o solo pressurizado sob o robô com uma enxada.',
    params: 0,
  },
  {
    name: 'water',
    kind: 'action',
    signature: 'water()',
    description: 'Usa uma unidade de água no canteiro sob o robô.',
    params: 0,
  },
  {
    name: 'harvest',
    kind: 'action',
    signature: 'harvest()',
    description: 'Colhe uma planta madura sob o robô e recupera sua semente.',
    params: 0,
  },
  {
    name: 'buildBridge',
    kind: 'action',
    signature: 'buildBridge()',
    description:
      'Constrói uma ponte à frente com 8 madeiras e 8 pedras da carga.',
    params: 0,
  },
  {
    name: 'breakBridge',
    kind: 'action',
    signature: 'breakBridge()',
    description: 'Remove a ponte livre à frente e expõe o rio sob ela.',
    params: 0,
  },
  {
    name: 'buildPump',
    kind: 'action',
    signature: 'buildPump()',
    description: 'Instala na casa à frente uma bomba adjacente ao rio.',
    params: 0,
  },
  {
    name: 'layPipe',
    kind: 'action',
    signature: 'layPipe()',
    description: 'Instala um tubo na casa à frente.',
    params: 0,
  },
  {
    name: 'ground',
    kind: 'cellField',
    signature: 'cell.ground',
    description: 'Terreno conhecido da casa.',
  },
  // Ações: gastam 1 tick e devolvem true/false
  {
    name: 'forward',
    kind: 'action',
    signature: 'forward()',
    description: 'Um passo para a frente.',
    params: 0,
  },
  {
    name: 'backward',
    kind: 'action',
    signature: 'backward()',
    description: 'Um passo para trás.',
    params: 0,
  },
  {
    name: 'stepRight',
    kind: 'action',
    signature: 'stepRight()',
    description: 'Um passo para a direita, sem girar.',
    params: 0,
  },
  {
    name: 'stepLeft',
    kind: 'action',
    signature: 'stepLeft()',
    description: 'Um passo para a esquerda, sem girar.',
    params: 0,
  },
  {
    name: 'turnRight',
    kind: 'action',
    signature: 'turnRight()',
    description: 'Gira 90° para a direita.',
    params: 0,
  },
  {
    name: 'turnLeft',
    kind: 'action',
    signature: 'turnLeft()',
    description: 'Gira 90° para a esquerda.',
    params: 0,
  },
  {
    name: 'wait',
    kind: 'action',
    signature: 'wait()',
    description: 'Fica parado um tick.',
    params: 0,
  },
  {
    name: 'shareMap',
    kind: 'action',
    signature: 'shareMap(id)',
    description:
      'Envia o mapa para o robô id. Ele precisa estar ao lado (sem diagonal).',
    params: 1,
  },
  {
    name: 'goTo',
    kind: 'action',
    signature: 'goTo(x, y)',
    description:
      'Vai até (x, y) pelo menor caminho, só por casas que já conhece, um passo por tick e sem girar. Contorna obstáculos e robôs que está vendo. Se algo bloquear um passo, para ali e devolve false; ao chegar, true. Destino desconhecido ou sem caminho conhecido: devolve false na hora.',
    params: 2,
  },
  {
    name: 'goNextTo',
    kind: 'action',
    signature: 'goNextTo(x, y)',
    description:
      'Vai até uma casa ao lado de (x, y), pelo caminho conhecido mais curto.',
    params: 2,
  },
  {
    name: 'face',
    kind: 'action',
    signature: 'face(x, y)',
    description: 'Gira para olhar para uma casa adjacente a (x, y).',
    params: 2,
  },
  {
    name: 'recharge',
    kind: 'action',
    signature: 'recharge()',
    description: 'Recarrega na base.',
    params: 0,
  },
  {
    name: 'collect',
    kind: 'action',
    signature: 'collect(tipoOuÍndice?)',
    description:
      'Pega uma unidade da casa atual, por tipo ou por índice a partir de 0. Sem argumento, pega o primeiro item. Precisa de espaço na carga.',
    params: 1,
  },
  {
    name: 'discard',
    kind: 'action',
    signature: 'discard(tipoOuÍndice, quantidade?)',
    description:
      'Descarta itens da carga. Com índice a partir de 0, deixa a unidade de inventory() sob o robô.',
    params: 2,
  },
  {
    name: 'discardAll',
    kind: 'action',
    signature: 'discardAll()',
    description: 'Esvazia o inventário do robô.',
    params: 0,
  },
  {
    name: 'withdraw',
    kind: 'action',
    signature: 'withdraw(tipoOuÍndice, quantidade?)',
    description:
      'Na base, transfere itens para a carga. Um índice a partir de 0 seleciona uma unidade de warehouseItems().',
    params: 2,
  },
  {
    name: 'discardWarehouse',
    kind: 'action',
    signature: 'discardWarehouse(tipoOuÍndice, quantidade?)',
    description:
      'Na base, descarta itens do armazém. Com índice a partir de 0, deixa a unidade de warehouseItems() sob o robô.',
    params: 2,
  },
  {
    name: 'unload',
    kind: 'action',
    signature: 'unload()',
    description: 'Descarrega itens no armazém da base.',
    params: 0,
  },
  {
    name: 'mine',
    kind: 'action',
    signature: 'mine()',
    description:
      'Quebra uma rocha ou minera uma jazida à frente; exige picareta. Rochas deixam uma pedra pequena para coletar.',
    params: 0,
  },
  {
    name: 'chop',
    kind: 'action',
    signature: 'chop()',
    description:
      'Corta a árvore à frente com o machado do nível exigido. A madeira que não cabe na carga fica no chão sob o robô.',
    params: 0,
  },
  {
    name: 'upgrade',
    kind: 'action',
    signature: 'upgrade(tipo)',
    description: 'Compra uma melhoria na base usando itens do armazém.',
    params: 1,
  },
  {
    name: 'forgetMap',
    kind: 'action',
    signature: 'forgetMap()',
    description:
      'Apaga o mapa do robô: ele esquece tudo e as casas visitadas, e volta a conhecer só o 3x3 em volta. Devolve true.',
    params: 0,
  },
  {
    name: 'stop',
    kind: 'action',
    signature: 'stop()',
    description: 'Encerra o programa. Não gasta tick.',
    params: 0,
  },

  // Sensores: não gastam tick
  {
    name: 'front',
    kind: 'sensor',
    signature: 'front()',
    description: 'A casa da frente (relativa a para onde o robô olha).',
    params: 0,
  },
  {
    name: 'back',
    kind: 'sensor',
    signature: 'back()',
    description: 'A casa de trás.',
    params: 0,
  },
  {
    name: 'left',
    kind: 'sensor',
    signature: 'left()',
    description: 'A casa da esquerda.',
    params: 0,
  },
  {
    name: 'right',
    kind: 'sensor',
    signature: 'right()',
    description: 'A casa da direita.',
    params: 0,
  },
  {
    name: 'see',
    kind: 'sensor',
    signature: 'see()',
    description: 'Lista das 8 casas em volta (visão 3x3), de cima para baixo.',
    params: 0,
  },
  {
    name: 'analyze',
    kind: 'sensor',
    signature: 'analyze() ou analyze(x, y)',
    description:
      'Lista os itens no chão da casa atual ou da casa indicada. Fora da visão, consulta o último registro no mapa.',
    params: 2,
  },
  {
    name: 'cellAt',
    kind: 'sensor',
    signature: 'cellAt(x, y)',
    description:
      'A casa (x, y) no mapa do robô. Tipo "unknown" se ele ainda não a viu.',
    params: 2,
  },
  {
    name: 'explored',
    kind: 'sensor',
    signature: 'explored()',
    description: 'Quantas casas o robô já conhece.',
    params: 0,
  },
  {
    name: 'nearestUnknown',
    kind: 'sensor',
    signature: 'nearestUnknown()',
    description:
      'A casa conhecida e livre mais próxima (em passos) de onde o robô vê alguma casa desconhecida, ou null se não há mais nada a descobrir ao alcance. Use com goTo para explorar.',
    params: 0,
  },
  {
    name: 'nearestItem',
    kind: 'sensor',
    signature: 'nearestItem(tipo?)',
    description:
      'Item conhecido alcançável mais próximo, opcionalmente filtrado por tipo.',
    params: 1,
  },
  {
    name: 'nearestOre',
    kind: 'sensor',
    signature: 'nearestOre()',
    description: 'Jazida conhecida alcançável mais próxima.',
    params: 0,
  },
  {
    name: 'battery',
    kind: 'sensor',
    signature: 'battery()',
    description: 'Carga atual da bateria.',
    params: 0,
  },
  {
    name: 'maxBattery',
    kind: 'sensor',
    signature: 'maxBattery()',
    description: 'Capacidade máxima da bateria.',
    params: 0,
  },
  {
    name: 'cargo',
    kind: 'sensor',
    signature: 'cargo()',
    description: 'Espaço ocupado no compartimento do robô.',
    params: 0,
  },
  {
    name: 'maxCargo',
    kind: 'sensor',
    signature: 'maxCargo()',
    description: 'Capacidade do compartimento do robô.',
    params: 0,
  },
  {
    name: 'inventory',
    kind: 'sensor',
    signature: 'inventory()',
    description: 'Lista os itens da mochila na Saidas e devolve a lista.',
    params: 0,
  },
  {
    name: 'base',
    kind: 'sensor',
    signature: 'base()',
    description: 'Posição da base.',
    params: 0,
  },
  {
    name: 'warehouse',
    kind: 'sensor',
    signature: 'warehouse()',
    description:
      'Lista os itens do armazem na Saidas e devolve o registro com used e capacity.',
    params: 0,
  },
  {
    name: 'warehouseItems',
    kind: 'sensor',
    signature: 'warehouseItems()',
    description:
      'Devolve uma lista com cada unidade do armazém. O primeiro item está no índice 0.',
    params: 0,
  },
  {
    name: 'canUpgrade',
    kind: 'sensor',
    signature: 'canUpgrade(tipo)',
    description: 'true se a melhoria pode ser comprada agora na base.',
    params: 1,
  },
  {
    name: 'level',
    kind: 'sensor',
    signature: 'level(tipo)',
    description: 'Nível atual de uma melhoria.',
    params: 1,
  },
  {
    name: 'self',
    kind: 'sensor',
    signature: 'self',
    description: 'O próprio robô: self.id, self.position, self.orientation.',
  },

  // Funções
  {
    name: 'type',
    kind: 'function',
    signature: 'type(x)',
    description:
      'Para uma casa, o que há nela ("empty", "obstacle", "robot", "edge", "unknown"). Para outros valores, o nome do tipo.',
    params: 1,
  },
  {
    name: 'print',
    kind: 'function',
    signature: 'print(a, b, ...)',
    description: 'Escreve os valores no diário, separados por espaço.',
    params: 1,
  },
  {
    name: 'abs',
    kind: 'function',
    signature: 'abs(n)',
    description: 'Valor absoluto.',
    params: 1,
  },
  {
    name: 'floor',
    kind: 'function',
    signature: 'floor(n)',
    description: 'Arredonda para baixo.',
    params: 1,
  },
  {
    name: 'min',
    kind: 'function',
    signature: 'min(a, b, ...)',
    description: 'O menor número.',
    params: 1,
  },
  {
    name: 'max',
    kind: 'function',
    signature: 'max(a, b, ...)',
    description: 'O maior número.',
    params: 1,
  },

  // Palavras da linguagem
  {
    name: 'let',
    kind: 'keyword',
    signature: 'let nome = valor',
    description: 'Declara uma variável.',
  },
  {
    name: 'if',
    kind: 'keyword',
    signature: 'if (cond) { } else if (cond) { } else { }',
    description: 'Condição.',
  },
  {
    name: 'else',
    kind: 'keyword',
    signature: 'else { }',
    description: 'O caminho quando a condição do if é falsa.',
  },
  {
    name: 'while',
    kind: 'keyword',
    signature: 'while (cond) { }',
    description: 'Repete enquanto a condição for verdadeira.',
  },
  {
    name: 'for',
    kind: 'keyword',
    signature: 'for (let i = 0; i < 4; i++) { }  ·  for (let c of see()) { }',
    description: 'Laço com contador, ou para cada item de uma lista.',
  },
  {
    name: 'of',
    kind: 'keyword',
    signature: 'for (let item of lista) { }',
    description: 'Percorre os itens de uma lista.',
  },
  {
    name: 'function',
    kind: 'keyword',
    signature: 'function nome(a, b) { return a + b }',
    description:
      'Declara uma função. Pode ser chamada antes da linha em que foi declarada.',
  },
  {
    name: 'class',
    kind: 'keyword',
    signature: 'class Nome { constructor(a) { this.a = a } metodo() { } }',
    description:
      'Declara uma classe. O constructor roda no new; dentro dos métodos, this é o objeto. Métodos sem a palavra function.',
  },
  {
    name: 'new',
    kind: 'keyword',
    signature: 'new Nome(a, b)',
    description:
      'Cria um objeto da classe, rodando o constructor com os argumentos.',
  },
  {
    name: 'this',
    kind: 'keyword',
    signature: 'this.campo',
    description:
      'Dentro de um método, o próprio objeto. Campos são criados ao atribuir: this.passos = 0.',
  },
  {
    name: 'return',
    kind: 'keyword',
    signature: 'return valor',
    description: 'Sai da função devolvendo o valor.',
  },
  {
    name: 'break',
    kind: 'keyword',
    signature: 'break',
    description: 'Sai do laço.',
  },
  {
    name: 'continue',
    kind: 'keyword',
    signature: 'continue',
    description: 'Pula para a próxima volta do laço.',
  },
  {
    name: 'true',
    kind: 'keyword',
    signature: 'true',
    description: 'Verdadeiro.',
  },
  { name: 'false', kind: 'keyword', signature: 'false', description: 'Falso.' },
  {
    name: 'null',
    kind: 'keyword',
    signature: 'null',
    description: 'Nenhum valor.',
  },

  // Campos de uma casa
  {
    name: 'type',
    kind: 'cellField',
    signature: 'casa.type',
    description:
      '"empty", "obstacle", "robot", "edge" (fora da malha) ou "unknown".',
  },
  {
    name: 'isEmpty',
    kind: 'cellField',
    signature: 'casa.isEmpty',
    description: 'true se a casa está livre (dá para andar nela).',
  },
  {
    name: 'isUnknown',
    kind: 'cellField',
    signature: 'casa.isUnknown',
    description: 'true se o robô ainda não viu a casa.',
  },
  {
    name: 'visited',
    kind: 'cellField',
    signature: 'casa.visited',
    description:
      'true se o robô já esteve nela (ver de longe não conta; mapa recebido também não).',
  },
  {
    name: 'unknownAround',
    kind: 'cellField',
    signature: 'casa.unknownAround',
    description:
      'Quantas casas desconhecidas há no 3x3 dela: o que o robô descobriria parando ali (0 a 9).',
  },
  {
    name: 'position',
    kind: 'cellField',
    signature: 'casa.position',
    description: 'A posição da casa (.x, .y).',
  },
  {
    name: 'robot',
    kind: 'cellField',
    signature: 'casa.robot',
    description: 'O ID do robô que está nela, ou null.',
  },
  {
    name: 'item',
    kind: 'cellField',
    signature: 'casa.item',
    description: 'Item no chão (graveto, pedra ou semente), ou null.',
  },
  {
    name: 'obstacle',
    kind: 'cellField',
    signature: 'casa.obstacle',
    description: 'Tipo de obstáculo (rock, tree ou ore), ou null.',
  },
  {
    name: 'isBase',
    kind: 'cellField',
    signature: 'casa.isBase',
    description: 'true se a casa contém a base.',
  },

  // Campos de self
  {
    name: 'id',
    kind: 'selfField',
    signature: 'self.id',
    description: 'O ID do robô.',
  },
  {
    name: 'position',
    kind: 'selfField',
    signature: 'self.position',
    description: 'Onde o robô está (.x, .y).',
  },
  {
    name: 'orientation',
    kind: 'selfField',
    signature: 'self.orientation',
    description: 'Para onde olha: "north", "east", "south" ou "west".',
  },

  // Campos de uma posição
  {
    name: 'x',
    kind: 'positionField',
    signature: 'posição.x',
    description: 'Coluna.',
  },
  {
    name: 'y',
    kind: 'positionField',
    signature: 'posição.y',
    description: 'Linha.',
  },

  // Listas
  {
    name: 'length',
    kind: 'listMember',
    signature: 'lista.length',
    description: 'Quantos itens a lista tem.',
  },
  {
    name: 'push',
    kind: 'listMember',
    signature: 'lista.push(x)',
    description: 'Põe x no fim.',
    params: 1,
  },
  {
    name: 'pop',
    kind: 'listMember',
    signature: 'lista.pop()',
    description: 'Tira e devolve o último item.',
    params: 0,
  },
  {
    name: 'shift',
    kind: 'listMember',
    signature: 'lista.shift()',
    description: 'Tira e devolve o primeiro item.',
    params: 0,
  },
  {
    name: 'includes',
    kind: 'listMember',
    signature: 'lista.includes(x)',
    description: 'true se x está na lista.',
    params: 1,
  },
];

export const KIND_LABELS: Record<EntryKind, string> = {
  action: 'ação',
  sensor: 'sensor',
  function: 'função',
  keyword: 'palavra',
  cellField: 'casa',
  selfField: 'self',
  positionField: 'posição',
  listMember: 'lista',
};

export interface Section {
  title: string;
  intro: string;
  kinds: readonly EntryKind[];
}

export const SECTIONS: readonly Section[] = [
  {
    title: 'Ações',
    intro:
      'Cada ação gasta 1 tick: o script pausa nela e continua no tick seguinte. Devolve true se deu certo e false se não (ex.: andar contra um obstáculo).',
    kinds: ['action'],
  },
  {
    title: 'Sensores',
    intro:
      'Não gastam tick. Mostram só o que o robô vê agora (3x3 em volta) ou o que está no mapa dele.',
    kinds: ['sensor'],
  },
  {
    title: 'Casa',
    intro: 'O que front(), see(), cellAt(x, y) e os outros sensores devolvem.',
    kinds: ['cellField'],
  },
  {
    title: 'self e posição',
    intro: 'O próprio robô e as posições (de self ou de uma casa).',
    kinds: ['selfField', 'positionField'],
  },
  {
    title: 'Funções',
    intro: 'Não gastam tick.',
    kinds: ['function'],
  },
  {
    title: 'Listas',
    intro: 'Listas com [1, 2, 3]; o primeiro item é lista[0].',
    kinds: ['listMember'],
  },
  {
    title: 'Comandos',
    intro:
      'Sintaxe parecida com JavaScript. Ponto e vírgula opcional. Operadores: + - * / %, == != < <= > >=, && || !, e x += 1, x++.',
    kinds: ['keyword'],
  },
];

export interface Example {
  title: string;
  source: string;
}

export const EXAMPLES: readonly Example[] = [
  {
    title: 'Andar reto e contornar',
    source: `while (true) {
  if (front().isEmpty) {
    forward()
  } else {
    turnRight()
  }
}
`,
  },
  {
    title: 'Parar ao encontrar outro robô',
    source: `while (true) {
  for (let cell of see()) {
    if (type(cell) == "robot") {
      print("achei o robô", cell.robot, "em", cell.position)
      stop()
    }
  }
  if (front().isEmpty) forward()
  else turnLeft()
}
`,
  },
  {
    title: 'Explorar: ir para onde há mais desconhecido',
    source: `// Vale mais a casa que revela mais desconhecido;
// casas já visitadas valem um pouco menos, para não andar em círculo
function score(cell) {
  if (!cell.isEmpty) return -100
  let s = cell.unknownAround * 10
  if (cell.visited) s -= 5
  return s
}

while (true) {
  let f = score(front())
  let r = score(right())
  let l = score(left())
  if (f >= r && f >= l && f > -100) {
    forward()
  } else if (r >= l && r > -100) {
    turnRight()
  } else if (l > -100) {
    turnLeft()
  } else {
    turnRight()
    turnRight()
  }
}
`,
  },
];
