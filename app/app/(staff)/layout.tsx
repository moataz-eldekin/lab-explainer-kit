import { TopBar } from "@/components/TopBar";
import { getCurrentUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/config";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <>
      <TopBar demo={isDemoMode()} user={user} />
      <main className="flex flex-1 flex-col">{children}</main>
      <footer className="mx-auto w-full max-w-[1200px] px-6 py-10 text-[14px] text-graphite">
        Built on Sully Text to JSON and Sully M1. Every result points to the row on the page it came from. Plain code reads each value against the printed range and decides the status; the critical
        limits are samples, not a standard. M1 only writes the words, from plain code&apos;s facts, and plain code checks them. Test links go to MedlinePlus (National Library of Medicine), which does
        not endorse this app. This app sends nothing and places no orders: a person approves every letter. Not medical advice.
      </footer>
    </>
  );
}
