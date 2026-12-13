"use client";

import {
  formatSkipRemaining,
  skipColorClass,
  useSkipCountdown,
  type QuietHoursProps,
} from "./skipCountdown";

interface DashboardSkipCountdownProps {
  roundUpdatedAt: string;
  quietHours?: QuietHoursProps | null;
  action: "auto-skip" | "auto-close";
}

export default function DashboardSkipCountdown({ roundUpdatedAt, quietHours, action }: DashboardSkipCountdownProps) {
  const remaining = useSkipCountdown(roundUpdatedAt, quietHours);

  if (remaining === null) return null;

  return (
    <p className={`text-sm mt-2 ${skipColorClass(remaining)}`}>
      {remaining <= 0
        ? (action === "auto-skip" ? "Skipping your turn shortly" : "Closing shortly")
        : `${formatSkipRemaining(remaining)} left before ${action === "auto-skip" ? "your turn is skipped" : "the round closes"}`}
    </p>
  );
}
