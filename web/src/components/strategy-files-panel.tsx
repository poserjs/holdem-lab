"use client";

import { useId, useMemo, useState } from "react";
import type { CSSProperties } from "react";

import type { StrategyFileEntry } from "@/lib/strategy-types";

type StrategyFilesPanelProps = {
  className: string;
  style?: CSSProperties;
  description: string;
  files: StrategyFileEntry[];
  selectedPath: string | null;
  onRefresh: () => void | Promise<void>;
  onSelect: (file: StrategyFileEntry) => void | Promise<void>;
};

function fileStamp(updatedAt: string): string {
  const parsedDate = new Date(updatedAt);
  if (Number.isNaN(parsedDate.getTime())) {
    return updatedAt;
  }

  const year = parsedDate.getUTCFullYear();
  const month = String(parsedDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(parsedDate.getUTCDate()).padStart(2, "0");
  const hours = String(parsedDate.getUTCHours()).padStart(2, "0");
  const minutes = String(parsedDate.getUTCMinutes()).padStart(2, "0");

  return `${year}-${month}-${day} ${hours}:${minutes} UTC`;
}

export function StrategyFilesPanel({
  className,
  style,
  description,
  files,
  selectedPath,
  onRefresh,
  onSelect,
}: StrategyFilesPanelProps) {
  const [fileFilter, setFileFilter] = useState("");
  const filterId = useId();
  const filteredFiles = useMemo(() => {
    const needle = fileFilter.trim().toLowerCase();
    if (!needle) {
      return files;
    }

    return files.filter((file) => file.name.toLowerCase().includes(needle));
  }, [fileFilter, files]);

  return (
    <div className={`panel ${className}`} style={style}>
      <div className="panel-heading">
        <div>
          <h2>Strategy Files</h2>
          <p>{description}</p>
        </div>
        <button className="ghost-button" type="button" onClick={() => void onRefresh()}>
          Refresh
        </button>
      </div>
      <label className="field-label" htmlFor={filterId}>
        Filter files
      </label>
      <input
        id={filterId}
        className="text-field file-filter-field"
        type="text"
        value={fileFilter}
        onChange={(event) => setFileFilter(event.target.value)}
        placeholder="Type part of a file name"
        spellCheck={false}
      />
      <div className="file-list strategy-file-list">
        {files.length === 0 ? (
          <div className="empty-panel">No strategy files found.</div>
        ) : filteredFiles.length > 0 ? (
          filteredFiles.map((file) => (
            <button
              key={file.path}
              className={`file-row ${selectedPath === file.path ? "file-row-active" : ""}`}
              type="button"
              onClick={() => void onSelect(file)}
            >
              <span>
                <span className="file-name">{file.name}</span>
                <span className="file-path">{file.path}</span>
              </span>
              <span className="file-meta">
                {file.infoSetCount} infosets • {fileStamp(file.updatedAt)}
              </span>
            </button>
          ))
        ) : (
          <div className="empty-panel">
            No strategy files match <strong>{fileFilter}</strong>.
          </div>
        )}
      </div>
    </div>
  );
}
