const express = require('express');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const distDir = path.join(__dirname, 'mobile-expo', 'dist');
const distIndex = path.join(distDir, 'index.html');

if (!fs.existsSync(distIndex)) {
  console.log('[Server] mobile-expo/dist not found, building web bundle...');
  const mobileNodeModules = path.join(__dirname, 'mobile-expo', 'node_modules');
  if (!fs.existsSync(mobileNodeModules)) {
    execSync('npm --prefix mobile-expo install --no-audit --no-fund --legacy-peer-deps', {
      stdio: 'inherit',
      cwd: __dirname,
    });
  }
  execSync('npm --prefix mobile-expo run build:web', {
    stdio: 'inherit',
    cwd: __dirname,
  });
}

app.use(express.json({ limit: '15mb' }));

// Server-side AI cascade proxy (/api/chat)
const chatHandler = require('./api/chat.js');
app.all('/api/chat', async (req, res) => {
  try {
    await chatHandler(req, res);
  } catch (err) {
    console.error('[Server] /api/chat error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
});

// Direct APK download endpoint (serves single canonical build_artifacts/SmartStudyHub.apk)
const apkArtifactPath = path.join(__dirname, 'build_artifacts', 'SmartStudyHub.apk');
app.get(['/download/SmartStudyHub.apk', '/SmartStudyHub.apk'], (_req, res) => {
  if (!fs.existsSync(apkArtifactPath)) {
    return res.status(404).json({ error: 'SmartStudyHub.apk is not built yet' });
  }
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  return res.download(apkArtifactPath, 'SmartStudyHub.apk');
});

// Serve Expo Web exported static bundle
app.use(express.static(distDir, {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('index.html')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  },
}));

// SPA fallback
app.use((_req, res) => {
  if (fs.existsSync(distIndex)) {
    res.sendFile(distIndex);
  } else {
    res.status(503).send('Web bundle is not built yet.');
  }
});

app.listen(PORT, HOST, () => {
  console.log(`SmartStudyHub server listening on http://${HOST}:${PORT}`);
});
