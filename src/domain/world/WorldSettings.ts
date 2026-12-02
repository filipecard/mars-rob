// RN23, RN26, RN27: números do mundo. "Every" e "lifespan" iguais a 0 querem dizer "nunca".
export interface WorldSettings {
  // Pedras soltas no chão quando o mundo nasce
  stones: number;
  initialTrees: number;
  initialOres: number;
  // Em média, uma árvore (ou jazida) nova a cada N ticks
  treeEvery: number;
  oreEvery: number;
  maxTrees: number;
  maxOres: number;
  // A árvore ganha uma casa a cada N ticks, até treeMaxCells
  treeGrowEvery: number;
  treeMaxCells: number;
  // Árvore com 3 casas ou mais solta um galho em volta a cada N ticks
  branchEvery: number;
  // Ticks até a árvore cair (cada árvore vive entre 1x e 1,5x isso)
  treeLifespan: number;
  // Quantas vezes uma jazida pode ser minerada
  oreUses: number;
  // Capacidade inicial do armazém da base
  warehouse: number;
}

export const DEFAULT_WORLD_SETTINGS: WorldSettings = {
  stones: 40,
  initialTrees: 10,
  initialOres: 6,
  treeEvery: 40,
  oreEvery: 80,
  maxTrees: 20,
  maxOres: 10,
  treeGrowEvery: 30,
  treeMaxCells: 5,
  branchEvery: 20,
  treeLifespan: 400,
  oreUses: 3,
  warehouse: 10,
};

// Mundo parado: só a malha e a base (usado quando a frota recebe uma Grid pronta)
export const STATIC_WORLD_SETTINGS: WorldSettings = {
  stones: 0,
  initialTrees: 0,
  initialOres: 0,
  treeEvery: 0,
  oreEvery: 0,
  maxTrees: 0,
  maxOres: 0,
  treeGrowEvery: 0,
  treeMaxCells: 1,
  branchEvery: 0,
  treeLifespan: 0,
  oreUses: 3,
  warehouse: 10,
};
