import { useState, useEffect } from 'react';
import { useStore, activeUsers } from '@/store/complianceStore';
import { Button, Field, Modal } from '@/components/compliance/ui';

/** Generic modal to pick a responsible user (and optional due date). */
export function AssignModal({ open, onClose, title, current, onSave, withDue, dueValue, subtitle }: {
  open: boolean; onClose: () => void; title: string; current: string | null; onSave: (userId: string | null, due: string | null) => void; withDue?: boolean; dueValue?: string | null; subtitle?: string;
}) {
  const { data } = useStore();
  const [uid, setUid] = useState<string>(current ?? '');
  const [due, setDue] = useState<string>(dueValue ?? '');
  useEffect(() => { if (open) { setUid(current ?? ''); setDue(dueValue ?? ''); } }, [open, current, dueValue]);
  if (!data) return null;
  return (
    <Modal open={open} onClose={onClose} title={title} width="max-w-md"
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={() => { onSave(uid || null, due || null); onClose(); }}>Salvar</Button></>}>
      {subtitle && <p className="mb-4 text-sm text-slate-500">{subtitle}</p>}
      <div className="space-y-4">
        <Field label="Responsável">
          <select className="input" value={uid} onChange={e => setUid(e.target.value)}>
            <option value="">— Nenhum designado —</option>
            {activeUsers(data).map(u => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
          </select>
        </Field>
        {withDue && <Field label="Prazo"><input type="date" className="input" value={due} onChange={e => setDue(e.target.value)} /></Field>}
      </div>
    </Modal>
  );
}
