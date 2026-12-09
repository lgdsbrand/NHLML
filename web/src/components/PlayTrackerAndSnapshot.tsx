"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  formatDailySnapshotText,
  formatPlaysShareText,
  renderDailySnapshotCanvas,
  renderMyPlaysCanvas,
  type SnapshotCardOptions,
  type TrackedPlay,
} from "@/lib/canvasCards";
import type { PredictedGame } from "@/lib/types";

function fmtOdds(odds: number | null | undefined): string {
  if (odds === null || odds === undefined) return "—";
  return odds > 0 ? `+${odds}` : `${odds}`;
}

function calcWinProfit(stake: number, odds: number | null | undefined): number {
  const o = odds && odds !== 0 ? odds : -110;
  return o > 0 ? stake * (o / 100) : stake * (100 / Math.abs(o));
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}

async function downloadCanvasPng(canvas: HTMLCanvasElement, filename: string) {
  const blob = await canvasToBlob(canvas);
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyCanvasPng(canvas: HTMLCanvasElement): Promise<boolean> {
  try {
    const blob = await canvasToBlob(canvas);
    if (!blob || typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
      return false;
    }
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return true;
  } catch {
    return false;
  }
}

async function nativeShareCanvas(
  canvas: HTMLCanvasElement,
  filename: string,
  title: string,
  text: string
): Promise<"shared" | "downloaded"> {
  const blob = await canvasToBlob(canvas);
  if (blob && typeof navigator !== "undefined" && navigator.share) {
    const file = new File([blob], filename, { type: "image/png" });
    try {
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ title, text, files: [file] });
        return "shared";
      }
    } catch {
      // User cancelled or file share unsupported — fall through cleanly
    }
  }
  await downloadCanvasPng(canvas, filename);
  return "downloaded";
}

export function DailySnapshotModal({
  open,
  onClose,
  games,
  dateLabel,
  fileDate,
}: {
  open: boolean;
  onClose: () => void;
  games: PredictedGame[];
  dateLabel: string;
  fileDate: string;
}) {
  const [options, setOptions] = useState<SnapshotCardOptions>({
    showOdds: true,
    showSuggestedFooter: true,
    aspect: "post",
  });
  const [feedback, setFeedback] = useState<string>("");
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const latestCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || !previewContainerRef.current) return;
    const canvas = renderDailySnapshotCanvas(games, dateLabel, options);
    latestCanvasRef.current = canvas;
    canvas.style.width = "100%";
    canvas.style.height = "auto";
    canvas.style.borderRadius = "10px";
    canvas.style.display = "block";

    const container = previewContainerRef.current;
    container.innerHTML = "";
    container.appendChild(canvas);
  }, [open, games, dateLabel, options]);

  if (!open) return null;

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(""), 2600);
  };

  const filename = `nhlml-snapshot-${fileDate || "slate"}.png`;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Snapshot Image Generator"
      onClick={onClose}
    >
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2 className="panel-title">Daily Snapshot Image — {dateLabel}</h2>
            <p className="panel-sub">
              Social-ready graphic listing all {games.length} games and model win probabilities
            </p>
          </div>
          <button
            id="close-snapshot-modal"
            type="button"
            className="modal-close-btn"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="modal-controls">
          <div className="filter-pills">
            <button
              type="button"
              className={`pill-btn ${options.aspect === "post" ? "active" : ""}`}
              onClick={() => setOptions({ ...options, aspect: "post" })}
            >
              Post / X Card
            </button>
            <button
              type="button"
              className={`pill-btn ${options.aspect === "story" ? "active" : ""}`}
              onClick={() => setOptions({ ...options, aspect: "story" })}
            >
              Vertical Story (9:16)
            </button>
            <button
              type="button"
              className={`pill-btn ${options.showOdds ? "active" : ""}`}
              onClick={() => setOptions({ ...options, showOdds: !options.showOdds })}
            >
              Odds &amp; Goalies
            </button>
            <button
              type="button"
              className={`pill-btn ${options.showSuggestedFooter ? "active" : ""}`}
              onClick={() =>
                setOptions({ ...options, showSuggestedFooter: !options.showSuggestedFooter })
              }
            >
              Top Signals Footer
            </button>
          </div>
        </div>

        <div className="snapshot-canvas-wrap" ref={previewContainerRef} />

        <div className="modal-actions">
          <button
            id="btn-download-snapshot"
            type="button"
            className="action-btn-primary"
            onClick={async () => {
              if (!latestCanvasRef.current) return;
              await downloadCanvasPng(latestCanvasRef.current, filename);
              flash("PNG Downloaded!");
            }}
          >
            Download PNG
          </button>
          <button
            id="btn-copy-snapshot-img"
            type="button"
            className="action-btn-secondary"
            onClick={async () => {
              if (!latestCanvasRef.current) return;
              const ok = await copyCanvasPng(latestCanvasRef.current);
              if (ok) {
                flash("Image Copied to Clipboard!");
              } else {
                await downloadCanvasPng(latestCanvasRef.current, filename);
                flash("Downloaded PNG (clipboard image blocked)");
              }
            }}
          >
            Copy Image
          </button>
          <button
            id="btn-share-snapshot"
            type="button"
            className="action-btn-secondary"
            onClick={async () => {
              if (!latestCanvasRef.current) return;
              const text = formatDailySnapshotText(games, dateLabel);
              const res = await nativeShareCanvas(
                latestCanvasRef.current,
                filename,
                `NHLML Snapshot — ${dateLabel}`,
                text
              );
              flash(res === "shared" ? "Shared!" : "PNG Saved for Sharing!");
            }}
          >
            Share Graphic
          </button>
          <button
            id="btn-copy-snapshot-text"
            type="button"
            className="action-btn-secondary"
            onClick={async () => {
              const txt = formatDailySnapshotText(games, dateLabel);
              try {
                await navigator.clipboard.writeText(txt);
                flash("Text Summary Copied!");
              } catch {
                flash("Copy failed");
              }
            }}
          >
            Copy Text
          </button>
          {feedback && <span className="modal-feedback">{feedback}</span>}
        </div>
      </div>
    </div>
  );
}

