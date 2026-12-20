"use client";

import { useEffect, useState } from "react";
import Sheet from "@/components/ui/Sheet";

const FEATURES = [
  {
    title: "Back a Friend",
    description: "Reveal the category, then put 1–5 extra points on a friend getting it right. You can do this once per game. Everyone sees your pick at results.",
  },
  {
    title: "Select all that apply",
    description: "Write your own question with 4–6 choices. An exact set wins. If nobody gets it, the players with the fewest missed and extra picks win. You need at least one correct pick.",
  },
  {
    title: "Your climb to Monkdom",
    description: "Look on Home for your private trail. Finish games, guess correctly, write highly rated questions and win flags to climb. Missed required answers, poor ratings and denied flags can cost you steps.",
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
    fetch("/api/users/whats-new", { method: "POST", keepalive: true }).catch(() => {});
  };

  if (!visible) return null;

  return (
    <Sheet title="What's new" onClose={dismiss}
      footer={<button onClick={dismiss} className="btn-primary w-full">Got it</button>}>

        <ul className="space-y-3">
          {FEATURES.map((f) => (
            <li key={f.title}>
              <p className="font-bold text-[var(--lamp)]">{f.title}</p>
              <p className="text-sm text-[var(--mist)]">{f.description}</p>
            </li>
          ))}
        </ul>
    </Sheet>
  );
}
