import React, { useCallback, useState } from "react";
import DeleteAction from "./deleteAction/DeleteAction";
import DraftAction from "./draftAction/DraftAction";
import VersionAction from "./versionAction/VersionAction";
import ShareAction from "./shareAction/ShareAction";
import { CqlLibrary } from "@madie/madie-models";
import {
  checkUserCanEdit,
  FeatureFlags,
  LibraryChangeVersionAction,
  LibraryCompareVersionsAction,
  LibraryHistoryAction,
  LibraryTransferAction,
  useFeatureFlags,
  useOktaTokens,
  useUserRoles,
} from "@madie/madie-util";
import ReviewAction from "./reviewAction/ReviewAction";

export const ALL_REVIEWS_TAB = 3;
export const MY_REVIEWS_TAB = 4;

interface PropTypes {
  selectedLibraries: CqlLibrary[];
  setDeleteDraftDialog: (value: any) => void;
  setSelectedCqlLibrary: (value: any) => void;
  setCreateDraftDialog: (value: any) => void;
  setShareDialog: (value: any) => void;
  createVersion: () => void;
  owners: string[];
  activeTab: number;
  setTransferDialog: (value: any) => void;
  openLibraryHistoryDialog: () => void;
  setCompareVersionsDialog: any;
  setChangeVersionDialog?: (value: any) => void;
  setReviewDialog: (value: any) => void;
  checkExternal: boolean;
}

export function CqlLibraryListActionCenter(props: PropTypes) {
  const {
    selectedLibraries,
    setDeleteDraftDialog,
    setCreateDraftDialog,
    createVersion,
    owners,
    openLibraryHistoryDialog,
    activeTab,
    setShareDialog,
    setTransferDialog,
    setCompareVersionsDialog,
    setChangeVersionDialog,
    setReviewDialog,
    checkExternal,
  } = props;
  const featureFlags: FeatureFlags = useFeatureFlags();
  const { getUserName } = useOktaTokens();
  const userName = getUserName();
  const userRoles = useUserRoles();
  const canEdit = selectedLibraries
    ? checkUserCanEdit(
        selectedLibraries[0]?.librarySet?.owner,
        selectedLibraries[0]?.librarySet?.acls
      )
    : false;
  const [isSharedWithUser] = useState<boolean>(true);

  function deleteLibrary() {
    setDeleteDraftDialog({
      open: true,
      cqlLibrary: selectedLibraries[0],
    });
  }
  function createDraft() {
    setCreateDraftDialog({
      open: true,
      cqlLibrary: selectedLibraries[0],
    });
  }

  const shareLibrary = useCallback(
    (actionType: string) => {
      const shareOption =
        actionType === "Unshare" && activeTab === 1
          ? "UnshareFromMe"
          : actionType;

      setShareDialog({ open: true, option: shareOption });
    },
    [setShareDialog, activeTab]
  );

  const transferLibrary = useCallback(() => {
    if (selectedLibraries?.length > 0) {
      setTransferDialog({ open: true });
    }
  }, [selectedLibraries?.length, setTransferDialog]);

  const compareVersions = useCallback(() => {
    if (selectedLibraries?.length === 2) {
      setCompareVersionsDialog(true);
    }
  }, [selectedLibraries?.length, setCompareVersionsDialog]);

  const reviewLibrary = useCallback(() => {
    if (selectedLibraries?.length === 1) {
      setReviewDialog?.({
        open: true,
        libraryId: selectedLibraries[0]?.id,
      });
    }
  }, [selectedLibraries, setReviewDialog]);

  const isReviewTab =
    activeTab === ALL_REVIEWS_TAB || activeTab === MY_REVIEWS_TAB;

  const canReview = (isReviewTab && !!userRoles?.isReviewer) || canEdit;

  const PipeSeparator = () => (
    <span
      aria-hidden="true"
      style={{ color: "#8C8C8C", display: "inline-flex", alignItems: "center" }}
    >
      |
    </span>
  );

  const reviewAction = featureFlags?.LibraryReviewStatus && (
    <ReviewAction
      libraries={selectedLibraries}
      onClick={reviewLibrary}
      canReview={canReview}
    />
  );

  return (
    <div data-testid="action-center">
      {!isReviewTab && (
        <>
          <DeleteAction
            onClick={deleteLibrary}
            selectedLibraries={selectedLibraries}
            checkExternal={checkExternal}
          />
          <ShareAction
            libraries={selectedLibraries}
            canEdit={canEdit}
            onClick={shareLibrary}
            userName={userName}
            owners={owners}
            isSharedWithUser={isSharedWithUser}
            activeTab={activeTab}
            checkExternal={checkExternal}
          />
          <LibraryTransferAction
            libraries={selectedLibraries}
            onClick={transferLibrary}
            activeTab={activeTab}
            checkExternal={checkExternal}
          />

          <PipeSeparator />

          <VersionAction
            libraries={selectedLibraries}
            canEdit={canEdit}
            onClick={createVersion}
            checkExternal={checkExternal}
          />

          {featureFlags?.LibraryChangeVersion && (
            <LibraryChangeVersionAction
              libraries={selectedLibraries}
              canEdit={canEdit}
              onClick={() => setChangeVersionDialog?.(true)}
            />
          )}

          <DraftAction
            libraries={selectedLibraries}
            canEdit={canEdit}
            onClick={createDraft}
            checkExternal={checkExternal}
          />

          <PipeSeparator />

          <LibraryHistoryAction
            libraries={selectedLibraries}
            onClick={openLibraryHistoryDialog}
            checkExternal={checkExternal}
          />
          <LibraryCompareVersionsAction
            libraries={selectedLibraries}
            onClick={compareVersions}
            checkExternal={checkExternal}
          />

          {reviewAction && <PipeSeparator />}
        </>
      )}

      {reviewAction}
    </div>
  );
}
