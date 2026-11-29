import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";

/** Owner removes a guardian's access to their profile. */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id: profileId } = await params;
    const { linkId } = z.object({ linkId: z.string() }).parse(await req.json());

    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      select: { ownerId: true },
    });
    if (!profile || profile.ownerId !== session.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const result = await prisma.guardianRelationship.deleteMany({
      where: { id: linkId, childProfileId: profileId },
    });
    if (result.count === 0) {
      return NextResponse.json({ error: "Guardian not found" }, { status: 404 });
    }

    await writeAuditLog({
      userId: session.userId,
      action: "GUARDIAN_REMOVED",
      targetType: "Profile",
      targetId: profileId,
      metadata: { guardianRelationshipId: linkId },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = String(err);
    if (msg.includes("UNAUTHORIZED")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    console.error("[guardians DELETE]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
