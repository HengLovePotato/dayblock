/**
 * Guards against drift between prisma/schema.prisma (which types the client) and the hand-written
 * SQL migrations (which build the database): every model field must exist as a column with the
 * same nullability and a compatible type, every column must be known to Prisma, and enum values
 * must match. Also exercises the constraints that the hand-written SQL adds.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { resetDatabase, sql } from './helpers.js';

interface Field {
  column: string;
  type: string;
  optional: boolean;
  list: boolean;
  dbType: string | null;
}

const schemaPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../prisma/schema.prisma',
);
const schema = readFileSync(schemaPath, 'utf8');

function parseEnums(): Map<string, { dbName: string; values: string[] }> {
  const enums = new Map<string, { dbName: string; values: string[] }>();
  for (const [, name, body] of schema.matchAll(/^enum (\w+) \{([\s\S]*?)^\}/gm)) {
    const lines = body!
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('//') && !l.startsWith('///'));
    const map = lines.find((l) => l.startsWith('@@map'));
    enums.set(name!, {
      dbName: map ? map.match(/"(.+)"/)![1]! : name!,
      values: lines.filter((l) => !l.startsWith('@@')),
    });
  }
  return enums;
}

function parseModels(enumNames: Set<string>): Map<string, Field[]> {
  const models = new Map<string, Field[]>();
  const scalar = new Set(['String', 'Int', 'Decimal', 'DateTime', 'Boolean', ...enumNames]);
  for (const [, name, body] of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const lines = body!.split('\n').map((l) => l.trim());
    const table = lines.find((l) => l.startsWith('@@map'))?.match(/"(.+)"/)?.[1] ?? name!;
    const fields: Field[] = [];
    for (const line of lines) {
      const m = line.match(/^(\w+)\s+(\w+)(\[\])?(\?)?(.*)$/);
      if (!m || line.startsWith('@@') || !scalar.has(m[2]!)) continue;
      const attrs = m[5] ?? '';
      fields.push({
        column: attrs.match(/@map\("(.+?)"\)/)?.[1] ?? m[1]!,
        type: m[2]!,
        list: Boolean(m[3]),
        optional: Boolean(m[4]),
        dbType: attrs.match(/@db\.(\w+)/)?.[1] ?? null,
      });
    }
    models.set(table, fields);
  }
  return models;
}

function expectedDataType(field: Field, enumNames: Set<string>): string {
  if (field.list) return 'ARRAY';
  if (enumNames.has(field.type)) return 'USER-DEFINED';
  switch (field.type) {
    case 'String':
      return field.dbType === 'Uuid' ? 'uuid' : 'text';
    case 'Int':
      return 'integer';
    case 'Decimal':
      return 'numeric';
    case 'Boolean':
      return 'boolean';
    case 'DateTime':
      return field.dbType === 'Date' ? 'date' : 'timestamp with time zone';
    default:
      throw new Error(`Unhandled Prisma type ${field.type}`);
  }
}

const enums = parseEnums();
const enumNames = new Set(enums.keys());
const models = parseModels(enumNames);

describe('schema drift', () => {
  it('parses the Prisma schema', () => {
    expect([...models.keys()].sort()).toEqual(['areas', 'blocks', 'sessions', 'tasks', 'users']);
  });

  it('has exactly the tables Prisma knows about', async () => {
    const rows = await sql<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name <> '_prisma_migrations'`,
    );
    expect(rows.map((r) => r.table_name).sort()).toEqual([...models.keys()].sort());
  });

  for (const [table, fields] of models) {
    it(`matches columns, types and nullability of ${table}`, async () => {
      const rows = await sql<{ column_name: string; data_type: string; is_nullable: string }>(
        `SELECT column_name, data_type, is_nullable FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1`,
        [table],
      );
      const actual = Object.fromEntries(
        rows.map((r) => [r.column_name, { type: r.data_type, nullable: r.is_nullable === 'YES' }]),
      );
      const expected = Object.fromEntries(
        fields.map((f) => [
          f.column,
          { type: expectedDataType(f, enumNames), nullable: f.optional },
        ]),
      );
      expect(actual).toEqual(expected);
    });
  }

  it('has the same enum values', async () => {
    for (const { dbName, values } of enums.values()) {
      const rows = await sql<{ label: string }>(
        `SELECT e.enumlabel AS label FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
          WHERE t.typname = $1 ORDER BY e.enumsortorder`,
        [dbName],
      );
      expect(rows.map((r) => r.label)).toEqual(values);
    }
  });

  it('has the CHECK constraints the domain relies on', async () => {
    const rows = await sql<{ conname: string }>(
      `SELECT conname FROM pg_constraint WHERE contype = 'c'`,
    );
    expect(rows.map((r) => r.conname)).toEqual(
      expect.arrayContaining([
        'users_workday_window',
        'users_chunk_range',
        'areas_color_palette',
        'tasks_estimate_range',
        'tasks_closed_at_matches_status',
        'blocks_minutes_range',
        'blocks_kind_fields',
        'blocks_kind_status',
        'blocks_done_has_actual',
      ]),
    );
  });

  describe('blocks constraints', () => {
    let userId: string;
    const insert = (start: number, end: number, extra = '') =>
      `INSERT INTO blocks (id, user_id, day, start_minute, end_minute, kind, title, updated_at${extra ? ', status' : ''})
       VALUES (gen_random_uuid(), '${userId}', '2030-01-01', ${start}, ${end}, 'EVENT', 'x', now()${extra ? `, '${extra}'` : ''})`;

    beforeAll(async () => {
      await resetDatabase();
      const [row] = await sql<{ id: string }>(
        `INSERT INTO users (id, email, password_hash, display_name, updated_at)
         VALUES (gen_random_uuid(), 'schema@example.com', 'x', 'Schema', now()) RETURNING id`,
      );
      userId = row!.id;
    });

    it('rejects overlapping live blocks with the exclusion constraint', async () => {
      await sql(insert(600, 660));
      await expect(sql(insert(630, 700))).rejects.toThrow(/blocks_no_overlap/);
      await sql(insert(660, 700)); // touching is fine
      await sql(insert(630, 700, 'SKIPPED')); // skipped blocks do not count
    });

    it('checks the exclusion constraint at commit, so blocks can be shuffled in one transaction', async () => {
      await expect(sql(`BEGIN; ${insert(800, 860)}; ${insert(830, 900)}; COMMIT;`)).rejects.toThrow(
        /blocks_no_overlap/,
      );
      await sql(
        `BEGIN; ${insert(1000, 1060)}; ${insert(1030, 1100)};
         UPDATE blocks SET start_minute = 1060 WHERE start_minute = 1030 AND user_id = '${userId}';
         COMMIT;`,
      );
    });

    it('allows one running block per user', async () => {
      const task = await sql<{ id: string }>(
        `INSERT INTO tasks (id, user_id, title, estimate_minutes, updated_at)
         VALUES (gen_random_uuid(), '${userId}', 't', 30, now()) RETURNING id`,
      );
      const active = (start: number) =>
        sql(
          `INSERT INTO blocks (id, user_id, day, start_minute, end_minute, kind, task_id, status, started_at, updated_at)
           VALUES (gen_random_uuid(), '${userId}', '2030-01-02', ${start}, ${start + 30}, 'TASK', '${task[0]!.id}', 'ACTIVE', now(), now())`,
        );
      await active(0);
      await expect(active(100)).rejects.toThrow(/blocks_one_active_per_user/);
    });

    it('rejects blocks shorter than five minutes or outside the day', async () => {
      await expect(sql(insert(100, 103))).rejects.toThrow(/blocks_minutes_range/);
      await expect(sql(insert(1430, 1445))).rejects.toThrow(/blocks_minutes_range/);
    });
  });
});
