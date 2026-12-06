import './config/dns.js';
import http from 'http';
import mongoose from 'mongoose';
import app from './app.js';
import { connectDB } from './config/db.js';
import { env, validateEnv } from './config/env.js';
import { getIO, initSocket } from './socket/index.js';
import { clearAllQuizTimers } from './utils/quizTimer.js';

let serverInstance;
let isShuttingDown = false;

async function startServer() {
  try {
    validateEnv();
    await connectDB();

    serverInstance = http.createServer(app);
    initSocket(serverInstance);

    serverInstance.listen(env.port, () => {
      console.log(`Pulse API & Socket server listening on port ${env.port} (${env.nodeEnv})`);
    });
  } catch (error) {
    console.error('Failed to start Pulse API server:', error.message);
    process.exit(1);
  }
}

async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`Received ${signal}. Shutting down gracefully...`);

  clearAllQuizTimers();

  const forceExitTimer = setTimeout(() => {
    console.error('Forced shutdown after graceful timeout.');
    process.exit(exitCode || 1);
  }, 10_000);
  forceExitTimer.unref();

  try {
    const io = getIO();
    if (io) {
      await new Promise((resolve) => io.close(() => resolve()));
    }

    if (serverInstance && serverInstance.listening) {
      await new Promise((resolve) => serverInstance.close(() => resolve()));
    }

    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }

    clearTimeout(forceExitTimer);
    process.exit(exitCode);
  } catch (error) {
    console.error('Error during graceful shutdown:', error.message);
    clearTimeout(forceExitTimer);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT', 0));
process.on('SIGTERM', () => shutdown('SIGTERM', 0));
process.on('unhandledRejection', (reason) => {
  const message = reason instanceof Error ? reason.message : 'Unknown promise rejection';
  console.error('Unhandled Promise Rejection:', message);
  shutdown('unhandledRejection', 1);
});
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error.message);
  shutdown('uncaughtException', 1);
});

startServer();
