const http = require('http');
const { spawn, exec } = require('child_process');
const path = require('path');
const net = require('net');

const PORT = 9999;
const SERVICES = [
  {
    id: 'postgres',
    name: 'PostgreSQL Database',
    type: 'database',
    port: 5433,
    command: 'docker-compose up -d postgres',
    desc: 'Main relational database storage'
  },
  {
    id: 'redis',
    name: 'Redis Cache',
    type: 'database',
    port: 6380,
    command: 'docker-compose up -d redis',
    desc: 'Session caching and rate-limiting store'
  },
  {
    id: 'minio',
    name: 'MinIO S3 Storage',
    type: 'database',
    port: 9000,
    command: 'docker-compose up -d minio',
    desc: 'Local S3-compatible object storage gateway'
  },
  {
    id: 'api-gateway',
    name: 'Go API Gateway (GoCEG)',
    type: 'backend',
    port: 8601,
    cwd: 'services/api-gateway',
    command: 'go run cmd/main.go',
    desc: 'Core path routing, dynamic discovery & API management'
  },
  {
    id: 'idp-backend',
    name: 'Go Identity Provider API',
    type: 'backend',
    port: 8600,
    cwd: 'services/identity-provider',
    command: 'go run cmd/api/main.go',
    desc: 'Fiber v3 hexagonal authentication engine'
  },
  {
    id: 'customer-portal',
    name: 'Customer Portal (Next.js)',
    type: 'frontend',
    port: 7501,
    cwd: 'apps/customer-portal',
    command: 'npm run dev',
    desc: 'Client-facing authorization & settings dashboard'
  },
  {
    id: 'admin-dashboard',
    name: 'Admin Dashboard (Next.js)',
    type: 'frontend',
    port: 7500,
    cwd: 'apps/admin-dashboard',
    command: 'npm run dev',
    desc: 'Admin governance telemetry & client controls'
  },
  {
    id: 'go-whatsapp',
    name: 'Go-WhatsApp Backend Engine',
    type: 'backend',
    port: 8610,
    command: 'docker-compose up go-whatsapp',
    desc: 'Golang WhatsApp multidevice bridge REST & WebSocket API'
  },
  {
    id: 'whatsapp-dashboard',
    name: 'WhatsApp Dashboard (Next.js)',
    type: 'frontend',
    port: 7502,
    cwd: 'apps/whatsapp-dashboard',
    command: 'npm run dev',
    desc: 'WhatsApp device connector, contact database & queue broadcast portal'
  },
  {
    id: 'music-backend',
    name: 'Go Music Backend',
    type: 'backend',
    port: 8602,
    cwd: 'services/music-backend',
    command: 'go run cmd/api/main.go',
    desc: 'Golang streaming music engine API'
  },
  {
    id: 'meilisearch',
    name: 'Meilisearch Search Engine',
    type: 'database',
    port: 7700,
    command: 'docker-compose up -d meilisearch',
    desc: 'Lightweight search database engine'
  },
  {
    id: 'music-app',
    name: 'Music Client App (Next.js)',
    type: 'frontend',
    port: 7503,
    cwd: 'apps/music-app',
    command: 'npm run dev',
    desc: 'Client-facing adaptive HLS music streaming PWA portal'
  },
  {
    id: 'payment-gateway',
    name: 'Payment Gateway (Go)',
    type: 'backend',
    port: 8083,
    cwd: 'services/payment-gateway',
    command: 'go run cmd/main.go',
    desc: 'Payment checkout simulator service'
  },
  {
    id: 'storage-gateway',
    name: 'Storage Gateway (Go)',
    type: 'backend',
    port: 8082,
    cwd: 'services/storage-gateway',
    command: 'go run cmd/main.go',
    desc: 'S3 MinIO file storage connector service'
  }
];

const runningProcesses = {};
const logsBuffer = [];
const sseClients = [];

// Logger Helper
function addLog(serviceId, text, isError = false) {
  const lines = text.split(/\r?\n/);
  lines.forEach(line => {
    if (!line.trim()) return;
    const logItem = {
      timestamp: new Date().toLocaleTimeString(),
      service: serviceId,
      message: line,
      isError
    };
    logsBuffer.push(logItem);
    if (logsBuffer.length > 800) logsBuffer.shift();

    // Stream to active SSE clients
    sseClients.forEach(res => {
      res.write(`data: ${JSON.stringify(logItem)}\n\n`);
    });
  });
}

