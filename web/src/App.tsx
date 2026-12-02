import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiClient } from './api/client.js';
import { useSimulation } from './api/useSimulation.js';
import { ClockControls } from './components/ClockControls.js';
import { ReferencePanel } from './components/ReferencePanel.js';
import { RobotPanel } from './components/RobotPanel.js';
import { SaveControls } from './components/SaveControls.js';
import type {
  ItemDTO,
  RobotStatusDTO,
  SimulationDTO,
  UpgradeDTO,
} from './api/types.js';

const CONNECTION_TEXT = {
  connecting: 'Conectando',
  open: 'Conectado',
  closed: 'Sem conexão, tentando de novo',
} as const;

export function App() {
  const api = useMemo(() => new ApiClient(), []);
  const { update, errors, outputs, connection, clearError, clearOutputs } =
    useSimulation();
  const [showReference, setShowReference] = useState(false);
  const [messages, setMessages] = useState<
    { from: number; to: number; text: string; tick: number }[]
  >([]);
  useEffect(() => {
    void api
      .listMessages()
      .then(setMessages)
      .catch(() => undefined);
  }, [api]);
  const closeReference = useCallback(() => {
    setShowReference(false);
  }, []);

  return (
    <div className="app">
      <header className="top">
        <h1 className="brand">mars-rob</h1>
        {update !== null && <ClockControls clock={update.clock} api={api} />}
        <button
          type="button"
          className="reference-toggle"
          aria-expanded={showReference}
          onClick={() => {
            setShowReference((open) => !open);
          }}
        >
          Referência
        </button>
        <p className={`connection connection-${connection}`}>
          {CONNECTION_TEXT[connection]}
        </p>
      </header>

      {update === null ? (
        <main className="waiting">
          <p>
            Esperando o servidor. Na raiz do projeto, rode{' '}
            <code>npm run dev -- --servidor</code>.
          </p>
        </main>
      ) : (
        <>
          <div className="bar">
            <SaveControls api={api} />
            {update.state.recipeBook && (
              <CornerPanel kind="recipes" title="Receitas" icon="⌕">
                <RecipePanel
                  state={update.state}
                  book={update.state.recipeBook}
                />
              </CornerPanel>
            )}
            <p className="grid-summary">
              Malha de {update.state.fleet.min} a {update.state.fleet.max},{' '}
              {update.state.fleet.obstacleCount} obstáculos,{' '}
              {update.state.fleet.robotCount}{' '}
              {update.state.fleet.robotCount === 1 ? 'robô' : 'robôs'}
            </p>
          </div>
          <CornerPanel kind="tutorial" title="Tutorial e missões" icon="?">
            <ProgressPanel state={update.state} />
          </CornerPanel>
          {update.state.robots.length > 1 && (
            <MessagePanel
              robots={update.state.robots}
              messages={messages}
              onSend={async (from, to, text) => {
                setMessages(await api.sendMessage(from, to, text));
              }}
              onAskPosition={async (from, to) => {
                setMessages(await api.askPosition(from, to));
              }}
            />
          )}
          <main className="robots">
            {update.state.robots.map((robot) => (
              <RobotPanel
                key={robot.id}
                robot={robot}
                materialNames={update.state.recipeBook?.materials}
                outputs={outputs}
                api={api}
                baseMenu={
                  robot.atBase ? (
                    <CornerPanel
                      kind="upgrades"
                      title="Melhorias na base"
                      icon="⚙"
                    >
                      <BaseUpgradePanel
                        robot={robot}
                        warehouse={update.state.warehouse.items}
                        api={api}
                      />
                    </CornerPanel>
                  ) : null
                }
                runtimeError={errors.get(robot.id) ?? null}
                onClearError={() => {
                  clearError(robot.id);
                }}
                onClearOutputs={clearOutputs}
              />
            ))}
          </main>
        </>
      )}
      {showReference && <ReferencePanel onClose={closeReference} />}
    </div>
  );
}

function CornerPanel({
  kind,
  title,
  icon,
  children,
}: {
  kind: 'tutorial' | 'upgrades' | 'recipes';
  title: string;
  icon: string;
  children: ReactNode;
}) {
  return (
    <details className={`corner-panel corner-panel-${kind}`}>
      <summary aria-label={title} title={title}>
        <span className="corner-panel-icon" aria-hidden="true">
          {icon}
        </span>
        <span className="corner-panel-title">{title}</span>
        <span className="corner-panel-minimize" aria-hidden="true">
          −
        </span>
      </summary>
      <div className="corner-panel-content">{children}</div>
    </details>
  );
}

