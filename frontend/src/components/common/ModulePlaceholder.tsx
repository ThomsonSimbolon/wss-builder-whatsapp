import type { LucideIcon } from 'lucide-react';

type ModulePlaceholderProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  items: string[];
};

export function ModulePlaceholder({ icon: Icon, title, description, items }: ModulePlaceholderProps) {
  return (
    <section className="rounded-md border border-line bg-white p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent/10 text-accent">
          <Icon size={20} />
        </div>
        <div>
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          <p className="mt-1 text-sm leading-6 text-ink/65">{description}</p>
        </div>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-3">
        {items.map((item) => (
          <div key={item} className="rounded-md border border-line bg-surface px-3 py-3 text-sm text-ink/75">
            {item}
          </div>
        ))}
      </div>
    </section>
  );
}
