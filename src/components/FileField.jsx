import { useEffect, useId, useState } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { formatBytes } from '../lib/utils.js';

export default function FileField({ label, imageOnly = false, file, error, onChange }) {
  const { t } = useLang();
  const id = useId();
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) return setPreview('');
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">{label}</label>
      <div className={`flex items-center gap-3 rounded-lg border border-dashed bg-white p-3 ${error ? 'border-red-600' : 'border-stone-400'}`}>
        {preview ? (
          <img src={preview} alt="" className="h-14 w-14 shrink-0 rounded-md object-cover" />
        ) : (
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-md bg-pine-50 text-pine-800">
            {file ? <FileText className="h-6 w-6" aria-hidden="true" /> : <Upload className="h-6 w-6" aria-hidden="true" />}
          </span>
        )}
        <div className="min-w-0 flex-1">
          {file ? (
            <>
              <p className="truncate font-medium">{file.name}</p>
              <p className="text-sm text-stone-600">{formatBytes(file.size)}</p>
            </>
          ) : (
            <p className="text-sm text-stone-600">{t(imageOnly ? 'f.file.hintImage' : 'f.file.hint')}</p>
          )}
        </div>
        {file ? (
          <button type="button" onClick={() => onChange(null)} aria-label={t('f.file.remove')} className="rounded-md p-2 text-stone-600 hover:bg-stone-100">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : (
          <label htmlFor={id} className="btn btn-pine cursor-pointer text-sm">{t('f.file.choose')}</label>
        )}
        <input
          id={id}
          type="file"
          className="sr-only"
          accept={imageOnly ? 'image/jpeg,image/png' : 'image/jpeg,image/png,application/pdf'}
          onChange={(e) => {
            onChange(e.target.files?.[0] ?? null);
            e.target.value = '';
          }}
        />
      </div>
      {error && <p role="alert" className="mt-1.5 text-sm font-medium text-red-700">{t(error)}</p>}
    </div>
  );
}
