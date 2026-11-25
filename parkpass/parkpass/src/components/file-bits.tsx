import { useEffect, useState } from "react";
import { downloadPrivateFile, fetchPrivateFile, openPrivateFile } from "@/lib/parkpass/files";
import { LoadingBlock, Spinner } from "@/components/spinner";
import { alertError } from "@/lib/parkpass/alert";

export function DocButton({ path, label }: { path: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="doc-list">
      <button
        type="button"
        className="btn btn-ghost"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setError(null);
          void openPrivateFile(path)
            .catch((err: unknown) => {
              const text = err instanceof Error ? err.message : "Could not open that file";
              setError(text);
              void alertError("Could not open that file", text);
            })
            .finally(() => setBusy(false));
        }}
      >
        {busy ? <Spinner /> : null}
        {busy ? "Opening…" : label}
      </button>
      {error ? <span className="err">{error}</span> : null}
    </span>
  );
}

export function StoredFile({ path, label, filename }: { path: string; label: string; filename: string }) {
  const [busy, setBusy] = useState<"open" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run(kind: "open" | "save") {
    setBusy(kind);
    setError(null);
    const task = kind === "open" ? openPrivateFile(path) : downloadPrivateFile(path, filename);
    void task
      .catch((err: unknown) => {
        const text = err instanceof Error ? err.message : "Could not open that file";
        setError(text);
        void alertError(kind === "save" ? "Could not download that file" : "Could not open that file", text);
      })
      .finally(() => setBusy(null));
  }

  return (
    <span className="file-row">
      <span className="file-row-label">{label}</span>
      <span className="doc-list">
        <button type="button" className="btn btn-ghost" disabled={busy !== null} onClick={() => run("open")}>
          {busy === "open" ? <Spinner /> : null}
          {busy === "open" ? "Opening…" : "View"}
        </button>
        <button type="button" className="btn btn-signal" disabled={busy !== null} onClick={() => run("save")}>
          {busy === "save" ? <Spinner /> : null}
          {busy === "save" ? "Preparing…" : "Download"}
        </button>
      </span>
      {error ? <span className="err">{error}</span> : null}
    </span>
  );
}

export function DownloadButton({ path, filename, label }: { path: string; filename: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="doc-list">
      <button
        type="button"
        className="btn btn-signal"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setError(null);
          void downloadPrivateFile(path, filename)
            .catch((err: unknown) => {
              const text = err instanceof Error ? err.message : "Could not download that file";
              setError(text);
              void alertError("Could not download that file", text);
            })
            .finally(() => setBusy(false));
        }}
      >
        {busy ? <Spinner /> : null}
        {busy ? "Preparing…" : label}
      </button>
      {error ? <span className="err">{error}</span> : null}
    </span>
  );
}

export function PrivateImage({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let revoke = "";
    let cancel = false;
    fetchPrivateFile(path)
      .then((file) => {
        if (cancel) {
          URL.revokeObjectURL(file.url);
          return;
        }
        revoke = file.url;
        setUrl(file.url);
      })
      .catch(() => {
        if (!cancel) setFailed(true);
      });
    return () => {
      cancel = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [path]);
  if (failed) return <p className="err">Could not load the QR code.</p>;
  if (!url) return <LoadingBlock label="Loading QR…" />;
  return (
    <div className="qr-frame">
      <img src={url} alt={alt} />
    </div>
  );
}
