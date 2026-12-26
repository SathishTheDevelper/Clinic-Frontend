import { Button, Modal } from 'antd';
import { Copy } from 'lucide-react';
import { useAction } from '../lib/hooks';

/** Shows a new login once. The password is never stored in readable form. */
export function OneTimeLogin({ login, onClose }) {
  const { message } = useAction();
  const copy = () => navigator.clipboard.writeText([login.address, login.email, login.temporaryPassword].filter(Boolean).join('\n')).then(() => message.success('Copied'), () => message.error('Could not copy. Please select the text.'));
  return <Modal open={Boolean(login)} title="Login created" onCancel={onClose} footer={<Button type="primary" onClick={onClose}>I have saved it</Button>} mask={{ closable: false }}><p className="mb-3 text-muted">Give these details to the person privately. The password is shown only once. They must choose their own at first login.</p>{login?.address && <p className="mb-2 break-all">Address: <b>{login.address}</b></p>}<div className="flex items-center justify-between gap-3 rounded-xl bg-canvas p-4"><span className="min-w-0"><span className="block break-all">{login?.email}</span><b className="font-mono text-base tracking-wide" data-testid="one-time-password">{login?.temporaryPassword}</b></span><Button icon={<Copy size={15} />} onClick={copy}>Copy</Button></div></Modal>;
}
