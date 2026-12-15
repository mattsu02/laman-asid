/** A vehicle number plate, drawn like a Malaysian plate: black, white letters. */
export function Plate({
  value,
  placeholder,
  size,
}: {
  value: string | null | undefined;
  placeholder?: string;
  size?: "lg";
}) {
  const text = (value ?? "").trim();
  const classes = ["plate", size === "lg" ? "plate-lg" : "", text ? "" : "is-empty"].filter(Boolean).join(" ");
  return <span className={classes}>{text || placeholder || "—"}</span>;
}
