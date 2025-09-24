// stress-test-cluster.js
const cluster = require("cluster");
const os = require("os");
const WebSocket = require("ws");
require("dotenv").config();

const WSS_URL = process.env.WSS_URL || "ws://wss-alb-1606433864.ap-south-1.elb.amazonaws.com/ws";
const NUM_CLIENTS = parseInt(process.env.NUM_CLIENTS) || 50000;
const MESSAGE_INTERVAL_MS = parseInt(process.env.MESSAGE_INTERVAL_MS) || 1000;
const STRESS_TEST_DURATION_SEC = parseInt(process.env.STRESS_TEST_DURATION_SEC) || 300;

function log(message) {
  const logEntry = `${new Date().toISOString()} - ${message}`;
  console.log(logEntry);
}

function createClient(id, stopSendingAt) {
  const ws = new WebSocket(`${WSS_URL}?userId=${id}`);

  ws.on("open", () => {
    log(`Client ${id} connected`);

    const sendInterval = setInterval(() => {
      if (Date.now() >= stopSendingAt) {
        clearInterval(sendInterval);
        ws.close();
        return;
      }

      const randomUser = String(Math.floor(Math.random() * NUM_CLIENTS) + 1);
      const message = JSON.stringify({
        type: "chat_message",
        payload: `hello from user ${id}`,
        senderId: id,
        receiverId: randomUser,
      });

      ws.send(message);
    }, Math.random() * MESSAGE_INTERVAL_MS);
  });

  ws.on("message", (data) => {
    try {
      const msg = JSON.parse(data);
      if (msg.timestamp) {
        const latency = Math.abs(new Date() - new Date(msg.timestamp));
        const latencyReport = JSON.stringify({ type: "latency_report", payload: latency });
        ws.send(latencyReport);
      }
    } catch (err) {
      log(`Client ${id} failed to parse message: ${err.message}`);
    }
  });

  ws.on("close", () => log(`Client ${id} disconnected`));
  ws.on("error", (err) => log(`Client ${id} error: ${err.message}`));

  return ws;
}

if (cluster.isMaster) {
  const numCPUs = os.cpus().length;
  log(`Master process running. Spawning ${numCPUs} workers...`);

  for (let i = 0; i < numCPUs; i++) {
    cluster.fork({ WORKER_ID: i, NUM_WORKERS: numCPUs });
  }

  cluster.on("exit", (worker) => {
    log(`Worker ${worker.process.pid} died. Respawning...`);
    cluster.fork({ WORKER_ID: worker.id - 1, NUM_WORKERS: numCPUs });
  });
  
} else {
  const workerId = parseInt(process.env.WORKER_ID);
  const numWorkers = parseInt(process.env.NUM_WORKERS);

  const clientsPerWorker = Math.ceil(NUM_CLIENTS / numWorkers);
  const startId = workerId * clientsPerWorker + 1;
  const endId = Math.min(startId + clientsPerWorker - 1, NUM_CLIENTS);

  log(`Worker ${workerId} starting clients ${startId} to ${endId}...`);

  const stopSendingAt = Date.now() + STRESS_TEST_DURATION_SEC * 1000;
  const clients = [];

  for (let i = startId; i <= endId; i++) {
    clients.push(createClient(String(i), stopSendingAt));
  }

  process.on("SIGINT", () => {
    log(`Worker ${workerId} shutting down all clients...`);
    clients.forEach((c) => c.close());
    process.exit();
  });
}
