const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const env = require('./src/config/env');
const pool = require('./src/config/database');
const routes = require('./src/routes');
const errorHandler = require('./src/middlewares/errorHandler');
const { initDb, cleanupExpiredTokens } = require('./src/db/initDb');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(cors({
  origin: (process.env.CORS_ORIGINS || `${env.appUrl},http://localhost:5173,http://localhost:4173`).split(',').map((origin) => origin.trim()),
  credentials: true,
}));
app.use(cookieParser());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

app.use('/api', routes);
app.use(errorHandler);

if (require.main === module) {
  initDb()
    .then(() => {
      const server = app.listen(env.port, () => console.log(`[API] ${env.appName} executando na porta ${env.port}`));

      // Limpeza periódica de sessões e tokens de redefinição expirados
      setTimeout(() => cleanupExpiredTokens(), 30 * 1000).unref();
      setInterval(() => cleanupExpiredTokens(), 6 * 60 * 60 * 1000).unref();

      const shutdown = (signal) => {
        console.log(`[API] Sinal ${signal} recebido. Encerrando graciosamente...`);
        server.close(async () => {
          try {
            await pool.end();
          } catch (err) {
            console.error('[API] Erro ao encerrar pool PostgreSQL:', err.message);
          }
          process.exit(0);
        });
        setTimeout(() => {
          console.error('[API] Timeout no encerramento gracioso. Forçando saída.');
          process.exit(1);
        }, 10000).unref();
      };

      process.on('SIGTERM', () => shutdown('SIGTERM'));
      process.on('SIGINT', () => shutdown('SIGINT'));
    })
    .catch((err) => {
      console.error('[API] Falha na inicialização:', err);
      process.exitCode = 1;
    });
}

module.exports = app;
