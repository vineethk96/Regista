import { useState, useEffect, useId } from 'react';
import { invoke } from '@tauri-apps/api/core';
import styles from './SettingsPage.module.css';

type ProviderOption = {
  value: string;
  label: string;
  enabled: boolean;
};

const PROVIDER_OPTIONS: ProviderOption[] = [
  { value: 'anthropic', label: 'Anthropic (Claude)', enabled: true },
  { value: 'openai', label: 'OpenAI (coming soon)', enabled: false },
  { value: 'google', label: 'Google (coming soon)', enabled: false },
  { value: 'ollama', label: 'Ollama (coming soon)', enabled: false },
];

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export function SettingsPage() {
  const [provider, setProvider] = useState('anthropic');
  const [apiKey, setApiKey] = useState('');
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const providerSelectId = useId();
  const apiKeyInputId = useId();

  useEffect(() => {
    void loadConfig();
  }, []);

  async function loadConfig() {
    try {
      const config = await invoke<{ provider?: string }>('read_config');
      if (config.provider) {
        setProvider(config.provider);
      }
      const stored = await invoke<string | null>('get_api_key', {
        provider: config.provider ?? 'anthropic',
      });
      setHasStoredKey(stored != null && stored.length > 0);
    } catch {
      // Config not yet created — use defaults
    }
  }

  async function handleSave() {
    if (!apiKey.trim()) return;

    setSaveStatus('saving');
    setErrorMessage('');

    try {
      await invoke('store_api_key', { provider, key: apiKey });
      await invoke('write_config', { config: { provider } });
      setHasStoredKey(true);
      setApiKey('');
      setSaveStatus('saved');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setSaveStatus('error');
    }
  }

  const canSave = apiKey.trim().length > 0 && saveStatus !== 'saving';

  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>Settings</h1>

      <section className={styles.section}>
        <h2 className={styles.sectionHeading}>LLM Provider</h2>

        <div className={styles.field}>
          <label htmlFor={providerSelectId} className={styles.label}>
            Provider
          </label>
          <select
            id={providerSelectId}
            className={styles.select}
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          >
            {PROVIDER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={!opt.enabled}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label htmlFor={apiKeyInputId} className={styles.label}>
            API Key
          </label>
          <input
            id={apiKeyInputId}
            type="password"
            className={styles.input}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={hasStoredKey ? '••••••••  (key saved — enter new key to replace)' : 'Enter your API key'}
            autoComplete="off"
          />
          {hasStoredKey && !apiKey && (
            <p className={styles.hint}>A key is already saved. Enter a new key to replace it.</p>
          )}
        </div>

        {saveStatus === 'error' && (
          <p className={styles.error} role="alert">
            {errorMessage || 'Failed to save settings. Please try again.'}
          </p>
        )}

        {saveStatus === 'saved' && (
          <p className={styles.success} role="status">
            Settings saved successfully.
          </p>
        )}

        <button
          className={styles.saveButton}
          onClick={handleSave}
          disabled={!canSave}
          aria-disabled={!canSave}
        >
          {saveStatus === 'saving' ? 'Saving…' : 'Save'}
        </button>
      </section>
    </div>
  );
}
