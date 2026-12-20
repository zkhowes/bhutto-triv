"use client";

import { useSession, signOut } from "next-auth/react";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import Avatar from "@/components/ui/Avatar";
import PeakMark from "@/components/brand/PeakMark";
import WhatsNewModal from "@/components/ui/WhatsNewModal";

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  leagueId: string | null;
  roundId: string | null;
  gameId: string | null;
  createdAt: string;
}

const TYPE_ICONS: Record<string, string> = {
  at_bat: "⚾",
  new_question: "❓",
  all_answers_in: "✅",
  on_deck: "🎯",
  round_results: "🏆",
  about_to_be_skipped: "⚠️",
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function NavBar() {
  const { data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  // Show profile completion banner instead of aggressive redirect
  // (redirect is handled by dashboard and join pages specifically)
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [commissionerLeagueId, setCommissionerLeagueId] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!session?.user) return;
    fetch("/api/users/profile")
      .then((r) => r.json())
      .then((d) => setAvatarUrl(d.avatarUrl || d.image || null))
      .catch(() => {});
  }, [session]);

  useEffect(() => {
    if (!session?.user) return;

    const fetchNotifications = () => {
      fetch("/api/notifications")
        .then((r) => r.json())
        .then((d) => {
          setUnreadCount(d.unreadCount || 0);
          setNotifications(d.notifications || []);
        })
        .catch(() => {});
    };

    let interval: ReturnType<typeof setInterval>;

    const startPolling = () => {
      interval = setInterval(fetchNotifications, 90000);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearInterval(interval);
      } else {
        fetchNotifications();
        startPolling();
      }
    };

    fetchNotifications();
    startPolling();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [session]);

  // Detect league context from pathname and check commissioner status
  useEffect(() => {
    if (!session?.user || !pathname) {
      setCommissionerLeagueId(null);
      return;
    }

    // League pages only: game pages already load heavy game data themselves,
    // and re-reading it here doubled every game page load.
    const leagueMatch = pathname.match(/^\/leagues\/([^/]+)/);

    if (leagueMatch) {
      const leagueId = leagueMatch[1];
      fetch(`/api/leagues/${leagueId}`)
        .then((r) => r.json())
        .then((d) => setCommissionerLeagueId(d.myRole === "commissioner" ? leagueId : null))
        .catch(() => setCommissionerLeagueId(null));
    } else {
      setCommissionerLeagueId(null);
    }
  }, [session, pathname]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const openAvatarMenu = () => {
    setMenuOpen((prev) => {
      if (!prev && unreadCount > 0) {
        fetch("/api/notifications", { method: "PUT", body: JSON.stringify({}) });
        setNotifications((n) => n.map((x) => ({ ...x, isRead: true })));
        setUnreadCount(0);
      }
      return !prev;
    });
  };

  const handleNotificationClick = async (notif: Notification) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - (notif.isRead ? 0 : 1)));
    setMenuOpen(false);
    // Record click in background, navigate directly to destination
    fetch(`/api/notifications/click/${notif.id}`).catch(() => {});
    if (notif.link) {
      router.push(notif.link);
    }
  };

  const markAllRead = async () => {
    await fetch("/api/notifications", { method: "PUT", body: JSON.stringify({}) });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  if (!session?.user) return null;

  return (
    <>
    <nav className="sticky top-0 z-50 bg-[#1c1638]/90 backdrop-blur border-b border-[#3a3163]">
      <div className="max-w-3xl mx-auto px-4">
        <div className="flex items-center justify-between h-14">
          <Link href="/dashboard" className="flex items-center gap-2" aria-label="Bhutto Wisdom home">
            <PeakMark />
            <span className={`font-display text-lg sm:text-xl whitespace-nowrap text-[var(--snow)] ${commissionerLeagueId ? "hidden sm:inline" : "hidden min-[376px]:inline"}`}>Bhutto Wisdom</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/questions/workshop"
              className="flex items-center gap-1.5 h-10 px-3 rounded-full text-sm font-semibold text-[var(--snow)] border border-[#5b4f8a] hover:border-[var(--saffron)] transition-colors"
            >
              <svg className="w-4 h-4 text-[var(--saffron)]" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 1.5l1.9 4.6 4.6 1.9-4.6 1.9L10 14.5 8.1 9.9 3.5 8l4.6-1.9z"/><path d="M16 13l.8 2.2L19 16l-2.2.8L16 19l-.8-2.2L13 16l2.2-.8z" opacity=".7"/></svg>
              Questions
            </Link>
            {commissionerLeagueId && (
              <Link
                href={`/leagues/${commissionerLeagueId}/commissioner`}
                className="flex items-center h-10 px-3 rounded-full text-sm font-semibold bg-[var(--maroon)] text-[var(--snow)]"
              >
                Commish
              </Link>
            )}

            {/* Avatar with notification badge + dropdown */}
            <div className="relative" ref={menuRef}>
              <button
                aria-label="Account menu"
                onClick={openAvatarMenu}
                className="relative flex items-center gap-2"
              >
                <Avatar
                  src={avatarUrl || session.user.image}
                  name={session.user.nickname || session.user.name}
                  size="sm"
                />
                {unreadCount > 0 && (
                  <span className="notification-badge">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-80 card py-0 z-50 shadow-xl overflow-hidden">
                  {/* User info */}
                  <div className="px-4 py-3 border-b border-[#3a3163]">
                    <p className="text-sm font-medium text-white">
                      {session.user.nickname || session.user.name}
                    </p>
                    <p className="text-xs text-[#b9b1d3]">
                      {session.user.email}
                    </p>
                  </div>

                  {/* Quick links */}
                  <div className="border-b border-[#3a3163]">
                    <Link
                      href="/profile"
                      className="block px-4 py-2 text-sm text-[#b9b1d3] hover:text-white hover:bg-[#3a3163]/50"
                      onClick={() => setMenuOpen(false)}
                    >
                      Profile
                    </Link>
                    {session.user.isSuperAdmin && (
                      <Link
                        href="/admin"
                        className="block px-4 py-2 text-sm text-amber-300 hover:bg-white/5"
                        onClick={() => setMenuOpen(false)}
                      >
                        Admin
                      </Link>
                    )}
                    <Link
                      href="/questions/bank"
                      className="block px-4 py-2 text-sm text-[#b9b1d3] hover:text-white hover:bg-[#3a3163]/50"
                      onClick={() => setMenuOpen(false)}
                    >
                      Question library
                    </Link>
                  </div>

                  {/* Notifications section */}
                  <div className="flex items-center justify-between px-4 py-2 border-b border-[#3a3163]">
                    <span className="text-xs font-semibold text-[#b9b1d3] uppercase tracking-wider">Notifications</span>
                    {notifications.some((n) => !n.isRead) && (
                      <button
                        onClick={markAllRead}
                        className="text-xs text-[var(--saffron)] hover:text-white transition-colors"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-64 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-[#b9b1d3] text-xs">
                        No notifications yet
                      </div>
                    ) : (
                      notifications.slice(0, 5).map((notif) => (
                        <button
                          key={notif.id}
                          onClick={() => handleNotificationClick(notif)}
                          className={`w-full text-left px-4 py-2.5 border-b border-[#3a3163]/50 hover:bg-[#3a3163]/30 transition-colors flex gap-2.5 ${
                            !notif.isRead ? "bg-[#3a3163]/20" : ""
                          }`}
                        >
                          <span className="text-sm flex-shrink-0 mt-0.5">
                            {TYPE_ICONS[notif.type] ?? ""}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className={`text-xs font-medium leading-tight ${notif.isRead ? "text-[#b9b1d3]" : "text-white"}`}>
                              {notif.title}
                            </p>
                            <p className="text-xs text-[#857da3] mt-0.5">{timeAgo(notif.createdAt)}</p>
                          </div>
                          {!notif.isRead && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#f2a33a] flex-shrink-0 mt-1.5" />
                          )}
                        </button>
                      ))
                    )}
                  </div>

                  {notifications.length > 5 && (
                    <div className="border-t border-[#3a3163] px-4 py-2">
                      <Link
                        href="/notifications"
                        onClick={() => setMenuOpen(false)}
                        className="text-xs text-[var(--saffron)] hover:text-white transition-colors block text-center"
                      >
                        View all notifications
                      </Link>
                    </div>
                  )}

                  {/* Sign out */}
                  <div className="border-t border-[#3a3163]">
                    <button
                      onClick={() => signOut({ callbackUrl: "/" })}
                      className="block w-full text-left px-4 py-2 text-sm text-red-400 hover:text-red-300 hover:bg-[#3a3163]/50"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </nav>
    <WhatsNewModal />
    </>
  );
}