export function MyPlaysModal({
  open,
  onClose,
  plays,
  unitSize,
  onUpdateUnits,
  onCycleStatus,
  onRemove,
  onClearAll,
}: {
  open: boolean;
  onClose: () => void;
  plays: TrackedPlay[];
  unitSize: number | null;
  onUpdateUnits: (id: string, units: number) => void;
  onCycleStatus: (id: string) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
}) {
  const [feedback, setFeedback] = useState<string>("");

  if (!open) return null;

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(""), 2600);
  };

  const totalRiskU = plays.reduce((acc, p) => acc + p.units, 0);
  const totalWinU = plays.reduce((acc, p) => acc + calcWinProfit(p.units, p.odds), 0);
  const wins = plays.filter((p) => p.status === "WIN").length;
  const losses = plays.filter((p) => p.status === "LOSS").length;
  const pushes = plays.filter((p) => p.status === "PUSH").length;
  const gradedNetU = plays.reduce((acc, p) => {
    if (p.status === "WIN") return acc + calcWinProfit(p.units, p.odds);
    if (p.status === "LOSS") return acc - p.units;
    return acc;
  }, 0);

  const todayLabel = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="My Tracked Plays Slip"
      onClick={onClose}
    >
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2 className="panel-title">My Tracked Plays ({plays.length})</h2>
            <p className="panel-sub">
              Click any + button on a game card to add plays · Tap status badges to grade W / L / P
            </p>
          </div>
          <button
            id="close-plays-modal"
            type="button"
            className="modal-close-btn"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {/* Summary Strip */}
        <div className="plays-summary-strip">
          <div className="plays-sum-item">
            <span className="plays-sum-lbl">Total Risked</span>
            <strong className="mono">
              {totalRiskU.toFixed(1)}u
              {unitSize !== null ? ` ($${Math.round(totalRiskU * unitSize).toLocaleString()})` : ""}
            </strong>
          </div>
          <div className="plays-sum-item">
            <span className="plays-sum-lbl">Est. To Win</span>
            <strong className="mono" style={{ color: "#0d8a55" }}>
              +{totalWinU.toFixed(2)}u
              {unitSize !== null ? ` (+$${Math.round(totalWinU * unitSize).toLocaleString()})` : ""}
            </strong>
          </div>
          <div className="plays-sum-item">
            <span className="plays-sum-lbl">Graded Record</span>
            <strong className="mono">
              {wins}-{losses}
              {pushes > 0 ? `-${pushes}` : ""} ({gradedNetU >= 0 ? "+" : ""}
              {gradedNetU.toFixed(2)}u)
            </strong>
          </div>
        </div>

        {plays.length === 0 ? (
          <div style={{ textAlign: "center", padding: "32px 16px", color: "#64748b", fontSize: "13px" }}>
            Your slip is empty. Click any <strong>+</strong> button on Moneyline, Spread, Over/Under, Suggested Plays, or BTTS 2+ to start tracking your plays.
          </div>
        ) : (
          <div className="plays-list-scroll">
            {plays.map((p) => {
              const winU = calcWinProfit(p.units, p.odds);
              return (
                <div key={p.id} className="tracked-play-row">
                  <div className="tracked-play-main">
                    <div className="tracked-play-top">
                      <span className="cat-badge">{p.market}</span>
                      <span className="mono" style={{ fontSize: "11px", color: "#64748b" }}>
                        {p.matchup} · {p.date}
                      </span>
                    </div>
                    <div className="tracked-play-title">
                      {p.sideLabel}{" "}
                      <span className="mono" style={{ color: "#0f52ba" }}>
                        ({fmtOdds(p.odds)})
                      </span>
                    </div>
                  </div>

                  <div className="tracked-play-controls">
                    <label className="tracked-unit-edit">
                      <span>Units</span>
                      <input
                        type="number"
                        min={0.5}
                        max={25}
                        step={0.5}
                        value={p.units}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v > 0) onUpdateUnits(p.id, v);
                        }}
                      />
                    </label>
                    <div className="mono" style={{ fontSize: "11.5px", minWidth: "82px", textAlign: "right" }}>
                      {unitSize !== null ? (
                        <>
                          <div>${Math.round(p.units * unitSize)}</div>
                          <div style={{ color: "#0d8a55", fontSize: "10.5px" }}>
                            +${Math.round(winU * unitSize)}
                          </div>
                        </>
                      ) : (
                        <>
                          <div>{p.units.toFixed(1)}u</div>
                          <div style={{ color: "#0d8a55", fontSize: "10.5px" }}>
                            +{winU.toFixed(2)}u
                          </div>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      className={`status-cycle-btn status-${p.status.toLowerCase()}`}
                      onClick={() => onCycleStatus(p.id)}
                      title="Click to cycle PENDING → WIN → LOSS → PUSH"
                    >
                      {p.status}
                    </button>
                    <button
                      type="button"
                      className="remove-play-btn"
                      onClick={() => onRemove(p.id)}
                      aria-label={`Remove ${p.sideLabel}`}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="modal-actions">
          <button
            id="btn-share-plays-text"
            type="button"
            className="action-btn-primary"
            disabled={plays.length === 0}
            onClick={async () => {
              const txt = formatPlaysShareText(plays, unitSize);
              if (typeof navigator !== "undefined" && navigator.share) {
                try {
                  await navigator.share({ title: "My NHLML Plays", text: txt });
                  flash("Shared!");
                  return;
                } catch {
                  // fall back to clipboard
                }
              }
              try {
                await navigator.clipboard.writeText(txt);
                flash("Plays Copied to Clipboard!");
              } catch {
                flash("Could not copy");
              }
            }}
          >
            Share Plays
          </button>
          <button
            id="btn-copy-plays-text"
            type="button"
            className="action-btn-secondary"
            disabled={plays.length === 0}
            onClick={async () => {
              const txt = formatPlaysShareText(plays, unitSize);
              try {
                await navigator.clipboard.writeText(txt);
                flash("Copied Text Slip!");
              } catch {
                flash("Could not copy");
              }
            }}
          >
            Copy Text
          </button>
          <button
            id="btn-download-plays-png"
            type="button"
            className="action-btn-secondary"
            disabled={plays.length === 0}
            onClick={async () => {
              const canvas = renderMyPlaysCanvas(plays, unitSize, todayLabel);
              await downloadCanvasPng(canvas, "nhlml-my-plays.png");
              flash("Slip PNG Downloaded!");
            }}
          >
            Download Slip PNG
          </button>
          {plays.length > 0 && (
            <button
              id="btn-clear-plays"
              type="button"
              className="action-btn-danger"
              onClick={onClearAll}
            >
              Clear All
            </button>
          )}
          {feedback && <span className="modal-feedback">{feedback}</span>}
        </div>
      </div>
    </div>
  );
}
