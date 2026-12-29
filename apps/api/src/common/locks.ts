import type { Db } from '../prisma/prisma.service.js';

/**
 * Serialises writes to one user's day inside a transaction (released at commit). Planning,
 * reflowing and placing blocks all read the day, decide, then write: without the lock two requests
 * could both see the same free slot. The exclusion constraint is the last line of defence.
 */
export async function lockDay(tx: Db, userId: string, day: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`day:${userId}:${day}`}, 0))`;
}

/** Serialises a user's timer actions (only one block may be running). */
export async function lockUser(tx: Db, userId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`user:${userId}`}, 0))`;
}
