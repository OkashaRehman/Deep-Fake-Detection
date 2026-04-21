const express = require('express');
const { Queue } = require('bullmq');
const Redis = require('ioredis');

const PORT = process.env.BULL_BOARD_PORT || 4001;
const HOST = process.env.BULL_BOARD_HOST || '0.0.0.0';

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

const app = express();

const imageTasksQueue = new Queue('image-tasks', { connection: redis });
const failedTasksQueue = new Queue('image-tasks-failed', { connection: redis });

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/queues', async (req, res) => {
  try {
    const counts = await imageTasksQueue.getJobCounts();
    const failed = await failedTasksQueue.getJobCounts();
    res.json({
      'image-tasks': counts,
      'image-tasks-failed': failed,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html>
<head>
  <title>Bull Board - Queue Monitor</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f5f5; padding: 20px; }
    .container { max-width: 1200px; margin: 0 auto; }
    h1 { color: #333; margin-bottom: 30px; font-size: 32px; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 20px; margin-bottom: 30px; }
    .card { background: white; padding: 25px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); transition: transform 0.2s; }
    .card:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
    .card h3 { color: #666; font-size: 13px; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 15px; font-weight: 600; }
    .card .value { font-size: 42px; font-weight: 700; color: #222; font-variant-numeric: tabular-nums; }
    .card .subtitle { font-size: 12px; color: #999; margin-top: 8px; }
    .status { padding: 15px; border-radius: 6px; margin-bottom: 20px; font-size: 14px; }
    .status.ok { background: #d4edda; color: #155724; border-left: 4px solid #28a745; }
    .info-box { background: white; padding: 25px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-top: 20px; }
    .info-box h3 { margin-bottom: 15px; color: #333; }
    .info-box p { margin: 8px 0; color: #555; font-size: 14px; }
    .info-box a { color: #0066cc; text-decoration: none; }
    .info-box a:hover { text-decoration: underline; }
    .queue-name { color: #0066cc; font-weight: 600; font-family: 'Courier New', monospace; }
    .loading { color: #999; font-size: 14px; }
  </style>
</head>
<body>
  <div class="container">
    <h1>🚀 Bull Board - Queue Monitor</h1>
    <div class="status ok">✓ Connected to Redis at ${process.env.REDIS_HOST}:${process.env.REDIS_PORT}</div>
    
    <div class="stats">
      <div class="card">
        <h3>Image Tasks - Queued</h3>
        <div class="value" id="queued">-</div>
        <div class="subtitle" id="queuedSub">loading...</div>
      </div>
      <div class="card">
        <h3>Image Tasks - Processing</h3>
        <div class="value" id="processing">-</div>
        <div class="subtitle" id="processingSub">loading...</div>
      </div>
      <div class="card">
        <h3>Image Tasks - Completed</h3>
        <div class="value" id="completed">-</div>
        <div class="subtitle" id="completedSub">loading...</div>
      </div>
      <div class="card">
        <h3>Image Tasks - Failed</h3>
        <div class="value" id="failed">-</div>
        <div class="subtitle" id="failedSub">loading...</div>
      </div>
    </div>
    
    <div class="info-box">
      <h3>System Information</h3>
      <p><strong>Frontend:</strong> <a href="http://localhost:3000" target="_blank">http://localhost:3000</a></p>
      <p><strong>API Server:</strong> <a href="http://localhost:4000" target="_blank">http://localhost:4000</a></p>
      <p><strong>Redis:</strong> ${process.env.REDIS_HOST}:${process.env.REDIS_PORT}</p>
      <p><strong>Auto-refresh:</strong> Every 5 seconds</p>
      <p id="lastUpdate" style="margin-top: 15px; font-size: 12px; color: #999;"></p>
    </div>
  </div>

  <script>
    async function updateStats() {
      try {
        const res = await fetch('/api/queues');
        const data = await res.json();
        
        const tasks = data['image-tasks'] || {};
        const failed = data['image-tasks-failed'] || {};
        
        document.getElementById('queued').textContent = tasks.waiting || 0;
        document.getElementById('queuedSub').textContent = tasks.waiting ? 'waiting to process' : 'no tasks';
        
        document.getElementById('processing').textContent = tasks.active || 0;
        document.getElementById('processingSub').textContent = tasks.active ? 'currently processing' : 'idle';
        
        document.getElementById('completed').textContent = tasks.completed || 0;
        document.getElementById('completedSub').textContent = tasks.completed ? 'successfully processed' : 'none yet';
        
        document.getElementById('failed').textContent = failed.failed || 0;
        document.getElementById('failedSub').textContent = failed.failed ? 'need attention' : 'all good';
        
        const now = new Date().toLocaleTimeString();
        document.getElementById('lastUpdate').textContent = 'Last updated: ' + now;
      } catch (error) {
        console.error('Error fetching stats:', error);
        document.getElementById('queued').textContent = 'ERROR';
        document.getElementById('lastUpdate').textContent = 'Error connecting to API';
      }
    }
    
    // Update immediately and then every 5 seconds
    updateStats();
    setInterval(updateStats, 5000);
  </script>
</body>
</html>`);
});

app.listen(PORT, HOST, () => {
  console.log(`Bull Board running at http://${HOST}:${PORT}`);
  console.log(`Connected to Redis at ${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`);
});
