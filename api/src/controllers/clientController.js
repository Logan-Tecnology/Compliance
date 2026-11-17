const pool = require('../config/database');
const { isAdmin } = require('../middlewares/clientAccess');

async function listClients(req, res) {
  try {
    const params = [];
    let where = '';
    if (!isAdmin(req.user)) {
      params.push(req.user.clients || []);
      where = 'WHERE c.id = ANY($1::text[])';
    }
    const result = await pool.query(
      `SELECT c.id, c.nome, c.cnpj
       FROM clients c
       ${where}
       ORDER BY c.nome ASC`,
      params
    );
    return res.json({ success: true, clients: result.rows });
  } catch (err) {
    console.error('[CLIENTS:list]', err);
    return res.status(500).json({ error: 'Erro ao listar clientes.' });
  }
}

async function listContracts(req, res) {
  try {
    const { clientId } = req.params;
    const result = await pool.query(
      `SELECT id, numero_contrato, tipo_servico, data_inicio, status
       FROM contracts
       WHERE client_id = $1
       ORDER BY numero_contrato ASC`,
      [clientId]
    );
    return res.json({ success: true, contracts: result.rows });
  } catch (err) {
    console.error('[CLIENTS:contracts]', err);
    return res.status(500).json({ error: 'Erro ao listar contratos.' });
  }
}

module.exports = { listClients, listContracts };
