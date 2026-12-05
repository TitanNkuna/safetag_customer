import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";

/**
 * Owner permanently deletes one of their profile's NFC tags.
 * The tag's public link stops working immediately. The profile itself,
 * its contacts and any shared locations are kept.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id: profileId } = await params;
    const { tagId, confirm } = z
      .object({ tagId: z.string(), confirm: z.literal(true) })
      .parse(await req.json());

    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      select: { ownerId: true, publicTagId: true },
    });
    if (!profile || profile.ownerId !== session.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const tag = await prisma.nFCTag.findUnique({ where: { id: tagId } });
    if (!tag || tag.profileId !== profileId) {
      return NextResponse.json({ error: "Tag not found" }, { status: 404 });
    }
    if (tag.status === "EMERGENCY") {
      return NextResponse.json(
        { error: "Turn off emergency mode before deleting this tag." },
        { status: 400 }
      );
    }

    await prisma.$transaction([
      prisma.scanEvent.deleteMany({ where: { tagId: tag.id } }),
      prisma.nFCTag.delete({ where: { id: tag.id } }),
      ...(profile.publicTagId === tag.publicTagId
        ? [prisma.profile.update({ where: { id: profileId }, data: { publicTagId: null } })]
        : []),
    ]);

    await writeAuditLog({
      userId: session.userId,
      action: "NFC_TAG_DELETED",
      targetType: "Profile",
      targetId: profileId,
      metadata: { publicTagId: tag.publicTagId, by: "owner" },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = String(err);
    if (msg.includes("UNAUTHORIZED")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (err instanceof z.ZodError) return NextResponse.json({ error: "Please confirm the deletion." }, { status: 400 });
    console.error("[profiles/:id/tag DELETE]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
