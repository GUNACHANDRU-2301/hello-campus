import { useState } from "react";

import {
  splitSlotsByConfig,
  toOutOfBoundsErrorState,
  validateCopyDayRow,
} from "../api/timetableSlotValidation";
import type { TimetableSlotDto } from "../api/types";
import { Banner } from "../components/Feedback";
import { TimetableAuditPanel } from "../components/TimetableAuditPanel";
import { TimetableConfigEditor } from "../components/TimetableConfigEditor";
import { TimetableGrid } from "../components/TimetableGrid";
import { TimetableHeaderCard } from "../components/TimetableHeaderCard";
import { TimetableOutOfBoundsRecovery } from "../components/TimetableOutOfBoundsRecovery";
import { TimetableSlotModal } from "../components/TimetableSlotModal";
import { useTimetableBuilder } from "../hooks/useTimetableBuilder";

export function TimetableBuilderPage() {
  const tt = useTimetableBuilder();
  const [showConfig, setShowConfig] = useState(false);
  const [showAudit, setShowAudit] = useState(false);
  const [modalTarget, setModalTarget] = useState<{
    readonly dayOrder: number;
    readonly periodNumber: number;
    readonly editing: TimetableSlotDto | null;
  } | null>(null);

  const { invalidSlots } = splitSlotsByConfig(
    tt.workingSlots,
    tt.effectiveConfig,
  );

  function handleSaveDraftClick() {
    if (invalidSlots.length > 0) {
      tt.setSuccessMsg(null);
      tt.setServerError(
        toOutOfBoundsErrorState(invalidSlots, tt.effectiveConfig),
      );
      return;
    }
    tt.saveDraftMutation.mutate();
  }

  return (
    <div className="hc-page" data-testid="timetable-builder-page">
      <TimetableHeaderCard
        canEdit={tt.canEditTimetable}
        classes={tt.classes}
        selectedClassId={tt.selectedClassId}
        onClassChange={(id) => {
          tt.setSelectedClassId(id);
          tt.setDirty(false);
          tt.setServerError(null);
          tt.setSuccessMsg(null);
        }}
        academicTerm={tt.academicTerm}
        onTermChange={(t) => {
          tt.setAcademicTerm(t);
          tt.setDirty(false);
          tt.setServerError(null);
        }}
        distinctTerms={tt.distinctTerms}
        hasConfig={Boolean(tt.configQuery.data)}
        draftVersion={
          tt.activeDraftId ? (tt.draftQuery.data?.version ?? null) : null
        }
        publishedVersion={tt.publishedQuery.data?.timetable?.version ?? null}
        dirty={tt.dirty}
        canSaveDraft={Boolean(
          tt.selectedClassId &&
          tt.academicTerm.trim() &&
          tt.workingSlots.length > 0,
        )}
        savingDraft={tt.saveDraftMutation.isPending}
        onSaveDraft={handleSaveDraftClick}
        canPublish={Boolean(tt.activeDraftId && !tt.dirty)}
        publishing={tt.publishMutation.isPending}
        onPublish={() => {
          if (tt.activeDraftId) tt.publishMutation.mutate(tt.activeDraftId);
        }}
        showConfig={showConfig}
        onToggleConfig={() => setShowConfig((v) => !v)}
        showAudit={showAudit}
        onToggleAudit={() => setShowAudit((v) => !v)}
      />

      {!tt.canEditTimetable ? (
        <Banner
          tone="info"
          title="Read-Only Mode"
          message="Only the department HOD can edit timetables"
          testId="tt-readonly-note"
        />
      ) : null}

      {tt.canEditTimetable &&
      !tt.configQuery.data &&
      !tt.configQuery.isLoading &&
      tt.selectedClassId ? (
        <Banner
          tone="warning"
          title="Configure TimetableConfig First"
          message="Open Edit TimetableConfig above and save periods & cycle length before saving a draft."
          testId="tt-missing-config-banner"
        />
      ) : null}
      {tt.serverError ? (
        <div
          className="hc-banner"
          data-testid="timetable-conflict-banner"
          role="alert"
          style={{
            backgroundColor: "var(--hc-danger-bg)",
            color: "var(--hc-danger-fg)",
            borderColor: "var(--hc-danger-border)",
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            {tt.serverError.message}
          </div>
          {tt.serverError.details.length > 0 ? (
            <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
              {tt.serverError.details.map((d, i) => (
                <li key={`${d.field ?? "e"}-${i}`}>{d.message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {tt.successMsg ? (
        <Banner
          tone="success"
          title="Confirmed"
          message={tt.successMsg}
          testId="timetable-success-banner"
        />
      ) : null}
      {tt.canEditTimetable && showConfig ? (
        <TimetableConfigEditor
          initialConfig={tt.effectiveConfig}
          classes={tt.classes}
          currentClassId={tt.selectedClassId}
          workingSlots={tt.workingSlots}
          saving={tt.saveConfigMutation.isPending}
          onSave={(cfg) =>
            tt.saveConfigMutation.mutate(cfg, {
              onSuccess: () => setShowConfig(false),
            })
          }
        />
      ) : null}

      <TimetableOutOfBoundsRecovery
        config={tt.effectiveConfig}
        issues={invalidSlots}
        readOnly={!tt.canEditTimetable}
        onEditSlot={(slot) => {
          if (tt.canEditTimetable) {
            setModalTarget({
              dayOrder: slot.dayOrder,
              periodNumber: slot.periodNumber,
              editing: slot,
            });
          }
        }}
        onTrimSlot={(slot, nextSpan) => {
          tt.setWorkingSlots((prev) =>
            prev.map((s) =>
              s.dayOrder === slot.dayOrder &&
              s.periodNumber === slot.periodNumber
                ? { ...s, periodSpan: nextSpan }
                : s,
            ),
          );
          tt.setDirty(true);
          tt.setSuccessMsg(null);
          tt.setServerError(null);
        }}
        onRemoveSlot={(slot) => {
          tt.setWorkingSlots((prev) =>
            prev.filter(
              (s) =>
                !(
                  s.dayOrder === slot.dayOrder &&
                  s.periodNumber === slot.periodNumber
                ),
            ),
          );
          tt.setDirty(true);
          tt.setSuccessMsg(null);
          tt.setServerError(null);
        }}
        onRemoveAll={() => {
          const invalidCoords = new Set(
            invalidSlots.map(
              (item) => `${item.slot.dayOrder}:${item.slot.periodNumber}`,
            ),
          );
          tt.setWorkingSlots((prev) =>
            prev.filter(
              (s) => !invalidCoords.has(`${s.dayOrder}:${s.periodNumber}`),
            ),
          );
          tt.setDirty(true);
          tt.setSuccessMsg(null);
          tt.setServerError(null);
        }}
      />

      <TimetableGrid
        config={tt.effectiveConfig}
        slots={tt.workingSlots}
        conflictCoords={tt.conflictCoords}
        readOnly={!tt.canEditTimetable}
        onAddSlot={(dayOrder, periodNumber) => {
          if (tt.canEditTimetable) {
            setModalTarget({ dayOrder, periodNumber, editing: null });
          }
        }}
        onEditSlot={(slot) => {
          if (tt.canEditTimetable) {
            setModalTarget({
              dayOrder: slot.dayOrder,
              periodNumber: slot.periodNumber,
              editing: slot,
            });
          }
        }}
        onCopyDayRow={(sourceDayOrder, targetDayOrder) => {
          const copyCheck = validateCopyDayRow(
            tt.workingSlots,
            sourceDayOrder,
            targetDayOrder,
            tt.effectiveConfig,
          );
          if (!copyCheck.ok) {
            tt.setSuccessMsg(null);
            tt.setServerError({
              message: copyCheck.message,
              details: copyCheck.details,
            });
            return;
          }
          const copied = tt.workingSlots
            .filter((s) => s.dayOrder === sourceDayOrder)
            .map((s) => ({
              ...s,
              id: undefined,
              dayOrder: targetDayOrder,
            }));
          tt.setWorkingSlots((prev) =>
            [
              ...prev.filter((s) => s.dayOrder !== targetDayOrder),
              ...copied,
            ].sort(
              (a, b) =>
                a.dayOrder - b.dayOrder || a.periodNumber - b.periodNumber,
            ),
          );
          tt.setDirty(true);
          tt.setSuccessMsg(null);
          tt.setServerError(null);
        }}
      />

      {showAudit ? (
        <TimetableAuditPanel audits={tt.auditQuery.data ?? []} />
      ) : null}
      {tt.canEditTimetable && modalTarget ? (
        <TimetableSlotModal
          config={tt.effectiveConfig}
          existingSlots={tt.workingSlots}
          editingSlot={modalTarget.editing}
          facultyUsers={tt.facultyUsers}
          initialDayOrder={modalTarget.dayOrder}
          initialPeriodNumber={modalTarget.periodNumber}
          onSave={(nextSlot) => {
            const orig = modalTarget.editing;
            tt.setWorkingSlots((prev) =>
              [
                ...prev.filter(
                  (s) =>
                    !(
                      (s.dayOrder === nextSlot.dayOrder &&
                        s.periodNumber === nextSlot.periodNumber) ||
                      (orig &&
                        s.dayOrder === orig.dayOrder &&
                        s.periodNumber === orig.periodNumber)
                    ),
                ),
                nextSlot,
              ].sort(
                (a, b) =>
                  a.dayOrder - b.dayOrder || a.periodNumber - b.periodNumber,
              ),
            );
            tt.setDirty(true);
            tt.setSuccessMsg(null);
            tt.setServerError(null);
            setModalTarget(null);
          }}
          onDelete={
            modalTarget.editing
              ? () => {
                  tt.setWorkingSlots((prev) =>
                    prev.filter(
                      (s) =>
                        !(
                          s.dayOrder === modalTarget.editing!.dayOrder &&
                          s.periodNumber === modalTarget.editing!.periodNumber
                        ),
                    ),
                  );
                  tt.setDirty(true);
                  tt.setSuccessMsg(null);
                  setModalTarget(null);
                }
              : undefined
          }
          onClose={() => setModalTarget(null)}
        />
      ) : null}
    </div>
  );
}
