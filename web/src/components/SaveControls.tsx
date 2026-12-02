import { useRef, useState } from 'react';
import type { ApiClient } from '../api/client.js';

export function SaveControls({ api }: { api: ApiClient }) {
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const save = async (): Promise<void> => {
    setBusy(true);
    setMessage('');
    try {
      const url = URL.createObjectURL(await api.exportSave());
      const link = document.createElement('a');
      link.href = url;
      const timestamp = new Date().toISOString().replaceAll(':', '-');
      link.download = `mars-rob-${timestamp}.json`;
      link.click();
      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1_000);
      setMessage('Arquivo de mundo pronto para baixar.');
    } catch {
      setMessage('Não foi possível salvar o mundo.');
    } finally {
      setBusy(false);
    }
  };

  const load = async (file: File): Promise<void> => {
    setBusy(true);
    setMessage('');
    try {
      setMessage(
        (await api.importSave(file))
          ? 'Mundo carregado.'
          : 'Arquivo inválido ou grande demais.',
      );
    } catch {
      setMessage('Não foi possível carregar o mundo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="save-controls" aria-label="Salvar e carregar mundo">
      <button type="button" disabled={busy} onClick={() => void save()}>
        Salvar
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => picker.current?.click()}
      >
        Carregar
      </button>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void load(file);
        }}
      />
      {message !== '' && <span role="status">{message}</span>}
    </section>
  );
}
