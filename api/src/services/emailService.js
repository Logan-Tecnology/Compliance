const nodemailer = require('nodemailer');

// Cria transportador se as credenciais SMTP existirem no ambiente ou nas configurações personalizadas
function getTransporter(customConfig = null) {
  if (customConfig && customConfig.enabled && customConfig.host) {
    const port = parseInt(customConfig.port || '587', 10);
    return nodemailer.createTransport({
      host: customConfig.host,
      port,
      secure: port === 465 || String(customConfig.security || '').includes('465'),
      auth: {
        user: customConfig.user,
        pass: customConfig.password || customConfig.pass,
      },
    });
  }

  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (host && user && pass) {
    return nodemailer.createTransport({
      host,
      port,
      secure: port === 465 || process.env.SMTP_SECURE === 'true',
      auth: { user, pass }
    });
  }
  return null;
}

async function sendGenericEmail({ to, subject, html, text, from, customSmtp = null }) {
  const transporter = getTransporter(customSmtp);
  if (!transporter) {
    throw new Error('Servidor SMTP não configurado. Verifique as variáveis de ambiente ou a configuração SMTP da empresa.');
  }

  const sender = from || (customSmtp?.enabled && customSmtp?.from) || process.env.SMTP_FROM || '"Logan Technology" <no-reply@logan.com.br>';

  const info = await transporter.sendMail({
    from: sender,
    to,
    subject,
    text: text || '',
    html: html || text || '',
  });

  console.log(`[EMAIL] enviado provider=smtp to=${to} subject="${subject}" messageId=${info.messageId}`);
  return { sent: true, messageId: info.messageId, provider: 'smtp' };
}

/**
 * Envia e-mail de recuperação de senha.
 * Se SMTP não estiver configurado, registra o link no log de console com segurança.
 *
 * @param {string} to - Destinatário
 * @param {string} resetUrl - URL com o token temporário
 * @param {string} userName - Nome do usuário
 */
