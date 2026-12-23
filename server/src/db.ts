import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';

// One fixed folder for the in-memory DB. `tsx watch` kills the process on every
// restart without running cleanup, so the default random temp dirs (~200 MB each)
// piled up in %TEMP%. Wiping and reusing this folder keeps only one copy on disk.
const MEMORY_DB_PATH = path.resolve(process.cwd(), '.mongo-mem');

/** True while a mongod still runs on the folder (its PID is in mongod.lock, which is emptied on a clean stop). */
function memoryDbInUse() {
  try {
    const pid = Number(readFileSync(path.join(MEMORY_DB_PATH, 'mongod.lock'), 'utf8').trim());
    if (!pid) return false;
    process.kill(pid, 0); // only checks that the process exists
    return true;
  } catch (e) {
    const { code } = e as NodeJS.ErrnoException;
    return code !== 'ENOENT' && code !== 'ESRCH';
  }
}

async function resetMemoryDbDir(): Promise<string | undefined> {
  // After a restart the old mongod needs a moment to exit. If it stays, another server is using the folder:
  // wiping it would corrupt that server's data, so take a temp dir instead.
  for (let i = 0; memoryDbInUse(); i++) {
    if (i === 20) return undefined;
    await new Promise((r) => setTimeout(r, 250));
  }
  try {
    rmSync(MEMORY_DB_PATH, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    mkdirSync(MEMORY_DB_PATH, { recursive: true });
    return MEMORY_DB_PATH;
  } catch {
    // Still locked by a dying mongod: fall back to a temp dir that cleans itself on stop.
    return undefined;
  }
}

let memoryServer: { stop: () => Promise<boolean> } | null = null;

/**
 * Connects to MONGODB_URI. If it is not set, starts an in-memory MongoDB so the
 * app can be tried before an Atlas cluster exists (data is lost on restart).
 * Returns true when the in-memory fallback is used.
 */
export async function connectDb(): Promise<boolean> {
  let uri = process.env.MONGODB_URI;
  let inMemory = false;
  if (!uri) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const dbPath = await resetMemoryDbDir();
    const server = await MongoMemoryServer.create(dbPath ? { instance: { dbPath } } : undefined);
    memoryServer = server;
    uri = server.getUri('foodsave');
    inMemory = true;
    console.warn('⚠️  MONGODB_URI chưa được đặt — đang dùng MongoDB trong bộ nhớ (mất dữ liệu khi tắt server).');
    console.log(`🧭 Mở bằng MongoDB Compass: ${uri}`);
  }
  await mongoose.connect(uri);
  console.log(`✅ Đã kết nối MongoDB (${inMemory ? 'in-memory' : mongoose.connection.host})`);
  return inMemory;
}

export async function disconnectDb() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}
