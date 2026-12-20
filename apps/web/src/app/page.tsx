import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ChefChat } from "@/components/chef-chat";
import { CreateHousehold } from "@/components/create-household";
import { InvitePartner } from "@/components/invite-partner";
import { SiteHeader } from "@/components/site-header";
import { WeekBoard } from "@/components/week-board";
import { TimezoneSync } from "@/components/timezone-sync";
import { ChefHomeSkeleton } from "@/components/skeletons";
import { getViewer } from "@/lib/household";
import { loadChefHome } from "@/lib/chef/server";
import { sampleHome } from "@/lib/chef/sample-home";
import type { ChefHomeData } from "@/lib/chef/home";
import { loadOnboarding, type Onboarding } from "@/lib/onboarding-server";
import { createClient } from "@/lib/supabase/server";

/** The sample app can preview onboarding: /?onboarding=setup or /?onboarding=welcome. */
const SAMPLE_WELCOME: Onboarding = {
  kind: "welcome",
  welcome: { setUpBy: "Sam", people: 2, mealsPerWeek: 5, mealTypes: ["dinner"], kidsMeals: 1, preferences: ["Pescatarian: fish, but no other meat", "No mushrooms"], recipeCount: 42 },
};

function Home({
  data,
  statusLabel,
  partnerSlot = null,
  sample = false,
  onboarding = null,
}: {
  data: ChefHomeData;
  statusLabel: string;
  partnerSlot?: React.ReactNode;
  sample?: boolean;
  onboarding?: Onboarding;
}) {
  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-1 flex-wrap items-start gap-8 px-4 pb-6 sm:px-6">
      <ChefChat
        brief={data.brief}
        initialMessages={data.messages}
        hasEarlier={data.hasEarlier}
        startShown={data.startShown}
        earlierBefore={data.before}
        sampleEarlier={data.earlier}
        connected={data.connected}
        firstName={data.firstName}
        statusLabel={statusLabel}
        today={data.today}
        partnerSlot={partnerSlot}
        sample={sample}
        onboarding={onboarding}
      />
      <WeekBoard weeks={data.weeks} today={data.today} sample={sample} />
    </main>
  );
}

async function HomeContent({ searchParams }: { searchParams: Promise<{ day?: string; onboarding?: string }> }) {
  const viewer = await getViewer();

  if (viewer.kind === "sample") {
    const { day, onboarding } = await searchParams;
    const preview: Onboarding = onboarding === "setup" ? { kind: "setup" } : onboarding === "welcome" ? SAMPLE_WELCOME : null;
    return <Home data={await sampleHome(day)} statusLabel="Sample week · not connected yet" sample onboarding={preview} />;
  }
  if (viewer.kind === "signed-out") redirect("/login");
  if (viewer.kind === "no-access") redirect("/invite-only");
  if (!viewer.household) return <CreateHousehold firstName={viewer.firstName} />;

  const household = viewer.household;
  const [data, onboarding] = await Promise.all([
    loadChefHome({ userId: viewer.userId, firstName: viewer.firstName, household }),
    createClient().then((db) => loadOnboarding(db, household.id, viewer.userId)),
  ]);
  const status = data.connected ? viewer.household.name : `${viewer.household.name} · Chef isn't connected yet`;
  return (
    <>
      <TimezoneSync />
      <Home data={data} statusLabel={status} partnerSlot={viewer.household.memberCount < 2 ? <InvitePartner /> : null} onboarding={onboarding} />
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/">) {
  return (
    <>
      <SiteHeader />
      <Suspense fallback={<ChefHomeSkeleton />}>
        <HomeContent searchParams={searchParams as Promise<{ day?: string; onboarding?: string }>} />
      </Suspense>
    </>
  );
}
