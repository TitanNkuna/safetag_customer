import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import SignOutButton from "@/components/SignOutButton";
import AutoRefresh from "@/components/AutoRefresh";
import AddViaCodeCard from "@/components/dashboard/AddViaCodeCard";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    include: {
      profilesOwned: {
        include: {
          nfcTags: {
            where: { status: { in: ["ACTIVE", "EMERGENCY"] } },
            take: 1,
          },
          photos: { where: { isPrimary: true }, take: 1 },
        },
      },
      guardianLinks: {
        include: {
          childProfile: {
            include: {
              nfcTags: {
                where: { status: { in: ["ACTIVE", "EMERGENCY"] } },
                take: 1,
              },
              photos: { where: { isPrimary: true }, take: 1 },
            },
          },
        },
      },
    },
  });

  if (!user) {
    redirect("/login");
  }

  // Profiles I own + profiles I guard (no duplicates)
  const ownedIds = new Set(user.profilesOwned.map((p) => p.id));
  const guarded = user.guardianLinks
    .map((g) => g.childProfile)
    .filter((p) => !ownedIds.has(p.id));
  const allProfiles = [
    ...user.profilesOwned.map((p) => ({ ...p, isGuardian: false })),
    ...guarded.map((p) => ({ ...p, isGuardian: true })),
  ];

  // Latest shared location per profile
  const shares = allProfiles.length
    ? await prisma.locationShare.findMany({
        where: { profileId: { in: allProfiles.map((p) => p.id) } },
        orderBy: { sharedAt: "desc" },
      })
    : [];
  const latestLocation = new Map<string, (typeof shares)[number]>();
  for (const s of shares) if (!latestLocation.has(s.profileId)) latestLocation.set(s.profileId, s);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white">
              ST
            </span>
            <span className="font-semibold">SafeTag</span>
          </Link>
          <SignOutButton redirectTo="/login" className="text-sm text-slate-600 hover:text-slate-900" />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        {allProfiles.some((p) => p.emergencyMode) && <AutoRefresh intervalMs={10000} />}
        {allProfiles.some((p) => p.emergencyMode) && (
          <div className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            Emergency mode is ON. This page updates automatically when someone shares a location.
          </div>
        )}
        <h1 className="text-2xl font-bold text-slate-900">My Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">{user.email}</p>

        <AddViaCodeCard />

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-slate-800">My Profiles</h2>
          {allProfiles.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
              No profiles linked yet. Contact SafeTag support or your
              administrator to have a profile created and NFC tag assigned.
            </p>
          ) : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {allProfiles.map((p) => {
                const tag = p.nfcTags[0];
                const isEmergency = p.emergencyMode;
                const loc = latestLocation.get(p.id);
                return (
                  <li
                    key={p.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {p.firstName} {p.surname}
                        </p>
                        <p className="text-xs text-slate-500">
                          {p.safeTagId}
                          {p.isGuardian && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">Guardian</span>}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          isEmergency
                            ? "bg-red-100 text-red-800"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {isEmergency ? "Emergency" : "Normal"}
                      </span>
                    </div>
                    {tag && (
                      <p className="mt-3 text-sm text-slate-600">
                        Tag:{" "}
                        <a
                          href={`/p/${tag.publicTagId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-emerald-600 hover:underline"
                        >
                          {tag.publicTagId}
                        </a>
                      </p>
                    )}
                    {loc && (
                      <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                        <p className="text-xs font-semibold text-red-800">
                          Location shared {new Date(loc.sharedAt).toLocaleString()}
                        </p>
                        <a
                          href={`https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-block rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          Open in Maps
                        </a>
                      </div>
                    )}
                    <div className="mt-4 flex gap-2">
                      <Link
                        href={`/dashboard/profile/${p.id}`}
                        className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                      >
                        View / Edit
                      </Link>
                      {tag && (
                        <a
                          href={`/p/${tag.publicTagId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Test SafeTag
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
