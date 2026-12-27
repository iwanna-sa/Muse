'use client';
import { useCallback } from 'react';
import { ideaCopy, useIdeaEditor, type IdeaRequest } from '@muse/design/idea-editor';
import { webIdeaRequest } from './WebSession';

export function IdeaEditor({ account, locale }: { account: string; locale: 'en' | 'th' }) {
  const send = useCallback<IdeaRequest>((...args) => webIdeaRequest(account, ...args), [account]);
  const e = useIdeaEditor(send),
    t = ideaCopy[locale];
  const locked = e.busy || !e.ready;
  return (
    <section className="notice" data-idea-editor="">
      {e.submitted ? (
        <>
          <h3>{t.sent}</h3>
          <button type="button" onClick={e.reload}>
            {t.again}
          </button>
        </>
      ) : (
        <>
          <p>{t.private}</p>
          <fieldset disabled={locked}>
            {(['title', 'description', 'credit'] as const).map((key) => (
              <label key={key} htmlFor={`idea-${key}`}>
                {t[key]}
                {key === 'description' ? (
                  <textarea
                    id={`idea-${key}`}
                    value={e.fields[key]}
                    maxLength={700}
                    onChange={(x) => e.setFields({ ...e.fields, [key]: x.target.value })}
                  />
                ) : (
                  <input
                    id={`idea-${key}`}
                    value={e.fields[key]}
                    maxLength={160}
                    onChange={(x) => e.setFields({ ...e.fields, [key]: x.target.value })}
                  />
                )}
              </label>
            ))}
            <label>
              <input
                type="checkbox"
                checked={e.fields.original}
                onChange={(x) => e.setFields({ ...e.fields, original: x.target.checked })}
              />{' '}
              {t.original}
            </label>
            {e.image && (
              // biome-ignore lint/performance/noImgElement: authenticated inline thumbnail is already sized and encoded by the API.
              <img
                src={e.image}
                alt={t.alt}
                style={{ maxWidth: '100%', maxHeight: 240, objectFit: 'contain' }}
              />
            )}
            {e.draft?.hasImage ? (
              <button type="button" onClick={e.remove}>
                {t.remove}
              </button>
            ) : (
              <label>
                {t.pick}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  disabled={!e.fields.title.trim()}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file)
                      void e.upload(async () => {
                        if (file.size > 5 * 1024 * 1024) throw Error('invalid_size');
                        return { bytes: await file.arrayBuffer(), mime: file.type };
                      });
                  }}
                />
              </label>
            )}
            <div className="pills">
              <button type="button" onClick={e.save} disabled={!e.fields.title.trim()}>
                {t.save}
              </button>
              <button
                type="button"
                className="cta"
                onClick={e.submit}
                disabled={
                  !e.image ||
                  !e.draft?.hasImage ||
                  !e.fields.original ||
                  !e.fields.credit.trim() ||
                  !e.fields.title.trim()
                }
              >
                {t.submit}
              </button>
            </div>
          </fieldset>
          <output aria-live="polite">{e.busy ? t.busy : e.message ? t[e.message] : ''}</output>
          {e.message && !['saved', 'added'].includes(e.message) && (
            <button type="button" disabled={e.busy} onClick={e.reload}>
              {t.reload}
            </button>
          )}
        </>
      )}
    </section>
  );
}
