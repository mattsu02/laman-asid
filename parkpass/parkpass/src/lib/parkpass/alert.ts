import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";

const popup = "park-swal";

export function alertSuccess(title: string, text?: string) {
  return Swal.fire({
    icon: "success",
    title,
    text,
    confirmButtonText: "OK",
    customClass: { popup },
  });
}

export function alertError(title: string, text?: string) {
  return Swal.fire({
    icon: "error",
    title,
    text,
    confirmButtonText: "OK",
    customClass: { popup },
  });
}

export async function alertConfirm(title: string, text: string, confirmText: string) {
  const result = await Swal.fire({
    icon: "warning",
    title,
    text,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: "Cancel",
    focusCancel: true,
    customClass: { popup },
  });
  return result.isConfirmed;
}
