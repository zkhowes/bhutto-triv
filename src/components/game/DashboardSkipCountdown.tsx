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
    <p className={`text-xs mt-1 ${skipColorClass(remaining)}`}>
      {remaining <= 0 ? `Pending ${action} at the next timer check` : `${formatSkipRemaining(remaining)} until ${action}`}
    </p>
  );
}
