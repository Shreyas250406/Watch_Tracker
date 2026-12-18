import React, { useEffect, useState } from 'react';
import { Film, FolderPlus, ImagePlus, Loader2, Sparkles, Tv, Upload, X } from 'lucide-react';
import { addMovieForm } from '../api';
import type { FlatFolderOption, MediaType } from '../types';

interface AddMovieTabProps {
  folders: FlatFolderOption[];
  onAdded: () => Promise<void>;
  onSwitchToOngoing: () => void;
}

export const AddMovieTab: React.FC<AddMovieTabProps> = ({
  folders,
  onAdded,
  onSwitchToOngoing,
}) => {
  const [name, setName] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('movie');
  const [selectedFolder, setSelectedFolder] = useState<string>(
    folders[0]?.fullPath || 'General'
  );
  const [customFolder, setCustomFolder] = useState('');
  const [useNewFolder, setUseNewFolder] = useState(folders.length === 0);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (folders.length > 0 && !selectedFolder) {
      setSelectedFolder(folders[0].fullPath);
    }
  }, [folders, selectedFolder]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (file: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (!file) {
      setImageFile(null);
      setPreviewUrl(null);
      return;
    }
    setImageFile(file);
    setImageUrl('');
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const trimmedName = name.trim();
    const trimmedUrl = imageUrl.trim();
    const targetFolder = (useNewFolder ? customFolder : selectedFolder).trim() || 'General';

    if (!trimmedName) {
      setError('Please enter a movie or webseries name.');
      return;
    }

    if (!imageFile && !trimmedUrl) {
      setError('Please upload a poster image or paste an IMDb / TMDB / Wikipedia / image link.');
      return;
    }

    try {
      setSubmitting(true);
      await addMovieForm({
        name: trimmedName,
        folder: targetFolder,
        mediaType,
        imageFile,
        imageUrl: trimmedUrl || undefined,
      });
      await onAdded();
      setSuccessMsg(`Added "${trimmedName}" to folder "${targetFolder}".`);
      setName('');
      setImageUrl('');
      handleFileChange(null);
      if (useNewFolder && customFolder.trim()) {
        setSelectedFolder(customFolder.trim());
        setCustomFolder('');
        setUseNewFolder(false);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="add-movie-panel">
      <div className="add-movie-header">
        <div>
          <h2>Add Movie or Webseries</h2>
          <p>
            Save a title into any folder or nested path (e.g. Marvel/Phase 1) and upload its poster image or paste an IMDb/TMDB/Wikipedia link.
          </p>
        </div>
        <button type="button" className="ghost-btn" onClick={onSwitchToOngoing}>
          View Ongoing Checklist
        </button>
      </div>

      <form className="add-form" onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="form-column">
            <label className="field-label" htmlFor="movie-name">
              Title Name <span className="req">*</span>
            </label>
            <input
              id="movie-name"
              type="text"
              className="text-input"
              placeholder="e.g. Iron Man, Stranger Things..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <span className="field-label">Type</span>
            <div className="segmented-control">
              <button
                type="button"
                className={mediaType === 'movie' ? 'active' : ''}
                onClick={() => setMediaType('movie')}
              >
                <Film size={16} /> Movie
              </button>
              <button
                type="button"
                className={mediaType === 'webseries' ? 'active' : ''}
                onClick={() => setMediaType('webseries')}
              >
                <Tv size={16} /> Webseries
              </button>
            </div>

            <div className="folder-label-row">
              <label className="field-label" htmlFor="folder-select">
                Folder / Nested Path
              </label>
              {folders.length > 0 && (
                <button
                  type="button"
                  className="inline-link-btn"
                  onClick={() => setUseNewFolder((v) => !v)}
                >
                  <FolderPlus size={14} />
                  {useNewFolder ? 'Choose existing folder' : 'New folder or path'}
                </button>
              )}
            </div>

            {useNewFolder || folders.length === 0 ? (
              <input
                type="text"
                className="text-input"
                placeholder="e.g. Marvel or Marvel / Phase 1"
                value={customFolder}
                onChange={(e) => setCustomFolder(e.target.value)}
              />
            ) : (
              <select
                id="folder-select"
                className="text-input"
                value={selectedFolder}
                onChange={(e) => setSelectedFolder(e.target.value)}
              >
                {folders.map((f) => (
                  <option key={f.id} value={f.fullPath}>
                    {f.fullPath} ({f.stats.completed}/{f.stats.total})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="form-column">
            <span className="field-label">
              Poster Image (Supabase S3 Upload or Webpage/Image URL) <span className="req">*</span>
            </span>
            <label className="upload-dropzone">
              {previewUrl ? (
                <div className="preview-box">
                  <img src={previewUrl} alt="Selected poster preview" />
                  <button
                    type="button"
                    className="remove-preview-btn"
                    aria-label="Remove image"
                    onClick={(e) => {
                      e.preventDefault();
                      handleFileChange(null);
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <div className="upload-placeholder">
                  <div className="upload-icon-circle">
                    <ImagePlus size={26} />
                  </div>
                  <p className="upload-title">Click to upload movie image</p>
                  <p className="upload-hint">PNG, JPG, WEBP up to 4 MB</p>
                  <span className="upload-chip">
                    <Upload size={14} /> Choose Image
                  </span>
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
              />
            </label>

            <input
              type="url"
              className="text-input"
              placeholder="Or paste IMDb / TMDB / Wikipedia / image URL..."
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                if (e.target.value.trim() && imageFile) {
                  handleFileChange(null);
                }
              }}
            />
          </div>
        </div>

        {error && <div className="alert-banner error">{error}</div>}
        {successMsg && <div className="alert-banner success">{successMsg}</div>}

        <div className="form-actions">
          <button type="submit" className="primary-btn" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 size={18} className="spin" /> Uploading & Saving...
              </>
            ) : (
              <>
                <Sparkles size={18} /> Add to Watchlist
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
};
