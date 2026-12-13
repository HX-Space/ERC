import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { query, withTransaction } from "@/lib/db";
import type { UserRecord, UserRole } from "@/types";

type UserRow = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  manager_code: string | null;
  is_active: boolean;
  created_at: Date;
};

function mapUser(row: UserRow): UserRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    managerCode: row.manager_code,
    isActive: row.is_active,
    createdAt: row.created_at.toISOString(),
  };
}

export async function listUsers(): Promise<UserRecord[]> {
  const result = await query<UserRow>(
    `SELECT id, email, name, role, manager_code, is_active, created_at
     FROM employee_relations_users ORDER BY created_at ASC`,
  );
  return result.rows.map(mapUser);
}

export async function updateUserRole(
  id: string,
  role: UserRole,
  managerCode: string | null,
): Promise<UserRecord> {
  const result = await query<UserRow>(
    `UPDATE employee_relations_users
     SET role = $2, manager_code = $3, updated_at = NOW()
     WHERE id = $1
     RETURNING id, email, name, role, manager_code, is_active, created_at`,
    [id, role, managerCode],
  );
  return mapUser(result.rows[0]);
}

export async function setUserActive(
  id: string,
  isActive: boolean,
): Promise<UserRecord> {
  const result = await query<UserRow>(
    `UPDATE employee_relations_users SET is_active = $2, updated_at = NOW()
     WHERE id = $1
     RETURNING id, email, name, role, manager_code, is_active, created_at`,
    [id, isActive],
  );
  return mapUser(result.rows[0]);
}

/* ---------- Users that come from HRX ERP ---------- */

export interface HrxUserInput {
  employeeCode: string;
  email: string;
  name: string;
  role: UserRole;
  roleName: string | null;
  managerCode: string | null;
  permissions: string[];
  active: boolean;
}

/**
 * Creates or updates the ERC account for an HRX employee (matched by employee code, then
 * email) and stores the role and permissions HRX granted. HRX accounts have no usable ERC
 * password: they can only sign in through HRX. Returns the ERC user id.
 */
export async function upsertHrxUser(input: HrxUserInput): Promise<string> {
  return withTransaction(async (client) => {
    const found = await client.query<{ id: string }>(
      `SELECT u.id FROM employee_relations_users u
         LEFT JOIN employee_relations_user_hrx h ON h.user_id = u.id
        WHERE h.employee_code = $1 OR (h.user_id IS NULL AND lower(u.email) = lower($2))
        ORDER BY (h.employee_code = $1) DESC NULLS LAST
        LIMIT 1`,
      [input.employeeCode, input.email],
    );
    let id = found.rows[0]?.id;
    if (id) {
      await client.query(
        `UPDATE employee_relations_users
            SET name = $2, role = $3, manager_code = $4, is_active = $5, updated_at = NOW(),
                email = CASE WHEN EXISTS (SELECT 1 FROM employee_relations_users o
                                           WHERE lower(o.email) = lower($6) AND o.id <> $1)
                             THEN email ELSE lower($6) END
          WHERE id = $1`,
        [id, input.name, input.role, input.managerCode, input.active, input.email],
      );
    } else {
      const unusable = await bcrypt.hash(randomBytes(32).toString("hex"), 10);
      const r = await client.query<{ id: string }>(
        `INSERT INTO employee_relations_users (email, name, password_hash, role, manager_code, is_active)
         VALUES (lower($1), $2, $3, $4, $5, $6) RETURNING id`,
        [input.email, input.name, unusable, input.role, input.managerCode, input.active],
      );
      id = r.rows[0].id;
    }
    await client.query(
      `INSERT INTO employee_relations_user_hrx (user_id, employee_code, role_name, permissions, synced_at)
       VALUES ($1, $2, $3, $4::jsonb, NOW())
       ON CONFLICT (user_id) DO UPDATE SET employee_code = EXCLUDED.employee_code, role_name = EXCLUDED.role_name,
         permissions = EXCLUDED.permissions, synced_at = NOW()`,
      [id, input.employeeCode, input.roleName, JSON.stringify(input.permissions)],
    );
    return id;
  });
}

/** True when this account is managed by HRX (it then cannot use an ERC password). */
export async function isHrxUser(id: string): Promise<boolean> {
  try {
    const { rows } = await query(`SELECT 1 FROM employee_relations_user_hrx WHERE user_id = $1`, [id]);
    return rows.length > 0;
  } catch {
    return false; // 004_hrx_auth.sql not applied yet
  }
}

/** Applies a fresh role / permission read from HRX to an existing HRX account. */
export async function setHrxAccess(
  userId: string,
  a: { role: UserRole; roleName: string | null; managerCode: string | null; permissions: string[] },
): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE employee_relations_users SET role = $2, manager_code = $3, updated_at = NOW() WHERE id = $1`,
      [userId, a.role, a.managerCode],
    );
    await client.query(
      `UPDATE employee_relations_user_hrx SET role_name = $2, permissions = $3::jsonb, synced_at = NOW() WHERE user_id = $1`,
      [userId, a.roleName, JSON.stringify(a.permissions)],
    );
  });
}
