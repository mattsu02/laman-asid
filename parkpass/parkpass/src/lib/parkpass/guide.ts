import Swal from "sweetalert2";
import type { Copy } from "@/lib/parkpass/i18n";

const KEY = "parkpass-applicant-guide";
const popup = "park-swal";

let open = false;

export async function applicantGuide(t: Copy) {
  if (open) return;
  open = true;
  const steps = [
    { title: t.guideLangTitle, text: t.guideLangText },
    { title: t.guideApplyTitle, text: t.guideApplyText },
    { title: t.guidePriceTitle, text: t.guidePriceText },
    { title: t.guidePayTitle, text: t.guidePayText },
    { title: t.guideLetterTitle, text: t.guideLetterText },
  ];
  let step = 0;
  try {
    while (step < steps.length) {
      const result = await Swal.fire({
        title: steps[step].title,
        text: steps[step].text,
        confirmButtonText: step === steps.length - 1 ? t.gotIt : t.next,
        showDenyButton: step > 0,
        denyButtonText: t.back,
        showCancelButton: true,
        cancelButtonText: t.skip,
        progressSteps: ["1", "2", "3", "4", "5"],
        currentProgressStep: step,
        customClass: { popup, denyButton: "swal2-cancel" },
        allowOutsideClick: false,
      });
      if (result.isDenied) {
        step -= 1;
        continue;
      }
      if (!result.isConfirmed) break;
      step += 1;
    }
  } finally {
    open = false;
    localStorage.setItem(KEY, "1");
  }
}

export function guideSeen(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return true;
  }
}
