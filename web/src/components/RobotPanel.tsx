import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { ApiClient } from '../api/client.js';
import type { RobotStatusDTO } from '../api/types.js';
import type { ScriptErrorInfo } from '../logic/events.js';
import { exploration, ORIENTATION_NAMES } from '../logic/mapCells.js';
import { loadSavedScript, saveScript } from '../logic/scripts.js';
import { routeCommands } from '../logic/planner.js';
import { MapGrid } from './MapGrid.js';
import { ScriptEditor } from './ScriptEditor.js';

interface Props {
  robot: RobotStatusDTO;
  materialNames: Readonly<Partial<Record<string, string>>> | undefined;
  outputs: { tick: number; robot: number; text: string }[];
  api: ApiClient;
  baseMenu: ReactNode;
  runtimeError: ScriptErrorInfo | null;
  onClearError: () => void;
  onClearOutputs: (robotId: number) => void;
}

const PROGRAM_LABELS = {
  orders: 'Cumprindo ordens',
  script: 'Rodando script',
} as const;

export function RobotPanel({
  robot,
  materialNames,
  outputs,
  api,
  baseMenu,
  runtimeError,
  onClearError,
  onClearOutputs,
}: Props) {
  const [source, setSource] = useState(() =>
    loadSavedScript(localStorage, robot.id),
  );
  const [syntaxError, setSyntaxError] = useState<ScriptErrorInfo | null>(null);
  const [insertRequest, setInsertRequest] = useState<{
    text: string;
    id: number;
  } | null>(null);
  const [insertId, setInsertId] = useState(0);
  const [selectedPosition, setSelectedPosition] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const [routeMessage, setRouteMessage] = useState('');
  const [robotName, setRobotName] = useState(
    () =>
      localStorage.getItem(`mars-rob-name-${String(robot.id)}`) ??
      `Robô ${String(robot.id)}`,
  );
  const [robotColor, setRobotColor] = useState(
    () =>
      localStorage.getItem(`mars-rob-color-${String(robot.id)}`) ?? '#f3f7ff',
  );
  const { map } = robot;
  const { known, total } = exploration(map);
  const error = syntaxError ?? runtimeError;
  const editorId = `script-${String(robot.id)}`;

  const change = (value: string): void => {
    setSource(value);
    saveScript(localStorage, robot.id, value);
  };

  const run = async (): Promise<void> => {
    onClearOutputs(robot.id);
    const result = await api.loadScript(robot.id, source);
    onClearError();
    setSyntaxError(
      result.ok || result.error !== 'SYNTAX'
        ? null
        : {
            line: result.line,
            column: result.column,
            message: result.message,
          },
    );
  };

  return (
    <article className="robot" aria-labelledby={`robot-${String(robot.id)}`}>
      <header className="robot-head">
        <div className="robot-identity">
          <span className="robot-color" style={{ background: robotColor }} />
          <input
            aria-label={`Nome do robô ${String(robot.id)}`}
            value={robotName}
            maxLength={24}
            onChange={(event) => {
              setRobotName(event.target.value);
              localStorage.setItem(
                `mars-rob-name-${String(robot.id)}`,
                event.target.value,
              );
            }}
          />
          <input
            aria-label={`Cor do robô ${String(robot.id)}`}
            type="color"
            value={robotColor}
            onChange={(event) => {
              setRobotColor(event.target.value);
              localStorage.setItem(
                `mars-rob-color-${String(robot.id)}`,
                event.target.value,
              );
            }}
          />
        </div>
        <h2 id={`robot-${String(robot.id)}`}>Robô {robot.id}</h2>
        <p className={`status status-${robot.program ?? 'idle'}`}>
          {robot.program === null ? 'Parado' : PROGRAM_LABELS[robot.program]}
        </p>
      </header>
      <div className="robot-workbench">
        <section className="robot-map-panel" aria-label="Mapa e recursos">
          <button
            type="button"
            aria-pressed={planning}
            onClick={() => {
              setPlanning(!planning);
              setRouteMessage('');
            }}
          >
            {planning ? 'Cancelar rota' : 'Planejar rota'}
          </button>
          <MapGrid
            map={map}
            overlay={
              <>
                {baseMenu}
                <QuickInventory
                  robot={robot}
                  api={api}
                  materialNames={materialNames}
                />
              </>
            }
            onCellClick={(x, y) => {
              if (planning) {
                const commands = routeCommands(map, { x, y });
                if (commands === null)
                  setRouteMessage('Não há caminho conhecido até essa casa.');
                else if (commands === '')
                  setRouteMessage('O robô já está nessa casa.');
                else
                  void api
                    .sendOrders(`${String(robot.id)}:${commands}`)
                    .then(() => {
                      setRouteMessage(
                        `Rota enviada: ${String(commands.length)} ações.`,
                      );
                      setPlanning(false);
                    });
                return;
              }
              setSelectedPosition(`(${String(x)}, ${String(y)})`);
              const id = insertId + 1;
              setInsertId(id);
              setInsertRequest({ text: `${String(x)}, ${String(y)}`, id });
            }}
          />
          {planning && (
            <p className="robot-facts">
              Clique numa casa já explorada e livre para enviar uma rota segura.
            </p>
          )}
          {routeMessage !== '' && (
            <p role="status" className="robot-facts">
              {routeMessage}
            </p>
          )}
          {selectedPosition !== null && (
            <p className="robot-facts">
              Posição selecionada: {selectedPosition} · coordenadas inseridas no
              cursor do script.
            </p>
          )}
          <div className="robot-map-row">
            <p className="robot-facts">
              Em ({map.robot.x}, {map.robot.y}), olhando para o{' '}
              {ORIENTATION_NAMES[map.robot.orientation]}. Conhece {known} de{' '}
              {total} casas.
            </p>
            <ForgetMapButton
              onConfirm={() => {
                void api.forgetMap(robot.id);
              }}
            />
          </div>
          <section
            className="robot-resources"
            aria-label={`Recursos do robô ${String(robot.id)}`}
          >
            <p>
              Bateria: {robot.battery}/{robot.maxBattery}
            </p>
            <p>
              Compartimento: {robot.cargo.used}/{robot.cargo.capacity} espaços
            </p>
          </section>
        </section>
        <section className="robot-script-panel" aria-label="Editor do script">
          <div className="script-toolbar">
            <label className="editor-label" htmlFor={editorId}>
              Script
            </label>
            <div className="robot-actions">
              <button
                type="button"
                className="primary"
                onClick={() => void run()}
              >
                Rodar script
              </button>
              <button
                type="button"
                disabled={robot.program === null}
                onClick={() => void api.stopProgram(robot.id)}
              >
                Parar
              </button>
            </div>
          </div>
          <ScriptEditor
            id={editorId}
            value={source}
            onChange={change}
            errorLine={error?.line ?? null}
            insertRequest={insertRequest}
          />
          {error !== null && (
            <p className="script-error" role="alert">
              {syntaxError === null
                ? 'Parou com erro na'
                : 'Erro de sintaxe na'}{' '}
              linha {error.line}, coluna {error.column}: {error.message}
            </p>
          )}
          <section
            className="script-output"
            aria-label={`Saídas do robô ${String(robot.id)}`}
          >
            <header>
              <h3>Saídas</h3>
              <button
                type="button"
                disabled={!outputs.some((line) => line.robot === robot.id)}
                onClick={() => {
                  onClearOutputs(robot.id);
                }}
              >
                Limpar
              </button>
            </header>
            {outputs.filter((line) => line.robot === robot.id).length === 0 ? (
              <p className="script-output-empty">
                Chame <code>inventory()</code> ou <code>warehouse()</code> no
                script para listar os itens aqui.
              </p>
            ) : (
              <ol>
                {outputs
                  .filter((line) => line.robot === robot.id)
                  .map((line, index) => (
                    <li key={`${String(line.tick)}-${String(index)}`}>
                      <small>tick {line.tick}</small>
                      <code>{line.text}</code>
                    </li>
                  ))}
              </ol>
            )}
          </section>
        </section>
      </div>
    </article>
  );
}

