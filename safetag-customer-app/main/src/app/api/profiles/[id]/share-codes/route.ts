import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import {
  generateShareCode,
  normaliseShareCode,
  hashShareCode,
  shareCodeHint,
  SHARE_CODE_TTL_HOURS,
} from "@/lib/sharecode";

const createSchema = z.object({
  permissionLevel: z.enum(["VIEW", "EMERGENCY"]).default("VIEW"),
  relationship: z.string().trim().min(1).max(100).default("Guardian"),
});

/** Only the profile's owner may share it. (Guardians cannot re-share.) */
async function requireOwner(profileId: string) {
  const session = await requireAuth();
  const profile = await prisma.profile.findUnique({
    where: { id: profileId },
    select: { id: true, ownerId: true },
  });
  if (!profile || profile.ownerId !== session.userId) throw new Error("FORBIDDEN");
  return session;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: profileId } = await params;
    const session = await requireOwner(profileId);

    const parsed = createSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid share settings" }, { status: 400 });
    }

    // Keep it tidy: at most 5 unused codes per profile at a time.
    const open = await prisma.shareCode.count({
      where: { profileId, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    });
    if (open >= 5) {
      return NextResponse.json(
        { error: "You already have 5 active codes. Revoke one first." },
        { status: 400 }
      );
    }

    const code = generateShareCode();
    const normalised = normaliseShareCode(code)!;
    const expiresAt = new Date(Date.now() + SHARE_CODE_TTL_HOURS * 60 * 60 * 1000);

    const row = await prisma.shareCode.create({
      data: {
        codeHash: hashShareCode(normalised),
        codeHint: shareCodeHint(code),
        profileId,
        createdById: session.userId,
        permissionLevel: parsed.data.permissionLevel,
        relationship: parsed.data.relationship,
        expiresAt,
      },
    });

    await writeAuditLog({
      userId: session.userId,
      action: "SHARE_CODE_CREATED",
      targetType: "Profile",
      targetId: profileId,
      metadata: { shareCodeId: row.id, permissionLevel: row.permissionLevel },
    });

    // The only time the plain code is ever returned.
    return NextResponse.json({ ok: true, code, expiresAt: row.expiresAt, id: row.id });
  } catch (err) {
    return errorResponse(err, "[share-codes POST]");
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: profileId } = await params;
    const session = await requireOwner(profileId);
    const { codeId } = z.object({ codeId: z.string() }).parse(await req.json());

    const result = await prisma.shareCode.updateMany({
      where: { id: codeId, profileId, usedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (result.count === 0) {
      return NextResponse.json({ error: "Code not found or already used" }, { status: 404 });
    }

    await writeAuditLog({
      userId: session.userId,
      action: "SHARE_CODE_REVOKED",
      targetType: "Profile",
      targetId: profileId,
      metadata: { shareCodeId: codeId },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "[share-codes DELETE]");
  }
}

function errorResponse(err: unknown, tag: string) {
  const msg = String(err);
  if (msg.includes("UNAUTHORIZED")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (msg.includes("FORBIDDEN")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  console.error(tag, err);
  return NextResponse.json({ error: "Server error" }, { status: 500 });
}
