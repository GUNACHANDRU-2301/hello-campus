import { TimePicker12h } from "./TimePicker12h";

export interface AnnouncementEventDraft {
  readonly eventTitle: string;
  readonly registrationUrl: string;
  readonly regDeadlineDate: string;
  readonly regDeadlineTime: string;
  readonly eventDate: string;
  readonly eventStartTime: string;
  readonly eventEndTime: string;
  readonly venue: string;
}

export function AnnouncementEventFields({
  draft,
  onChange,
}: {
  readonly draft: AnnouncementEventDraft;
  readonly onChange: (patch: Partial<AnnouncementEventDraft>) => void;
}) {
  return (
    <fieldset
      style={{
        border: "1px solid var(--hc-border)",
        borderRadius: 12,
        padding: 12,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        margin: 0,
      }}
    >
      <legend style={{ fontSize: 12, fontWeight: 700, padding: "0 6px" }}>
        Optional Event &amp; Registration Details (12h times)
      </legend>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Event Title
          <input
            type="text"
            className="hc-input"
            data-testid="ann-event-title"
            placeholder="e.g., AI Workshop"
            value={draft.eventTitle}
            onChange={(e) => onChange({ eventTitle: e.target.value })}
            style={{ marginTop: 4 }}
          />
        </label>
        <label style={{ fontSize: 13, fontWeight: 600 }}>
          Venue
          <input
            type="text"
            className="hc-input"
            data-testid="ann-venue"
            placeholder="e.g., Auditorium Hall B"
            value={draft.venue}
            onChange={(e) => onChange({ venue: e.target.value })}
            style={{ marginTop: 4 }}
          />
        </label>
      </div>

      <label style={{ fontSize: 13, fontWeight: 600 }}>
        Registration Link (https:// only)
        <input
          type="url"
          className="hc-input"
          data-testid="ann-reg-url"
          placeholder="https://events.campus.edu/register"
          value={draft.registrationUrl}
          onChange={(e) => onChange({ registrationUrl: e.target.value })}
          style={{ marginTop: 4 }}
        />
      </label>

      {draft.registrationUrl.trim() ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
          <label style={{ fontSize: 13, fontWeight: 600, flex: "1 1 160px" }}>
            Registration Deadline Date
            <input
              type="date"
              className="hc-input"
              data-testid="ann-reg-deadline-date"
              value={draft.regDeadlineDate}
              onChange={(e) => onChange({ regDeadlineDate: e.target.value })}
              style={{ marginTop: 4 }}
            />
          </label>
          {draft.regDeadlineDate ? (
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Deadline Time
              </div>
              <TimePicker12h
                label="Registration deadline time"
                testId="ann-reg-deadline-time"
                value={draft.regDeadlineTime}
                onChange={(val) => onChange({ regDeadlineTime: val })}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
        <label style={{ fontSize: 13, fontWeight: 600, flex: "1 1 160px" }}>
          Event Date
          <input
            type="date"
            className="hc-input"
            data-testid="ann-event-date"
            value={draft.eventDate}
            onChange={(e) => onChange({ eventDate: e.target.value })}
            style={{ marginTop: 4 }}
          />
        </label>
        {draft.eventDate ? (
          <>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Start Time
              </div>
              <TimePicker12h
                label="Event start time"
                testId="ann-event-start-time"
                value={draft.eventStartTime}
                onChange={(val) => onChange({ eventStartTime: val })}
              />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                End Time
              </div>
              <TimePicker12h
                label="Event end time"
                testId="ann-event-end-time"
                value={draft.eventEndTime}
                onChange={(val) => onChange({ eventEndTime: val })}
              />
            </div>
          </>
        ) : null}
      </div>
    </fieldset>
  );
}
