import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDB() {
  if (!env.mongoUri) {
    throw new Error('Database connection aborted: MONGO_URI is not configured.');
  }

  mongoose.set('strictQuery', true);

  let hasExplicitDb = false;
  try {
    const parsedUrl = new URL(env.mongoUri);
    hasExplicitDb = Boolean(parsedUrl.pathname && parsedUrl.pathname !== '/');
  } catch {
    hasExplicitDb = false;
  }

  const connection = await mongoose.connect(env.mongoUri, {
    serverSelectionTimeoutMS: 8000,
    ...(hasExplicitDb ? {} : { dbName: process.env.MONGO_DB_NAME?.trim() || 'pulse' }),
  });

  console.log(
    `MongoDB connected (host: ${connection.connection.host}, db: ${connection.connection.name})`,
  );

  return connection;
}

export function getDatabaseStatus() {
  const readyStateMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  return readyStateMap[mongoose.connection.readyState] || 'unknown';
}
