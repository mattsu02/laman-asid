import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";
import { readLang } from "@/lib/parkpass/i18n";

/**
 * SweetAlert dialogs for the whole portal. Popups attach to <body>, so they
 * pick up the module accent (body[data-module]) on their own: yellow in
 * Parkir, purple in Ruang Niaga.
 */
const popup = "park-swal";

function okText() {
  return readLang() === "ms" ? "OK" : "OK";
}

function cancelText() {
  return readLang() === "ms" ? "Batal" : "Cancel";
}

export function alertSuccess(title: string, text?: string, confirmText?: string) {
  return Swal.fire({
    icon: "success",
    title,
    text,
    confirmButtonText: confirmText ?? okText(),
    customClass: { popup },
  });
}

export function alertError(title: string, text?: string) {
  return Swal.fire({
    icon: "error",
    title,
    text,
    confirmButtonText: okText(),
    customClass: { popup },
  });
}

type ConfirmOptions = {
  /** Red confirm button and icon, for actions that remove or refuse something. */
  danger?: boolean;
  cancelText?: string;
};

export async function alertConfirm(
  title: string,
  text: string,
  confirmText: string,
  options: ConfirmOptions = {},
) {
  const result = await Swal.fire({
    icon: "warning",
    title,
    text,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: options.cancelText ?? cancelText(),
    focusCancel: true,
    reverseButtons: true,
    customClass: { popup: options.danger ? `${popup} is-danger` : popup },
  });
  return result.isConfirmed;
}

/** A short confirmation that slides in at the corner and can be undone. */
export async function toast(text: string, undo?: { label: string; run: () => void }) {
  const result = await Swal.fire({
    toast: true,
    position: "bottom",
    icon: "success",
    title: text,
    showConfirmButton: Boolean(undo),
    confirmButtonText: undo?.label,
    timer: undo ? 6000 : 3200,
    timerProgressBar: Boolean(undo),
    customClass: { popup: `${popup} park-toast` },
  });
  if (undo && result.isConfirmed) undo.run();
}
