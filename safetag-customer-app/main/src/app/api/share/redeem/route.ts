import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { normaliseShareCode, hashShareCode } from "@/lib/sharecode";

const MAX_FAILED_PER_15_MIN = 5;
// Same message for every kind of failure, so nothing about a profile can be learned by guessing.
const INVALID = "That code isn't valid or has expired. Ask the owner for a new one.";

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    const parsed = z.object({ code: z.string().min(1).max(40) }).safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: INVALID }, { status: 400 });

    // Throttle guessing: failed attempts are counted in the audit log.
    const since = new Date(Date.now() - 15 * 60 * 1000);
    const failures = await prisma.auditLog.count({
      where: { userId: session.userId, action: "SHARE_CODE_FAILED", createdAt: { gte: since } },
    });
    if (failures >= MAX_FAILED_PER_15_MIN) {
      return NextResponse.json(
        { error: "Too many wrong codes. Please wait 15 minutes and try again." },
        { status: 429 }
      );
    }

    const fail = async () => {
      await writeAuditLog({ userId: session.userId, action: "SHARE_CODE_FAILED" });
      return NextResponse.json({ error: INVALID }, { status: 400 });
    };

    const normalised = normaliseShareCode(parsed.data.code);
    if (!normalised) return fail();

    const row = await prisma.shareCode.findUnique({
      where: { codeHash: hashShareCode(normalised) },
    });
    if (!row || row.usedAt || row.revokedAt || row.expiresAt <= new Date()) return fail();

    const profile = await prisma.profile.findUnique({
      where: { id: row.profileId },
      select: { id: true, ownerId: true, status: true },
    });
    if (!profile || profile.status !== "ACTIVE") return fail();

    if (profile.ownerId === session.userId) {
      return NextResponse.json({ error: "This is already your own profile." }, { status: 400 });
    }

    const already = await prisma.guardianRelationship.findFirst({
      where: { childProfileId: profile.id, guardianUserId: session.userId },
      select: { id: true },
    });
    if (already) {
      return NextResponse.json({ error: "You already have access to this profile." }, { status: 400 });
    }

    // If the redeemer has a profile of their own, link it too.
    const ownProfile = await prisma.profile.findFirst({
      where: { ownerId: session.userId },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });

    // Burn the code and create the link atomically; the conditional update makes
    // sure two people can never redeem the same code.
    const linked = await prisma.$transaction(async (tx) => {
      const burned = await tx.shareCode.updateMany({
        where: { id: row.id, usedAt: null, revokedAt: null },
        data: { usedAt: new Date(), usedById: session.userId },
      });
      if (burned.count === 0) return null;
      return tx.guardianRelationship.create({
        data: {
          childProfileId: profile.id,
          guardianUserId: session.userId,
          guardianProfileId: ownProfile?.id ?? null,
          relationship: row.relationship,
          permissionLevel: row.permissionLevel,
          verificationStatus: "VERIFIED",
        },
      });
    });
    if (!linked) return fail();

    await writeAuditLog({
      userId: session.userId,
      action: "SHARE_CODE_REDEEMED",
      targetType: "Profile",
      targetId: profile.id,
      metadata: { shareCodeId: row.id, permissionLevel: row.permissionLevel },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = String(err);
    if (msg.includes("UNAUTHORIZED")) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    console.error("[share/redeem]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
