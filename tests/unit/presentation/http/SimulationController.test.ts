import { describe, expect, it } from 'vitest';
import type { Timers } from '../../../../src/presentation/http/Clock.js';
import { collect, controller } from './httpFixture.js';

describe('SimulationController — rotas', () => {
  it('registra a pergunta e a posição do destinatário quando os robôs estão lado a lado', async () => {
    const api = controller();
    const request = {
      method: 'POST',
      path: '/api/messages',
      body: { from: 1, to: 2, kind: 'position' },
    };
    expect(await api.handle(request)).toMatchObject({ status: 400 });

    expect(
      await api.handle({
        method: 'POST',
        path: '/api/orders',
        body: { line: '1:NNDNNN' },
      }),
    ).toMatchObject({ status: 200 });
    for (let step = 0; step < 6; step++) {
      await api.handle({ method: 'POST', path: '/api/clock/step', body: {} });
    }

    expect(await api.handle(request)).toEqual({
      status: 200,
      body: [
        { from: 1, to: 2, text: 'Qual é a sua posição?', tick: 6 },
        { from: 2, to: 1, text: 'Estou em (X: 3, Y: 3).', tick: 6 },
      ],
    });
    const message = { from: 2, to: 1, text: 'Cheguei.' };
    expect(
      await api.handle({
        ...request,
        body: { ...message, text: '  Cheguei.  ' },
      }),
    ).toMatchObject({ status: 200 });
    const history = await api.handle({
      ...request,
      method: 'GET',
      body: undefined,
    });
    expect(history).toMatchObject({
      status: 200,
      body: [
        { from: 1, to: 2, text: 'Qual é a sua posição?' },
        { from: 2, to: 1, text: 'Estou em (X: 3, Y: 3).' },
        message,
      ],
    });
  });

  it('rejeita mensagens vazias, longas ou destinadas a um robô inexistente', async () => {
    const api = controller();
    const request = { method: 'POST', path: '/api/messages' };
    for (const text of [undefined, '  ', 'a'.repeat(241), 30]) {
      expect(
        await api.handle({ ...request, body: { from: 1, to: 2, text } }),
      ).toMatchObject({ status: 400 });
    }
    expect(
      await api.handle({
        ...request,
        body: { from: 1, to: 99, kind: 'position' },
      }),
    ).toMatchObject({ status: 404 });
    expect(
      await api.handle({ ...request, method: 'GET', body: undefined }),
    ).toEqual({ status: 200, body: [] });
  });

  it('seleciona um dos cinco espaços rápidos e recusa itens indisponíveis', async () => {
    const api = controller();
    const path = '/api/robots/1/quick-slot';
    expect(
      await api.handle({ method: 'POST', path, body: { slot: 4 } }),
    ).toMatchObject({ status: 200 });
    expect(
      await api.handle({
        method: 'POST',
        path,
        body: { slot: 1, item: 'axe' },
      }),
    ).toMatchObject({ status: 400 });
    expect(
      await api.handle({ method: 'POST', path, body: { slot: 5 } }),
    ).toMatchObject({ status: 400 });
    expect((await api.snapshot()).state.robots[0]?.quick).toMatchObject({
      selected: 4,
      held: null,
    });
  });
  it('exporta e restaura o mundo por arquivo e mantém a partida se o arquivo for inválido', async () => {
    const api = controller();
    const saved = await api.handle({
      method: 'GET',
      path: '/api/save-file',
      body: undefined,
    });
    expect(saved).toMatchObject({ status: 200, body: { version: 1, tick: 0 } });
    await api.handle({
      method: 'POST',
      path: '/api/clock/step',
      body: undefined,
    });
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/save-file',
        body: { version: 1 },
      }),
    ).toMatchObject({
      status: 400,
      body: { error: 'INVALID_SAVE' },
    });
    expect((await api.snapshot()).state.tick).toBe(1);
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/save-file',
        body: saved.body,
      }),
    ).toMatchObject({
      status: 200,
      body: { ok: true, tick: 0 },
    });
    expect(
      await api.handle({
        method: 'GET',
        path: '/api/save-file',
        body: undefined,
      }),
    ).toEqual(saved);
  });

  it('lista, salva e carrega simulações pela API', async () => {
    const api = controller();
    expect(
      await api.handle({ method: 'GET', path: '/api/saves', body: undefined }),
    ).toEqual({ status: 200, body: [] });
    expect(
      await api.handle({ method: 'POST', path: '/api/save', body: {} }),
    ).toMatchObject({ status: 400 });
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/save',
        body: { name: 'bad/name' },
      }),
    ).toMatchObject({ status: 400, body: { error: 'INVALID_NAME' } });
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/save',
        body: { name: 'mars-1' },
      }),
    ).toMatchObject({ status: 200, body: { ok: true } });
    expect(
      await api.handle({ method: 'GET', path: '/api/saves', body: undefined }),
    ).toEqual({ status: 200, body: ['mars-1'] });
    expect(
      await api.handle({ method: 'POST', path: '/api/load', body: {} }),
    ).toMatchObject({ status: 400 });
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/load',
        body: { name: 'missing' },
      }),
    ).toMatchObject({ status: 404, body: { error: 'NOT_FOUND' } });
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/load',
        body: { name: 'mars-1' },
      }),
    ).toMatchObject({ status: 200, body: { ok: true } });
  });

  it('valida os pedidos de melhoria do operador', async () => {
    const api = controller();
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/robots/1/upgrade',
        body: {},
      }),
    ).toMatchObject({ status: 400 });
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/robots/1/upgrade',
        body: { upgrade: 'laser' },
      }),
    ).toMatchObject({ status: 400, body: { error: 'UNKNOWN_UPGRADE' } });
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/robots/9/upgrade',
        body: { upgrade: 'battery' },
      }),
    ).toMatchObject({ status: 404, body: { error: 'UNKNOWN_ROBOT' } });
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/robots/1/upgrade',
        body: { upgrade: 'battery' },
      }),
    ).toMatchObject({ status: 400, body: { error: 'UPGRADE_FAILED' } });
  });

  it('GET /api/state devolve o estado e o relógio', async () => {
    const response = await controller().handle({
      method: 'GET',
      path: '/api/state',
      body: undefined,
    });

    expect(response).toMatchObject({
      status: 200,
      body: {
        type: 'update',
        state: { tick: 0, fleet: { robotCount: 2 } },
        clock: { playing: false },
        events: [],
      },
    });
  });

  it('POST /api/orders põe as ordens na fila e avisa os inscritos', async () => {
    const api = controller();
    const updates = collect(api);

    const response = await api.handle({
      method: 'POST',
      path: '/api/orders',
      body: { line: '1:N 9:N' },
    });

    expect(response).toEqual({
      status: 200,
      body: [
        { ok: true, input: '1:N', robotId: 1 },
        { ok: false, error: 'UNKNOWN_ROBOT', input: '9:N', robotId: 9 },
      ],
    });
    expect(updates).toHaveLength(1);
    expect(updates[0]?.state.robots[0]?.program).toBe('orders');
  });

  it('POST /api/clock/step avança 1 tick e envia os eventos', async () => {
    const api = controller();
    const updates = collect(api);
    await api.handle({
      method: 'POST',
      path: '/api/orders',
      body: { line: '1:N' },
    });

    await api.handle({ method: 'POST', path: '/api/clock/step', body: {} });

    expect(updates.at(-1)).toMatchObject({
      state: { tick: 1 },
      events: [{ tick: 1, robot: 1, kind: 'moved', position: { x: 0, y: 1 } }],
    });
  });

  it('POST /api/robots/:id/script carrega o script', async () => {
    const api = controller();

    expect(
      await api.handle({
        method: 'POST',
        path: '/api/robots/2/script',
        body: { source: 'wait()' },
      }),
    ).toEqual({ status: 200, body: { ok: true } });
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/robots/2/script',
        body: { source: 'wait(' },
      }),
    ).toMatchObject({ status: 400, body: { error: 'SYNTAX', line: 1 } });
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/robots/5/script',
        body: { source: '' },
      }),
    ).toMatchObject({ status: 404, body: { error: 'UNKNOWN_ROBOT' } });
  });

  it('POST /api/robots/:id/stop para o programa', async () => {
    const api = controller();
    await api.handle({
      method: 'POST',
      path: '/api/orders',
      body: { line: '1:NN' },
    });

    expect(
      await api.handle({
        method: 'POST',
        path: '/api/robots/1/stop',
        body: undefined,
      }),
    ).toEqual({ status: 200, body: { ok: true, stopped: true } });
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/robots/8/stop',
        body: undefined,
      }),
    ).toMatchObject({ status: 404 });
  });

  it('POST /api/robots/:id/forget apaga o mapa — RN20', async () => {
    const api = controller();
    const updates = collect(api);

    expect(
      await api.handle({
        method: 'POST',
        path: '/api/robots/1/forget',
        body: undefined,
      }),
    ).toEqual({ status: 200, body: { ok: true, forgotten: 0 } });
    expect(updates).toHaveLength(1);
    expect(
      await api.handle({
        method: 'POST',
        path: '/api/robots/8/forget',
        body: undefined,
      }),
    ).toMatchObject({ status: 404 });
  });

  it.each([
    ['/api/orders', undefined],
    ['/api/orders', { line: 3 }],
    ['/api/robots/1/script', {}],
  ])('POST %s com corpo inválido: 400', async (path, body) => {
    expect(
      await controller().handle({ method: 'POST', path, body }),
    ).toMatchObject({ status: 400 });
  });

  it.each([
    ['GET', '/api/orders'],
    ['GET', '/api/robots/1/script'],
    ['POST', '/api/nada'],
  ])('%s %s não existe: 404', async (method, path) => {
    expect(
      await controller().handle({ method, path, body: undefined }),
    ).toMatchObject({ status: 404 });
  });
});

