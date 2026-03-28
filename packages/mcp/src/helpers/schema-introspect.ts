import type { Database } from '@offlabel/core';

interface ColumnInfo {
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

interface TableSchema {
  name: string;
  type: string;
  columns: ColumnInfo[];
  indexes: string[];
}

export function getFullSchema(db: Database): { tables: TableSchema[] } {
  const tables = db
    .prepare(
      `SELECT name, type FROM sqlite_master
       WHERE (type = 'table' OR type = 'view')
         AND name NOT LIKE 'sqlite_%'
       ORDER BY name`,
    )
    .all() as Array<{ name: string; type: string }>;

  return {
    tables: tables.map((t) => {
      const columns = db.pragma(`table_info(${t.name})`) as ColumnInfo[];

      const indexRows = db.pragma(`index_list(${t.name})`) as Array<{ name: string }>;
      const indexes = indexRows.map((i) => i.name);

      return {
        name: t.name,
        type: t.type,
        columns,
        indexes,
      };
    }),
  };
}
