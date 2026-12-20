"use client";

import { useEffect, useState } from "react";
import Sheet from "@/components/ui/Sheet";

interface AutoSkipAnnouncementModalProps {
  leagueId: string;
}

export default function AutoSkipAnnouncementModal({ leagueId }: AutoSkipAnnouncementModalProps) {
  const [visible, setVisible] = useState(false);
  const [notificationId, setNotificationId] = useState<string | null>(null);
  const [isEnabled, setIsEnabled] = useState(true);

  useEffect(() => {
    fetch("/api/notifications/list?unread=true")
      .then((r) => r.json())
      .then((data: { notifications: Array<{ id: string; type: string; leagueId: string | null; isRead: boolean }>; total: number }) => {
        const unread = data.notifications.find(
          (n) => (n.type === "auto_skip_enabled" || n.type === "auto_skip_disabled") && n.leagueId === leagueId && !n.isRead
        );
        if (unread) {
          setNotificationId(unread.id);
          setIsEnabled(unread.type === "auto_skip_enabled");
          setVisible(true);
        }
      })
      .catch(() => {});
  }, [leagueId]);

  const dismiss = () => {
    setVisible(false);
    if (notificationId) {
      fetch(`/api/notifications/click/${notificationId}`, { method: "POST" }).catch(() => {});
    }
  };

  if (!visible) return null;

  return (
    <Sheet title={isEnabled ? "The 24-hour rule is on" : "The 24-hour rule is off"} onClose={dismiss}
      footer={<button onClick={dismiss} className="btn-primary w-full">Got it</button>}>

        <div className="space-y-3 text-sm text-[var(--mist)]">
          {isEnabled ? (
            <>
              <p>
                Your commissioner has enabled the 24-hour rule for this league. Here&apos;s how it works:
              </p>

              <div>
                <p className="font-bold text-white">Submitting questions</p>
                <p>
                  If you&apos;re at bat and don&apos;t submit a question within 24 hours, you&apos;ll be auto-skipped. If that 24-hour mark lands inside the league&apos;s quiet hours, the skip is pushed to one hour after quiet hours end so nobody loses their turn overnight.
                </p>
                <ul className="list-disc list-inside mt-1 text-xs text-[var(--haze)]">
                  <li>First skip: you move to the end of the batting order (no point penalty)</li>
                  <li>Second skip: you lose 50% of your current points and your round is cancelled</li>
                </ul>
              </div>

              <div>
                <p className="font-bold text-white">Answering questions</p>
                <p>
                  If a question has been posted and you don&apos;t place your bet and answer within 24 hours, the round will auto-close and you&apos;ll be marked absent (same quiet-hours deferral applies). The penalty is your points divided by rounds remaining (capped at 50%).
                </p>
              </div>

              <p className="text-xs text-[var(--haze)]">
                A countdown timer in-game shows how much time you have left.
              </p>
            </>
          ) : (
            <>
              <p>
                Your commissioner has disabled the 24-hour rule for this league.
              </p>

              <div>
                <p className="font-bold text-white">What this means</p>
                <p>
                  There is no longer an automatic timer. The commissioner will manually progress the game when needed. Take your time, but don&apos;t keep everyone waiting!
                </p>
              </div>
            </>
          )}
        </div>
    </Sheet>
  );
}
