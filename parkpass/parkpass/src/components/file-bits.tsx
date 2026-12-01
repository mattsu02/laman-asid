import { useState } from "react";
import { downloadPrivateFile, openPrivateFile } from "@/lib/parkpass/files";
import { Spinner } from "@/components/spinner";
import { alertError } from "@/lib/parkpass/alert";
import { useI18n } from "@/lib/parkpass/i18n";

export function DocButton({ path, label }: { path: string; label: string }) {
  const { t } = useI18n();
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
              const text = err instanceof Error ? err.message : t.fileOpenFail;
              setError(text);
              void alertError(t.fileOpenFail, text);
            })
            .finally(() => setBusy(false));
        }}
      >
        {busy ? <Spinner /> : null}
        {busy ? t.opening : label}
      </button>
      {error ? <span className="err">{error}</span> : null}
    </span>
  );
}

export function StoredFile({ path, label, filename }: { path: string; label: string; filename: string }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<"open" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run(kind: "open" | "save") {
    setBusy(kind);
    setError(null);
    const task = kind === "open" ? openPrivateFile(path) : downloadPrivateFile(path, filename);
    void task
      .catch((err: unknown) => {
        const text = err instanceof Error ? err.message : t.fileOpenFail;
        setError(text);
        void alertError(kind === "save" ? t.fileSaveFail : t.fileOpenFail, text);
      })
      .finally(() => setBusy(null));
  }

  return (
    <span className="file-row">
      <span className="file-row-label">{label}</span>
      <span className="doc-list">
        <button type="button" className="btn btn-ghost" disabled={busy !== null} onClick={() => run("open")}>
          {busy === "open" ? <Spinner /> : null}
          {busy === "open" ? t.opening : t.view}
        </button>
        <button type="button" className="btn btn-signal" disabled={busy !== null} onClick={() => run("save")}>
          {busy === "save" ? <Spinner /> : null}
          {busy === "save" ? t.preparing : t.download}
        </button>
      </span>
      {error ? <span className="err">{error}</span> : null}
    </span>
  );
}

export function DownloadButton({ path, filename, label }: { path: string; filename: string; label: string }) {
  const { t } = useI18n();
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
              const text = err instanceof Error ? err.message : t.fileSaveFail;
              setError(text);
              void alertError(t.fileSaveFail, text);
            })
            .finally(() => setBusy(false));
        }}
      >
        {busy ? <Spinner /> : null}
        {busy ? t.preparing : label}
      </button>
      {error ? <span className="err">{error}</span> : null}
    </span>
  );
}
