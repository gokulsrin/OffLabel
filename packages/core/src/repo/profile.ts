import type { Database } from '../db/connection.js';
import type { Profile, UpsertProfile } from '../schema/profile.js';

function deserialize(row: Record<string, unknown>): Profile {
  return {
    ...row,
    data: row.data != null ? JSON.parse(row.data as string) : null,
  } as Profile;
}

export function getProfile(db: Database): Profile | null {
  const row = db.prepare("SELECT * FROM profile WHERE id = 'default'").get() as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  return deserialize(row);
}

export function upsertProfile(db: Database, data: UpsertProfile): Profile {
  const updated_at = new Date().toISOString();
  const jsonData = data.data != null ? JSON.stringify(data.data) : null;

  db.prepare(
    `INSERT INTO profile (id, date_of_birth, sex, height_cm, blood_type, ethnicity, data, updated_at)
     VALUES ('default', ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       date_of_birth = excluded.date_of_birth,
       sex = excluded.sex,
       height_cm = excluded.height_cm,
       blood_type = excluded.blood_type,
       ethnicity = excluded.ethnicity,
       data = excluded.data,
       updated_at = excluded.updated_at`,
  ).run(
    data.date_of_birth ?? null,
    data.sex ?? null,
    data.height_cm ?? null,
    data.blood_type ?? null,
    data.ethnicity ?? null,
    jsonData,
    updated_at,
  );

  return getProfile(db)!;
}

export function updateProfile(db: Database, partial: Partial<UpsertProfile>): Profile {
  const current = getProfile(db);
  const merged: UpsertProfile = {
    date_of_birth: partial.date_of_birth ?? current?.date_of_birth ?? null,
    sex: partial.sex ?? current?.sex ?? null,
    height_cm: partial.height_cm ?? current?.height_cm ?? null,
    blood_type: partial.blood_type ?? current?.blood_type ?? null,
    ethnicity: partial.ethnicity ?? current?.ethnicity ?? null,
    data: partial.data ?? current?.data ?? null,
  };
  return upsertProfile(db, merged);
}