async function sendPasswordResetEmail(to, resetUrl, userName = 'Usuário') {
  const from = process.env.SMTP_FROM || '"Projeto Gestor Logan" <no-reply@gestor.logan.com.br>';
  const transporter = getTransporter();

  const textBody = `Olá, ${userName},\n\nRecebemos uma solicitação para redefinir a sua senha de acesso à plataforma Projeto Gestor Logan.\n\nPara cadastrar uma nova senha, clique no link abaixo ou cole no seu navegador:\n${resetUrl}\n\nEste link é válido por 30 minutos e tem uso único.\nSe você não solicitou esta alteração, desconsidere este e-mail. A sua senha permanecerá a mesma.\n\nAtenciosamente,\nEquipe Logan Technology`;

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #4338ca; margin: 0; font-size: 20px;">Projeto Gestor - Logan Technology</h2>
        <p style="color: #64748b; font-size: 13px; margin-top: 4px;">Recuperação Segura de Acesso</p>
      </div>
      <p style="color: #334155; font-size: 14px;">Olá, <strong>${userName}</strong>,</p>
      <p style="color: #334155; font-size: 14px; line-height: 1.5;">
        Recebemos uma solicitação para redefinir a sua senha no sistema. Para cadastrar sua nova senha, clique no botão seguro abaixo:
      </p>
      <div style="text-align: center; margin: 28px 0;">
        <a href="${resetUrl}" style="background-color: #00afef; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold; font-size: 14px; display: inline-block;">
          Redefinir Minha Senha
        </a>
      </div>
      <p style="color: #64748b; font-size: 12px; line-height: 1.5;">
        Ou copie e cole este link no navegador:<br/>
        <a href="${resetUrl}" style="color: #00afef; word-break: break-all;">${resetUrl}</a>
      </p>
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
      <p style="color: #94a3b8; font-size: 11px; margin: 0;">
        Este link expira em 30 minutos e só pode ser utilizado uma única vez.<br/>
        Se você não fez essa solicitação, por favor ignore este e-mail com segurança.
      </p>
    </div>
  `;

  if (transporter) {
    try {
      await transporter.sendMail({
        from,
        to,
        subject: '[Logan Gestor] Recuperação de Senha de Acesso',
        text: textBody,
        html: htmlBody
      });
      console.log(`[AUTH-EMAIL] E-mail de redefinição enviado com sucesso via SMTP para: ${to}`);
      return { sent: true, provider: 'smtp' };
    } catch (err) {
      console.error(`[AUTH-EMAIL] Falha no envio SMTP para ${to}:`, err.message);
      // Fallback para console caso o SMTP falhe
      console.log(`[AUTH-EMAIL-FALLBACK] Link de recuperação para ${to}: ${resetUrl}`);
      return { sent: false, error: err.message, fallbackUrl: resetUrl };
    }
  } else {
    // Modo de desenvolvimento / sem SMTP configurado
    console.log(`[AUTH-EMAIL-SIMULATION] SMTP não configurado no .env. Link de recuperação para ${to}:\n===> ${resetUrl}`);
    return { sent: true, simulated: true, resetUrl };
  }
}


/**
 * Envia o e-mail de convite para um novo colaborador definir a senha e acessar o SGI.
 */
async function sendInviteEmail(to, inviteUrl, { companyName, role, inviterName } = {}) {
  const empresa = escapeHtml(companyName || 'sua empresa');
  const papel = escapeHtml(role || 'Usuário');
  const convidadoPor = escapeHtml(inviterName || 'Administrador');
  const textBody = `Olá,\n\n${convidadoPor} convidou você para participar do SGI de ${empresa} no Logan Compliance, com o papel ${papel}.\n\nPara definir sua senha e acessar a plataforma, use o link abaixo:\n${inviteUrl}\n\nO link é válido por 7 dias e só pode ser utilizado uma única vez.\n\nAtenciosamente,\nEquipe Logan Technology`;

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #4338ca; margin: 0; font-size: 20px;">Logan Compliance</h2>
        <p style="color: #64748b; font-size: 13px; margin-top: 4px;">Convite para o Sistema de Gestão</p>
      </div>
      <p style="color: #334155; font-size: 14px;">Olá,</p>
      <p style="color: #334155; font-size: 14px; line-height: 1.5;">
        <strong>${convidadoPor}</strong> convidou você para participar do SGI de <strong>${empresa}</strong> com o papel <strong>${papel}</strong>.
      </p>
      <p style="color: #334155; font-size: 14px; line-height: 1.5;">Para definir sua senha e acessar a plataforma, clique no botão abaixo:</p>
      <div style="text-align: center; margin: 28px 0;">
        <a href="${inviteUrl}" style="background-color: #00afef; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold; font-size: 14px; display: inline-block;">
          Definir Minha Senha
        </a>
      </div>
      <p style="color: #64748b; font-size: 12px; line-height: 1.5;">
        Ou copie e cole este link no navegador:<br/>
        <a href="${inviteUrl}" style="color: #00afef; word-break: break-all;">${inviteUrl}</a>
      </p>
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
      <p style="color: #94a3b8; font-size: 11px; margin: 0;">
        Este convite expira em 7 dias e só pode ser utilizado uma única vez.<br/>
        Se você não esperava este convite, ignore este e-mail com segurança.
      </p>
    </div>
  `;

  return sendGenericEmail({
    to,
    subject: `[Logan Compliance] Convite para o SGI — ${empresa}`,
    text: textBody,
    html: htmlBody,
  });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

async function sendTaskDeadlineAlert(to, { userName, taskCode, taskTitle, contractName, dueDate, daysRemaining }) {
  const transporter = getTransporter();
  if (!transporter) throw new Error('SMTP_HOST, SMTP_USER e SMTP_PASS precisam estar configurados para alertas por e-mail.');
  const from = process.env.SMTP_FROM || '"Projeto Gestor Logan" <no-reply@gestor.logan.com.br>';
  const date = new Date(`${dueDate}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: process.env.ALERTS_TIMEZONE || 'America/Recife' });
  const safeName = escapeHtml(userName || 'responsável');
  const safeCode = escapeHtml(taskCode);
  const safeTitle = escapeHtml(taskTitle);
  const safeContract = escapeHtml(contractName || 'Contrato');
  const text = `Olá, ${userName || 'responsável'}. A tarefa ${taskCode} — ${taskTitle} (${contractName || 'Contrato'}) vence em ${daysRemaining} dia(s), em ${date}. Acesse o Gestor Logan para atualizar o andamento.`;
  await transporter.sendMail({
    from,
    to,
    subject: `[Logan Gestor] Prazo da tarefa ${taskCode}`,
    text,
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#0f172a"><h2 style="color:#075985">Aviso de prazo operacional</h2><p>Olá, <strong>${safeName}</strong>.</p><p>A tarefa abaixo está próxima do vencimento:</p><ul><li><strong>${safeCode}</strong> — ${safeTitle}</li><li>Contrato: ${safeContract}</li><li>Prazo: <strong>${date}</strong> (em ${daysRemaining} dia(s))</li></ul><p>Acesse o Gestor Logan para consultar o checklist e atualizar o andamento.</p></div>`,
  });
  return { sent: true, provider: 'smtp' };
}

module.exports = {
  sendInviteEmail,
  sendPasswordResetEmail,
  sendTaskDeadlineAlert,
  sendGenericEmail,
};
