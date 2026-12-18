import React, { useState } from 'react';
import { Bot, Check, Copy, Loader2, Upload, X } from 'lucide-react';
import { importAiChecklistJson } from '../api';

interface AiConnectModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => Promise<void>;
}

export const AiConnectModal: React.FC<AiConnectModalProps> = ({
  open,
  onClose,
  onImported,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [jsonText, setJsonText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  if (!open) return null;

  const apiUrl = window.location.origin;
  const endpoint = `${apiUrl}/api/ai/movies`;
  const openApiUrl = `${apiUrl}/api/ai/openapi.json`;

  const samplePayload = JSON.stringify(
    {
      folder: 'Marvel',
      movies: [
        {
          name: 'Iron Man',
          type: 'movie',
          imageUrl: 'https://image.tmdb.org/t/p/w500/78lPtwv72eTNqFW9COBYI0dWDJa.jpg',
        },
        {
          name: 'Ep 1 - Filmed Before a Live Studio Audience',
          folder: 'Marvel/WandaVision',
          type: 'webseries',
          imageUrl: 'https://image.tmdb.org/t/p/w500/glKDfE6btIRcVB5zrjspRIs4r52.jpg',
        },
      ],
    },
    null,
    2
  );

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleImportJson = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setImportResult(null);

    const cleaned = jsonText
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    if (!cleaned) {
      setImportError('Paste the JSON output from ChatGPT or Gemini first.');
      return;
    }

    try {
      const parsed = JSON.parse(cleaned);
      setImporting(true);
      const res = await importAiChecklistJson(parsed);
      await onImported();
      setImportResult(res.message);
      setJsonText('');
    } catch (err) {
      setImportError((err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div className="modal-title-wrap">
            <Bot size={20} className="accent-cyan" />
            <h3>Connect ChatGPT or Gemini (Add-Only API)</h3>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <div className="modal-body">
          <p className="modal-desc">
            To let ChatGPT send <code>POST</code> requests automatically, create a{' '}
            <strong>Custom GPT → Configure → Actions → Import from URL</strong> using the OpenAPI
            URL below. In normal chat (without Custom Actions), ask AI to output the JSON and paste
            it below.
          </p>

          <div className="code-block-group">
            <div className="code-label-row">
              <span>Add-Only Endpoint (POST)</span>
              <button type="button" onClick={() => copyText('endpoint', endpoint)}>
                {copiedKey === 'endpoint' ? <Check size={14} /> : <Copy size={14} />}
                {copiedKey === 'endpoint' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre>{endpoint}</pre>
          </div>

          <div className="code-block-group">
            <div className="code-label-row">
              <span>OpenAPI 3.1 Schema URL (Import into ChatGPT GPT Actions)</span>
              <button type="button" onClick={() => copyText('openapi', openApiUrl)}>
                {copiedKey === 'openapi' ? <Check size={14} /> : <Copy size={14} />}
                {copiedKey === 'openapi' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre>{openApiUrl}</pre>
          </div>

          <div className="code-block-group">
            <div className="code-label-row">
              <span>Example JSON Body</span>
              <button type="button" onClick={() => copyText('payload', samplePayload)}>
                {copiedKey === 'payload' ? <Check size={14} /> : <Copy size={14} />}
                {copiedKey === 'payload' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre>{samplePayload}</pre>
          </div>

          <form className="json-import-box" onSubmit={handleImportJson}>
            <div className="code-label-row">
              <span>Paste AI JSON Output (1-Click Import)</span>
            </div>
            <textarea
              className="text-input json-textarea"
              rows={4}
              placeholder='Paste JSON from ChatGPT / Gemini here, e.g. {"folder":"Marvel","movies":[...]}'
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
            />
            {importError && <div className="alert-banner error">{importError}</div>}
            {importResult && <div className="alert-banner success">{importResult}</div>}
            <div className="json-import-actions">
              <button type="submit" className="primary-btn" disabled={importing}>
                {importing ? (
                  <>
                    <Loader2 size={16} className="spin" /> Importing...
                  </>
                ) : (
                  <>
                    <Upload size={16} /> Import Checklist
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
