import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db

// SQLite is shared between Next.js and the socket service: enable WAL + busy timeout.
try {
  await db.$queryRawUnsafe('PRAGMA journal_mode=WAL;')
  await db.$queryRawUnsafe('PRAGMA busy_timeout=5000;')
} catch {
  // ignore
}
