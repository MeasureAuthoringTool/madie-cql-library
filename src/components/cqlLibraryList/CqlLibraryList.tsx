import React, {
  useMemo,
  useState,
  useRef,
  HTMLProps,
  forwardRef,
  useEffect,
  SyntheticEvent,
  MouseEvent,
  useCallback,
} from "react";
import {
  useReactTable,
  ColumnDef,
  getCoreRowModel,
  flexRender,
} from "@tanstack/react-table";
import Popover from "@mui/material/Popover";
import "styled-components/macro";
import { CqlLibrary } from "@madie/madie-models";
import CreatVersionDialog from "../createVersionDialog/CreateVersionDialog";
import CreateDraftDialog from "../createDraftDialog/CreateDraftDialog";
import Snackbar from "@mui/material/Snackbar";
import MuiAlert, { AlertProps } from "@mui/material/Alert";
import {
  checkUserCanDelete,
  checkUserCanEdit,
  useFeatureFlags,
  useCqlLibraryServiceApi,
  useUserRoles,
  ManageReviewDialog,
  LibraryCompareVersionsDialog,
  LibraryChangeVersionDialog,
  LibraryTransferDialog,
  checkExternalLibrary,
} from "@madie/madie-util";
import {
  Button,
  MadieDeleteDialog,
  MadieTable,
  Pagination,
  TruncateText,
  MadieTooltipIcon,
} from "@madie/madie-design-system/dist/react";
import LibraryShareDialog from "../common/libraryShareDialog/LibraryShareDialog";
import { CqlLibraryListActionCenter } from "../cqlLibraryLanding/cqlLibraryListActionCenter/CqlLibraryListActionCenter";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import { useNavigate, useLocation } from "react-router-dom";
import queryString from "query-string";
import { CollapseIcon, ExpandIcon } from "./LibraryListTableRightArrowIcons";
import * as _ from "lodash";
import { Chip, Tooltip } from "@mui/material";
import {
  getLibrarySearchCriteria,
  LibrarySource,
} from "../cqlLibraryLanding/librarySearch";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import LibrarySearchToolbar from "./LibrarySearchToolbar";
import "./CqlLibraryList.scss";
import ReviewDialog from "../common/reviewDialog/ReviewDialog";

export const TRANSFER_LIBRARY_SUCCESS =
  "The library(s) were successfully transferred. If you chose to retain share access, you will still be able to edit the libraries.";
export const TRANSFER_LIBRARY_FAILURE =
  "Unable to transfer the selected library(s) to the harpId. If the error persists, please contact the help desk.";

type ReviewableLibrary = CqlLibrary & {
  reviewStatus?: string;
  reviewers?: string[];
};

const REVIEW_TOOLTIP_STATUSES = new Set(["Ready", "In Progress", "Complete"]);

const shouldShowReviewerTooltip = (
  reviewStatus?: string,
  reviewers?: string[]
): boolean => {
  return (
    !!reviewStatus &&
    REVIEW_TOOLTIP_STATUSES.has(reviewStatus) &&
    !!reviewers?.length
  );
};

const Alert = forwardRef<HTMLDivElement, AlertProps>(function Alert(
  props,
  ref
) {
  return <MuiAlert elevation={6} ref={ref} variant="filled" {...props} />;
});

const INITIAL_DELETE_DRAFT_STATE = {
  open: false,
  cqlLibrary: null,
};

export function sortResults(data, sortBy, descending = false) {
  // no sort, return same
  if (!sortBy) return data;
  return [...data].sort((a, b) => {
    const aValue = a[sortBy];
    const bValue = b[sortBy];

    // decide how to sort based on type
    if (typeof aValue === "string" && typeof bValue === "string") {
      //and direction
      return descending
        ? bValue.localeCompare(aValue)
        : aValue.localeCompare(bValue);
    }
    //type
    return descending //direction
      ? (bValue as any) - (aValue as any)
      : (aValue as any) - (bValue as any);
  });
}

function IndeterminateCheckbox({
  indeterminate,
  className = "",
  onChange,
  id,
  ...rest
}: {
  indeterminate?: boolean;
} & HTMLProps<HTMLInputElement>) {
  const ref = useRef<HTMLInputElement>(null!);

  useEffect(() => {
    if (typeof indeterminate === "boolean") {
      ref.current.indeterminate = !rest.checked && indeterminate;
    }
  }, [ref, indeterminate]);

  return (
    <input
      type="checkbox"
      ref={ref}
      className={className + " cursor-pointer"}
      onChange={onChange}
      {...rest}
    />
  );
}

