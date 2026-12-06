import '../config/dns.js';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { validateEnv } from '../config/env.js';
import User from '../models/User.js';

function parseCliArgs(argv) {
  const parsed = {};
  for (const arg of argv) {
    if (arg.startsWith('--email=')) parsed.email = arg.slice(8);
    if (arg.startsWith('--password=')) parsed.password = arg.slice(11);
    if (arg.startsWith('--name=')) parsed.name = arg.slice(7);
  }
  return parsed;
}

async function seedAdmin() {
  const cli = parseCliArgs(process.argv.slice(2));
  const email = (cli.email || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = cli.password || process.env.ADMIN_PASSWORD || '';
  const name = (cli.name || process.env.ADMIN_NAME || 'Pulse Administrator').trim();

  if (!email || !password) {
    console.error(
      'Missing admin credentials. Provide ADMIN_EMAIL and ADMIN_PASSWORD env vars or --email= and --password= flags.',
    );
    process.exit(1);
  }

  if (password.length < 10) {
    console.error('Admin password must be at least 10 characters long.');
    process.exit(1);
  }

  try {
    validateEnv();
    await connectDB();

    const existing = await User.findOne({ email }).select('+password');
    if (existing) {
      existing.name = name;
      existing.password = password;
      existing.role = 'admin';
      existing.isActive = true;
      await existing.save();
      console.log(`Updated existing admin user for ${email}.`);
    } else {
      await User.create({
        name,
        email,
        password,
        role: 'admin',
        isActive: true,
      });
      console.log(`Created admin user for ${email}.`);
    }
  } catch (error) {
    console.error('Admin seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

seedAdmin();