// TCP Port Health Check
function checkPort(port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const onError = () => {
      socket.destroy();
      resolve(false);
    };
    socket.setTimeout(300);
    socket.once('error', onError);
    socket.once('timeout', onError);
    socket.connect(port, '127.0.0.1', () => {
      socket.end();
      resolve(true);
    });
  });
}

// Spawn Child Process
function startService(id) {
  const service = SERVICES.find(s => s.id === id);
  if (!service) return { error: 'Service not found' };
  if (runningProcesses[id]) return { status: 'Already running' };

  addLog('system', `Launching ${service.name}...`);

  const options = {
    shell: true,
    cwd: service.cwd ? path.resolve(__dirname, service.cwd) : __dirname
  };

  try {
    // Spawn command
    const child = spawn(service.command, [], options);
    runningProcesses[id] = child;

    child.stdout.on('data', (data) => {
      addLog(id, data.toString());
    });

    child.stderr.on('data', (data) => {
      addLog(id, data.toString(), true);
    });

    child.on('error', (err) => {
      addLog(id, `Process execution error: ${err.message}`, true);
    });

    child.on('close', (code) => {
      addLog('system', `${service.name} exited with code ${code}`);
      delete runningProcesses[id];
    });

    return { status: 'Started' };
  } catch (err) {
    addLog('system', `Failed to execute: ${err.message}`, true);
    return { error: err.message };
  }
}

// Kill Child Process cleanly
function stopService(id) {
  const child = runningProcesses[id];
  if (!child) return { status: 'Not running' };

  const service = SERVICES.find(s => s.id === id);
  addLog('system', `Terminating process for ${service.name}...`);

  if (process.platform === 'win32') {
    // Windows Process Tree Kill
    exec(`taskkill /pid ${child.pid} /T /F`, (err) => {
      if (err) {
        child.kill();
      }
    });
  } else {
    // Unix Process Group Kill
    child.kill();
  }

  delete runningProcesses[id];
  return { status: 'Stopping' };
}

// Restart Child Process cleanly
function restartService(id) {
  const service = SERVICES.find(s => s.id === id);
  if (!service) return { error: 'Service not found' };

  addLog('system', `Restarting service: ${service.name}...`);
  
  if (runningProcesses[id]) {
    stopService(id);
  }

  // Brief delay to allow port unbinding
  setTimeout(() => {
    startService(id);
  }, 1000);

  return { status: 'Restarting' };
}

// Clean exit hook
function shutdown() {
  console.log('\nShutting down launcher...');
  Object.keys(runningProcesses).forEach(id => {
    const child = runningProcesses[id];
    if (child) {
      if (process.platform === 'win32') {
        exec(`taskkill /pid ${child.pid} /T /F`);
      } else {
        child.kill();
      }
    }
  });
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// HTTP Developer Server
const server = http.createServer(async (req, res) => {
  const { url } = req;

  // Serve Single Page Dashboard UI
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(getHtmlContent());
    return;
  }

  // SSE Logs Stream
  if (url === '/api/logs-stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });

    // Send history logs
    logsBuffer.forEach(log => {
      res.write(`data: ${JSON.stringify(log)}\n\n`);
    });

    sseClients.push(res);

    req.on('close', () => {
      const idx = sseClients.indexOf(res);
      if (idx !== -1) sseClients.splice(idx, 1);
    });
    return;
  }

  // Get Live Health and Process Status
  if (url === '/api/status') {
    const statusData = await Promise.all(SERVICES.map(async (s) => {
      const isPortOpen = await checkPort(s.port);
      return {
        id: s.id,
        name: s.name,
        type: s.type,
        port: s.port,
        desc: s.desc,
        isPortOpen,
        isRunning: !!runningProcesses[s.id]
      };
    }));
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(statusData));
    return;
  }

  // Action Endpoint: Start Service
  if (url.startsWith('/api/start/')) {
    const serviceId = url.split('/').pop();
    const result = startService(serviceId);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(result));
    return;
  }

  // Action Endpoint: Stop Service
  if (url.startsWith('/api/stop/')) {
    const serviceId = url.split('/').pop();
    const result = stopService(serviceId);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(result));
    return;
  }

  // Action Endpoint: Restart Service
  if (url.startsWith('/api/restart/')) {
    const serviceId = url.split('/').pop();
    const result = restartService(serviceId);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(result));
    return;
  }

  // Docker Compose Up trigger
  if (url === '/api/docker-up') {
    addLog('system', 'Running docker-compose up -d for databases...');
    exec('docker-compose up -d', (err, stdout, stderr) => {
      if (err) {
        addLog('system', `Docker Compose error: ${err.message}`, true);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
        return;
      }
      addLog('system', `Docker output: ${stdout || stderr}`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ output: stdout || stderr }));
    });
    return;
  }

  // Start All Microservices & Frontends
  if (url === '/api/start-all') {
    SERVICES.forEach(s => {
      if (s.type !== 'database') {
        startService(s.id);
      }
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'Starting services' }));
    return;
  }

  // Stop All Active Processes
  if (url === '/api/stop-all') {
    Object.keys(runningProcesses).forEach(id => {
      stopService(id);
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'Stopping services' }));
    return;
  }

  // Restart All Active Processes
  if (url === '/api/restart-all') {
    addLog('system', 'Restarting all active app services...');
    SERVICES.forEach(s => {
      if (s.type !== 'database') {
        restartService(s.id);
      }
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'Restarting all services' }));
    return;
  }

  // Fallback 404
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

