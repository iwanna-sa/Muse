import { useCallback, useEffect, useRef, useState } from 'react';
import { blankIdea, validIdeaInput, type IdeaDraft, type IdeaFields } from '@muse/contracts';
import { fromByteArray } from 'base64-js';

export type IdeaRequest = (
  path: string,
  method: string,
  body?: string | ArrayBuffer,
  mime?: string,
) => Promise<Response>;
export const ideaCopy = {
  en: {
    title: 'Title',
    description: 'Description',
    credit: 'Creator credit',
    original: 'I created this image and have the right to share it.',
    save: 'Save draft',
    pick: 'Choose JPEG or PNG (up to 5 MiB)',
    remove: 'Remove image',
    submit: 'Send for review',
    saved: 'Draft saved',
    added: 'Image checked and saved',
    sent: 'Sent for review',
    again: 'Write another idea',
    reload: 'Reload saved draft',
    busy: 'Working…',
    invalid: 'Check the title, credit and field lengths.',
    file: 'Choose a JPEG or PNG up to 5 MiB.',
    conflict: 'The draft changed. Reload the saved version.',
    private: 'Your draft stays private until approved.',
    failed: 'Could not complete this action. Check the local services and try again.',
    scan: 'The image could not be cleared. Check the file or try again later.',
    expired: 'Sign in again to continue.',
    alt: 'Uploaded image preview',
  },
  th: {
    title: 'ชื่อไอเดีย',
    description: 'รายละเอียด',
    credit: 'เครดิตผู้สร้าง',
    original: 'ฉันสร้างภาพนี้เองและมีสิทธิ์เผยแพร่',
    save: 'บันทึกร่าง',
    pick: 'เลือกภาพ JPEG หรือ PNG (สูงสุด 5 MiB)',
    remove: 'นำภาพออก',
    submit: 'ส่งให้ตรวจ',
    saved: 'บันทึกร่างแล้ว',
    added: 'ตรวจและบันทึกภาพแล้ว',
    sent: 'ส่งให้ตรวจแล้ว',
    again: 'เขียนไอเดียใหม่',
    reload: 'โหลดร่างที่บันทึกไว้',
    busy: 'กำลังดำเนินการ…',
    invalid: 'ตรวจชื่อไอเดีย เครดิต และความยาวของข้อความ',
    file: 'เลือกภาพ JPEG หรือ PNG ขนาดไม่เกิน 5 MiB',
    conflict: 'ร่างมีการเปลี่ยนแปลง กรุณาโหลดฉบับที่บันทึกล่าสุด',
    private: 'ร่างเป็นส่วนตัวจนกว่าจะได้รับอนุมัติ',
    failed: 'ทำรายการไม่สำเร็จ ตรวจบริการ Local แล้วลองอีกครั้ง',
    scan: 'ตรวจภาพไม่สำเร็จ กรุณาตรวจไฟล์หรือลองอีกครั้ง',
    expired: 'กรุณาเข้าสู่ระบบอีกครั้ง',
    alt: 'ตัวอย่างภาพที่อัปโหลด',
  },
};
type Message = keyof typeof ideaCopy.en;
export function useIdeaEditor(send: IdeaRequest) {
  const [draft, setDraft] = useState<IdeaDraft | null>(null);
  const [fields, setFields] = useState<IdeaFields>(blankIdea);
  const [image, setImage] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState<Message>();
  const lock = useRef(false);
  const alive = useRef(true);
  const request = useCallback(
    async (path: string, method: string, body?: string | ArrayBuffer, mime?: string) => {
      const r = await send(path, method, body, mime);
      if (!r.ok) throw Error((await r.json().catch(() => ({}))).error || 'unavailable');
      return r;
    },
    [send],
  );
  const command = useCallback(
    async (op: string, data: object) =>
      (await request(`/v1/ideas/${op}`, 'POST', JSON.stringify(data), 'application/json')).json(),
    [request],
  );
  const links = useCallback(
    async (d: IdeaDraft) => {
      const prefix = `/v1/media/${d.id}/${d.version}/0/`;
      const result = await (await request(`${prefix}ticket`, 'POST')).json();
      for (const op of ['upload', 'thumbnail']) {
        const path = result[op];
        const signedPrefix = `${prefix}${op}/`;
        if (
          typeof path !== 'string' ||
          !path.startsWith(signedPrefix) ||
          !/^\d{13}\/[A-Za-z0-9_-]{43}$/.test(path.slice(signedPrefix.length))
        )
          throw Error('unavailable');
      }
      return result as { upload: string; thumbnail: string };
    },
    [request],
  );
  const display = useCallback(
    async (d: IdeaDraft | null) => {
      if (!alive.current) return;
      setDraft(d);
      setFields(
        d
          ? { title: d.title, description: d.description, credit: d.credit, original: d.original }
          : blankIdea,
      );
      setImage('');
      if (d?.hasImage) {
        const { thumbnail } = await links(d);
        const bytes = await (await request(thumbnail, 'GET')).arrayBuffer();
        if (alive.current)
          setImage(`data:image/webp;base64,${fromByteArray(new Uint8Array(bytes))}`);
      }
    },
    [links, request],
  );
  const run = useCallback(async (fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      await fn();
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      const key: Message =
        code === 'conflict' || code === 'slot_unavailable'
          ? 'conflict'
          : code === 'invalid_input' || code === 'incomplete'
            ? 'invalid'
            : code === 'invalid_size' || code === 'invalid_type'
              ? 'file'
              : code === 'session_expired'
                ? 'expired'
                : ['scanner_unavailable', 'invalid_image', 'image_rejected'].includes(code)
                  ? 'scan'
                  : 'failed';
      if (alive.current) setMessage(key);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }, []);
  const reload = useCallback(
    () =>
      run(async () => {
        const { draft: loaded } = await command('read', {});
        await display(loaded);
        if (alive.current) {
          setReady(true);
          setSubmitted(false);
        }
      }),
    [run, command, display],
  );
  useEffect(() => {
    alive.current = true;
    void reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);
  const save = async () => {
    const data = { ...fields, id: draft?.id ?? null, version: draft?.version ?? 0 };
    if (!validIdeaInput('save', data)) throw Error('invalid_input');
    if (
      draft &&
      (Object.keys(blankIdea) as (keyof IdeaFields)[]).every((k) => draft[k] === fields[k])
    )
      return draft;
    const { draft: saved } = await command('save', data);
    setDraft(saved);
    return saved as IdeaDraft;
  };
  return {
    fields,
    setFields,
    draft,
    busy,
    ready,
    message,
    image,
    submitted,
    reload,
    save: () =>
      run(async () => {
        await display(await save());
        setMessage('saved');
      }),
    upload: (pick: () => Promise<{ bytes: ArrayBuffer; mime: string } | undefined>) =>
      run(async () => {
        const file = await pick();
        if (!file) return;
        if (
          !['image/jpeg', 'image/png'].includes(file.mime) ||
          !file.bytes.byteLength ||
          file.bytes.byteLength > 5 * 1024 * 1024
        )
          throw Error('invalid_size');
        const d = await save();
        const signed = await links(d);
        await request(signed.upload, 'PUT', file.bytes, file.mime);
        await display({ ...d, hasImage: true });
        setMessage('added');
      }),
    remove: () =>
      run(async () => {
        const d = await save();
        const r = await command('remove-image', { id: d.id, version: d.version });
        await display(r.draft);
      }),
    submit: () =>
      run(async () => {
        const d = await save();
        await command('submit', { id: d.id, version: d.version });
        setSubmitted(true);
        setImage('');
        setMessage('sent');
      }),
  };
}
