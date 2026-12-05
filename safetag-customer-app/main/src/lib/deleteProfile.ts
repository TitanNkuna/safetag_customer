import { prisma } from "./prisma";

/**
 * Permanently deletes a profile and everything attached to it, in one transaction:
 * shared locations, emergency events, scan history, NFC tags, then the profile itself
 * (the database cascades contacts, guardian links, share codes, photos and addresses).
 * Returns false if the profile does not exist.
 */
export async function deleteProfileCompletely(profileId: string): Promise<boolean> {
  const profile = await prisma.profile.findUnique({
    where: { id: profileId },
    select: { id: true },
  });
  if (!profile) return false;

  const tags = await prisma.nFCTag.findMany({
    where: { profileId },
    select: { id: true },
  });
  const tagIds = tags.map((t) => t.id);

  await prisma.$transaction([
    prisma.locationShare.deleteMany({ where: { profileId } }),
    prisma.scanEvent.deleteMany({
      where: { OR: [{ profileId }, ...(tagIds.length ? [{ tagId: { in: tagIds } }] : [])] },
    }),
    prisma.emergencyEvent.deleteMany({ where: { profileId } }),
    prisma.nFCTag.deleteMany({ where: { profileId } }),
    prisma.profile.delete({ where: { id: profileId } }),
  ]);
  return true;
}
