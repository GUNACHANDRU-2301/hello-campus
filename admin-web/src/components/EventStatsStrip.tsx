import {
  CalendarCheck,
  CalendarDays,
  Clock,
  FileEdit,
  Hourglass,
  Sparkles,
} from "lucide-react";

import type { EventDto } from "../api/eventTypes";
import { SkeletonBlock } from "./Feedback";

export function EventStatsStrip({
  allEvents,
  todayEvents,
  isLoading,
}: {
  readonly allEvents: readonly EventDto[];
  readonly todayEvents: readonly EventDto[];
  readonly isLoading: boolean;
}) {
  const totalCount = allEvents.length;
  const todayCount = todayEvents.length;
  const happeningNowCount = todayEvents.filter(
    (e) => e.liveStatus === "HAPPENING_NOW",
  ).length;
  const upcomingCount = allEvents.filter(
    (e) => e.liveStatus === "UPCOMING",
  ).length;
  const pendingCount = allEvents.filter(
    (e) => e.workflowStatus === "pending_approval",
  ).length;
  const draftCount = allEvents.filter(
    (e) => e.workflowStatus === "draft",
  ).length;

  const cards = [
    {
      key: "total",
      label: "Total Events",
      value: totalCount,
      sub: "Scoped catalog",
      icon: CalendarDays,
    },
    {
      key: "today",
      label: "Today's Events",
      value: todayCount,
      sub: "IST academic day",
      icon: CalendarCheck,
    },
    {
      key: "happening",
      label: "Happening Now",
      value: happeningNowCount,
      sub: "Live on campus",
      icon: Sparkles,
    },
    {
      key: "upcoming",
      label: "Upcoming Events",
      value: upcomingCount,
      sub: "Scheduled next",
      icon: Clock,
    },
    {
      key: "pending",
      label: "Pending Approvals",
      value: pendingCount,
      sub: "Awaiting review",
      icon: Hourglass,
    },
    {
      key: "drafts",
      label: "Draft Events",
      value: draftCount,
      sub: "Unpublished",
      icon: FileEdit,
    },
  ] as const;

  return (
    <div
      className="hc-grid-stats"
      style={{ gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))" }}
      data-testid="events-stats-strip"
    >
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.key}
            className="hc-card"
            data-testid={`events-stat-${c.key}`}
            style={{
              padding: 16,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                color: "var(--hc-text-secondary)",
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <span>{c.label}</span>
              <Icon size={15} />
            </div>
            {isLoading ? (
              <SkeletonBlock height={28} width="50%" />
            ) : (
              <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.1 }}>
                {c.value}
              </div>
            )}
            <div style={{ fontSize: 11, color: "var(--hc-text-secondary)" }}>
              {c.sub}
            </div>
          </div>
        );
      })}
    </div>
  );
}
