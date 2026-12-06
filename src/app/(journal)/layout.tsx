import { loadSeed } from "@/lib/seed/loadSeed";
import { authConfig } from "@/lib/auth/session";
import { HealthProvider } from "@/lib/store/HealthProvider";
import { AppShell } from "@/components/layout/AppShell";

/** Every journal page: loads the read-only history (data/*.md) and the app shell.
 *  When site login is enabled, src/proxy.ts blocks these routes until the visitor signs in. */
export default async function JournalLayout({ children }: { children: React.ReactNode }) {
  const seed = await loadSeed();
  return (
    <HealthProvider seed={seed}>
      <AppShell siteLogin={authConfig() !== null}>{children}</AppShell>
    </HealthProvider>
  );
}
