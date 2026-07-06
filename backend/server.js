/* ============================================================
   OSS-Guru Backend — Main Server Entry Point
   ============================================================ */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const apiRoutes = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 3000;

// Enable CORS & JSON parsing
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Mount API routes
app.use('/api', apiRoutes);

// Serve static frontend files from project root
const frontendRoot = path.resolve(__dirname, '..');
app.use(express.static(frontendRoot));

// Fallback route for SPA dashboard
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  res.sendFile(path.join(frontendRoot, 'index.html'));
});

// Start listening
app.listen(PORT, () => {
  console.log(`\n==================================================`);
  console.log(`🚀 OSS-Guru Hybrid Backend Running on Port ${PORT}`);
  console.log(`📁 Workspace Directory: ${path.join(frontendRoot, 'workspace')}`);
  console.log(`🌐 Dashboard URL: http://localhost:${PORT}`);
  console.log(`==================================================\n`);
});

module.exports = app;
