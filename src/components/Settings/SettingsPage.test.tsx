import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { invoke } from '@tauri-apps/api/core';
import { SettingsPage } from './SettingsPage';

function renderPage() {
  return render(<SettingsPage />);
}

describe('SettingsPage', () => {
  beforeEach(() => {
    vi.mocked(invoke).mockImplementation(async (cmd) => {
      if (cmd === 'read_config') return {};
      if (cmd === 'get_api_key') return null;
      return undefined;
    });
  });

  // Render ─────────────────────────────────────────────────────────────────────

  it('renders the Settings heading', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });

  it('renders provider dropdown with Anthropic selected by default', async () => {
    renderPage();
    const select = await screen.findByRole('combobox');
    expect(select).toHaveValue('anthropic');
  });

  it('renders disabled options for non-Anthropic providers', async () => {
    renderPage();
    const options = await screen.findAllByRole('option');
    const disabledOptions = options.filter((o) => o.hasAttribute('disabled'));
    expect(disabledOptions.length).toBeGreaterThanOrEqual(3);
  });

  it('renders a password input for the API key', async () => {
    renderPage();
    const input = await screen.findByLabelText(/api key/i);
    expect(input).toHaveAttribute('type', 'password');
  });

  // Save button state ──────────────────────────────────────────────────────────

  it('save button is disabled when API key field is empty', async () => {
    renderPage();
    const button = await screen.findByRole('button', { name: /save/i });
    expect(button).toBeDisabled();
  });

  it('save button is enabled after typing an API key', async () => {
    const user = userEvent.setup();
    renderPage();

    const input = await screen.findByLabelText(/api key/i);
    await user.type(input, 'sk-ant-test123');

    const button = screen.getByRole('button', { name: /save/i });
    expect(button).not.toBeDisabled();
  });

  // Happy path save ────────────────────────────────────────────────────────────

  it('calls store_api_key and write_config when saving', async () => {
    const user = userEvent.setup();
    renderPage();

    const input = await screen.findByLabelText(/api key/i);
    await user.type(input, 'sk-ant-test123');
    await user.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('store_api_key', {
        provider: 'anthropic',
        key: 'sk-ant-test123',
      });
      expect(invoke).toHaveBeenCalledWith('write_config', {
        config: { provider: 'anthropic' },
      });
    });
  });

  it('shows success message after saving', async () => {
    const user = userEvent.setup();
    renderPage();

    const input = await screen.findByLabelText(/api key/i);
    await user.type(input, 'sk-ant-test123');
    await user.click(screen.getByRole('button', { name: /save/i }));

    await screen.findByText(/settings saved/i);
  });

  it('clears the key input and shows masked hint after saving', async () => {
    const user = userEvent.setup();
    renderPage();

    const input = await screen.findByLabelText(/api key/i);
    await user.type(input, 'sk-ant-test123');
    await user.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(input).toHaveValue('');
    });
    // Placeholder should now indicate a key is saved
    expect(input).toHaveAttribute('placeholder', expect.stringContaining('key saved'));
  });

  // Error path ─────────────────────────────────────────────────────────────────

  it('shows error message when save fails', async () => {
    vi.mocked(invoke).mockImplementation(async (cmd) => {
      if (cmd === 'read_config') return {};
      if (cmd === 'get_api_key') return null;
      if (cmd === 'store_api_key') throw new Error('Keychain unavailable');
      return undefined;
    });

    const user = userEvent.setup();
    renderPage();

    const input = await screen.findByLabelText(/api key/i);
    await user.type(input, 'sk-ant-test123');
    await user.click(screen.getByRole('button', { name: /save/i }));

    await screen.findByText(/keychain unavailable/i);
  });

  // Existing key loaded ────────────────────────────────────────────────────────

  it('shows hint text when a key is already stored', async () => {
    vi.mocked(invoke).mockImplementation(async (cmd) => {
      if (cmd === 'read_config') return { provider: 'anthropic' };
      if (cmd === 'get_api_key') return 'sk-ant-existing';
      return undefined;
    });

    renderPage();

    await screen.findByText(/a key is already saved/i);
  });
});
