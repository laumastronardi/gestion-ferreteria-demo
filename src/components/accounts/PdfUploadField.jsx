import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpTrayIcon } from '@heroicons/react/24/outline';
import { Field } from './fields';
import { checkPdfFile, uploadAccountsPdf } from '../../services/accountsApi';

// upload: { status: 'idle' | 'uploading' | 'done' | 'error', file?, progress, key?, error? }
export const IDLE_UPLOAD = { status: 'idle', progress: 0 };

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`;
}

/**
 * Estado de la subida de un PDF a S3 (presigned POST). `reset` se llama al
 * abrir el formulario; la subida en curso se cancela al desmontar o resetear.
 */
export function usePdfUpload(kind, missingMsg) {
  const [upload, setUpload] = useState(IDLE_UPLOAD);
  const abortRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setUpload(IDLE_UPLOAD);
  }, []);

  const start = useCallback(
    async (file) => {
      abortRef.current?.abort();
      const problem = checkPdfFile(file, missingMsg);
      if (problem) {
        setUpload({ status: 'error', progress: 0, file, error: problem });
        return;
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setUpload({ status: 'uploading', progress: 0, file });
      try {
        const key = await uploadAccountsPdf(file, kind, {
          signal: controller.signal,
          onProgress: (progress) => setUpload((u) => (u.file === file ? { ...u, progress } : u)),
        });
        setUpload({ status: 'done', progress: 100, file, key });
      } catch (err) {
        if (err.name === 'AbortError') return;
        setUpload({ status: 'error', progress: 0, file, error: err.message || 'No se pudo subir el PDF' });
      }
    },
    [kind, missingMsg]
  );

  return { upload, start, reset };
}

/** Zona para arrastrar o elegir el PDF, con progreso. Misma UI que "Nuevo presupuesto". */
export default function PdfUploadField({ id, label, upload, onFile, error }) {
  const [dragOver, setDragOver] = useState(false);

  const onChange = (e) => {
    const file = e.target.files?.[0];
    if (file) onFile(file);
    e.target.value = ''; // permite volver a elegir el mismo archivo tras un error
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFile(file);
  };

  return (
    <Field id={id} label={label} required error={error} hint="Hasta 10 MB">
      {(aria) => (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={`rounded border-2 border-dashed p-4 transition-colors ${
            dragOver ? 'border-brand-400 bg-brand-900/20' : 'border-gray-600'
          }`}
        >
          <input id={id} type="file" accept="application/pdf,.pdf" onChange={onChange} className="sr-only peer" {...aria} />
          <label
            htmlFor={id}
            className="flex items-center justify-center gap-2 cursor-pointer text-gray-200 rounded peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 p-2"
          >
            <ArrowUpTrayIcon className="w-5 h-5" aria-hidden="true" />
            {upload.file ? 'Elegir otro PDF' : 'Arrastrá el PDF acá o hacé clic para elegirlo'}
          </label>

          {upload.file && upload.status !== 'error' && (
            <div className="mt-3 space-y-1">
              <div className="flex justify-between text-sm">
                <span className="truncate">{upload.file.name}</span>
                <span className="text-gray-400 ml-2 whitespace-nowrap">
                  {formatSize(upload.file.size)} · {upload.status === 'done' ? 'Subido' : `${upload.progress}%`}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`Subida de ${upload.file.name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={upload.progress}
                className="h-2 rounded bg-gray-700 overflow-hidden"
              >
                <div
                  className={`h-full transition-all ${upload.status === 'done' ? 'bg-green-500' : 'bg-brand-500'}`}
                  style={{ width: `${upload.progress}%` }}
                />
              </div>
            </div>
          )}
          {upload.status === 'error' && !error && (
            <p className="mt-2 text-sm text-red-300" role="alert">{upload.error}</p>
          )}
        </div>
      )}
    </Field>
  );
}
