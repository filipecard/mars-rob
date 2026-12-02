import type {
  ClockDTO,
  ForgetMapResult,
  LoadScriptResult,
  OrderResult,
  StopProgramResult,
  UpgradeResult,
} from './types.js';

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

// Chamadas à API (rotas em src/presentation/http/SimulationController.ts)
export class ApiClient {
  readonly #fetch: Fetch;

  constructor(fetchImpl: Fetch = (input, init) => fetch(input, init)) {
    this.#fetch = fetchImpl;
  }

  sendOrders(line: string): Promise<OrderResult[]> {
    return this.#request('POST', '/api/orders', { line });
  }

  listMessages(): Promise<
    { from: number; to: number; text: string; tick: number }[]
  > {
    return this.#request('GET', '/api/messages');
  }

  sendMessage(
    from: number,
    to: number,
    text: string,
  ): Promise<{ from: number; to: number; text: string; tick: number }[]> {
    return this.#request('POST', '/api/messages', { from, to, text });
  }

  askPosition(from: number, to: number): ReturnType<ApiClient['listMessages']> {
    return this.#request('POST', '/api/messages', {
      from,
      to,
      kind: 'position',
    });
  }

  // Erro de sintaxe volta como resultado (status 400), não como exceção
  loadScript(robotId: number, source: string): Promise<LoadScriptResult> {
    return this.#request('POST', `/api/robots/${String(robotId)}/script`, {
      source,
    });
  }

  stopProgram(robotId: number): Promise<StopProgramResult> {
    return this.#request('POST', `/api/robots/${String(robotId)}/stop`);
  }

  selectQuickSlot(
    robotId: number,
    slot: number,
    item?: string | null,
  ): Promise<{ ok: true }> {
    return this.#request('POST', `/api/robots/${String(robotId)}/quick-slot`, {
      slot,
      item,
    });
  }

  // RN20
  forgetMap(robotId: number): Promise<ForgetMapResult> {
    return this.#request('POST', `/api/robots/${String(robotId)}/forget`);
  }

  upgradeRobot(robotId: number, upgrade: string): Promise<UpgradeResult> {
    return this.#request('POST', `/api/robots/${String(robotId)}/upgrade`, {
      upgrade,
    });
  }

  async exportSave(): Promise<Blob> {
    const response = await this.#fetch('/api/save-file', { cache: 'no-store' });
    if (!response.ok) throw new Error('Não foi possível salvar o mundo.');
    return response.blob();
  }

  async importSave(file: File): Promise<boolean> {
    const response = await this.#fetch('/api/save-file', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: file,
    });
    if (response.status === 400) return false;
    if (!response.ok) throw new Error('Não foi possível carregar o mundo.');
    return true;
  }

  play(): Promise<ClockDTO> {
    return this.#request('POST', '/api/clock/play');
  }

  pause(): Promise<ClockDTO> {
    return this.#request('POST', '/api/clock/pause');
  }

  step(): Promise<ClockDTO> {
    return this.#request('POST', '/api/clock/step');
  }

  setSpeed(ticksPerSecond: number): Promise<ClockDTO> {
    return this.#request('PUT', '/api/clock/speed', { ticksPerSecond });
  }

  async #request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await this.#fetch(path, {
      method,
      headers: { 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = (await response.json()) as T;
    // 400/404 com resultado do caso de uso (ok: false) são respostas esperadas
    if (
      !response.ok &&
      (typeof data !== 'object' || data === null || !('ok' in data))
    ) {
      throw new Error(`A API respondeu ${String(response.status)}`);
    }
    return data;
  }
}
