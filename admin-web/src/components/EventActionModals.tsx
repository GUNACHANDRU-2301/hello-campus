import { useState } from "react";

import type { EventDto, PostponeEventWebPayload } from "../api/eventTypes";
import {
  getInclusiveIstEndDate,
  splitIsoToIstDateAnd24h,
} from "../api/eventsEndpoints";
import { Banner } from "./Feedback";
import { Modal } from "./Modal";
import { TimePicker12h } from "./TimePicker12h";

export function EventReasonModal({
  mode,
  event,
  isPending,
  apiError,
  onSubmit,
  onClose,
}: {
  readonly mode: "reject" | "cancel";
  readonly event: EventDto;
  readonly isPending: boolean;
  readonly apiError: string | null;
  readonly onSubmit: (reason: string) => void;
  readonly onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const errMsg = localError ?? apiError;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3 || reason.trim().length > 300) {
      setLocalError("Please provide a clear reason (3 to 300 characters).");
      return;
    }
    setLocalError(null);
    onSubmit(reason.trim());
  };

  const isCancel = mode === "cancel";
  return (
    <Modal
      title={isCancel ? "Cancel Event" : "Reject Event Submission"}
      subtitle={`"${event.title}"`}
      testId={`event-${mode}-modal`}
      onClose={onClose}
    >
      <form
        onSubmit={handleFormSubmit}
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
      >
        {isCancel ? (
          <Banner
            tone="warning"
            title="Audience notification"
            message="Cancelling updates the event status to CANCELLED and notifies the target audience."
          />
        ) : null}
        {errMsg ? (
          <Banner
            tone="danger"
            title="Cannot complete action"
            message={errMsg}
            testId="event-reason-error"
          />
        ) : null}
        <label style={{ fontSize: 13, fontWeight: 600 }}>
          {isCancel ? "Cancellation Reason *" : "Rejection Feedback *"}
          <textarea
            className="hc-input"
            rows={3}
            data-testid="event-reason-input"
            placeholder={
              isCancel
                ? "e.g., Auditorium maintenance"
                : "e.g., Please specify venue and timings"
            }
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            style={{ marginTop: 4, resize: "vertical" }}
          />
        </label>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            disabled={isPending}
            onClick={onClose}
          >
            Back
          </button>
          <button
            type="submit"
            className="hc-btn hc-btn-danger"
            data-testid={`event-${mode}-submit`}
            disabled={isPending}
          >
            {isPending
              ? "Saving..."
              : isCancel
                ? "Confirm Cancel Event"
                : "Reject Submission"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function EventPostponeModal({
  event,
  isPending,
  apiError,
  onSubmit,
  onClose,
}: {
  readonly event: EventDto;
  readonly isPending: boolean;
  readonly apiError: string | null;
  readonly onSubmit: (payload: PostponeEventWebPayload) => void;
  readonly onClose: () => void;
}) {
  const initialStart = splitIsoToIstDateAnd24h(event.startsAtIso);
  const initialEnd = splitIsoToIstDateAnd24h(event.endsAtIso);
  const [reason, setReason] = useState("");
  const [isAllDay, setIsAllDay] = useState(event.isAllDay);
  const [startDate, setStartDate] = useState(initialStart.date);
  const [endDate, setEndDate] = useState(getInclusiveIstEndDate(event));
  const [startTime, setStartTime] = useState(
    event.isAllDay ? "09:00" : initialStart.hhmm,
  );
  const [endTime, setEndTime] = useState(
    event.isAllDay ? "17:00" : initialEnd.hhmm,
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const errMsg = localError ?? apiError;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3 || reason.trim().length > 300) {
      setLocalError("Please provide a postponement reason (3 to 300 characters).");
      return;
    }
    if (!startDate) {
      setLocalError("Revised start date is required.");
      return;
    }
    const resolvedEnd = endDate && endDate >= startDate ? endDate : startDate;
    if (endDate && endDate < startDate) {
      setLocalError("End date cannot be earlier than start date.");
      return;
    }
    if (!isAllDay && resolvedEnd === startDate && endTime <= startTime) {
      setLocalError("End time must be after start time for single-day events.");
      return;
    }
    setLocalError(null);
    onSubmit({
      statusReason: reason.trim(),
      startDate,
      endDate: resolvedEnd,
      isAllDay,
      ...(isAllDay ? {} : { startTime, endTime }),
    });
  };

  return (
    <Modal
      title="Postpone Event"
      subtitle={`Reschedule "${event.title}" in Asia/Kolkata (IST)`}
      testId="event-postpone-modal"
      onClose={onClose}
    >
      <form
        onSubmit={handleFormSubmit}
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
      >
        {errMsg ? (
          <Banner
            tone="danger"
            title="Cannot postpone event"
            message={errMsg}
            testId="event-postpone-error"
          />
        ) : null}
        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Postponement Reason *
          <textarea
            className="hc-input"
            rows={2}
            data-testid="event-postpone-reason"
            placeholder="e.g., Moved by one week due to exams"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            style={{ marginTop: 4 }}
          />
        </label>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <input
            type="checkbox"
            checked={isAllDay}
            data-testid="event-postpone-allday"
            onChange={(e) => setIsAllDay(e.target.checked)}
          />
          All-day event (IST)
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            New Start Date
            <input
              type="date"
              className="hc-input"
              data-testid="event-postpone-start-date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={{ marginTop: 4 }}
            />
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            New End Date
            <input
              type="date"
              className="hc-input"
              data-testid="event-postpone-end-date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              style={{ marginTop: 4 }}
            />
          </label>
        </div>
        {!isAllDay ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Start Time (IST)
              </div>
              <TimePicker12h
                label="Postponed start time"
                testId="event-postpone-start-time"
                value={startTime}
                onChange={setStartTime}
              />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                End Time (IST)
              </div>
              <TimePicker12h
                label="Postponed end time"
                testId="event-postpone-end-time"
                value={endTime}
                onChange={setEndTime}
              />
            </div>
          </div>
        ) : null}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button
            type="button"
            className="hc-btn hc-btn-secondary"
            disabled={isPending}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="hc-btn hc-btn-primary"
            data-testid="event-postpone-submit"
            disabled={isPending}
          >
            {isPending ? "Saving..." : "Confirm Postpone"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
