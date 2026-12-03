import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from './generated/prisma/client.js';
import { PrismaNodeSqliteAdapterFactory } from './sqliteAdapter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbUrl = process.env.DATABASE_URL || 'file:./dev.db';
const rawFile = dbUrl.startsWith('file:') ? dbUrl.slice(5) : dbUrl;
const relativeFile = rawFile.replace(/^\.\//, '');

const resolvedDbPath = path.isAbsolute(rawFile)
  ? rawFile
  : (() => {
      const candidatePaths = [
        path.resolve(__dirname, '../prisma', relativeFile),
        path.resolve(__dirname, '../../../prisma', relativeFile),
        path.resolve(process.cwd(), 'prisma', relativeFile),
        path.resolve(process.cwd(), 'server/prisma', relativeFile),
      ];
      return (
        candidatePaths.find((p) => fs.existsSync(p)) ??
        candidatePaths.find((p) => fs.existsSync(path.dirname(p))) ??
        candidatePaths[0]
      );
    })();

const adapter = new PrismaNodeSqliteAdapterFactory(resolvedDbPath);

export const prisma = new PrismaClient({ adapter });