function RecipePanel({
  state,
  book,
}: {
  state: SimulationDTO;
  book: NonNullable<SimulationDTO['recipeBook']>;
}) {
  const [query, setQuery] = useState('');
  const normalize = (value: string): string =>
    value.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const search = normalize(query);
  const ingredients = Object.keys(book.materials) as ItemDTO[];
  const matches = ingredients.filter(
    (item) =>
      search === '' ||
      normalize(item).includes(search) ||
      normalize(book.materials[item]).includes(search) ||
      (item === 'branch' && ['graveto', 'gravetos'].includes(search)) ||
      (item === 'log' && search === 'madeira'),
  );
  const recipes = book.recipes.filter((recipe) =>
    matches.some((item) => (recipe.ingredients[item] ?? 0) > 0),
  );
  const suggested = ingredients.filter(
    (item) =>
      state.warehouse.items[item] > 0 ||
      state.robots.some((robot) => robot.cargo.items[item] > 0),
  );
  return (
    <section className="recipe-panel" aria-label="Busca de receitas">
      <label>
        Pesquisar por material
        <input
          type="search"
          value={query}
          placeholder="Ex.: Galhos"
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
      </label>
      {suggested.length > 0 && (
        <div
          className="recipe-suggestions"
          aria-label="Materiais no inventário"
        >
          {suggested.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setQuery(book.materials[item]);
              }}
            >
              {book.materials[item]}
            </button>
          ))}
        </div>
      )}
      <p>
        No script, use <code>print(recipe('Galhos'))</code>.
      </p>
      {recipes.length === 0 ? (
        <p>Nenhuma receita descoberta usa esse material.</p>
      ) : (
        <ul>
          {recipes.map(({ product, quantity = 1, ingredients, station }) => (
            <li key={product}>
              <strong>
                {quantity} ×{' '}
                {product === 'axe'
                  ? 'Machado'
                  : product === 'pickaxe'
                    ? 'Picareta'
                    : product === 'bridge'
                      ? 'Ponte'
                      : book.materials[product]}
              </strong>
              <span>
                {Object.entries(ingredients)
                  .map(
                    ([item, count]) =>
                      `${String(count)} × ${book.materials[item as ItemDTO]}`,
                  )
                  .join(', ')}
              </span>
              <small>
                {station === 'riverbank'
                  ? 'À margem do rio'
                  : station === 'base'
                    ? 'Na base'
                    : 'Na base ou na estação de trabalho'}
              </small>
              <code>
                {station === 'riverbank'
                  ? 'buildBridge()'
                  : `craft('${product}')`}
              </code>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const UPGRADE_LABELS: Record<UpgradeDTO, string> = {
  pickaxe: 'Picareta',
  axe: 'Machado',
  battery: 'Bateria',
  cargo: 'Compartimento',
  vision: 'Visão',
  warehouse: 'Armazém da base',
};

const ITEM_NAMES: Record<string, string> = {
  branch: 'galhos',
  stone: 'pedras',
  log: 'troncos',
  hardwood: 'madeira nobre',
  ancientWood: 'madeira ancestral',
  copper: 'cobre',
  iron: 'ferros',
  gold: 'ouro',
  diamond: 'diamantes',
};

function BaseUpgradePanel({
  robot,
  warehouse,
  api,
}: {
  robot: RobotStatusDTO;
  warehouse: Record<string, number>;
  api: ApiClient;
}) {
  const [message, setMessage] = useState('');
  return (
    <aside
      className="base-upgrades"
      aria-label={`Melhorias do robô ${String(robot.id)}`}
    >
      <p className="base-upgrades-condition">
        Para comprar: o robô precisa estar na base e o armazém precisa ter os
        materiais do nível desejado.
      </p>
      <p className="base-upgrades-stock">
        Materiais no armazém: {formatItems(warehouse)}
      </p>
      <ul>
        {robot.upgrades
          .filter(
            ({ upgrade, level }) =>
              level > 0 || (upgrade !== 'axe' && upgrade !== 'pickaxe'),
          )
          .map((offer) => (
            <li key={offer.upgrade}>
              <div className="base-upgrade-title">
                <strong>{UPGRADE_LABELS[offer.upgrade]}</strong>
                <span>
                  Nível {offer.level}/{offer.maxLevel}
                </span>
              </div>
              <ol>
                {offer.costs.map(({ level, items }) => {
                  const completed = level <= offer.level;
                  const nextLevel = level === offer.level + 1;
                  const missing = Object.entries(items).filter(
                    ([item, amount]) => amount > (warehouse[item] ?? 0),
                  );
                  return (
                    <li
                      key={level}
                      className={completed ? 'upgrade-complete' : undefined}
                    >
                      Nível {level}: {formatItems(items)}
                      <small>
                        {completed
                          ? 'Concluído'
                          : !nextLevel
                            ? `Disponível após o nível ${String(level - 1)}`
                            : missing.length === 0
                              ? 'Materiais disponíveis'
                              : `Faltam: ${missing.map(([item, amount]) => `${String(amount - (warehouse[item] ?? 0))} ${ITEM_NAMES[item] ?? item}`).join(', ')}`}
                      </small>
                    </li>
                  );
                })}
              </ol>
              {offer.cost !== null && (
                <button
                  type="button"
                  disabled={!offer.available}
                  onClick={() => {
                    void api
                      .upgradeRobot(robot.id, offer.upgrade)
                      .then((result) => {
                        setMessage(
                          result.ok
                            ? `${UPGRADE_LABELS[offer.upgrade]} melhorado.`
                            : 'Nao foi possivel comprar esta melhoria.',
                        );
                      });
                  }}
                >
                  Melhorar para nível {offer.level + 1}
                </button>
              )}
            </li>
          ))}
      </ul>
      {message !== '' && <p role="status">{message}</p>}
    </aside>
  );
}

function MessagePanel({
  robots,
  messages,
  onSend,
  onAskPosition,
}: {
  robots: import('./api/types.js').RobotStatusDTO[];
  messages: { from: number; to: number; text: string; tick: number }[];
  onSend: (from: number, to: number, text: string) => Promise<void>;
  onAskPosition: (from: number, to: number) => Promise<void>;
}) {
  const [selectedFrom, setFrom] = useState(robots[0]?.id);
  const [selectedTo, setTo] = useState(robots[1]?.id);
  const from =
    robots.find((robot) => robot.id === selectedFrom)?.id ?? robots[0]?.id;
  const recipients = robots.filter((robot) => robot.id !== from);
  const to =
    recipients.find((robot) => robot.id === selectedTo)?.id ??
    recipients[0]?.id;
  const [text, setText] = useState('');
  const [feedback, setFeedback] = useState('');
  const showError = (error: unknown): void => {
    setFeedback(
      error instanceof Error ? error.message : 'Não foi possível enviar.',
    );
  };
  return (
    <section className="message-panel" aria-label="Mensagens entre robôs">
      <h2>Comunicação entre robôs</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (from === undefined || to === undefined) return;
          void onSend(from, to, text)
            .then(() => {
              setText('');
              setFeedback('Mensagem entregue.');
            })
            .catch(showError);
        }}
      >
        <label>
          De{' '}
          <select
            value={from}
            onChange={(event) => {
              setFrom(Number(event.target.value));
            }}
          >
            {robots.map((robot) => (
              <option key={robot.id} value={robot.id}>
                Robô {robot.id}
              </option>
            ))}
          </select>
        </label>
        <label>
          Para{' '}
          <select
            value={to}
            onChange={(event) => {
              setTo(Number(event.target.value));
            }}
          >
            {recipients.map((robot) => (
              <option key={robot.id} value={robot.id}>
                Robô {robot.id}
              </option>
            ))}
          </select>
        </label>
        <input
          aria-label="Mensagem"
          maxLength={240}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
          placeholder="Escreva uma mensagem (até 240 caracteres)"
        />
        <button type="submit" disabled={!text.trim()}>
          Enviar
        </button>
        <button
          type="button"
          onClick={() => {
            if (from === undefined || to === undefined) return;
            void onAskPosition(from, to)
              .then(() => {
                setFeedback('Posição recebida.');
              })
              .catch(showError);
          }}
        >
          Perguntar posição
        </button>
      </form>
      {feedback && <p role="status">{feedback}</p>}
      <ul>
        {messages.slice(-8).map((message, index) => (
          <li
            key={`${String(message.tick)}-${String(message.from)}-${String(index)}`}
          >
            Tick {message.tick} · Robô {message.from} → {message.to}:{' '}
            {message.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProgressPanel({
  state,
}: {
  state: import('./api/types.js').SimulationDTO;
}) {
  const cells = state.robots.flatMap((robot) => robot.map.explored);
  const unique = new Set(cells.map(({ x, y }) => `${String(x)},${String(y)}`));
  const total = (state.fleet.max - state.fleet.min + 1) ** 2;
  const visited = new Set(
    state.robots.flatMap((robot) =>
      robot.map.explored
        .filter((cell) => cell.visited)
        .map(({ x, y }) => `${String(x)},${String(y)}`),
    ),
  );
  const items =
    Object.values(state.warehouse.items).reduce(
      (sum, count) => sum + count,
      0,
    ) +
    state.robots.reduce(
      (sum, robot) =>
        sum +
        Object.values(robot.cargo.items).reduce(
          (subtotal, count) => subtotal + count,
          0,
        ),
      0,
    );
  const upgrades = state.robots.reduce(
    (sum, robot) =>
      sum +
      robot.upgrades.reduce((subtotal, offer) => subtotal + offer.level, 0),
    0,
  );
  const goals = [
    {
      label: 'Explorar 10% do mapa',
      value: unique.size,
      target: Math.ceil(total * 0.1),
      unit: 'casas',
    },
    { label: 'Armazenar 5 itens', value: items, target: 5, unit: 'itens' },
    {
      label: 'Comprar uma melhoria',
      value: upgrades,
      target: 1,
      unit: 'níveis',
    },
  ];
  const tutorial = [
    "Abra o editor e execute print('Olá, planeta!'). Veja a mensagem no diário.",
    'Execute forward() e avance um tick para dar o primeiro passo.',
    "Use nearestItem('graveto'), nearestItem('pedra'), goTo(x, y) e collect(). Deposite 7 gravetos e 4 pedras com unload().",
    "Na base, consulte recipe('graveto') e execute craft('axe') e craft('pickaxe') com o mesmo robô.",
    'Em uma margem, use captureWater(). Consulte base() e volte com goTo(x, y).',
    "Use hold('axe'), fique de frente para a árvore, corte com chop() e deposite os troncos com unload(). Fabrique e segure um cilindro com craft('oxygenCylinder') e hold('oxygenCylinder'). Pise em cada casa da borda e use oxygenate() para fechar o contorno de 3 × 3 entre x=-3 e x=-1 e entre y=-1 e y=1.",
    "Fabrique uma enxada e retire sementes de trigo. Dentro do contorno, segure a enxada para till(), a semente para plant('wheatSeed') e água para water(). Colha com harvest() após o crescimento.",
  ];
  const { colony } = state;
  const current = colony ? tutorial[colony.tutorial] : undefined;
  return (
    <section className="progress-panel" aria-label="Missões e estatísticas">
      {colony && (
        <>
          <p>
            A frota chegou antes da tripulação. Explore o planeta e prepare a
            colônia para o pouso.
          </p>
          {current ? (
            <p>
              <strong>Missão inicial</strong> · {current}
            </p>
          ) : (
            <>
              <p>
                Pesquise trigo na base para liberar a irrigação. Escolha quais
                objetivos cumprir primeiro.
              </p>
              <ul>
                <li>
                  {colony.bridge ? '✓' : '○'} Construir uma ponte na margem com
                  8 madeiras e 8 pedras
                </li>
                <li>
                  {colony.irrigation ? '✓' : '○'} Irrigar um canteiro com uma
                  bomba e tubos
                </li>
                <li>
                  {colony.oxygen >= 2 ? '✓' : '○'} Construir duas áreas com
                  oxigênio ({colony.oxygen}/2)
                </li>
                <li>
                  {colony.food >= 5 ? '✓' : '○'} Armazenar alimento (
                  {colony.food}/5)
                </li>
              </ul>
              {colony.ready && (
                <p role="status">
                  Infraestrutura pronta. A tripulação autorizou o pouso.
                </p>
              )}
            </>
          )}
        </>
      )}
      <p>
        Mapa conhecido: {unique.size}/{total} casas · visitadas: {visited.size}
      </p>
      <ul>
        {goals.map((goal) => (
          <li key={goal.label}>
            <span>
              {goal.value >= goal.target ? '✓' : '○'} {goal.label}
            </span>
            <progress
              value={Math.min(goal.value, goal.target)}
              max={goal.target}
            />
            <small>
              {Math.min(goal.value, goal.target)}/{goal.target} {goal.unit}
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}

function formatItems(items: Record<string, number>): string {
  const list = Object.entries(items)
    .filter(([, count]) => count > 0)
    .map(([kind, count]) => `${String(count)} ${ITEM_NAMES[kind] ?? kind}`);
  return list.length === 0 ? 'vazio' : list.join(', ');
}
