const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const env = require('./src/config/env');
const routes = require('./src/routes');
const errorHandler = require('./src/middlewares/errorHandler');
const { initDb } = require('./src/db/initDb');

const app = express();

app.set('trust proxy', 1);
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
      app.listen(env.port, () => console.log(`[API] ${env.appName} executando na porta ${env.port}`));
    })
    .catch((err) => {
      console.error('[API] Falha na inicialização:', err);
      process.exitCode = 1;
    });
}

module.exports = app;
