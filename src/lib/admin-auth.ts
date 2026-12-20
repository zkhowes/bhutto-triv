import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { getServerSession } from "next-auth";
import { prisma } from "./prisma";
import { authOptions } from "./auth";

/**
 * Gate API routes on super admin. Returns an error response if the session is
 * missing or the user is not a super admin, otherwise returns the session.
 *
 * Super admin status lives on User.isSuperAdmin and is surfaced on the session
 * by the JWT/session callbacks in src/lib/auth.ts.
 */
export async function requireSuperAdmin(): Promise<
  { session: Session; error: null } | { session: null; error: NextResponse }
> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return { session: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  // The JWT role is cached for navigation. Check the database for every privileged request.
  const actor = await prisma.user.findUnique({
    where: { id: session.user.id }, select: { isSuperAdmin: true },
  });
  if (!actor?.isSuperAdmin) {
    return { session: null, error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { session, error: null };
}

// Persist intent before any side effects. A pending entry warrants reconciliation after a crash.
export async function audited(adminId: string, action: string, entityType: string, entityId: string,
  execute: () => Promise<Response>) {
  const entry = await prisma.adminAuditLog.create({ data: { adminId, action, entityType, entityId } });
  let outcome = "failed";
  try {
    const response = await execute();
    if (response.ok) outcome = "succeeded";
    return response;
  } finally {
    await prisma.adminAuditLog.update({ where: { id: entry.id }, data: { outcome } });
  }
}