const QUICK_ITEM_NAMES: Record<string, string> = {
  axe: 'machado',
  pickaxe: 'picareta',
  branch: 'galhos',
  stone: 'pedras',
  log: 'troncos',
  hardwood: 'madeira nobre',
  ancientWood: 'madeira ancestral',
  copper: 'cobre',
  iron: 'ferros',
  gold: 'ouro',
  diamond: 'diamantes',
  wheatSeed: 'sementes de trigo',
  wheat: 'trigo',
  beanSeed: 'sementes de feijão',
  bean: 'feijão',
  water: 'água',
  hoe: 'enxada',
  oxygenCylinder: 'cilindro pequeno (15 un.)',
  largeOxygenCylinder: 'cilindro grande (30 un.)',
  extraLargeOxygenCylinder: 'cilindro extragrande (60 un.)',
  pump: 'bomba',
  pipe: 'tubos',
  workbench: 'estação de trabalho',
};

function QuickInventory({
  robot,
  api,
  materialNames,
}: Pick<Props, 'robot' | 'api' | 'materialNames'>) {
  const [message, setMessage] = useState('');
  const quick = robot.quick;
  if (!quick) return null;
  const selectedItem = quick.slots[quick.selected];
  const itemName = (item: string): string =>
    materialNames?.[item] ?? QUICK_ITEM_NAMES[item] ?? item;
  const choose = (slot: number, item?: string | null): void => {
    setMessage('');
    void api.selectQuickSlot(robot.id, slot, item).catch(() => {
      setMessage('O espaço ou o item não está disponível.');
    });
  };
  return (
    <div className="quick-inventory" aria-label="Inventário rápido">
      <p>
        Na mão:{' '}
        <strong>{quick.held === null ? 'vazia' : itemName(quick.held)}</strong>
      </p>
      <div className="quick-slots">
        {quick.slots.map((item, slot) => (
          <button
            key={slot}
            type="button"
            aria-pressed={slot === quick.selected}
            aria-label={`Atalho ${String(slot + 1)}: ${item === null ? 'vazio' : itemName(item)}`}
            title={
              item === null
                ? `Atalho ${String(slot + 1)} vazio`
                : itemName(item)
            }
            onClick={() => {
              choose(slot);
            }}
          >
            <span>{slot + 1}</span>
            <small>{item === null ? 'Vazio' : itemName(item)}</small>
          </button>
        ))}
      </div>
      <label>
        Item do atalho {quick.selected + 1}
        <select
          value={quick.slots[quick.selected] ?? ''}
          onChange={(event) => {
            choose(quick.selected, event.target.value || null);
          }}
        >
          <option value="">Vazio</option>
          {quick.available.map((item) => (
            <option key={item} value={item}>
              {itemName(item)}
            </option>
          ))}
          {selectedItem != null && !quick.available.includes(selectedItem) && (
            <option value={selectedItem}>
              {itemName(selectedItem)} (indisponível)
            </option>
          )}
        </select>
      </label>
      {robot.oxygen !== undefined && (
        <p>Oxigênio disponível em cilindros abertos: {robot.oxygen} un.</p>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}

// RN20: apagar o mapa pede confirmação no próprio botão (sem janela do navegador).
// O pedido some sozinho depois de alguns segundos ou quando o botão perde o foco.
function ForgetMapButton({ onConfirm }: { onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) {
      return;
    }
    const timer = setTimeout(() => {
      setConfirming(false);
    }, 4000);
    return () => {
      clearTimeout(timer);
    };
  }, [confirming]);

  return (
    <button
      type="button"
      className={confirming ? 'danger' : undefined}
      onClick={() => {
        if (confirming) {
          setConfirming(false);
          onConfirm();
        } else {
          setConfirming(true);
        }
      }}
      onBlur={() => {
        setConfirming(false);
      }}
    >
      {confirming ? 'Confirmar: apagar' : 'Apagar mapa'}
    </button>
  );
}
