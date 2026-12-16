import Link from "next/link";
import { useRouter } from "next/router";

const links = [
  { href: "/", label: "Queue Health" },
  { href: "/events", label: "Events" },
  { href: "/inbox", label: "Inbox" },
  { href: "/rules", label: "Rules" },
];

export function AppNavbar() {
  const { pathname } = useRouter();

  return (
    <header className="border-b border-divider bg-surface">
      <div className="mx-auto flex max-w-[90rem] flex-wrap items-center gap-x-8 px-[clamp(1rem,3vw,2rem)]">
        <Link
          href="/"
          className={`
            inline-flex min-h-15 items-center gap-2.5 font-[750] tracking-tight
            focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent
            max-[32rem]:min-h-12
          `}
        >
          <span
            className="inline-flex size-6 items-end justify-center gap-0.5 rounded-[0.4375rem] bg-brand pb-1.5 text-on-brand"
            aria-hidden="true"
          >
            <span className="h-1.25 w-0.5 rounded-full bg-current" />
            <span className="h-2.25 w-0.5 rounded-full bg-current" />
            <span className="h-3 w-0.5 rounded-full bg-current" />
          </span>
          Intraday
        </Link>
        <nav
          className="flex flex-wrap gap-x-3 self-stretch max-[32rem]:basis-full max-[32rem]:gap-x-1.5"
          aria-label="Main navigation"
        >
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={`
                inline-flex min-h-11 items-center border-b-2 border-transparent px-1.5
                text-sm font-semibold text-muted hover:text-accent
                focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent
                aria-[current=page]:border-current aria-[current=page]:text-accent
              `}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
