import { useState } from 'react';
import { Mail, Pencil, RotateCcw, Sparkles } from 'lucide-react';
import { useStore, useData, uid } from '@/store/complianceStore';
import { Badge, Button, Card, cx, Field, Modal, Toggle } from '@/components/compliance/ui';
import type { EmailTemplate } from '@/types/compliance';

const DEFAULTS: Omit<EmailTemplate, 'id'>[] = [
  { name: 'Tarefa atribuída', category: 'Tarefas', subject: 'Nova tarefa: {{tarefa}}', body: 'Olá {{nome}},\n\nVocê recebeu a tarefa "{{tarefa}}" com prazo em {{prazo}}.\n\nAcesse {{plataforma}} para mais detalhes.', active: true, custom: false },
  { name: 'Tarefa em atraso', category: 'Tarefas', subject: 'Tarefa em atraso: {{tarefa}}', body: 'Olá {{nome}},\n\nA tarefa "{{tarefa}}" passou do prazo ({{prazo}}). Por favor, conclua-a o quanto antes.', active: true, custom: false },
  { name: 'Auditoria agendada', category: 'Auditoria', subject: 'Auditoria agendada: {{auditoria}}', body: 'Olá {{nome}},\n\nA auditoria "{{auditoria}}" foi agendada para {{data}}. Prepare as evidências dos requisitos sob sua responsabilidade.', active: true, custom: false },
  { name: 'Documento para aprovação', category: 'Documentos', subject: 'Documento aguardando sua aprovação: {{documento}}', body: 'Olá {{nome}},\n\nO documento {{codigo}} — "{{documento}}" aguarda sua aprovação.', active: true, custom: false },
  { name: 'Documento publicado', category: 'Documentos', subject: 'Novo documento publicado: {{documento}}', body: 'Olá {{nome}},\n\nO documento {{codigo}} — "{{documento}}" foi publicado. Confirme a leitura na plataforma.', active: true, custom: false },
  { name: 'Convite de usuário', category: 'Usuários', subject: 'Você foi convidado para {{plataforma}}', body: 'Olá,\n\n{{empresa}} convidou você para acessar {{plataforma}}. Clique no link abaixo para criar sua senha:\n\n{{link}}\n\nO convite expira em 7 dias.', active: true, custom: false },
];

export default function EmailTemplates() {
  const d = useData();
  const { update, log, toast } = useStore();
  const [cat, setCat] = useState<'Todos' | EmailTemplate['category']>('Todos');
  const [edit, setEdit] = useState<EmailTemplate | null>(null);
  const list = d.emailTemplates.filter(t => cat === 'Todos' || t.category === cat);
  return (
    <div className="mx-auto max-w-[1000px] px-4 py-6">
      <div className="mb-5 flex items-start justify-between">
        <div><h1 className="flex items-center gap-2 text-xl font-bold"><Mail className="h-5 w-5 text-blue-600" />Modelos de E-mail</h1><p className="text-sm text-slate-500">Personalize os e-mails enviados pela plataforma para os usuários da sua organização.</p></div>
        <div className="flex gap-4 text-sm"><span><b>{d.emailTemplates.filter(t => t.active).length}</b> <span className="text-slate-500">ativos</span></span><span className="text-violet-700"><b>{d.emailTemplates.filter(t => t.custom).length}</b> personalizados</span><span><b>{d.emailTemplates.length}</b> <span className="text-slate-500">total</span></span></div>
      </div>
      <div className="mb-5 flex gap-2">{(['Todos', 'Tarefas', 'Auditoria', 'Documentos', 'Usuários'] as const).map(c => <button key={c} onClick={() => setCat(c)} className={cx('rounded-full border px-3 py-1 text-sm font-medium', cat === c ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-200 bg-white text-slate-600')}>{c}</button>)}</div>
      {d.emailTemplates.length === 0 ? (
        <div className="py-16 text-center"><Mail className="mx-auto mb-3 h-10 w-10 text-slate-300" /><p className="font-medium text-slate-500">Nenhum modelo de e-mail configurado</p><p className="mb-4 text-sm text-slate-400">Enquanto não houver modelos, a plataforma usa os textos padrão do sistema.</p>
          <Button onClick={() => { update(x => { x.emailTemplates = DEFAULTS.map(t => ({ ...t, id: uid('et') })); }); log('Modelos de E-mail', 'Modelos padrão carregados'); toast(`${DEFAULTS.length} modelos padrão carregados`); }}><Sparkles className="h-4 w-4" />Carregar modelos padrão</Button></div>
      ) : (
        <div className="space-y-2">
          {list.map(t => (
            <Card key={t.id} className="flex items-center gap-4 px-5 py-4">
              <Mail className="h-4 w-4 text-slate-400" />
              <div className="flex-1"><div className="flex items-center gap-2 font-medium">{t.name}<Badge color="white">{t.category}</Badge>{t.custom && <Badge color="purple">personalizado</Badge>}</div><div className="text-xs text-slate-500">{t.subject}</div></div>
              <button onClick={() => setEdit({ ...t })} className="text-slate-400 hover:text-blue-600"><Pencil className="h-4 w-4" /></button>
              {t.custom && <button title="Restaurar padrão" onClick={() => { const def = DEFAULTS.find(x => x.name === t.name); if (!def) return; update(x => { Object.assign(x.emailTemplates.find(y => y.id === t.id)!, { subject: def.subject, body: def.body, custom: false }); }); toast('Modelo restaurado'); }} className="text-slate-400 hover:text-blue-600"><RotateCcw className="h-4 w-4" /></button>}
              <Toggle on={t.active} onChange={v => update(x => { x.emailTemplates.find(y => y.id === t.id)!.active = v; })} />
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Editar — ${edit?.name ?? ''}`} width="max-w-xl" footer={<><Button variant="outline" onClick={() => setEdit(null)}>Cancelar</Button><Button disabled={!edit?.subject.trim()} onClick={() => { update(x => { Object.assign(x.emailTemplates.find(y => y.id === edit!.id)!, { subject: edit!.subject, body: edit!.body, custom: true }); }); log('Modelos de E-mail', 'Modelo personalizado'); toast('Modelo salvo'); setEdit(null); }}>Salvar</Button></>}>
        {edit && <div className="space-y-4"><Field label="Assunto"><input className="input" value={edit.subject} onChange={e => setEdit({ ...edit, subject: e.target.value })} /></Field><Field label="Corpo" hint="Variáveis disponíveis: {{nome}}, {{empresa}}, {{plataforma}}, {{tarefa}}, {{prazo}}, {{documento}}, {{codigo}}, {{auditoria}}, {{data}}, {{link}}"><textarea className="input h-48 font-mono text-xs" value={edit.body} onChange={e => setEdit({ ...edit, body: e.target.value })} /></Field></div>}
      </Modal>
    </div>
  );
}
