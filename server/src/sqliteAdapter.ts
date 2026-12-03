import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import {
  ColumnTypeEnum,
  DriverAdapterError,
  type ArgType,
  type ColumnType,
  type ConnectionInfo,
  type IsolationLevel,
  type SqlDriverAdapter,
  type SqlDriverAdapterFactory,
  type SqlQuery,
  type SqlResultSet,
  type Transaction,
} from '@prisma/driver-adapter-utils';

function mapJsValueToSqlite(val: unknown, argType?: ArgType): SQLInputValue {
  if (val === null || val === undefined) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (val instanceof Date) return val.toISOString();
  if (argType?.scalarType === 'datetime' && typeof val === 'string') {
    return val;
  }
  if (typeof val === 'bigint') return Number(val);
  if (val instanceof Uint8Array) return val;
  if (typeof val === 'number' || typeof val === 'string') return val;
  return JSON.stringify(val);
}

function inferColumnType(value: unknown, colName: string): ColumnType {
  if (value === null || value === undefined) return ColumnTypeEnum.Text;
  if (typeof value === 'number') {
    return Number.isInteger(value) ? ColumnTypeEnum.Int32 : ColumnTypeEnum.Double;
  }
  if (typeof value === 'bigint') return ColumnTypeEnum.Int64;
  if (value instanceof Uint8Array) return ColumnTypeEnum.Bytes;
  if (typeof value === 'string') {
    if (
      colName.endsWith('At') ||
      colName === 'lotStartedAt' ||
      colName === 'lotEndsAt' ||
      colName === 'serverTimestamp'
    ) {
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) {
        return ColumnTypeEnum.DateTime;
      }
    }
    return ColumnTypeEnum.Text;
  }
  return ColumnTypeEnum.Text;
}

class NodeSqliteQueryable {
  constructor(protected readonly db: DatabaseSync) {}

  readonly provider = 'sqlite' as const;
  readonly adapterName = 'node-sqlite-adapter';

  protected prepareArgs(query: SqlQuery): SQLInputValue[] {
    return query.args.map((arg, idx) => mapJsValueToSqlite(arg, query.argTypes[idx]));
  }

  async queryRaw(query: SqlQuery): Promise<SqlResultSet> {
    try {
      const stmt = this.db.prepare(query.sql);
      const args = this.prepareArgs(query);
      const rawRows = stmt.all(...args) as Array<Record<string, unknown>>;
      const cols = stmt.columns();
      const columnNames = cols.map((c) => c.name);

      if (rawRows.length === 0) {
        return {
          columnNames,
          columnTypes: columnNames.map(() => ColumnTypeEnum.Text),
          rows: [],
        };
      }

      const columnTypes = columnNames.map((name) => {
        for (const row of rawRows) {
          if (row[name] !== null && row[name] !== undefined) {
            return inferColumnType(row[name], name);
          }
        }
        return ColumnTypeEnum.Text;
      });

      const rows = rawRows.map((row) =>
        columnNames.map((name, idx) => {
          const v = row[name];
          if (v === undefined) return null;
          if (columnTypes[idx] === ColumnTypeEnum.DateTime && typeof v === 'number') {
            return new Date(v).toISOString();
          }
          return v;
        })
      );

      return {
        columnNames,
        columnTypes,
        rows,
      };
    } catch (error) {
      this.rethrowMappedError(error);
    }
  }

  async executeRaw(query: SqlQuery): Promise<number> {
    try {
      const stmt = this.db.prepare(query.sql);
      const args = this.prepareArgs(query);
      const info = stmt.run(...args);
      return Number(info.changes ?? 0);
    } catch (error) {
      this.rethrowMappedError(error);
    }
  }

  protected rethrowMappedError(error: unknown): never {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('UNIQUE constraint failed')) {
      const match = msg.match(/UNIQUE constraint failed: (.+)/);
      const fields = match
        ? match[1].split(',').map((s) => s.trim().split('.').pop() || s.trim())
        : [];
      throw new DriverAdapterError({
        kind: 'UniqueConstraintViolation',
        constraint: { fields },
        originalMessage: msg,
      });
    }
    throw new DriverAdapterError({
      kind: 'sqlite',
      extendedCode: 1,
      message: msg,
      originalMessage: msg,
    });
  }
}

class NodeSqliteTransaction extends NodeSqliteQueryable implements Transaction {
  readonly options = { usePhantomQuery: false };
  private active = true;

  override async executeRaw(query: SqlQuery): Promise<number> {
    const upper = query.sql.trim().toUpperCase();
    if (upper === 'COMMIT' || upper === 'COMMIT TRANSACTION') {
      if (this.active) {
        this.active = false;
        this.db.exec('COMMIT');
      }
      return 0;
    }
    if (upper === 'ROLLBACK' || upper === 'ROLLBACK TRANSACTION') {
      if (this.active) {
        this.active = false;
        this.db.exec('ROLLBACK');
      }
      return 0;
    }
    return super.executeRaw(query);
  }

  async commit(): Promise<void> {
    if (this.active) {
      this.active = false;
      this.db.exec('COMMIT');
    }
  }

  async rollback(): Promise<void> {
    if (this.active) {
      this.active = false;
      this.db.exec('ROLLBACK');
    }
  }
}

class NodeSqliteAdapter extends NodeSqliteQueryable implements SqlDriverAdapter {
  async executeScript(script: string): Promise<void> {
    this.db.exec(script);
  }

  async startTransaction(_isolationLevel?: IsolationLevel): Promise<Transaction> {
    this.db.exec('BEGIN IMMEDIATE');
    return new NodeSqliteTransaction(this.db);
  }

  getConnectionInfo(): ConnectionInfo {
    return {
      supportsRelationJoins: false,
      maxBindValues: 999,
    };
  }

  async dispose(): Promise<void> {
    this.db.close();
  }
}

export class PrismaNodeSqliteAdapterFactory implements SqlDriverAdapterFactory {
  readonly provider = 'sqlite' as const;
  readonly adapterName = 'node-sqlite-adapter';
  private db: DatabaseSync | null = null;

  constructor(private readonly dbPath: string) {}

  async connect(): Promise<SqlDriverAdapter> {
    if (!this.db) {
      this.db = new DatabaseSync(this.dbPath);
      this.db.exec('PRAGMA journal_mode = WAL;');
      this.db.exec('PRAGMA foreign_keys = ON;');
      this.db.exec('PRAGMA busy_timeout = 5000;');
    }
    return new NodeSqliteAdapter(this.db);
  }
}
