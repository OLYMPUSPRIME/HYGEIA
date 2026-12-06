import { Dumbbell, House, NotebookPen, Pill, Ruler, Salad, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
  color: string;
  soft: string;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Overview", short: "Home", icon: House, color: "var(--color-forest)", soft: "var(--color-sage-soft)" },
  { href: "/diet", label: "Diet Plans", short: "Diet", icon: Salad, color: "var(--color-coral)", soft: "var(--color-coral-soft)" },
  { href: "/body", label: "Body", short: "Body", icon: Ruler, color: "var(--color-sky)", soft: "var(--color-sky-soft)" },
  { href: "/medications", label: "Medications", short: "Meds", icon: Pill, color: "var(--color-lavender)", soft: "var(--color-lavender-soft)" },
  { href: "/fitness", label: "Fitness", short: "Fitness", icon: Dumbbell, color: "var(--color-sun)", soft: "var(--color-sun-soft)" },
  { href: "/history", label: "Health History", short: "History", icon: NotebookPen, color: "var(--color-mint)", soft: "var(--color-mint-soft)" },
];
