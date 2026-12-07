import type { ProvisionedUserDto, SlotTypeValue } from "../api/types";

export function TimetableFacultyPicker({
  slotType,
  facultyUsers,
  selectedFacultyIds,
  onToggle,
}: {
  readonly slotType: SlotTypeValue;
  readonly facultyUsers: readonly ProvisionedUserDto[];
  readonly selectedFacultyIds: readonly string[];
  readonly onToggle: (facultyId: string) => void;
}) {
  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
        Assign Faculty (Multi-select up to 6)
      </div>
      {slotType === "FREE" ? (
        <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
          FREE periods do not accept faculty assignments.
        </div>
      ) : facultyUsers.length === 0 ? (
        <div style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}>
          No faculty accounts found in scope.
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
            gap: 8,
            maxHeight: 160,
            overflowY: "auto",
            padding: 8,
            border: "1px solid var(--hc-border)",
            borderRadius: 10,
          }}
        >
          {facultyUsers.map((u) => {
            const fac = u.faculty!;
            const checked = selectedFacultyIds.includes(fac.id);
            return (
              <label
                key={fac.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  data-testid={`slot-faculty-${fac.id}`}
                  checked={checked}
                  onChange={() => onToggle(fac.id)}
                />
                <span>
                  <strong>{fac.initials}</strong> · {u.fullName}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
