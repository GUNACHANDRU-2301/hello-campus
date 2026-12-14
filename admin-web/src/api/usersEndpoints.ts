import { webApiRequest } from "./apiClient";
import type {
  BulkAccountType,
  BulkImportCommitDto,
  BulkImportPreviewDto,
  ProvisionedUserDto,
  ResetUserPasswordDto,
} from "./types";

export const usersLifecycleApi = {
  downloadImportTemplate: (accountType: BulkAccountType): Promise<string> =>
    webApiRequest<string>(
      `/api/v1/users/import/template?accountType=${encodeURIComponent(accountType)}`,
      { responseType: "text" },
    ),

  previewUsersBulkImport: (
    accountType: BulkAccountType,
    file: File,
  ): Promise<BulkImportPreviewDto> => {
    const formData = new FormData();
    formData.append("accountType", accountType);
    formData.append("file", file);
    return webApiRequest<{ preview: BulkImportPreviewDto }>(
      "/api/v1/users/import/preview",
      { method: "POST", body: formData },
    ).then((r) => r.preview);
  },

  commitUsersBulkImport: (
    accountType: BulkAccountType,
    file: File,
  ): Promise<BulkImportCommitDto> => {
    const formData = new FormData();
    formData.append("accountType", accountType);
    formData.append("file", file);
    return webApiRequest<{ result: BulkImportCommitDto }>(
      "/api/v1/users/import/commit",
      { method: "POST", body: formData },
    ).then((r) => r.result);
  },

  unlockUser: (userId: string): Promise<ProvisionedUserDto> =>
    webApiRequest<{ user: ProvisionedUserDto }>(
      `/api/v1/users/${userId}/unlock`,
      { method: "POST" },
    ).then((r) => r.user),

  resetUserPassword: (
    userId: string,
    temporaryPassword?: string,
  ): Promise<ResetUserPasswordDto> =>
    webApiRequest<ResetUserPasswordDto>(
      `/api/v1/users/${userId}/reset-password`,
      {
        method: "POST",
        body: temporaryPassword?.trim()
          ? { temporaryPassword: temporaryPassword.trim() }
          : {},
      },
    ),

  deactivateUser: (userId: string): Promise<ProvisionedUserDto> =>
    webApiRequest<{ user: ProvisionedUserDto }>(
      `/api/v1/users/${userId}/deactivate`,
      { method: "POST" },
    ).then((r) => r.user),

  reactivateUser: (userId: string): Promise<ProvisionedUserDto> =>
    webApiRequest<{ user: ProvisionedUserDto }>(
      `/api/v1/users/${userId}/reactivate`,
      { method: "POST" },
    ).then((r) => r.user),

  updateStudentDetails: (
    userId: string,
    input: { readonly fullName?: string; readonly rollNumber?: string },
  ): Promise<ProvisionedUserDto> =>
    webApiRequest<{ user: ProvisionedUserDto }>(`/api/v1/users/${userId}`, {
      method: "PATCH",
      body: input,
    }).then((r) => r.user),
};