export default function CqlLibraryList({
  cqlLibraryList = [],
  onListUpdate,
  setSelectedLibraries,
  deleteDraftDialog,
  setDeleteDraftDialog,
  selectedCQLLibrary,
  setSelectedCqlLibrary,
  createVersionDialog,
  setCreateVersionDialog,
  createDraftDialog,
  shareDialog,
  setShareDialog,
  transferDialog,
  setTransferDialog,
  compareVersionsDialog,
  setCompareVersionsDialog,
  setCreateDraftDialog,
  setOwners,
  owners,
  openLibraryHistoryDialog,
  setSnackBar,
  snackBar,
  totalItems,
  activeTab,
  totalPages,
  visibleItems,
  offset,
  currentSort,
  currentDirection,
  setCurrentSort,
  setCurrentDirection,
  setSearchCriteria,
  handlePageChange,
  curLimit,
  curPage,
  searchCriteria,
  librarySource = LibrarySource.ALL,
  setLibrarySource,
  setToastOpen,
  setToastMessage,
  setToastType,
  setStatusHandler,
}) {
  const [selectedIdForExpansion, setSelectedIdForExpansion] = useState(null);
  const [isRowExpanded, setIsRowExpanded] = useState<boolean>(false);
  const [selectedExpandedLibrariesIds, setSelectedExpandedLibrariesIds] =
    useState([]);
  const [expandedSectionData, setExpandedSectionData] = useState<CqlLibrary[]>(
    []
  );
  const [reviewDialog, setReviewDialog] = useState({
    open: false,
    measureId: "",
  });
  const [changeVersionDialogOpen, setChangeVersionDialogOpen] = useState(false);
  const [changeVersionSubmitting, setChangeVersionSubmitting] =
    useState<boolean>(false);

  const handleReviewDialogClose = () => {
    setReviewDialog({
      open: false,
      measureId: "",
    });
  };

  const featureFlags = useFeatureFlags();
  const userRoles = useUserRoles();
  const navigate = useNavigate();
  const { search } = useLocation();
  const values = queryString.parse(search);

  const openCreateVersionDialog = async () => {
    await cqlLibraryServiceApi
      .fetchCqlLibrary(selectedLibraries[0].id)
      .then((cqlLibrary) => {
        setSelectedCqlLibrary(cqlLibrary);
        setCreateVersionDialog({
          open: true,
          cqlLibraryId: cqlLibrary.id,
          cqlLibraryError: cqlLibrary.cqlErrors,
          isCqlPresent: cqlLibrary && cqlLibrary.cql?.trim().length > 0,
        });
      })
      .catch(() => {
        setSnackBar({
          message: "An error occurred while fetching the CQL Library!",
          open: true,
          severity: "error",
        });
      });
  };

  const handleSort = (sort: string) => {
    let sortChange = "";
    let directionChange = "";
    if (sort === currentSort) {
      if (currentDirection === "ASC") {
        sortChange = sort;
        directionChange = "DESC";
      }
    } else {
      sortChange = sort;
      directionChange = "ASC";
    }
    setCurrentSort(sortChange);
    setCurrentDirection(directionChange);
    handlePageChange(null, 1);
  };

  const handleLimitChange = (e) => {
    navigate(`?tab=${activeTab}&page=1&limit=${e.target.value}`);
  };

  useEffect(() => {
    const cqlLibraryPageOptions = JSON.parse(
      window.localStorage.getItem("cqlLibraryPageOptions")
    );

    if (cqlLibraryPageOptions) {
      if (
        !Object.keys(values).length &&
        Object.keys(cqlLibraryPageOptions).length
      ) {
        const { page, limit } = cqlLibraryPageOptions;
        navigate(`?tab=${activeTab}&page=${page}&limit=${limit}`);
      }
    }
  }, [values, navigate, activeTab]);

  const cqlLibraryServiceApi = useRef(useCqlLibraryServiceApi()).current;
  // pull info from some query url
  // const curPage = (values.page && Number(values.page)) || 1;
  // can we do stuff
  const canGoNext = (() => {
    return curPage < totalPages;
  })();
  const canGoPrev = Number(values?.page) > 1;
  const handleDialogClose = () => {
    setCreateVersionDialog({
      open: false,
      cqlLibraryId: "",
      cqlLibraryError: "",
      isCqlPresent: true,
    });
    setCreateDraftDialog({ open: false, cqlLibrary: null });
    setDeleteDraftDialog({ ...INITIAL_DELETE_DRAFT_STATE });
    setCompareVersionsDialog(false);
  };

  const handleSnackBarClose = (
    event?: SyntheticEvent | Event,
    reason?: string
  ) => {
    if (reason === "clickaway") {
      return;
    }
    setSnackBar({ ...snackBar, open: false });
  };

  const createVersion = async (isMajor: boolean) => {
    await cqlLibraryServiceApi
      .createVersion(createVersionDialog.cqlLibraryId, isMajor)
      .then(async () => {
        handleDialogClose();
        await onListUpdate();
        table.resetRowSelection();
        setSnackBar({
          message: "New version of CQL Library is Successfully created",
          open: true,
          severity: "success",
        });
      })
      .catch((error) => {
        handleDialogClose();
        const errorData = error?.response?.data;
        if (errorData?.status == 400) {
          setSnackBar({
            message: "Requested Cql Library cannot be versioned",
            open: true,
            severity: "error",
          });
        } else if (errorData?.status == 403) {
          setSnackBar({
            message: "User is unauthorized to create a version",
            open: true,
            severity: "error",
          });
        } else {
          setSnackBar({
            message: errorData?.message,
            open: true,
            severity: "error",
          });
        }
      });
  };

  const createDraft = async (cqlLibrary: CqlLibrary, model: string) => {
    await cqlLibraryServiceApi
      .createDraft(cqlLibrary.id, cqlLibrary.cqlLibraryName, model)
      .then(async () => {
        handleDialogClose();
        await onListUpdate();
        table.resetRowSelection();
        setSnackBar({
          message: "New Draft of CQL Library is Successfully created",
          open: true,
          severity: "success",
        });
      })
      .catch((error) => {
        handleDialogClose();
        const errorData = error?.response?.data;
        if (errorData?.status == 400) {
          let message = "Requested Cql Library cannot be drafted.";
          if (error?.response?.data?.message) {
            message = `${message} ${error.response.data.message}`;
          }
          setSnackBar({
            message,
            open: true,
            severity: "error",
          });
        } else if (errorData?.status == 403) {
          setSnackBar({
            message: "User is unauthorized to create a draft",
            open: true,
            severity: "error",
          });
        } else {
          setSnackBar({
            message: errorData?.message,
            open: true,
            severity: "error",
          });
        }
      });
  };

  const deleteDraft = async () => {
    await cqlLibraryServiceApi
      .deleteDraft(deleteDraftDialog.cqlLibrary?.id)
      .then(async () => {
        handleDialogClose();
        const values = queryString.parse(search);
        const currentLimit = values.limit === "All" ? 50 : values.limit;

        localStorage.setItem(
          "cqlLibraryPageOptions",
          JSON.stringify({
            page: values.page || 1,
            limit: currentLimit,
          })
        );
        navigate(
          `?tab=${activeTab}&page=${values.page || 1}&limit=${currentLimit}`
        );

        await onListUpdate();
        table.resetRowSelection();
        setSnackBar({
          message: "The Draft CQL Library has been deleted.",
          open: true,
          severity: "success",
        });
      })
      .catch((error) => {
        handleDialogClose();
        const errorData = error?.response?.data;
        if (errorData?.status == 409) {
          setSnackBar({
            message:
              "This CQL Library is not in the correct state to be deleted.",
            open: true,
            severity: "error",
          });
        } else if (errorData?.status == 403) {
          setSnackBar({
            message: "User is not authorized to delete this CQL Library.",
            open: true,
            severity: "error",
          });
        } else {
          setSnackBar({
            message: errorData?.message,
            open: true,
            severity: "error",
          });
        }
      });
  };

  const handleTransferDialogClose = ({
    toastType = "danger",
    toastMessage = "",
    toastOpen = false,
  } = {}) => {
    setTransferDialog({ open: false, libraries: [] });
    setToastType(toastType);
    setToastMessage(toastMessage);
    setToastOpen(toastOpen);
    if (toastType === "success") {
      onListUpdate();
    }
  };

  // Popover utilities
  const [optionsOpen, setOptionsOpen] = useState<boolean>(false);
  const [anchorEl, setAnchorEl] = useState(null);
  const canEdit = checkUserCanEdit(
    selectedCQLLibrary?.librarySet?.owner,
    selectedCQLLibrary?.librarySet?.acls
  );
  const canDelete = checkUserCanDelete(
    selectedCQLLibrary?.librarySet?.owner,
    selectedCQLLibrary?.draft
  );
  const handleOpen = (
    selected: CqlLibrary,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    setSelectedCqlLibrary(selected);
    setAnchorEl(event.currentTarget);
    setOptionsOpen(true);
  };
  const handleClose = () => {
    setOptionsOpen(false);
    setSelectedCqlLibrary(null);
    setAnchorEl(null);
  };

  const onDraftClicked = (selectedCQLLibrary: CqlLibrary) => {
    setCreateDraftDialog({
      open: true,
      cqlLibrary: selectedCQLLibrary,
    });
    setOptionsOpen(false);
    setAnchorEl(null);
  };

  const columnsToBeAdded = [
    {
      header: "Library",
      accessorKey: "cqlLibraryName",
      cell: (info) => (
        <TruncateText
          text={info.row.original.cqlLibraryName}
          maxLength={60}
          dataTestId={`cqlLibrary-button-${info.row.original.id}`}
        />
      ),
    },
    {
      header: "Version",
      accessorKey: "version",
      cell: (info) => (
        <TruncateText
          text={
            info.row.original.externalLibrary
              ? info.row.original.externalVersion
              : info.row.original.version
          }
          maxLength={60}
          dataTestId={`cqlLibrary-button-${info.row.original.id}-version`}
        />
      ), // Removed draft status text
    },
    {
      sortDescFirst: false, // This needs to be added because tanstack implicitly starts desc true bc of many nulls
      header: "Status",
      accessorKey: "draft",
      cell: (info) => (
        <div
          style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}
          aria-label="Library status"
        >
          {info.row.original.draft && (
            <Chip className="chip-draft" label="Draft" aria-label="Draft" />
          )}
          {info.row.original.externalLibrary && (
            <Tooltip
              title="These libraries are created and stored in NPM and cannot be edited in MADiE"
              id={`external-library-tooltip`}
              placement="bottom"
              arrow
              slotProps={{
                tooltip: {
                  sx: {
                    zIndex: 99,
                    backgroundColor: "#333",
                    "& .MuiTooltip-arrow": {
                      color: "#333",
                    },
                  },
                },
              }}
            >
              <Chip
                className="chip-external"
                label="From HL7 IG"
                aria-label="External"
              />
            </Tooltip>
          )}
        </div>
      ),
    },
    {
      header: "Model",
      accessorKey: "model",
      cell: (info) => (
        <>
          <TruncateText
            text={info.row.original.model}
            maxLength={60}
            dataTestId={`cqlLibrary-button-${info.row.original.id}-model`}
          />
        </>
      ),
    },
    // Do not display Shared column in Shared Libraries tab
    ...(activeTab !== 1
      ? [
          {
            sortDescFirst: false, // This needs to be added because tanstack implicitly starts desc true bc of many nulls
            header: "Shared",
            accessorKey: "librarySet.acls",
            cell: (info) => (
              <p>
                {info.row.original.librarySet?.acls?.length > 0 && (
                  <CheckCircleOutlineIcon sx={{ color: "#4CAF50" }} />
                )}
              </p>
            ),
          },
        ]
      : []),
    ...(activeTab === 1 || activeTab === 2
      ? [
          {
            sortDescFirst: false,
            header: "Owner",
            cell: (info) => {
              const owner = info.row.original.ownerDisplayName;
              if (!_.isEmpty(owner) && owner.trim() !== "") {
                return <span>{`${owner}`.trim()}</span>;
              }
              return <span>-</span>;
            },
          },
        ]
      : []),
    {
      header: "Updated",
      accessorKey: "lastModifiedAt",
      cell: (info) => (
        <p>{new Date(info.row.original.lastModifiedAt).toLocaleDateString()}</p>
      ),
    },
    ...(activeTab === 3 ||
    activeTab === 4 ||
    (featureFlags?.LibraryReviewStatus && activeTab !== 2)
      ? [
          {
            header: "Review",
            accessorKey: "reviewStatus",
            enableSorting: false,
            cell: (info) => {
              const reviewableLibrary = info.row.original as ReviewableLibrary;
              const { reviewStatus, reviewers } = reviewableLibrary;

              if (!reviewStatus) {
                return <p>-</p>;
              }

              if (!shouldShowReviewerTooltip(reviewStatus, reviewers)) {
                return <p>{reviewStatus}</p>;
              }

              return (
                <Tooltip
                  title={
                    <div>
                      {reviewers.map((reviewer, index) => (
                        <div key={`${reviewableLibrary.id}-reviewer-${index}`}>
                          {reviewer}
                        </div>
                      ))}
                    </div>
                  }
                  arrow
                >
                  <span>{reviewStatus}</span>
                </Tooltip>
              );
            },
          },
        ]
      : []),
    {
      header: () => (
        <button tabIndex={-1} aria-label="Edit or View Library">
          Action
        </button>
      ),
      accessorKey: "Actions",
      enableSorting: false,
      cell: (info) => {
        const canEdit = checkUserCanEdit(
          info.row.original.librarySet?.owner,
          info.row.original.librarySet?.acls
        );
        const isLockedByOther = canEdit && !!info.row.original.cqlLibraryLock;

        const buttonText = isLockedByOther ? "View" : canEdit ? "Edit" : "View";

        const buttonElement = (
          <Button
            variant="outline-secondary"
            style={{ borderColor: "#c8c8c8" }}
            onClick={() =>
              navigate(`/cql-libraries/${info.row.original.id}/edit/details`)
            }
            data-testid={`cql-library-action-${info.row.original.id}`}
            aria-label={`${buttonText} Library ${
              info.row.original.cqlLibraryName
            } ${info.row.original.version}${
              info.row.original.draft ? " Draft" : ""
            }${
              isLockedByOther
                ? ` (Locked by ${info.row.original.cqlLibraryLock.lockedBy})`
                : ""
            }`}
            aria-live="polite"
            tabIndex={0}
            role="button"
          >
            {isLockedByOther && (
              <LockOutlinedIcon
                sx={{ fontSize: 16, marginRight: 0.5 }}
                data-testid={`library-lock-icon-${info.row.original.id}`}
              />
            )}
            {buttonText}
          </Button>
        );

        if (isLockedByOther) {
          return (
            <Tooltip
              title={
                <>
                  Locked while being edited by
                  <br />
                  {info.row.original.cqlLibraryLock.lockedBy}
                </>
              }
              arrow
              slotProps={{
                tooltip: {
                  sx: {
                    maxWidth: "none",
                    whiteSpace: "nowrap",
                    zIndex: 99,
                    backgroundColor: "#333",
                    "& .MuiTooltip-arrow": {
                      color: "#333",
                    },
                  },
                },
              }}
            >
              <span>{buttonElement}</span>
            </Tooltip>
          );
        }

        return buttonElement;
      },
    },
  ];

  const getHeader = () => {
    if (activeTab === 0 || activeTab === 1) {
      return (
        <Tooltip
          title="Select"
          id={`library-list-select-tooltip`}
          placement="bottom"
          arrow
          slotProps={{
            // base style
            tooltip: {
              sx: {
                zIndex: 99,
                backgroundColor: "#333",
                // pseudo element class target
                "& .MuiTooltip-arrow": {
                  color: "#333",
                },
              },
            },
          }}
        >
          <div style={{ width: 16 }}>
            <IndeterminateCheckbox
              checked={table.getIsAllRowsSelected()}
              indeterminate={table.getIsSomePageRowsSelected()}
              onChange={table.getToggleAllPageRowsSelectedHandler()}
            />
          </div>
        </Tooltip>
      );
    } else {
      return (
        <Tooltip
          title="Select"
          id={`library-list-select-tooltip`}
          placement="bottom"
          arrow
          slotProps={{
            tooltip: {
              sx: {
                zIndex: 99,
                backgroundColor: "#333",
                "& .MuiTooltip-arrow": {
                  color: "#333",
                },
              },
            },
          }}
        >
          <div style={{ width: 14 }}>
            <MadieTooltipIcon />
          </div>
        </Tooltip>
      );
    }
  };

  const columns = useMemo<ColumnDef<CqlLibrary>[]>(() => {
    const columnDefs = [];

    columnDefs.push({
      id: "select",
      accessorKey: "select",
      enableSorting: false,
      header: () => <div aria-label="Library Selection">{getHeader()}</div>,
      cell: ({ row }) => {
        return (
          <div className="px-1">
            {
              <IndeterminateCheckbox
                {...{
                  checked: row.getIsSelected(),
                  disabled: !row.getCanSelect(),
                  indeterminate: row.getIsSomeSelected(),
                  onChange: row.getToggleSelectedHandler(),
                  id: row.original.id,
                }}
              />
            }
          </div>
        );
      },
    });

    columnDefs.push(...columnsToBeAdded);

    columnDefs.push({
      header: "",
      cell: (info) => {
        if (info.row.original?.hasAssociatedLibraries) {
          const handleKeyDown = (e) => {
            if (e.key === "Enter" || e.key === " ") {
              setSelectedExpandedLibrariesIds([]);
              handleRowClick(info.row.original);
            }
          };
          return (
            <span
              role="button"
              tabIndex={0}
              onClick={() => {
                setSelectedExpandedLibrariesIds([]);
                handleRowClick(info.row.original);
              }}
              onKeyDown={handleKeyDown}
              style={{
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {isRowExpanded &&
              selectedIdForExpansion === info.row.original.librarySetId ? (
                <CollapseIcon />
              ) : (
                <ExpandIcon />
              )}
            </span>
          );
        } else {
          return <></>;
        }
      },
      accessorKey: "expandArrow",
      enableSorting: false,
    });

    return columnDefs;
  }, [
    navigate,
    selectedIdForExpansion,
    isRowExpanded,
    activeTab,
    featureFlags,
    librarySource,
    searchCriteria,
    currentSort,
    currentDirection,
  ]);

  const expandedColumns = useMemo<ColumnDef<CqlLibrary>[]>(() => {
    return [
      {
        id: "select",
        accessorKey: "select",
        cell: (info) => {
          const isChecked = selectedExpandedLibrariesIds.includes(
            info.row.original.id
          );
          return (
            <input
              type="checkbox"
              checked={isChecked}
              onChange={(event) => {
                const checked = event.target.checked;
                if (checked) {
                  setSelectedExpandedLibrariesIds((prev) => [
                    ...prev,
                    info.row.original.id,
                  ]);
                } else {
                  setSelectedExpandedLibrariesIds((prev) =>
                    prev.filter((id) => id !== info.row.original.id)
                  );
                }
              }}
            />
          );
        },
      },
      ...columnsToBeAdded,
      {
        header: "",
        cell: (info) => <></>,
        accessorKey: "",
      },
    ];
  }, [selectedExpandedLibrariesIds, isRowExpanded]);

  const table = useReactTable({
    data: cqlLibraryList ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
  });
  const parentLibraries =
    cqlLibraryList?.filter((library) => {
      return table
        .getSelectedRowModel()
        .rows.find((row) => row.original.id === library.id);
    }) || [];

  const expandedLibraries = selectedExpandedLibrariesIds?.map(
    (expandedLibraryId) => {
      return expandedSectionData?.find(
        (data) => data?.id === expandedLibraryId
      );
    }
  );

  const selectedLibraries =
    parentLibraries?.length === 0 && expandedLibraries?.length === 0
      ? []
      : [
          ...parentLibraries,
          ...expandedLibraries?.filter(
            (expLibrary) => expLibrary !== undefined
          ),
        ];

  const checkExternal = checkExternalLibrary(
    selectedLibraries.map(
      (selectedLibrary) =>
        cqlLibraryList.find((library) => library.id === selectedLibrary.id) ??
        selectedLibrary
    )
  );

  const handleRowClick = async (actions) => {
    if (!isRowExpanded || selectedIdForExpansion !== actions?.librarySetId) {
      setSelectedIdForExpansion(actions?.librarySetId);
      const modifiedSearchCriteria = getLibrarySearchCriteria(
        searchCriteria,
        activeTab,
        librarySource
      );
      const results = await cqlLibraryServiceApi.getLibrariesByLibrarySetId(
        actions?.librarySetId,
        true,
        modifiedSearchCriteria
      );
      let filteredResults = results.filter(
        (result) => result.id !== actions?.id
      );
      //property version is a string here. does not appear to work as expected.
      const sortBy = currentSort;
      const descending = currentDirection === "DESC";
      if (sortBy) {
        filteredResults = sortResults(filteredResults, sortBy, descending);
      }

      setIsRowExpanded(true);
      setExpandedSectionData(filteredResults);
    } else {
      setIsRowExpanded(false);
      setExpandedSectionData(null);
      setSelectedIdForExpansion(null);
    }
  };

  useEffect(() => {
    table.resetRowSelection();
    setIsRowExpanded(false);
    setExpandedSectionData(null);
    setSelectedIdForExpansion(null);
    setSelectedExpandedLibrariesIds([]);
  }, [activeTab, librarySource, table]);

  useEffect(() => {
    setSelectedLibraries(selectedLibraries);
    const getAllOwners = async () => {
      const getOwners = async () => {
        if (selectedLibraries?.length > 0) {
          return await cqlLibraryServiceApi.fetchAllOwners(
            selectedLibraries?.map((lib) => lib.librarySetId)
          );
        }
      };

      const owners = await getOwners();
      setOwners(owners);
    };

    getAllOwners();
  }, [selectedLibraries?.length, setSelectedLibraries]);

  const clearLibrarySelection = () => {
    table.resetRowSelection();
    setSelectedExpandedLibrariesIds([]);
    setIsRowExpanded(false);
    setExpandedSectionData(null);
    setSelectedIdForExpansion(null);
  };

  const submitChangeVersion = async ({
    library,
    inCorrectVersion,
    draftVersion,
  }: {
    library: CqlLibrary;
    inCorrectVersion: string;
    draftVersion: string;
    intendedFinalVersion?: string;
  }) => {
    if (changeVersionSubmitting) return;

    setChangeVersionSubmitting(true);
    try {
      await cqlLibraryServiceApi.changeLibraryVersion(
        library.id,
        inCorrectVersion,
        draftVersion
      );
    } catch (error: any) {
      setToastType("danger");
      setToastMessage(
        error?.response?.data?.message ||
          "An error occurred, please try again. If the error persists, please contact the help desk."
      );
      setToastOpen(true);
      return;
    } finally {
      setChangeVersionSubmitting(false);
    }

    setChangeVersionDialogOpen(false);
    setToastType("success");
    setToastMessage("Version # changed successfully");
    setToastOpen(true);
    clearLibrarySelection();
    // refresh the list the user came from so the new version number shows
    await onListUpdate();
  };

  const handleShareDialogClose = useCallback(
    async (type, message) => {
      setShareDialog({
        open: false,
        option: "",
      });

      if (!_.isEmpty(message)) {
        setSnackBar({
          message: message,
          open: true,
          severity: type,
        });
        if (message.includes("successfully")) {
          await onListUpdate();
          table.resetRowSelection();
        }
      }
    },
    [shareDialog]
  );

  return (
    <div data-testid="cqlLibrary-list">
      {snackBar.message !== "backdropClick" &&
        snackBar.message !== "escapeKeyDown" && (
          <Snackbar
            open={snackBar.open}
            autoHideDuration={6000}
            onClose={handleSnackBarClose}
            data-testid="cql-library-list-snackBar"
          >
            <Alert
              onClose={handleSnackBarClose}
              severity={snackBar.severity}
              sx={{ width: "100%" }}
            >
              {snackBar.message}
            </Alert>
          </Snackbar>
        )}
      <CreatVersionDialog
        open={createVersionDialog.open}
        onClose={handleDialogClose}
        onSubmit={createVersion}
        cqlLibraryError={createVersionDialog.cqlLibraryError}
        isCqlPresent={createVersionDialog.isCqlPresent}
      />
      <CreateDraftDialog
        open={createDraftDialog.open}
        onClose={handleDialogClose}
        onSubmit={createDraft}
        cqlLibrary={createDraftDialog.cqlLibrary}
      />
      <MadieDeleteDialog
        open={deleteDraftDialog.open}
        dialogTitle={`Delete draft of ${deleteDraftDialog.cqlLibrary?.cqlLibraryName}?`}
        name={`draft of ${deleteDraftDialog.cqlLibrary?.cqlLibraryName}`}
        onClose={() => setDeleteDraftDialog({ ...INITIAL_DELETE_DRAFT_STATE })}
        onContinue={deleteDraft}
      />
      <LibraryShareDialog
        libraries={selectedLibraries}
        open={shareDialog.open}
        option={shareDialog.option}
        onClose={handleShareDialogClose}
      />
      <LibraryTransferDialog
        libraries={selectedLibraries}
        open={transferDialog.open}
        onClose={handleTransferDialogClose}
        setStatusHandler={setStatusHandler}
      />
      <LibraryCompareVersionsDialog
        libraries={selectedLibraries}
        open={compareVersionsDialog}
        onClose={handleDialogClose}
      />
      {featureFlags?.LibraryChangeVersion && (
        <LibraryChangeVersionDialog
          libraries={selectedLibraries}
          open={changeVersionDialogOpen}
          onClose={() => setChangeVersionDialogOpen(false)}
          onSubmit={submitChangeVersion}
          isSubmitting={changeVersionSubmitting}
        />
      )}
      {userRoles?.isReviewer ? (
        <ManageReviewDialog
          open={reviewDialog.open}
          entityType="library"
          entityId={selectedLibraries[0]?.id}
          entitySetId={selectedLibraries[0]?.librarySetId}
          onClose={handleReviewDialogClose}
          onSuccess={async () => {
            await onListUpdate();
            table.resetRowSelection();
            setSelectedExpandedLibrariesIds([]);
            setIsRowExpanded(false);
            setExpandedSectionData(null);
            setSelectedIdForExpansion(null);
          }}
        />
      ) : (
        <ReviewDialog
          open={reviewDialog.open}
          library={selectedLibraries[0]}
          onClose={handleReviewDialogClose}
          onSuccess={async () => {
            await onListUpdate();
            table.resetRowSelection();
            setSelectedExpandedLibrariesIds([]);
            setIsRowExpanded(false);
            setExpandedSectionData(null);
            setSelectedIdForExpansion(null);
          }}
        />
      )}
      <Popover
        open={optionsOpen}
        anchorEl={anchorEl}
        onClose={handleClose}
        anchorOrigin={{
          vertical: "bottom",
          horizontal: "right",
        }}
        transformOrigin={{
          vertical: "top",
          horizontal: "left",
        }}
        sx={{
          ".MuiPopover-paper": {
            boxShadow: "none",
            overflow: "visible",
            ".popover-content": {
              border: "solid 1px #979797",
              position: "relative",
              marginTop: "16px",
              marginLeft: "-70px",
              borderRadius: "6px",
              background: "#F7F7F7",
              width: "115px",
              "&::before": {
                borderWidth: "thin",
                position: "absolute",
                top: "-8px",
                left: "calc(50% - 8px)",
                height: "16px",
                width: "16px",
                background: "#F7F7F7",
                borderColor: "#979797 transparent transparent #979797",
                content: '""',
                transform: "rotate(45deg)",
              },
              ".btn-container": {
                display: "flex",
                flexDirection: "column",
                padding: "10px 0",
                button: {
                  zIndex: 2,
                  fontSize: 14,
                  padding: "0px 12px",
                  textAlign: "left",
                  "&:hover": {
                    backgroundColor: "rgba(0, 0, 0, 0.5)",
                  },
                },
              },
            },
          },
        }}
      >
        {selectedCQLLibrary && (
          <div className="popover-content" data-testid="popover-content">
            <div className="btn-container">
              <button
                onClick={() => {
                  navigate(
                    `/cql-libraries/${selectedCQLLibrary.id}/edit/details`
                  );
                }}
                data-testid={`edit-cql-library-button-${selectedCQLLibrary.id}-edit`}
              >
                {canEdit && selectedCQLLibrary.draft ? "Edit" : "View"}
              </button>
              {selectedCQLLibrary.draft && canEdit && (
                <button
                  data-testid={`create-new-version-${selectedCQLLibrary.id}-button`}
                  onClick={() => {
                    cqlLibraryServiceApi
                      .fetchCqlLibrary(selectedCQLLibrary.id)
                      .then((cqlLibrary) => {
                        setSelectedCqlLibrary(cqlLibrary);
                        setCreateVersionDialog({
                          open: true,
                          cqlLibraryId: cqlLibrary.id,
                          cqlLibraryError: cqlLibrary.cqlErrors,
                          isCqlPresent:
                            cqlLibrary && cqlLibrary.cql?.trim().length > 0,
                        });
                      })
                      .catch(() => {
                        setSnackBar({
                          message:
                            "An error occurred while fetching the CQL Library!",
                          open: true,
                          severity: "error",
                        });
                      });
                    setOptionsOpen(false);
                    setAnchorEl(null);
                  }}
                >
                  Version
                </button>
              )}
              {!selectedCQLLibrary.draft && canEdit && (
                <button
                  data-testid={`create-new-draft-${selectedCQLLibrary.id}-button`}
                  onClick={() => onDraftClicked(selectedCQLLibrary)}
                >
                  Draft
                </button>
              )}
              {canDelete && (
                <button
                  data-testid={`delete-existing-draft-${selectedCQLLibrary.id}-button`}
                  onClick={() => {
                    setDeleteDraftDialog({
                      open: true,
                      cqlLibrary: selectedCQLLibrary,
                    });
                    setOptionsOpen(false);
                    setAnchorEl(null);
                  }}
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        )}
      </Popover>
      <div style={{ overflow: "auto", maxHeight: "703px" }}>
        <div
          data-testid="library-toolbar"
          aria-hidden={activeTab === 3}
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-between",
            padding: 16,
            backgroundColor: "#fff",
            alignItems: "end",
            position: "sticky",
            top: 0,
            zIndex: 20,
          }}
        >
          <LibrarySearchToolbar
            activeTab={activeTab}
            librarySource={librarySource}
            setLibrarySource={setLibrarySource}
            searchCriteria={searchCriteria}
            setSearchCriteria={setSearchCriteria}
            handlePageChange={handlePageChange}
          />
          <div>
            <CqlLibraryListActionCenter
              openLibraryHistoryDialog={openLibraryHistoryDialog}
              selectedLibraries={selectedLibraries}
              setDeleteDraftDialog={setDeleteDraftDialog}
              setSelectedCqlLibrary={setSelectedCqlLibrary}
              setCreateDraftDialog={setCreateDraftDialog}
              setShareDialog={setShareDialog}
              createVersion={openCreateVersionDialog}
              openChangeVersionDialog={() => setChangeVersionDialogOpen(true)}
              owners={owners}
              activeTab={activeTab}
              setTransferDialog={setTransferDialog}
              setCompareVersionsDialog={setCompareVersionsDialog}
              setReviewDialog={setReviewDialog}
              checkExternal={checkExternal}
            />
          </div>
        </div>
        <MadieTable
          table={table}
          currentSort={currentSort}
          currentDirection={currentDirection}
          handleSort={handleSort}
          id="libraryListTable"
          dataTestId="library-list-tbl"
          renderExpandedRow={(row) =>
            selectedIdForExpansion === row.original.librarySetId &&
            expandedSectionData?.map((subRow) => (
              <tr
                key={subRow.id}
                className="expanded-row"
                data-testid={`cqlLibrary-expanded-${subRow.id}`}
              >
                {expandedColumns.map((column: any) =>
                  column?.accessorKey === "expandArrow" ? (
                    <td key={`${subRow.id}-expand`}></td>
                  ) : (
                    <td
                      key={column?.accessorKey || column.id}
                      data-testid={`cqlLibrary-button-${subRow.id}_${column.accessorKey}`}
                    >
                      {flexRender(column.cell ?? column.accessorKey, {
                        row: { original: subRow },
                        getValue: () => subRow[column.accessorKey],
                      })}
                    </td>
                  )
                )}
              </tr>
            ))
          }
        />
      </div>
      <Pagination
        totalItems={totalItems}
        visibleItems={visibleItems}
        limitOptions={[
          10,
          25,
          50,
          ...(totalItems > 50 && activeTab === 0 ? ["All"] : []),
        ]}
        offset={offset}
        handlePageChange={handlePageChange}
        handleLimitChange={handleLimitChange}
        page={curPage}
        limit={curLimit}
        count={totalPages}
        shape="rounded"
        hideNextButton={!canGoNext}
        hidePrevButton={!canGoPrev}
      />
    </div>
  );
}
