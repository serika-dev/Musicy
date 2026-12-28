import Link from "next/link";
import { LifeBuoy, Music, Download, User, CreditCard, Bug } from "lucide-react";

export const metadata = {
  title: "Support — Serika",
  description: "Find help and answers for common questions about Serika.",
};

const TOPICS = [
  {
    icon: Music,
    title: "Playing Music",
    questions: [
      "How do I play and queue tracks?",
      "Why is a song not playing or loading slowly?",
      "How do synced lyrics work?",
    ],
  },
  {
    icon: Download,
    title: "Downloads & Offline",
    questions: [
      "How do I download tracks for offline listening?",
      "Where are my downloads stored?",
      "Can I use downloads on Android Auto?",
    ],
  },
  {
    icon: User,
    title: "Account & Profile",
    questions: [
      "How do I create an account?",
      "How do I request artist access?",
      "Can I change my username?",
    ],
  },
  {
    icon: CreditCard,
    title: "Billing & Monetization",
    questions: [
      "How does artist monetization work?",
      "When do I get paid for my streams?",
      "Is Serika free to use?",
    ],
  },
];

const RESOURCES = [
  {
    icon: Bug,
    title: "Report a Bug",
    description: "Found a bug? File it on GitHub so we can investigate.",
    label: "GitHub Issues",
    href: "https://github.com/serika-dev/Musicy/issues",
    external: true,
  },
  {
    icon: LifeBuoy,
    title: "Contact Us",
    description: "Can't find what you're looking for? Send us a message.",
    label: "Contact page",
    href: "/contact",
  },
];

export default function SupportPage() {
  return (
    <div className="flex w-full max-w-6xl flex-col gap-10 pb-8 lg:gap-14">
      <section className="relative -mx-4 -mt-4 overflow-hidden px-4 pt-12 md:-mx-6 md:-mt-6 md:px-6 md:pt-16 lg:-mx-8 lg:px-8 lg:pt-24">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(85%_110%_at_0%_0%,hsl(var(--primary)/0.36),transparent_72%)] [mask-image:linear-gradient(180deg,#000_35%,transparent)]"
        />
        <div className="relative space-y-4">
          <p className="text-sm font-semibold text-primary">
            Support
          </p>
          <h1 className="text-[2.5rem] font-black leading-[1.03] tracking-tight sm:text-6xl lg:text-7xl">
            How can we help?
          </h1>
          <p className="max-w-2xl text-base leading-7 text-foreground/75">
            Browse common questions below or reach out directly if you need more
            help.
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {TOPICS.map((topic) => (
          <div
            key={topic.title}
            className="rounded-3xl bg-foreground/[0.06] p-6 "
          >
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <topic.icon className="h-5 w-5" />
            </div>
            <h2 className="mb-3 text-lg font-bold">{topic.title}</h2>
            <ul className="space-y-2">
              {topic.questions.map((q) => (
                <li
                  key={q}
                  className="text-sm leading-6 text-muted-foreground"
                >
                  {q}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {RESOURCES.map((resource) => (
          <Link
            key={resource.title}
            href={resource.href}
            target={resource.external ? "_blank" : undefined}
            rel={resource.external ? "noopener noreferrer" : undefined}
            className="group rounded-3xl bg-foreground/[0.06] p-6  transition-colors hover:bg-foreground/[0.1]"
          >
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <resource.icon className="h-5 w-5" />
            </div>
            <h2 className="mb-2 text-lg font-bold">{resource.title}</h2>
            <p className="mb-3 text-sm leading-6 text-muted-foreground">
              {resource.description}
            </p>
            <span className="text-sm font-semibold text-primary group-hover:underline">
              {resource.label}
            </span>
          </Link>
        ))}
      </section>
    </div>
  );
}
