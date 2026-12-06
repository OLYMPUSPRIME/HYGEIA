"use client";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { Sparkle, Star, Underline } from "@/components/doodles/Decor";

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  color = "var(--color-coral)",
  illustration,
  annotation,
  children,
}: {
  eyebrow?: string;
  title: string;
  subtitle: string;
  color?: string;
  illustration?: ReactNode;
  annotation?: string;
  children?: ReactNode;
}) {
  return (
    <header className="relative grid items-center gap-6 pb-8 pt-6 md:grid-cols-[1.25fr_1fr] md:pt-10">
      <div className="relative">
        {eyebrow && (
          <span className="sticker mb-4" style={{ ["--st" as string]: color }}>
            {eyebrow}
          </span>
        )}
        <motion.h1
          initial={{ opacity: 0, y: 18, rotate: -1 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          transition={{ type: "spring", stiffness: 120, damping: 14 }}
          className="display relative text-[clamp(2.6rem,8vw,5.6rem)] font-extrabold uppercase leading-[0.88] tracking-tight"
        >
          {title}
          <Underline color={color} className="absolute -bottom-3 left-0 h-4 w-[min(100%,24rem)]" />
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25 }}
          className="mt-7 max-w-xl text-lg font-medium text-ink-soft md:text-xl"
        >
          {subtitle}
        </motion.p>
        {annotation && (
          <p className="hand mt-3 -rotate-2 text-2xl text-forest" aria-hidden>
            ↳ {annotation}
          </p>
        )}
        {children && <div className="mt-6 flex flex-wrap gap-3">{children}</div>}
        <Star size={30} className="absolute -top-2 right-6 hidden animate-float md:block" style={{ ["--r" as string]: "12deg" }} />
      </div>
      {illustration && (
        <motion.div
          initial={{ opacity: 0, scale: 0.9, rotate: 3 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ delay: 0.1, type: "spring", stiffness: 90 }}
          className="relative mx-auto w-full max-w-sm"
        >
          {illustration}
          <Sparkle size={34} className="absolute -left-2 top-4 animate-float" />
        </motion.div>
      )}
    </header>
  );
}
