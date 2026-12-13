import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import type {
  AnnouncementAttachmentDto,
  AnnouncementDto,
  CreateAnnouncementWebPayload,
  UpdateAnnouncementWebPayload,
} from "../api/announcementTypes";
import { announcementsWebApi } from "../api/announcementsEndpoints";
import { ApiHttpError } from "../api/apiClient";
import { adminApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { getHodDepartmentIds, isCampusWideAdmin } from "../auth/roleUtils";
import { AnnouncementCardList } from "../components/AnnouncementCardList";
import { AnnouncementFormModal } from "../components/AnnouncementFormModal";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Banner, SkeletonBlock } from "../components/Feedback";
import { useToast } from "../components/ToastProvider";

export function AnnouncementsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const campusAdmin = isCampusWideAdmin(user);
  const hodDeptIds = useMemo(
    () => (user ? getHodDepartmentIds(user) : []),
    [user],
  );

  const [search, setSearch] = useState("");
  const [modalState, setModalState] = useState<
    | { readonly kind: "closed" }
    | { readonly kind: "create" }
    | { readonly kind: "edit"; readonly item: AnnouncementDto }
  >({ kind: "closed" });
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementDto | null>(
    null,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(
    null,
  );

  const announcementsQuery = useQuery({
    queryKey: ["announcements", search],
    queryFn: () => announcementsWebApi.list(search),
  });
  const departmentsQuery = useQuery({
    queryKey: ["departments"],
    queryFn: () => adminApi.listDepartments(),
  });
  const classesQuery = useQuery({
    queryKey: ["classes"],
    queryFn: () => adminApi.listClasses(),
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateAnnouncementWebPayload) =>
      announcementsWebApi.create(payload),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["announcements"] });
      setModalState({ kind: "closed" });
      setFormError(null);
      showToast({
        tone: "success",
        title: "Announcement published",
        message: `"${created.title}" is now visible to the selected audience.`,
      });
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiHttpError
          ? err.message
          : "Unable to publish announcement.",
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: (input: {
      readonly id: string;
      readonly payload: UpdateAnnouncementWebPayload;
    }) => announcementsWebApi.update(input.id, input.payload),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ["announcements"] });
      setModalState({ kind: "closed" });
      setFormError(null);
      showToast({
        tone: "success",
        title: "Announcement updated",
        message: `"${updated.title}" has been updated.`,
      });
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiHttpError
          ? err.message
          : "Unable to update announcement.",
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => announcementsWebApi.softDelete(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["announcements"] });
      const title = deleteTarget?.title ?? "Announcement";
      setDeleteTarget(null);
      setDeleteError(null);
      showToast({
        tone: "success",
        title: "Announcement deleted",
        message: `"${title}" was removed.`,
      });
    },
    onError: (err) => {
      setDeleteError(
        err instanceof ApiHttpError
          ? err.message
          : "Unable to delete announcement.",
      );
    },
  });

  const handleDownloadAttachment = async (att: AnnouncementAttachmentDto) => {
    try {
      setDownloadingFileId(att.fileId);
      const blob = await announcementsWebApi.downloadAttachmentBlob(
        att.downloadUrl,
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = att.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast({
        tone: "danger",
        title: "Download failed",
        message:
          err instanceof ApiHttpError
            ? err.message
            : "Could not download attachment.",
      });
    } finally {
      setDownloadingFileId(null);
    }
  };

  return (
    <div data-testid="announcements-page" className="hc-page">
      <div className="hc-page-head">
        <div>
          <h1 className="hc-title">Announcements</h1>
          <p className="hc-subtitle">
            {campusAdmin
              ? "Publish and manage campus-wide, department, and class announcements with attachments."
              : "Publish announcements for your department or selected classes in your department."}
          </p>
        </div>
        <button
          type="button"
          className="hc-btn hc-btn-primary"
          data-testid="ann-open-create-btn"
          onClick={() => {
            setFormError(null);
            setModalState({ kind: "create" });
          }}
        >
          + New Announcement
        </button>
      </div>

      <div className="hc-card" style={{ display: "flex", gap: 12 }}>
        <input
          type="search"
          className="hc-input"
          placeholder="Search announcements by title, body, or event..."
          aria-label="Search announcements"
          data-testid="ann-search-input"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {announcementsQuery.isError ? (
        <Banner
          tone="danger"
          title="Unable to load announcements"
          message={
            announcementsQuery.error instanceof ApiHttpError
              ? announcementsQuery.error.message
              : "Check backend connectivity and try again."
          }
          testId="ann-list-error"
        />
      ) : announcementsQuery.isLoading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <SkeletonBlock height={90} />
          <SkeletonBlock height={90} />
        </div>
      ) : (announcementsQuery.data?.length ?? 0) === 0 ? (
        <Banner
          tone="info"
          title="No announcements yet"
          message="Publish a notice above to notify students and staff."
          testId="ann-empty-banner"
        />
      ) : (
        <AnnouncementCardList
          announcements={announcementsQuery.data ?? []}
          departments={departmentsQuery.data ?? []}
          classes={classesQuery.data ?? []}
          downloadingFileId={downloadingFileId}
          onDownloadAttachment={(att) => void handleDownloadAttachment(att)}
          onEdit={(item) => {
            setFormError(null);
            setModalState({ kind: "edit", item });
          }}
          onDelete={(item) => {
            setDeleteError(null);
            setDeleteTarget(item);
          }}
        />
      )}

      {modalState.kind !== "closed" ? (
        <AnnouncementFormModal
          mode={modalState.kind}
          initial={modalState.kind === "edit" ? modalState.item : null}
          campusAdmin={campusAdmin}
          hodDepartmentIds={hodDeptIds}
          departments={departmentsQuery.data ?? []}
          classes={classesQuery.data ?? []}
          isPending={createMutation.isPending || updateMutation.isPending}
          apiError={formError}
          onSubmitCreate={(payload) => createMutation.mutate(payload)}
          onSubmitEdit={(id, payload) => updateMutation.mutate({ id, payload })}
          onClose={() => setModalState({ kind: "closed" })}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          title="Delete Announcement"
          message={`Remove "${deleteTarget.title}"? Students and staff will no longer see it or download its files.`}
          confirmLabel="Delete Announcement"
          destructive
          isPending={deleteMutation.isPending}
          error={deleteError}
          onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}
