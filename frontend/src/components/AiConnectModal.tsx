import React, { useState } from 'react';
import { Bot, Check, Copy, X } from 'lucide-react';

interface AiConnectModalProps {
  open: boolean;
  onClose: () => void;
}

export const AiConnectModal: React.FC<AiConnectModalProps> = ({ open, onClose }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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
            Expose this add-only endpoint to a Custom GPT Action or Gemini Function Call so AI can
            add movie or webseries checklists to any folder on your command (it cannot delete or
            modify existing items).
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
              <span>Example JSON Body (Single or Checklist Batch)</span>
              <button type="button" onClick={() => copyText('payload', samplePayload)}>
                {copiedKey === 'payload' ? <Check size={14} /> : <Copy size={14} />}
                {copiedKey === 'payload' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre>{samplePayload}</pre>
          </div>
        </div>
      </div>
    </div>
  );
};
