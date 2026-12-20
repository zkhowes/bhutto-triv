"use client";

import { useEffect, useState } from "react";
import Sheet from "@/components/ui/Sheet";

const FEATURES = [
  {
    title: "Busted but Not Out",
    description:
      "Hit zero? Keep answering. Every correct answer earns +1 bonus, and those bonuses become your starting points in the next game of the season.",
  },
  {
    title: "24-Hour Auto-Skip",
    description:
      "Rounds now advance automatically if someone goes quiet too long, with a heads-up warning first. Commissioners can toggle the rule and players see a countdown in-game.",
  },
  {
    title: "Pause Yourself Between Games",
    description:
      "Sitting one out? You no longer need a commissioner. Pause and unpause your own slot from the league page between games.",
  },
];

export default function WhatsNewModal() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    fetch("/api/users/whats-new")
      .then((r) => r.json())
      .then((d) => {
        if (d.show) setVisible(true);
      })
      .catch(() => {});
  }, []);

  const dismiss = () => {
    setVisible(false);
    fetch("/api/users/whats-new", { method: "POST" }).catch(() => {});
  };

  if (!visible) return null;

  return (
    <Sheet title="What's new" onClose={dismiss}
      footer={<button onClick={dismiss} className="btn-primary w-full">Got it</button>}>

        <ul className="space-y-3">
          {FEATURES.map((f) => (
            <li key={f.title}>
              <p className="text-sm font-bold text-white">{f.title}</p>
              <p className="text-sm text-[var(--mist)]">{f.description}</p>
            </li>
          ))}
        </ul>
    </Sheet>
  );
}
