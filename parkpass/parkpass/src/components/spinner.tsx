export function Spinner({ size = "sm" }: { size?: "sm" | "lg" }) {
  return <span className={size === "lg" ? "spin spin-lg" : "spin"} aria-hidden="true" />;
}

export function LoadingBlock({ label }: { label: string }) {
  return (
    <div className="loading-block" role="status">
      <Spinner size="lg" />
      <p>{label}</p>
    </div>
  );
}
