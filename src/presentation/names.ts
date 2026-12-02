import type {
  ActionDTO,
  FailReasonDTO,
  ItemDTO,
  UpgradeDTO,
} from '../application/dto.js';

// Nomes em português do que aparece em inglês nos scripts

export const ITEM_NAMES: Record<ItemDTO, { one: string; many: string }> = {
  branch: { one: 'galho', many: 'galhos' },
  stone: { one: 'pedra', many: 'pedras' },
  log: { one: 'tronco', many: 'troncos' },
  hardwood: { one: 'madeira nobre', many: 'madeiras nobres' },
  ancientWood: { one: 'madeira ancestral', many: 'madeiras ancestrais' },
  copper: { one: 'cobre', many: 'cobres' },
  iron: { one: 'ferro', many: 'ferros' },
  gold: { one: 'ouro', many: 'ouros' },
  diamond: { one: 'diamante', many: 'diamantes' },
  wheatSeed: { one: 'semente de trigo', many: 'sementes de trigo' },
  wheat: { one: 'trigo', many: 'trigos' },
  beanSeed: { one: 'semente de feijão', many: 'sementes de feijão' },
  bean: { one: 'feijão', many: 'feijões' },
  water: { one: 'água', many: 'águas' },
  hoe: { one: 'enxada', many: 'enxadas' },
  oxygenCylinder: {
    one: 'cilindro de oxigênio',
    many: 'cilindros de oxigênio',
  },
  largeOxygenCylinder: {
    one: 'cilindro grande de oxigênio',
    many: 'cilindros grandes de oxigênio',
  },
  extraLargeOxygenCylinder: {
    one: 'cilindro extragrande de oxigênio',
    many: 'cilindros extragrandes de oxigênio',
  },
  pump: { one: 'bomba', many: 'bombas' },
  pipe: { one: 'tubo', many: 'tubos' },
  workbench: { one: 'estação de trabalho', many: 'estações de trabalho' },
};

export const UPGRADE_NAMES: Record<UpgradeDTO, string> = {
  pickaxe: 'picareta',
  axe: 'machado',
  battery: 'bateria',
  cargo: 'compartimento',
  vision: 'visão',
  warehouse: 'armazém',
};

// Como o operador escreve a melhoria na CLI (com ou sem acento, ou em inglês)
export const UPGRADE_ALIASES: Readonly<Record<string, UpgradeDTO>> = {
  picareta: 'pickaxe',
  machado: 'axe',
  axe: 'axe',
  bateria: 'battery',
  compartimento: 'cargo',
  visao: 'vision',
  visão: 'vision',
  armazem: 'warehouse',
  armazém: 'warehouse',
  pickaxe: 'pickaxe',
  battery: 'battery',
  cargo: 'cargo',
  vision: 'vision',
  warehouse: 'warehouse',
};

export const ACTION_NAMES: Record<ActionDTO, string> = {
  hold: 'selecionar item na mão',
  forward: 'andar para a frente',
  backward: 'andar para trás',
  stepRight: 'andar para a direita',
  stepLeft: 'andar para a esquerda',
  turnRight: 'girar',
  turnLeft: 'girar',
  wait: 'esperar',
  shareMap: 'compartilhar o mapa',
  forgetMap: 'apagar o mapa',
  recharge: 'recarregar',
  collect: 'pegar o item',
  discard: 'remover itens do inventário',
  discardAll: 'esvaziar o inventário',
  unload: 'descarregar',
  discardWarehouse: 'descartar itens do armazem',
  withdraw: 'retirar itens do armazem',
  mine: 'minerar',
  chop: 'cortar árvore',
  upgrade: 'fazer a melhoria',
  craft: 'Fabrica um item na base com os materiais do armazém',
  research: 'Analisa uma amostra do armazém na base e libera receitas',
  plant: 'Planta trigo ou feijão no canteiro sob o robô',
  captureWater: 'Capta uma unidade de água da margem do rio',
  buildOxygen: 'oxigenar a casa sob o robô',
  till: 'Ara o solo pressurizado sob o robô com uma enxada',
  water: 'Usa uma unidade de água no canteiro sob o robô',
  harvest: 'Colhe uma planta madura sob o robô e recupera sua semente',
  buildBridge: 'Instala uma ponte na casa de rio à frente',
  breakBridge: 'desmontar a ponte à frente',
  buildPump: 'Instala na casa à frente uma bomba adjacente ao rio',
  layPipe: 'Instala um tubo na casa à frente',
  buildWorkbench: 'instalar uma estação de trabalho',
};

export function failText(action: ActionDTO, reason: FailReasonDTO): string {
  switch (reason) {
    case 'wrongItem':
      return 'selecione o item adequado na mão do robô';
    case 'craftRequired':
      return 'fabrique a ferramenta primeiro com craft()';
    case 'noBattery':
      return 'falta bateria';
    case 'notAtBase':
      if (action === 'craft') return 'confira a estação exigida pela receita';
      return 'precisa estar na base';
    case 'nothing':
      if (action === 'mine') return 'nao ha jazida na frente';
      if (action === 'withdraw' || action === 'discardWarehouse')
        return 'item indisponivel no armazem';
      return 'nao ha item aqui';
    case 'full':
      if (
        action === 'discard' ||
        action === 'discardAll' ||
        action === 'discardWarehouse'
      )
        return 'nao ha espaco livre no mapa';
      if (action === 'withdraw') return 'nao cabe na mochila';
      return action === 'unload'
        ? 'o armazém está cheio'
        : 'não cabe no compartimento';
    case 'empty':
      return 'o compartimento está vazio';
    case 'noTool':
      return action === 'chop' ? 'precisa do machado' : 'precisa da picareta';
    case 'maxLevel':
      return 'já está no nível máximo';
    case 'missing':
      return 'faltam itens no armazém';
  }
}

// "2 galhos, 1 pedra" (só os que têm quantidade)
export function itemList(counts: Partial<Record<ItemDTO, number>>): string {
  const parts = (Object.keys(ITEM_NAMES) as ItemDTO[])
    .filter((item) => (counts[item] ?? 0) > 0)
    .map((item) => {
      const count = counts[item];
      const { one, many } = ITEM_NAMES[item];
      return `${String(count)} ${count === 1 ? one : many}`;
    });
  return parts.length === 0 ? 'nada' : parts.join(', ');
}
