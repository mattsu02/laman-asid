import Swal from "sweetalert2";

const KEY = "parkpass-applicant-guide";
const popup = "park-swal";

const STEPS = [
  {
    title: "Apply on the front page",
    text: "Fill in your details, the vehicle, and the dates you need the bay. Upload your licence, insurance, road tax, and identification card.",
  },
  {
    title: "Staff set the price",
    text: "The rate is RM80 for every 30 days, counting the start date and the end date. Staff can change that amount. You will not see which bay you have until the payment is confirmed.",
  },
  {
    title: "Pay the campus account",
    text: "Transfer the amount to Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil, Bank Islam Malaysia Berhad, account 12261010006588. Then upload the receipt under My applications.",
  },
  {
    title: "The letter comes after payment",
    text: "The approval letter is not issued while the payment is still unpaid. After staff mark it as paid, your bay and the letter appear on My applications.",
  },
];

let open = false;

export async function applicantGuide() {
  if (open) return;
  open = true;
  let step = 0;
  try {
    while (step < STEPS.length) {
      const result = await Swal.fire({
        title: STEPS[step].title,
        text: STEPS[step].text,
        confirmButtonText: step === STEPS.length - 1 ? "Got it" : "Next",
        showDenyButton: step > 0,
        denyButtonText: "Back",
        showCancelButton: true,
        cancelButtonText: "Skip",
        progressSteps: ["1", "2", "3", "4"],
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
