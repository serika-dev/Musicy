import Link from "next/link";
import { UserX, ShieldCheck, DatabaseZap, AlertTriangle } from "lucide-react";

export const metadata = {
  title: "How to Delete Your Account — Serika",
  description: "Guide to account deletion for users and instance admins.",
};

export default function HowToDeletePage() {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-10 pb-8 lg:gap-14">
      <section className="relative -mx-4 -mt-4 overflow-hidden px-4 pt-12 md:-mx-6 md:-mt-6 md:px-6 md:pt-16 lg:-mx-8 lg:px-8 lg:pt-24">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(85%_110%_at_0%_0%,hsl(var(--primary)/0.36),transparent_72%)] [mask-image:linear-gradient(180deg,#000_35%,transparent)]"
        />
        <div className="relative space-y-4">
          <p className="text-sm font-semibold text-primary">
            Account
          </p>
          <h1 className="text-[2.5rem] font-black leading-[1.03] tracking-tight sm:text-6xl lg:text-7xl">
            How to Delete Your Account
          </h1>
          <p className="max-w-2xl text-base leading-7 text-foreground/75">
            Musicy is self-hosted, so account deletion depends on your role on
            the instance. Pick the scenario that applies to you below.
          </p>
        </div>
      </section>

      <div className="space-y-6">
        {/* Regular user */}
        <section className="rounded-3xl bg-foreground/[0.06] p-6 ">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <UserX className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-white">
              I&apos;m a regular user
            </h2>
          </div>
          <div className="space-y-3 text-sm leading-7 text-foreground/75">
            <p>
              If you registered on a Musicy instance that someone else hosts,
              you can&apos;t delete your own account from the settings page.
              Contact the instance admin and ask them to remove your account.
            </p>
            <p>
              The admin can delete your account from{" "}
              <span className="font-semibold text-white">
                Admin &rarr; Users
              </span>{" "}
              in the dashboard. This permanently removes:
            </p>
            <ul className="list-disc space-y-1 pl-6">
              <li>Your profile, username and email</li>
              <li>All your playlists and liked songs</li>
              <li>Your follow relationships and listening history</li>
              <li>Your uploaded tracks (if you were an artist)</li>
            </ul>
            <p>
              Deletion is immediate and irreversible. The admin will see a
              confirmation prompt before the account is removed.
            </p>
          </div>
        </section>

        {/* Admin deleting a user */}
        <section className="rounded-3xl bg-foreground/[0.06] p-6 ">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-white">
              I&apos;m an admin deleting a user
            </h2>
          </div>
          <div className="space-y-3 text-sm leading-7 text-foreground/75">
            <p>
              Go to{" "}
              <span className="font-semibold text-white">
                Admin &rarr; Users
              </span>{" "}
              in your dashboard, find the user you want to remove, and click the
              trash icon next to their row. You&apos;ll be asked to confirm
              before the account is permanently deleted.
            </p>
            <p>
              All related data — playlists, liked tracks, follows, play history
              and uploaded tracks — is cascaded and removed automatically by the
              database.
            </p>
          </div>
        </section>

        {/* Admin deleting themselves */}
        <section className="rounded-3xl bg-red-500/[0.13] p-6">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/20 text-red-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-white">
              I&apos;m an admin and want to delete my own account
            </h2>
          </div>
          <div className="space-y-3 text-sm leading-7 text-foreground/75">
            <p>
              The admin panel blocks you from deleting your own account — this
              is intentional, to prevent locking yourself out of the instance
              with no way back in.
            </p>
            <p>
              To remove the admin account (or wipe all accounts and start
              fresh), you need to <strong className="text-white">reinstall
              the instance</strong>. This means dropping the database and
              re-running migrations and seed:
            </p>
            <div className="rounded-2xl bg-black/40 p-4">
              <pre className="overflow-x-auto text-xs text-foreground/80"><code>{`# 1. Drop and recreate the database
npx prisma migrate reset --force

# 2. Re-seed (creates a fresh admin)
npm run db:seed

# 3. Restart the server
npm run build && npm start`}</code></pre>
            </div>
            <p className="text-red-300">
              This deletes <em>everything</em> — all users, playlists, tracks,
              uploads and settings. There is no undo. Back up your database
              first if you want to preserve any data.
            </p>
          </div>
        </section>

        {/* Full instance wipe */}
        <section className="rounded-3xl bg-foreground/[0.06] p-6 ">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <DatabaseZap className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-white">
              I want to wipe the entire instance
            </h2>
          </div>
          <div className="space-y-3 text-sm leading-7 text-foreground/75">
            <p>
              If you want a completely clean slate — new database, new admin,
              no leftover data — the same <code className="text-white">prisma
              migrate reset</code> flow above applies. After resetting:
            </p>
            <ul className="list-disc space-y-1 pl-6">
              <li>The seed script creates a fresh admin account</li>
              <li>All previously uploaded audio files in B2 storage remain
                untouched — clean those up separately if needed</li>
              <li>Any existing API keys or mobile sessions are invalidated</li>
            </ul>
          </div>
        </section>
      </div>

      <section className="rounded-3xl bg-foreground/[0.06] p-8 text-center ">
        <h2 className="mb-3 text-2xl font-bold">Questions?</h2>
        <p className="mx-auto mb-6 max-w-xl text-sm text-muted-foreground">
          If you&apos;re unsure about any step, reach out to the instance admin
          or check the contact page.
        </p>
        <Link
          href="/contact"
          className="springy inline-flex h-12 items-center justify-center rounded-full bg-primary px-8 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Contact
        </Link>
      </section>
    </div>
  );
}
