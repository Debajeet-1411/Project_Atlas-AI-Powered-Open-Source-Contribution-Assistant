/* ============================================================
   Project-Atlas — Server
   ============================================================ */

require('dotenv').config({ quiet: true });
const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = path.resolve(__dirname, '..');

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use('/api', require('./routes/api'));
app.use('/api', (req, res) => res.status(404).json({ success: false, error: 'API endpoint not found' }));

// Only the frontend is public. Serving the whole project folder would also
// expose the backend source and the workspace.
for (const dir of ['css', 'js', 'pages']) {
  app.use(`/${dir}`, express.static(path.join(ROOT, dir)), (req, res) => res.status(404).end());
}
app.get('/', (req, res) => res.sendFile(path.join(ROOT, 'index.html')));
app.use((req, res) => res.status(404).send('Not found'));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ success: false, error: err.status === 400 ? 'Invalid request' : err.message });
});

if (require.main === module) {
  // On your own computer the server only accepts connections from itself.
  const host = process.env.HOST || (process.env.PUBLIC_MODE === 'true' ? '0.0.0.0' : '127.0.0.1');
  const server = app.listen(PORT, host, () => console.log(`Project-Atlas is running at http://localhost:${PORT}`));
  server.on('error', err => {
    console.error(err.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Set a different PORT in .env.` : err.message);
    process.exit(1);
  });
}

module.exports = app;