// Launch server
server.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🚀 Backendify Ecosystem Dev Launcher is ready!`);
  console.log(`🌐 Control Panel UI: http://localhost:${PORT}`);
  console.log(`⌨️  Press Ctrl+C to stop the server and terminate apps.`);
  console.log(`=======================================================`);
});

// HTML Page Builder
function getHtmlContent() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Backendify Control Center</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #080a13;
      --fg: #fafafa;
      --card-bg: rgba(15, 19, 39, 0.7);
      --card-border: rgba(255, 255, 255, 0.08);
      --primary: #6366f1;
      --primary-hover: #4f46e5;
      --accent: #10b981;
      --accent-dim: rgba(16, 185, 129, 0.15);
      --danger: #ef4444;
      --danger-dim: rgba(239, 68, 68, 0.15);
      --muted: #9ca3af;
      --terminal-bg: #03050c;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      background-color: var(--bg);
      color: var(--fg);
      font-family: 'Plus Jakarta Sans', sans-serif;
      min-height: 100vh;
      padding: 100px 2rem 2rem 2rem;
    }

    header {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      background: rgba(8, 10, 19, 0.75);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border-bottom: 1px solid var(--card-border);
      padding: 1.25rem 2rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      z-index: 1000;
    }

    h1 {
      font-size: 1.8rem;
      font-weight: 700;
      letter-spacing: -0.02em;
    }

    h1 span {
      color: var(--primary);
    }

    .toolbar {
      display: flex;
      gap: 0.75rem;
    }

    button {
      font-family: inherit;
      padding: 0.6rem 1.2rem;
      border-radius: 8px;
      border: none;
      cursor: pointer;
      font-weight: 600;
      font-size: 0.9rem;
      transition: all 0.2s ease;
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }

    .btn-primary {
      background: var(--primary);
      color: #fff;
    }

    .btn-primary:hover {
      background: var(--primary-hover);
    }

    .btn-danger {
      background: var(--danger-dim);
      color: var(--danger);
      border: 1px solid var(--danger);
    }

    .btn-danger:hover {
      background: var(--danger);
      color: #fff;
    }

    .btn-outline {
      background: transparent;
      border: 1px solid var(--card-border);
      color: var(--fg);
    }

    .btn-outline:hover {
      background: rgba(255, 255, 255, 0.05);
    }

    main {
      max-width: 1400px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: 1fr;
      gap: 2rem;
    }

    @media (min-width: 1024px) {
      main {
        grid-template-columns: 1.2fr 0.8fr;
      }
    }

    .section-title {
      font-size: 1.2rem;
      margin-bottom: 1rem;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    /* Cards Grid */
    .services-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 1.25rem;
      align-content: start;
    }

    .card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      padding: 0.85rem 1rem;
      backdrop-filter: blur(10px);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      transition: border-color 0.15s;
    }

    .card:hover {
      border-color: rgba(99, 102, 241, 0.4);
    }

    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 0.25rem;
    }

    .card-title {
      font-size: 0.95rem;
      font-weight: 700;
    }

    .card-port {
      font-size: 0.7rem;
      background: rgba(255, 255, 255, 0.05);
      padding: 0.15rem 0.4rem;
      border-radius: 4px;
      font-family: monospace;
      color: var(--muted);
    }

    .card-desc {
      font-size: 0.78rem;
      color: var(--muted);
      margin-bottom: 0.75rem;
      line-height: 1.35;
    }

    .card-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid rgba(255, 255, 255, 0.04);
      padding-top: 0.75rem;
      margin-top: auto;
    }

    /* Badges */
    .badge {
      font-size: 0.75rem;
      font-weight: 700;
      padding: 0.25rem 0.6rem;
      border-radius: 6px;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }

    .badge-online {
      background: var(--accent-dim);
      color: var(--accent);
    }

    .badge-offline {
      background: var(--danger-dim);
      color: var(--danger);
    }

    .badge-active {
      background: rgba(99, 102, 241, 0.15);
      color: var(--primary);
      margin-right: 0.4rem;
    }

    .status-group {
      display: flex;
      gap: 0.4rem;
    }

    /* Controls */
    .controls {
      display: flex;
      gap: 0.5rem;
    }

    .btn-circle {
      width: 32px;
      height: 32px;
      padding: 0;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .btn-play {
      background: var(--accent-dim);
      color: var(--accent);
      border: 1px solid var(--accent);
    }

    .btn-play:hover {
      background: var(--accent);
      color: #fff;
    }

    .btn-stop {
      background: var(--danger-dim);
      color: var(--danger);
      border: 1px solid var(--danger);
    }

    .btn-stop:hover {
      background: var(--danger);
      color: #fff;
    }

    .btn-restart {
      background: rgba(99, 102, 241, 0.15);
      color: var(--primary);
      border: 1px solid var(--primary);
    }

    .btn-restart:hover {
      background: var(--primary);
      color: #fff;
    }

    /* Console Logs */
    .console-section {
      display: flex;
      flex-direction: column;
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      padding: 1.5rem;
      height: calc(100vh - 12rem);
      min-height: 450px;
      position: sticky;
      top: 90px;
    }

    .console-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1rem;
      border-bottom: 1px solid var(--card-border);
      padding-bottom: 0.75rem;
    }

    .console-filters {
      display: flex;
      gap: 0.5rem;
      overflow-x: auto;
      padding-bottom: 0.25rem;
    }

    .filter-btn {
      font-size: 0.75rem;
      padding: 0.35rem 0.75rem;
      border-radius: 6px;
    }

    .console-body {
      background: var(--terminal-bg);
      border: 1px solid var(--card-border);
      border-radius: 8px;
      padding: 1rem;
      font-family: 'Consolas', 'Courier New', monospace;
      font-size: 0.85rem;
      color: #e2e8f0;
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }

    .log-row {
      display: flex;
      gap: 0.75rem;
      border-bottom: 1px dashed rgba(255, 255, 255, 0.02);
      padding-bottom: 0.25rem;
      word-break: break-all;
    }

    .log-time {
      color: var(--muted);
      flex-shrink: 0;
    }

    .log-svc {
      font-weight: 700;
      flex-shrink: 0;
    }

    .log-msg {
      flex: 1;
    }

    .log-error {
      color: #f87171;
    }

    /* Service Color Codes */
    .svc-system { color: #f59e0b; }
    .svc-postgres { color: #3b82f6; }
    .svc-redis { color: #ec4899; }
    .svc-minio { color: #14b8a6; }
    .svc-idp-backend { color: #6366f1; }
    .svc-customer-portal { color: #a855f7; }
    .svc-admin-dashboard { color: #06b6d4; }
    .svc-payment-gateway { color: #10b981; }
    .svc-storage-gateway { color: #fb923c; }

    /* Links bar */
    .links-bar {
      margin-bottom: 2rem;
      display: flex;
      gap: 1.5rem;
      font-size: 0.85rem;
      color: var(--muted);
      flex-wrap: wrap;
    }

    .links-bar a {
      color: var(--primary);
      text-decoration: none;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
    }

    .links-bar a:hover {
      text-decoration: underline;
    }
  </style>
</head>
<body>

  <header>
    <div>
      <h1>Backendify <span>Launcher</span></h1>
      <p style="color: var(--muted); font-size: 0.85rem; margin-top: 0.2rem;">Single-Click Microservice Orchestrator Control Panel</p>
    </div>
    <div class="toolbar">
      <button class="btn-outline" onclick="runDockerCompose()">
        <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M12.258 1.222a.5.5 0 0 0-.13-.466c-.347-.323-.974-.23-1.428.21-.497.482-.574 1.135-.574 1.135H9.012s-.077-.653-.574-1.135c-.454-.44-.131-.466-.466-.466a.5.5 0 0 0-.13.047l-1.92 1.428H2.5A1.5 1.5 0 0 0 1 3.5v7A1.5 1.5 0 0 0 2.5 12h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H10.158l2.1-1.278zM2 4h12v6H2V4zm1.5 4.5a.5.5 0 1 1 1 0 .5.5 0 0 1-1 0zm3 0a.5.5 0 1 1 1 0 .5.5 0 0 1-1 0zm3 0a.5.5 0 1 1 1 0 .5.5 0 0 1-1 0zm3 0a.5.5 0 1 1 1 0 .5.5 0 0 1-1 0z"/></svg>
        Docker Compose
      </button>
      <button class="btn-primary" onclick="startAllServices()">
        <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14zm0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16z"/><path d="M6.271 5.055a.5.5 0 0 1 .52.038l3.5 2.5a.5.5 0 0 1 0 .814l-3.5 2.5A.5.5 0 0 1 6 10.5v-5a.5.5 0 0 1 .271-.445z"/></svg>
        Start All Apps
      </button>
      <button class="btn-danger" onclick="stopAllServices()">
        <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14zm0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16z"/><path d="M5 5h6v6H5V5z"/></svg>
        Stop All Apps
      </button>
      <button class="btn-outline" onclick="restartAllServices()" style="border-color: #f59e0b; color: #f59e0b;">
        <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1z"/><path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466z"/></svg>
        Restart All Apps
      </button>
    </div>
  </header>

  <div class="links-bar" style="max-width: 1400px; margin: 0 auto 1.5rem auto;">
    <span>Quick Links:</span>
    <a href="http://localhost:7501" target="_blank">Customer Portal (7501) ↗</a>
    <a href="http://localhost:7500" target="_blank">Admin Dashboard (7500) ↗</a>
    <a href="http://localhost:7503" target="_blank">Music App (7503) ↗</a>
    <a href="http://localhost:8600/api/health" target="_blank">Identity API Health (8600) ↗</a>
    <a href="http://localhost:8601/portal/" target="_blank">API Gateway Portal (8601) ↗</a>
    <a href="http://localhost:9001" target="_blank">MinIO Storage Console (9001) ↗</a>
  </div>

  <main>
    <!-- Services Cards -->
    <div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem; flex-wrap: wrap; gap: 1rem; border-bottom: 1px solid var(--card-border); padding-bottom: 0.5rem;">
        <h3 class="section-title" style="margin-bottom: 0;">Ecosystem Processes</h3>
        <div style="display: flex; gap: 0.4rem;">
          <button class="filter-btn btn-primary" onclick="setServiceCategory('all')" id="cat-all" style="padding: 0.35rem 0.75rem; font-size: 0.75rem; border-radius: 6px;">All</button>
          <button class="filter-btn btn-outline" onclick="setServiceCategory('frontend')" id="cat-frontend" style="padding: 0.35rem 0.75rem; font-size: 0.75rem; border-radius: 6px;">Frontends</button>
          <button class="filter-btn btn-outline" onclick="setServiceCategory('backend')" id="cat-backend" style="padding: 0.35rem 0.75rem; font-size: 0.75rem; border-radius: 6px;">Backends</button>
          <button class="filter-btn btn-outline" onclick="setServiceCategory('database')" id="cat-database" style="padding: 0.35rem 0.75rem; font-size: 0.75rem; border-radius: 6px;">Infra</button>
        </div>
      </div>
      <div class="services-grid" id="services-container">
        <!-- Rendered by JS -->
      </div>
    </div>

    <!-- Live Terminal Output -->
    <div class="console-section">
      <div class="console-header">
        <h3 style="font-size: 1rem; font-weight: 700;">Live Consolidated Logs</h3>
        <button class="btn-outline" style="padding: 0.3rem 0.75rem; font-size: 0.75rem;" onclick="clearConsole()">Clear Logs</button>
      </div>

      <div class="console-filters" id="filters-container">
        <button class="btn-primary filter-btn" onclick="setLogFilter('all')" id="filter-all">All Output</button>
        <!-- Filter buttons will be populated dynamically -->
      </div>

      <div class="console-body" id="console-body">
        <div class="log-row">
          <span class="log-time">[00:00:00]</span>
          <span class="log-svc svc-system">[Launcher]</span>
          <span class="log-msg">Control panel terminal listening. Waiting for service actions...</span>
        </div>
      </div>
      <div style="margin-top: 0.5rem; display: flex; align-items: center; justify-content: space-between; font-size: 0.8rem; color: var(--muted);">
        <label style="display: flex; align-items: center; gap: 0.4rem; cursor: pointer;">
          <input type="checkbox" id="autoscroll-chk" checked> Auto-Scroll logs
        </label>
        <span id="process-count">0 processes running</span>
      </div>
    </div>
  </main>

  <script>
    let services = [];
    let currentFilter = 'all';
    let selectedCategory = 'all';
    let logs = [];

    function setServiceCategory(cat) {
      selectedCategory = cat;
      ['all', 'frontend', 'backend', 'database'].forEach(c => {
        const btn = document.getElementById(\`cat-\${c}\`);
        if (!btn) return;
        if (c === cat) {
          btn.className = 'filter-btn btn-primary';
        } else {
          btn.className = 'filter-btn btn-outline';
        }
      });
      renderServices();
    }

    // Load Services Status
    async function loadStatus() {
      try {
        const res = await fetch('/api/status');
        services = await res.json();
        renderServices();
        renderFilters();
      } catch (err) {
        console.error('Error fetching service status:', err);
      }
    }

    // Render Cards
    function renderServices() {
      const container = document.getElementById('services-container');
      const filtered = services.filter(s => selectedCategory === 'all' || s.type === selectedCategory);
      container.innerHTML = filtered.map(s => {
        const isDb = s.type === 'database';
        
        return \`
          <div class="card">
            <div>
              <div class="card-header">
                <span class="card-title">\${s.name}</span>
                <span class="card-port">Port \${s.port}</span>
              </div>
              <p class="card-desc">\${s.desc}</p>
            </div>
            
            <div class="card-footer">
              <div class="status-group">
                <span class="badge \${s.isPortOpen ? 'badge-online' : 'badge-offline'}">
                  \${s.isPortOpen ? 'Online' : 'Offline'}
                </span>
                \${s.isRunning ? '<span class="badge badge-active">Active</span>' : ''}
              </div>
              
              <div class="controls">
                \${!s.isRunning ? \`
                  <button class="btn-circle btn-play" title="Start Service" onclick="startService('\${s.id}')">
                    <svg width="12" height="12" fill="currentColor" viewBox="0 0 16 16"><path d="M10.804 8 5 4.633v6.734L10.804 8zm.792-.696a.802.802 0 0 1 0 1.392l-6.363 3.692C4.713 12.69 4 12.345 4 11.692V4.308c0-.653.713-.998 1.233-.696l6.363 3.692z"/></svg>
                  </button>
                \` : \`
                  <button class="btn-circle btn-stop" title="Stop Service" onclick="stopService('\${s.id}')">
                    <svg width="12" height="12" fill="currentColor" viewBox="0 0 16 16"><path d="M5 3.5h6A1.5 1.5 0 0 1 12.5 5v6a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 11V5A1.5 1.5 0 0 1 5 3.5z"/></svg>
                  </button>
                  <button class="btn-circle btn-restart" title="Restart Service" onclick="restartService('\${s.id}')">
                    <svg width="12" height="12" fill="currentColor" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1z"/><path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466z"/></svg>
                  </button>
                \`}
              </div>
            </div>
          </div>
        \`;
      }).join('');

      // Update footer status counters
      const activeCount = services.filter(s => s.isRunning).length;
      document.getElementById('process-count').innerText = \`\${activeCount} application(s) running locally\`;
    }

    // Render filter buttons based on categories
    function renderFilters() {
      const container = document.getElementById('filters-container');
      const cats = [
        { id: 'all', name: 'All logs' },
        { id: 'system', name: 'Launcher' },
        { id: 'frontend', name: 'Frontends' },
        { id: 'backend', name: 'Backends' },
        { id: 'database', name: 'Infra' }
      ];
      
      container.innerHTML = cats.map(cat => {
        const active = currentFilter === cat.id ? 'btn-primary' : 'btn-outline';
        return \`<button class="filter-btn \${active}" onclick="setLogFilter('\${cat.id}')">\${cat.name}</button>\`;
      }).join('');
    }

    // Controls
    async function startService(id) {
      await fetch(\`/api/start/\${id}\`);
      setTimeout(loadStatus, 500);
    }

    async function stopService(id) {
      await fetch(\`/api/stop/\${id}\`);
      setTimeout(loadStatus, 500);
    }

    async function restartService(id) {
      await fetch(\`/api/restart/\${id}\`);
      setTimeout(loadStatus, 1200);
    }

    async function startAllServices() {
      await fetch('/api/start-all');
      setTimeout(loadStatus, 800);
    }

    async function stopAllServices() {
      await fetch('/api/stop-all');
      setTimeout(loadStatus, 800);
    }

    async function restartAllServices() {
      await fetch('/api/restart-all');
      setTimeout(loadStatus, 1500);
    }

    async function runDockerCompose() {
      await fetch('/api/docker-up');
      setTimeout(loadStatus, 2000);
    }

    // Logger UI filters
    function setLogFilter(filter) {
      currentFilter = filter;
      renderFilters();
      refreshConsoleUI();
    }

    function clearConsole() {
      logs = [];
      refreshConsoleUI();
    }

    function refreshConsoleUI() {
      const body = document.getElementById('console-body');
      const filtered = logs.filter(log => {
        if (currentFilter === 'all') return true;
        if (currentFilter === 'system') return log.service === 'system';
        const sObj = services.find(s => s.id === log.service);
        return sObj && sObj.type === currentFilter;
      });
      
      body.innerHTML = filtered.map(log => \`
        <div class="log-row">
          <span class="log-time">[\${log.timestamp}]</span>
          <span class="log-svc svc-\${log.service}">[\${log.service.toUpperCase()}]</span>
          <span class="log-msg \${log.isError ? 'log-error' : ''}">\${escapeHtml(log.message)}</span>
        </div>
      \`).join('');
      
      if (document.getElementById('autoscroll-chk').checked) {
        body.scrollTop = body.scrollHeight;
      }
    }

    function escapeHtml(text) {
      return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    // Listen for real-time Server-Sent Events logs stream
    function connectLogsStream() {
      const eventSource = new EventSource('/api/logs-stream');
      eventSource.onmessage = function(event) {
        const log = JSON.parse(event.data);
        logs.push(log);
        if (logs.length > 2000) logs.shift();
        
        // Append dynamic log row if it matches current filter
        if (currentFilter === 'all' || log.service === currentFilter) {
          const body = document.getElementById('console-body');
          const div = document.createElement('div');
          div.className = 'log-row';
          div.innerHTML = \`
            <span class="log-time">[\${log.timestamp}]</span>
            <span class="log-svc svc-\${log.service}">[\${log.service.toUpperCase()}]</span>
            <span class="log-msg \${log.isError ? 'log-error' : ''}">\${escapeHtml(log.message)}</span>
          \`;
          body.appendChild(div);
          
          if (document.getElementById('autoscroll-chk').checked) {
            body.scrollTop = body.scrollHeight;
          }
        }
      };

      eventSource.onerror = function() {
        eventSource.close();
        setTimeout(connectLogsStream, 2000); // retry connection
      };
    }

    // Initial setup
    loadStatus();
    connectLogsStream();
    setInterval(loadStatus, 4000); // Poll status/health indicators every 4s
  </script>
</body>
</html>`;
}