describe('SimulationController — relógio', () => {
  function manualTimers(): Timers & { fire: () => void } {
    let callback: (() => void) | null = null;
    return {
      setInterval: (cb) => {
        callback = cb;
        return 1;
      },
      clearInterval: () => {
        callback = null;
      },
      fire: () => {
        callback?.();
      },
    };
  }

  const flush = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

  it('play/pause e velocidade', async () => {
    const api = controller(manualTimers());

    expect(
      await api.handle({ method: 'POST', path: '/api/clock/play', body: {} }),
    ).toEqual({ status: 200, body: { playing: true, ticksPerSecond: 4 } });
    expect(
      await api.handle({
        method: 'PUT',
        path: '/api/clock/speed',
        body: { ticksPerSecond: 10 },
      }),
    ).toEqual({ status: 200, body: { playing: true, ticksPerSecond: 10 } });
    expect(
      await api.handle({ method: 'POST', path: '/api/clock/pause', body: {} }),
    ).toEqual({ status: 200, body: { playing: false, ticksPerSecond: 10 } });
  });

  it.each([{ ticksPerSecond: 0 }, { ticksPerSecond: 'x' }, undefined])(
    'velocidade inválida: %j',
    async (body) => {
      expect(
        await controller().handle({
          method: 'PUT',
          path: '/api/clock/speed',
          body,
        }),
      ).toMatchObject({ status: 400 });
    },
  );

  it('tocando, cada intervalo avança 1 tick e avisa, mesmo sem programa (o mundo anda)', async () => {
    const timers = manualTimers();
    const api = controller(timers);
    const updates = collect(api);
    await api.handle({ method: 'POST', path: '/api/clock/play', body: {} });
    await api.handle({
      method: 'POST',
      path: '/api/orders',
      body: { line: '1:N' },
    });
    const before = updates.length;

    timers.fire();
    await flush();
    timers.fire();
    await flush();
    timers.fire();
    await flush();

    // tick 1: andou; tick 2: terminou; tick 3: só o mundo
    expect(updates.slice(before).map((u) => u.state.tick)).toEqual([1, 2, 3]);
    expect(updates.at(-1)?.events).toEqual([]);
  });
});
