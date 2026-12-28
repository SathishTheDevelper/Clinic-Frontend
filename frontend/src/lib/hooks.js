import { App } from 'antd';
import { useCallback, useState } from 'react';

export { useFetch } from './useFetch';
/** Run an action, show the result as a toast, return true when it worked. */
export function useAction() {
  const { message, modal } = App.useApp(); const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn, done) => { setBusy(true); try { const r = await fn(); if (done) message.success(done); return r ?? true; } catch (e) { message.error(e.message); return false; } finally { setBusy(false); } }, [message]);
  const confirm = useCallback((o) => new Promise((ok) => { modal.confirm({ centered: true, okText: 'Yes, continue', cancelText: 'Go back', ...o, okButtonProps: { danger: o.danger }, onOk: () => ok(true), onCancel: () => ok(false) }); }), [modal]);
  return { run, confirm, busy, message, modal };
}
