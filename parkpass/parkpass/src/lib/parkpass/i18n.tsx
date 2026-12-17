import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { PAYMENT } from "@/lib/parkpass/payment";

export type Lang = "en" | "ms";
const KEY = "parkpass-lang";

export type Copy = {
  brandSub: string;
  navApply: string;
  navApps: string;
  navStaff: string;
  navGate: string;
  navHelp: string;
  signIn: string;
  foot: string;
  language: string;
  lightMode: string;
  darkMode: string;
  checking: string;
  sessionTitle: string;
  sessionBody: string;
  accountLoad: string;
  staffOnlyTitle: string;
  staffOnlyBody: string;
  backLot: string;
  loadingLot: string;
  wrongTurn: string;
  notOnMap: string;
  notOnMapBody: string;
  tryAgain: string;
  working: string;
  saving: string;
  uploading: string;
  opening: string;
  preparing: string;
  view: string;
  download: string;
  downloadPdf: string;
  homeKicker: string;
  homeTitle: string;
  homeLine: string;
  heroBadge: string;
  heroTitle: string;
  stepApply: string;
  stepApplyBody: string;
  stepPay: string;
  stepPayBody: string;
  stepPark: string;
  stepParkBody: string;
  driverDesc: string;
  vehicleDesc: string;
  docsDesc: string;
  fileHint: string;
  vehicle: string;
  daysLabel: (count: number) => string;
  docsAll: string;
  docsLeft: (count: number) => string;
  payAfter: string;
  payAfterBody: string;
  keepNote: string;
  draft: string;
  holder: string;
  from: string;
  until: string;
  pickDates: string;
  docsProgress: (done: number) => string;
  applyKicker: string;
  applyTitle: string;
  applyLede: string;
  applyNote: string;
  signInToKeep: string;
  driver: string;
  fullName: string;
  phone: string;
  address: string;
  vehicleDates: string;
  plate: string;
  model: string;
  color: string;
  startDate: string;
  endDate: string;
  documents: string;
  licence: string;
  insurance: string;
  roadTax: string;
  ic: string;
  submitting: string;
  submit: string;
  signInToSubmit: string;
  docsMissingTitle: string;
  docsMissing: string;
  appNotSent: string;
  appSent: string;
  appSentBody: string;
  genericError: string;
  loginKicker: string;
  loginTitle: string;
  loginLede: string;
  createAccount: string;
  email: string;
  password: string;
  passwordShortTitle: string;
  passwordShort: string;
  signInFail: string;
  permitTitle: string;
  permitValid: string;
  permitStarts: (date: string) => string;
  permitShow: string;
  permitHolder: string;
  permitBay: string;
  permitValidFrom: string;
  permitValidUntil: string;
  permitVehicle: string;
  verifyTitle: string;
  verifyValid: string;
  verifyNotStarted: string;
  verifyExpired: string;
  verifyUnpaid: string;
  verifyNotApproved: string;
  verifyNotFound: string;
  verifyCheckPlate: string;
  verifyToday: (date: string) => string;
  verifyOpenGate: string;
  forgotLink: string;
  forgotTitle: string;
  forgotLede: string;
  sendResetLink: string;
  resetSentTitle: string;
  resetSent: string;
  resetTitle: string;
  resetLede: string;
  newPassword: string;
  confirmPassword: string;
  passwordsDiffer: string;
  savePassword: string;
  resetDoneTitle: string;
  resetDone: string;
  resetBadTitle: string;
  resetBad: string;
  requestNewLink: string;
  verifySent: string;
  createFail: string;
  accountCreated: string;
  signedIn: string;
  signInEmail: string;
  signInGoogle: string;
  or: string;
  continueFailTitle: string;
  continueFail: string;
  backSignIn: string;
  appsKicker: string;
  appsTitle: string;
  loadingApps: string;
  loadAppsFail: string;
  ongoing: string;
  accepted: string;
  rejected: string;
  ended: string;
  noneYet: string;
  noneYetBody: string;
  browse: string;
  nothingIn: (tab: string) => string;
  nothingInBody: string;
  bayReserved: string;
  bayNone: string;
  fromTo: (from: string, to: string, name: string) => string;
  payment: string;
  letterHidden: string;
  payInto: string;
  bank: string;
  accountName: string;
  accountNumber: string;
  copy: string;
  copied: string;
  amountLater: string;
  transferThen: string;
  receipt: string;
  submitReceipt: string;
  receiptMissingTitle: string;
  receiptMissing: string;
  receiptNotSent: string;
  receiptSent: string;
  receiptSentBody: string;
  uploadFailed: string;
  viewReceipt: string;
  viewLetter: string;
  letterLater: string;
  fileOpenFail: string;
  fileSaveFail: string;
  gateKicker: string;
  gateTitle: string;
  gateLede: string;
  gateLoadFail: string;
  loadingGate: string;
  searchGate: string;
  downloadCsv: string;
  noPaid: string;
  noPaidBody: string;
  noMatches: string;
  noMatchesBody: string;
  name: string;
  bay: string;
  ends: string;
  staffDesk: string;
  dashReview: string;
  dashReceipts: string;
  dashUnpaid: string;
  dashPaid: string;
  dashEnding: string;
  dashLetter: string;
  dashOpen: string;
  dashUsed: string;
  dashClosed: string;
  viewerNote: string;
  tabApplications: string;
  tabLetters: string;
  tabZones: string;
  tabUsers: string;
  buildingsFail: string;
  loadingBuildings: string;
  addBuilding: string;
  dorm: string;
  buildingNo: string;
  slots: string;
  slotCount: string;
  createBuilding: string;
  checkBuilding: string;
  buildingNotSaved: string;
  buildingAdded: string;
  slotsKept: string;
  buildingSaved: string;
  baysKeptApps: string;
  baysKept: string;
  deleteBuildingTitle: string;
  deleteBuildingBody: string;
  deleteBuilding: string;
  buildingNotDeleted: string;
  buildingDeleted: string;
  saveBuilding: string;
  nSlots: (n: number) => string;
  buildingLine: (dorm: string, n: number) => string;
  noPhoto: string;
  permitLinked: string;
  bayStatus: (code: string) => string;
  available: string;
  occupied: string;
  closed: string;
  replacePhoto: string;
  bayPhoto: string;
  removePhoto: string;
  removePhotoTitle: (code: string) => string;
  removePhotoBody: string;
  photoNotRemoved: string;
  photoRemoved: string;
  photoSaved: string;
  photoNotSaved: string;
  removeBayTitle: (code: string) => string;
  removeBayBody: string;
  removeBay: string;
  bayNotRemoved: string;
  bayRemoved: string;
  remove: string;
  loadingPhoto: string;
  photoAlt: (code: string) => string;
  lettersTitle: string;
  lettersLede: string;
  lettersEmpty: string;
  letterBuildFail: string;
  to: string;
  searchApps: string;
  searchAppsPh: string;
  all: string;
  pending: string;
  endingMonth: (n: number) => string;
  studentsEmpty: string;
  filterEmpty: string;
  filterEmptyBody: string;
  endingNotice: string;
  chooseBay: string;
  amountRm: string;
  suggested: (days: number, amount: string) => string;
  suggestedShort: (days: number, amount: string) => string;
  accept: string;
  reject: string;
  assignBay: string;
  setAmount: string;
  markPaid: string;
  letterPdf: string;
  rejectTitle: string;
  rejectBody: string;
  rejectReason: string;
  rejectReasonHint: string;
  rejectReasonCount: (used: number, max: number) => string;
  reasonFromStaff: string;
  paidTitle: string;
  paidBody: string;
  notSaved: string;
  emailed: string;
  mailFail: string;
  acceptedDone: string;
  rejectedDone: string;
  paidDone: string;
  amountDone: string;
  letterDone: string;
  bayDone: string;
  usersTitle: string;
  usersLede: string;
  usersForbidden: string;
  usersFail: string;
  loadingUsers: string;
  you: string;
  noRole: string;
  assign: string;
  roleTitle: (name: string, role: string) => string;
  roleBody: string;
  saveRole: string;
  roleNotSaved: string;
  roleSaved: string;
  roleNow: (name: string, role: string) => string;
  deletePerson: string;
  deletePersonTitle: (name: string) => string;
  deletePersonBody: string;
  personDeleted: string;
  personNotDeleted: string;
  admin: string;
  viewer: string;
  applicant: string;
  statusPending: string;
  statusAccepted: string;
  statusEnded: string;
  statusRejected: string;
  payPaid: string;
  payWait: string;
  payUnpaid: string;
  amountUnset: string;
  evSubmitted: string;
  evAccepted: string;
  evRejected: string;
  evBay: string;
  evAmount: string;
  evPaid: string;
  evLetter: string;
  evEnded: string;
  evPurged: string;
  purgedNotice: string;
  activity: string;
  months: string[];
  guideLangTitle: string;
  guideLangText: string;
  guideApplyTitle: string;
  guideApplyText: string;
  guidePriceTitle: string;
  guidePriceText: string;
  guidePayTitle: string;
  guidePayText: string;
  guideLetterTitle: string;
  guideLetterText: string;
  next: string;
  back: string;
  skip: string;
  skipToContent: string;
  heroCta: string;
  heroTrack: string;
  stepsTitle: string;
  progressTitle: string;
  progressDone: string;
  progressTodo: string;
  gotIt: string;
};

const en: Copy = {
  brandSub: "UiTM Kampus Dengkil",
  navApply: "Apply",
  navApps: "My applications",
  navStaff: "Staff desk",
  navGate: "Gate list",
  navHelp: "How to apply",
  signIn: "Sign in",
  foot: "Permits are reviewed by campus staff. Payments are in RM.",
  language: "Language",
  lightMode: "Light",
  darkMode: "Dark",
  checking: "Checking your pass",
  sessionTitle: "Session expired",
  sessionBody: "Your session expired. Sign in again to continue.",
  accountLoad: "We couldn't load your account. Refresh and try again.",
  staffOnlyTitle: "Staff only",
  staffOnlyBody: "This desk is for admins and viewers. Applicants stay on the application form.",
  backLot: "Back to apply",
  loadingLot: "Loading the lot",
  wrongTurn: "Wrong turn",
  notOnMap: "That page is not on the map",
  notOnMapBody: "The bay or desk you asked for is not here.",
  tryAgain: "Try again",
  working: "Working…",
  saving: "Saving…",
  uploading: "Uploading…",
  opening: "Opening…",
  preparing: "Preparing…",
  view: "View",
  download: "Download",
  downloadPdf: "Download PDF",
  homeKicker: "College parking control",
  homeTitle: "UiTM Kampus Dengkil Parking Management",
  homeLine: "Apply for a bay at UiTM Kampus Dengkil, track your application, and keep your permit in one place.",
  heroBadge: "Applications open for the current semester",
  heroTitle: "Campus parking, without the paperwork maze.",
  stepApply: "Apply",
  stepApplyBody: "Fill in your details and upload four documents.",
  stepPay: "Pay",
  stepPayBody: "Once accepted, transfer the permit fee to the campus trust account.",
  stepPark: "Park",
  stepParkBody: "Upload your receipt and your digital permit goes live.",
  driverDesc: "Who the permit is issued to.",
  vehicleDesc: "The car you will park, and when.",
  docsDesc: "Clear photos or scans.",
  fileHint: "PDF or image, up to 4MB",
  vehicle: "Vehicle",
  daysLabel: (count) => `${count} day${count === 1 ? "" : "s"}`,
  docsAll: "All documents attached.",
  docsLeft: (count) => `${count} document${count === 1 ? "" : "s"} left to attach.`,
  payAfter: "Payment after approval",
  payAfterBody: "Transfer the RM amount to Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil, then upload the receipt.",
  keepNote: "Personal details and documents are deleted 30 days after a rejection, or 30 days after your rental ends.",
  draft: "Draft",
  holder: "Holder",
  from: "From",
  until: "Until",
  pickDates: "Pick your dates",
  docsProgress: (done) => `${done}/4 documents`,
  applyKicker: "Permit application",
  applyTitle: "Apply for a bay",
  applyLede: "Enter the dates you need the stall, from the start date through the end date.",
  applyNote: `Documents must be a PDF or image, 4MB or smaller (photos are resized for you). If the permit is accepted, transfer the RM amount to Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil (Bank Islam ${PAYMENT.accountNumber}) and upload the receipt. Personal details and uploaded documents are deleted 30 days after a rejection, or 30 days after the rental ends.`,
  signInToKeep: "Sign in to submit. Your details stay on this page until you do.",
  driver: "Driver",
  fullName: "Full name",
  phone: "Phone number",
  address: "Address",
  vehicleDates: "Vehicle and dates",
  plate: "Vehicle plate",
  model: "Vehicle model",
  color: "Vehicle color",
  startDate: "Start date",
  endDate: "End date",
  documents: "Documents",
  licence: "Driving licence",
  insurance: "Vehicle insurance",
  roadTax: "Road tax",
  ic: "Identification card (IC)",
  submitting: "Submitting…",
  submit: "Submit application",
  signInToSubmit: "Sign in to submit",
  docsMissingTitle: "Documents missing",
  docsMissing: "Upload your driving licence, vehicle insurance, road tax, and identification card.",
  appNotSent: "Application not sent",
  appSent: "Application sent",
  appSentBody: "It will be reviewed.",
  genericError: "Something went wrong. Please try again.",
  loginKicker: "Gatehouse",
  loginTitle: "Sign in",
  loginLede: "Email and password. The first person to create an account becomes the admin.",
  createAccount: "Create account",
  email: "Email",
  password: "Password",
  passwordShortTitle: "Password too short",
  passwordShort: "Use at least 8 characters.",
  signInFail: "Could not sign in",
  permitTitle: "Digital permit",
  permitValid: "Valid",
  permitStarts: (date) => `Starts ${date}`,
  permitShow: "Show this QR code to the guard if asked. Keep the plate on the permit matching your car.",
  permitHolder: "Holder",
  permitBay: "Bay",
  permitValidFrom: "Valid from",
  permitValidUntil: "Valid until",
  permitVehicle: "Vehicle",
  verifyTitle: "Permit check",
  verifyValid: "Valid permit",
  verifyNotStarted: "Not valid yet",
  verifyExpired: "Expired",
  verifyUnpaid: "Not paid",
  verifyNotApproved: "Not approved",
  verifyNotFound: "No permit found",
  verifyCheckPlate: "Check the plate below matches the car.",
  verifyToday: (date) => `Checked against today, ${date}.`,
  verifyOpenGate: "Open gate list",
  forgotLink: "Forgot password?",
  forgotTitle: "Reset your password",
  forgotLede: "Enter the email you signed up with. We'll send you a link to choose a new password.",
  sendResetLink: "Send reset link",
  resetSentTitle: "Check your email",
  resetSent: "If an account uses that email, a reset link is on its way. It works for 1 hour. Check your spam folder too.",
  resetTitle: "Choose a new password",
  resetLede: "Use at least 8 characters. You'll be signed out on your other devices.",
  newPassword: "New password",
  confirmPassword: "Confirm new password",
  passwordsDiffer: "The two passwords don't match.",
  savePassword: "Save new password",
  resetDoneTitle: "Password changed",
  resetDone: "Sign in with your new password.",
  resetBadTitle: "This link doesn't work",
  resetBad: "The reset link has expired or was already used. Ask for a new one.",
  requestNewLink: "Send a new link",
  verifySent: "We sent a confirmation link to your email. Please open it within 24 hours.",
  createFail: "Could not create the account",
  accountCreated: "Account created",
  signedIn: "Signed in",
  signInEmail: "Sign in with email",
  signInGoogle: "Continue with Google",
  or: "or",
  continueFailTitle: "Sign-in did not finish",
  continueFail: "The gate did not receive a session. Try again from the sign-in page.",
  backSignIn: "Back to sign in",
  appsKicker: "Your permits",
  appsTitle: "My applications",
  loadingApps: "Loading applications",
  loadAppsFail: "Couldn't load applications",
  ongoing: "Ongoing",
  accepted: "Accepted",
  rejected: "Rejected",
  ended: "Ended",
  noneYet: "No applications yet",
  noneYetBody: "Fill in the form on the front page to start a permit.",
  browse: "Go to the form",
  nothingIn: (tab) => `Nothing in ${tab}`,
  nothingInBody: "Applications you submit will land in the matching tab.",
  bayReserved: "Bay reserved",
  bayNone: "Bay not assigned yet",
  fromTo: (from, to, name) => `From ${from} to ${to} · ${name}`,
  payment: "Payment",
  letterHidden: "The approval letter is not issued until this payment is confirmed. The bay stays hidden until then.",
  payInto: "Pay into this account",
  bank: "Bank",
  accountName: "Account name",
  accountNumber: "Account number",
  copy: "Copy",
  copied: "Copied",
  amountLater: "Amount not set yet. You can upload a receipt once the amount is ready.",
  transferThen: "Transfer the amount above, then upload the receipt.",
  receipt: "Payment receipt",
  submitReceipt: "Submit receipt",
  receiptMissingTitle: "Receipt missing",
  receiptMissing: "Choose a receipt image or PDF.",
  receiptNotSent: "Receipt not sent",
  receiptSent: "Receipt sent",
  receiptSentBody: "Staff will check the payment.",
  uploadFailed: "Upload failed",
  viewReceipt: "View receipt",
  viewLetter: "View approval letter",
  letterLater: "Approval letter not uploaded yet.",
  fileOpenFail: "Could not open that file",
  fileSaveFail: "Could not download that file",
  gateKicker: "Barrier",
  gateTitle: "Gate list",
  gateLede: "Paid permits that are still inside their rental dates. Ended permits are left off.",
  gateLoadFail: "Couldn't load the gate list",
  loadingGate: "Loading the gate list…",
  searchGate: "Search name, plate, or bay",
  downloadCsv: "Download CSV",
  noPaid: "No paid permits",
  noPaidBody: "Nothing is cleared for the barrier right now.",
  noMatches: "No matches",
  noMatchesBody: "Try another name or plate.",
  name: "Name",
  bay: "Bay",
  ends: "Ends",
  staffDesk: "Staff desk",
  dashReview: "Waiting for a decision",
  dashReceipts: "Receipts to check",
  dashUnpaid: "Accepted, not paid yet",
  dashPaid: "Paid",
  dashEnding: "Ending this month",
  dashLetter: "Paid, letter not sent",
  dashOpen: "Bays open",
  dashUsed: "Bays in use",
  dashClosed: "Bays closed",
  viewerNote: "You can read applications, documents, and letters. Nothing here can be changed.",
  tabApplications: "Applications",
  tabLetters: "Approval letter generation",
  tabZones: "Zones & slots",
  tabUsers: "Users & roles",
  buildingsFail: "Couldn't load buildings",
  loadingBuildings: "Loading buildings…",
  addBuilding: "Add a building",
  dorm: "Dorm",
  buildingNo: "Building number",
  slots: "Slots",
  slotCount: "Slot count",
  createBuilding: "Create building",
  checkBuilding: "Check the building",
  buildingNotSaved: "Building not saved",
  buildingAdded: "Building added",
  slotsKept: "Slots with applications were kept.",
  buildingSaved: "Building saved",
  baysKeptApps: "Existing bays were kept, including ones that still have applications.",
  baysKept: "Existing bays were kept.",
  deleteBuildingTitle: "Delete this building?",
  deleteBuildingBody: "Its bays go with it. This cannot be undone.",
  deleteBuilding: "Delete building",
  buildingNotDeleted: "Building not deleted",
  buildingDeleted: "Building deleted",
  saveBuilding: "Save building",
  nSlots: (n) => `${n} slots`,
  buildingLine: (dorm, n) => `${dorm} · building ${n}`,
  noPhoto: "No photo",
  permitLinked: "Permit linked",
  bayStatus: (code) => `Status for bay ${code}`,
  available: "Available",
  occupied: "Occupied",
  closed: "Closed",
  replacePhoto: "Replace photo",
  bayPhoto: "Bay photo",
  removePhoto: "Remove photo",
  removePhotoTitle: (code) => `Remove the photo for ${code}?`,
  removePhotoBody: "The bay stays. Only the picture is removed.",
  photoNotRemoved: "Photo not removed",
  photoRemoved: "Photo removed",
  photoSaved: "Bay photo saved",
  photoNotSaved: "Photo not saved",
  removeBayTitle: (code) => `Remove ${code}?`,
  removeBayBody: "Only remove a bay that is not needed.",
  removeBay: "Remove bay",
  bayNotRemoved: "Bay not removed",
  bayRemoved: "Bay removed",
  remove: "Remove",
  loadingPhoto: "Loading photo…",
  photoAlt: (code) => `Photo of bay ${code}`,
  lettersTitle: "Approval letter generation",
  lettersLede: "Download one PDF to print. It starts with the offer letter filled from the application, then the licence, insurance, road tax, identification card, and receipt when those files were uploaded.",
  lettersEmpty: "When students apply, you can generate the letter from here.",
  letterBuildFail: "Could not build the approval letter",
  to: "to",
  searchApps: "Search name, plate, or bay",
  searchAppsPh: "Name, plate, PL 14T",
  all: "All",
  pending: "Pending",
  endingMonth: (n) => (n ? `Ending this month (${n})` : "Ending this month"),
  studentsEmpty: "When students apply, their permits show up here.",
  filterEmpty: "No matches",
  filterEmptyBody: "Try another name, plate, bay, or filter.",
  endingNotice: "Ending this month",
  chooseBay: "Choose a bay",
  amountRm: "Amount (RM)",
  suggested: (days, amount) => `Suggested amount: RM ${amount}. You can change it.`,
  suggestedShort: (days, amount) => `Suggested for ${days} days: RM ${amount}`,
  accept: "Accept",
  reject: "Reject",
  assignBay: "Assign bay",
  setAmount: "Set amount",
  markPaid: "Mark paid",
  letterPdf: "Approval letter PDF",
  rejectTitle: "Reject this application?",
  rejectBody: "The applicant gets your reason by email and sees it on My applications.",
  rejectReason: "Reason for rejecting",
  rejectReasonHint: "Sent to the applicant. Say what to fix if they apply again.",
  rejectReasonCount: (used, max) => `${used}/${max}`,
  reasonFromStaff: "Reason from staff",
  paidTitle: "Mark this payment as paid?",
  paidBody: "Do this only after the receipt is correct.",
  notSaved: "Not saved",
  emailed: "The applicant was emailed.",
  mailFail: "Saved, but the email was not sent",
  acceptedDone: "Application accepted",
  rejectedDone: "Application rejected",
  paidDone: "Payment marked as paid",
  amountDone: "Amount saved",
  letterDone: "Approval letter uploaded",
  bayDone: "Parking bay assigned",
  usersTitle: "Users & roles",
  usersLede: "Roles live in the protected user_roles table. The college always keeps at least one admin.",
  usersForbidden: "Only an admin can assign roles.",
  usersFail: "Couldn't load users.",
  loadingUsers: "Loading users…",
  you: "You",
  noRole: "No role yet",
  assign: "Assign",
  roleTitle: (name, role) => `Change ${name} to ${role}?`,
  roleBody: "Only an admin can assign roles.",
  saveRole: "Save role",
  roleNotSaved: "Role not saved",
  roleSaved: "Role saved",
  roleNow: (name, role) => `${name} is now ${role}.`,
  deletePerson: "Delete",
  deletePersonTitle: (name) => `Delete ${name}?`,
  deletePersonBody: "Their account, applications, and uploaded documents will be removed.",
  personDeleted: "Person removed",
  personNotDeleted: "Could not delete this person",
  admin: "Admin",
  viewer: "Viewer",
  applicant: "Applicant",
  statusPending: "Pending review",
  statusAccepted: "Accepted",
  statusEnded: "Ended",
  statusRejected: "Rejected",
  payPaid: "Paid",
  payWait: "Waiting for verification",
  payUnpaid: "Unpaid",
  amountUnset: "Amount not set yet",
  evSubmitted: "Application submitted",
  evAccepted: "Accepted",
  evRejected: "Rejected",
  evBay: "Bay assigned",
  evAmount: "Amount set",
  evPaid: "Payment marked paid",
  evLetter: "Approval letter uploaded",
  evEnded: "Permit ended",
  evPurged: "Personal details removed",
  purgedNotice: "Personal details and uploaded documents were deleted 30 days after this application closed. The sign-in account is kept.",
  activity: "Activity log",
  months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  guideLangTitle: "Switch the language",
  guideLangText: "Use EN or BM at the top of Laman ASiD. The name Laman ASiD stays the same in both languages. Open How to apply again after you switch, and this guide follows that language.",
  guideApplyTitle: "Apply on the front page",
  guideApplyText: "Fill in your details, the vehicle, and the dates you need the bay. Upload your licence, insurance, road tax, and identification card.",
  guidePriceTitle: "The amount comes later",
  guidePriceText: "After the application is accepted, the amount to pay appears under My applications. The bay stays hidden until the payment is confirmed.",
  guidePayTitle: "Pay the campus account",
  guidePayText: `Transfer the amount to Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil, Bank Islam Malaysia Berhad, account ${PAYMENT.accountNumber}. Then upload the receipt under My applications.`,
  guideLetterTitle: "The letter comes after payment",
  guideLetterText: "The approval letter is not issued while the payment is still unpaid. After the payment is confirmed and the letter is uploaded, the PDF is emailed to you.",
  next: "Next",
  back: "Back",
  skip: "Skip",
  skipToContent: "Skip to main content",
  heroCta: "Start your application",
  heroTrack: "Track my applications",
  stepsTitle: "How it works",
  progressTitle: "Your progress",
  progressDone: "Done",
  progressTodo: "To do",
  gotIt: "Got it",
};

const ms: Copy = {
  brandSub: "UiTM Kampus Dengkil",
  navApply: "Mohon",
  navApps: "Permohonan saya",
  navStaff: "Meja staf",
  navGate: "Senarai pagar",
  navHelp: "Cara memohon",
  signIn: "Log masuk",
  foot: "Permit disemak oleh staf kampus. Bayaran dalam RM.",
  language: "Bahasa",
  lightMode: "Cerah",
  darkMode: "Gelap",
  checking: "Menyemak pas anda",
  sessionTitle: "Sesi tamat",
  sessionBody: "Sesi anda telah tamat. Log masuk semula untuk teruskan.",
  accountLoad: "Akaun tidak dapat dimuatkan. Muat semula dan cuba lagi.",
  staffOnlyTitle: "Staf sahaja",
  staffOnlyBody: "Meja ini untuk admin dan pemerhati. Pemohon kekal di borang permohonan.",
  backLot: "Kembali ke borang",
  loadingLot: "Memuatkan halaman",
  wrongTurn: "Laluan salah",
  notOnMap: "Halaman ini tiada",
  notOnMapBody: "Petak atau meja yang anda minta tiada di sini.",
  tryAgain: "Cuba lagi",
  working: "Sedang diproses…",
  saving: "Menyimpan…",
  uploading: "Memuat naik…",
  opening: "Membuka…",
  preparing: "Menyediakan…",
  view: "Lihat",
  download: "Muat turun",
  downloadPdf: "Muat turun PDF",
  homeKicker: "Kawalan parkir kolej",
  homeTitle: "Pengurusan Parkir UiTM Kampus Dengkil",
  homeLine: "Mohon petak di UiTM Kampus Dengkil, jejak permohonan anda, dan simpan permit di satu tempat.",
  heroBadge: "Permohonan dibuka untuk semester ini",
  heroTitle: "Parkir kampus, tanpa susah payah borang.",
  stepApply: "Mohon",
  stepApplyBody: "Isi butiran anda dan muat naik empat dokumen.",
  stepPay: "Bayar",
  stepPayBody: "Selepas diterima, pindahkan bayaran ke akaun amanah kampus.",
  stepPark: "Parkir",
  stepParkBody: "Muat naik resit dan permit digital anda sedia.",
  driverDesc: "Kepada siapa permit dikeluarkan.",
  vehicleDesc: "Kereta yang akan diparkir, dan bila.",
  docsDesc: "Gambar atau imbasan yang jelas.",
  fileHint: "PDF atau gambar, sehingga 4MB",
  vehicle: "Kenderaan",
  daysLabel: (count) => `${count} hari`,
  docsAll: "Semua dokumen dilampirkan.",
  docsLeft: (count) => `${count} dokumen lagi perlu dilampirkan.`,
  payAfter: "Bayaran selepas kelulusan",
  payAfterBody: "Pindahkan jumlah RM ke Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil, kemudian muat naik resit.",
  keepNote: "Butiran peribadi dan dokumen dipadam 30 hari selepas ditolak, atau 30 hari selepas sewaan tamat.",
  draft: "Draf",
  holder: "Pemegang",
  from: "Dari",
  until: "Hingga",
  pickDates: "Pilih tarikh anda",
  docsProgress: (done) => `${done}/4 dokumen`,
  applyKicker: "Permohonan permit",
  applyTitle: "Mohon petak",
  applyLede: "Nyatakan tarikh mula hingga tarikh tamat sewaan.",
  applyNote: `Dokumen mestilah PDF atau gambar, 4MB atau lebih kecil (foto akan dikecilkan secara automatik). Jika permit diterima, pindahkan jumlah RM ke Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil (Bank Islam ${PAYMENT.accountNumber}) dan muat naik resit. Butiran peribadi dan dokumen yang dimuat naik dipadam 30 hari selepas ditolak, atau 30 hari selepas sewaan tamat.`,
  signInToKeep: "Log masuk untuk hantar. Butiran anda kekal di halaman ini sehingga anda log masuk.",
  driver: "Pemandu",
  fullName: "Nama penuh",
  phone: "Nombor telefon",
  address: "Alamat",
  vehicleDates: "Kenderaan dan tarikh",
  plate: "Nombor plat",
  model: "Model kenderaan",
  color: "Warna kenderaan",
  startDate: "Tarikh mula",
  endDate: "Tarikh tamat",
  documents: "Dokumen",
  licence: "Lesen memandu",
  insurance: "Insurans kenderaan",
  roadTax: "Cukai jalan",
  ic: "Kad pengenalan (IC)",
  submitting: "Menghantar…",
  submit: "Hantar permohonan",
  signInToSubmit: "Log masuk untuk hantar",
  docsMissingTitle: "Dokumen tidak lengkap",
  docsMissing: "Muat naik lesen memandu, insurans kenderaan, cukai jalan, dan kad pengenalan.",
  appNotSent: "Permohonan tidak dihantar",
  appSent: "Permohonan dihantar",
  appSentBody: "Ia akan disemak.",
  genericError: "Ada masalah. Sila cuba lagi.",
  loginKicker: "Pondok",
  loginTitle: "Log masuk",
  loginLede: "E-mel dan kata laluan. Orang pertama yang cipta akaun menjadi admin.",
  createAccount: "Cipta akaun",
  email: "E-mel",
  password: "Kata laluan",
  passwordShortTitle: "Kata laluan terlalu pendek",
  passwordShort: "Gunakan sekurang-kurangnya 8 aksara.",
  signInFail: "Tidak dapat log masuk",
  permitTitle: "Permit digital",
  permitValid: "Sah",
  permitStarts: (date) => `Bermula ${date}`,
  permitShow: "Tunjukkan kod QR ini kepada pengawal jika diminta. Pastikan nombor plat pada permit sama dengan kereta anda.",
  permitHolder: "Pemegang",
  permitBay: "Petak",
  permitValidFrom: "Sah dari",
  permitValidUntil: "Sah hingga",
  permitVehicle: "Kenderaan",
  verifyTitle: "Semakan permit",
  verifyValid: "Permit sah",
  verifyNotStarted: "Belum sah",
  verifyExpired: "Tamat tempoh",
  verifyUnpaid: "Belum dibayar",
  verifyNotApproved: "Tidak diluluskan",
  verifyNotFound: "Permit tidak dijumpai",
  verifyCheckPlate: "Pastikan nombor plat di bawah sama dengan kereta.",
  verifyToday: (date) => `Disemak berdasarkan hari ini, ${date}.`,
  verifyOpenGate: "Buka senarai pintu",
  forgotLink: "Lupa kata laluan?",
  forgotTitle: "Tetapkan semula kata laluan",
  forgotLede: "Masukkan e-mel yang anda gunakan semasa mendaftar. Kami akan hantar pautan untuk memilih kata laluan baharu.",
  sendResetLink: "Hantar pautan",
  resetSentTitle: "Semak e-mel anda",
  resetSent: "Jika ada akaun dengan e-mel itu, pautan sedang dihantar. Ia sah selama 1 jam. Semak juga folder spam.",
  resetTitle: "Pilih kata laluan baharu",
  resetLede: "Gunakan sekurang-kurangnya 8 aksara. Anda akan dilog keluar pada peranti lain.",
  newPassword: "Kata laluan baharu",
  confirmPassword: "Sahkan kata laluan baharu",
  passwordsDiffer: "Kedua-dua kata laluan tidak sama.",
  savePassword: "Simpan kata laluan",
  resetDoneTitle: "Kata laluan ditukar",
  resetDone: "Log masuk dengan kata laluan baharu anda.",
  resetBadTitle: "Pautan ini tidak sah",
  resetBad: "Pautan telah tamat tempoh atau sudah digunakan. Minta pautan baharu.",
  requestNewLink: "Hantar pautan baharu",
  verifySent: "Kami telah menghantar pautan pengesahan ke e-mel anda. Sila bukanya dalam masa 24 jam.",
  createFail: "Akaun tidak dapat dicipta",
  accountCreated: "Akaun dicipta",
  signedIn: "Sudah log masuk",
  signInEmail: "Log masuk dengan e-mel",
  signInGoogle: "Teruskan dengan Google",
  or: "atau",
  continueFailTitle: "Log masuk tidak selesai",
  continueFail: "Sesi tidak diterima. Cuba lagi dari halaman log masuk.",
  backSignIn: "Kembali ke log masuk",
  appsKicker: "Permit anda",
  appsTitle: "Permohonan saya",
  loadingApps: "Memuatkan permohonan",
  loadAppsFail: "Permohonan tidak dapat dimuatkan",
  ongoing: "Sedang diproses",
  accepted: "Diterima",
  rejected: "Ditolak",
  ended: "Tamat",
  noneYet: "Belum ada permohonan",
  noneYetBody: "Isi borang di halaman depan untuk mulakan permit.",
  browse: "Pergi ke borang",
  nothingIn: (tab) => `Tiada dalam ${tab}`,
  nothingInBody: "Permohonan yang dihantar akan masuk ke tab yang sepadan.",
  bayReserved: "Petak ditempah",
  bayNone: "Petak belum ditetapkan",
  fromTo: (from, to, name) => `Dari ${from} hingga ${to} · ${name}`,
  payment: "Bayaran",
  letterHidden: "Surat kelulusan tidak dikeluarkan sehingga bayaran ini disahkan. Petak kekal tersembunyi sehingga itu.",
  payInto: "Bayar ke akaun ini",
  bank: "Bank",
  accountName: "Nama akaun",
  accountNumber: "Nombor akaun",
  copy: "Salin",
  copied: "Disalin",
  amountLater: "Jumlah belum ditetapkan. Anda boleh muat naik resit selepas jumlah sedia.",
  transferThen: "Pindahkan jumlah di atas, kemudian muat naik resit.",
  receipt: "Resit bayaran",
  submitReceipt: "Hantar resit",
  receiptMissingTitle: "Resit tiada",
  receiptMissing: "Pilih gambar atau PDF resit.",
  receiptNotSent: "Resit tidak dihantar",
  receiptSent: "Resit dihantar",
  receiptSentBody: "Staf akan menyemak bayaran.",
  uploadFailed: "Muat naik gagal",
  viewReceipt: "Lihat resit",
  viewLetter: "Lihat surat kelulusan",
  letterLater: "Surat kelulusan belum dimuat naik.",
  fileOpenFail: "Fail tidak dapat dibuka",
  fileSaveFail: "Fail tidak dapat dimuat turun",
  gateKicker: "Palang",
  gateTitle: "Senarai pagar",
  gateLede: "Permit yang sudah dibayar dan masih dalam tempoh sewaan. Permit yang tamat tidak disenaraikan.",
  gateLoadFail: "Senarai pagar tidak dapat dimuatkan",
  loadingGate: "Memuatkan senarai pagar…",
  searchGate: "Cari nama, plat, atau petak",
  downloadCsv: "Muat turun CSV",
  noPaid: "Tiada permit berbayar",
  noPaidBody: "Tiada kenderaan yang dibenarkan melalui palang sekarang.",
  noMatches: "Tiada padanan",
  noMatchesBody: "Cuba nama atau plat yang lain.",
  name: "Nama",
  bay: "Petak",
  ends: "Tamat",
  staffDesk: "Meja staf",
  dashReview: "Menunggu keputusan",
  dashReceipts: "Resit untuk disemak",
  dashUnpaid: "Diterima, belum bayar",
  dashPaid: "Sudah bayar",
  dashEnding: "Tamat bulan ini",
  dashLetter: "Sudah bayar, surat belum dihantar",
  dashOpen: "Petak kosong",
  dashUsed: "Petak digunakan",
  dashClosed: "Petak ditutup",
  viewerNote: "Anda boleh baca permohonan, dokumen, dan surat. Tiada apa yang boleh diubah.",
  tabApplications: "Permohonan",
  tabLetters: "Jana surat kelulusan",
  tabZones: "Zon & petak",
  tabUsers: "Pengguna & peranan",
  buildingsFail: "Bangunan tidak dapat dimuatkan",
  loadingBuildings: "Memuatkan bangunan…",
  addBuilding: "Tambah bangunan",
  dorm: "Kolej",
  buildingNo: "Nombor bangunan",
  slots: "Petak",
  slotCount: "Bilangan petak",
  createBuilding: "Cipta bangunan",
  checkBuilding: "Semak bangunan",
  buildingNotSaved: "Bangunan tidak disimpan",
  buildingAdded: "Bangunan ditambah",
  slotsKept: "Petak yang ada permohonan dikekalkan.",
  buildingSaved: "Bangunan disimpan",
  baysKeptApps: "Petak sedia ada dikekalkan, termasuk yang masih ada permohonan.",
  baysKept: "Petak sedia ada dikekalkan.",
  deleteBuildingTitle: "Padam bangunan ini?",
  deleteBuildingBody: "Petaknya turut dipadam. Tindakan ini tidak boleh dibuat asal.",
  deleteBuilding: "Padam bangunan",
  buildingNotDeleted: "Bangunan tidak dipadam",
  buildingDeleted: "Bangunan dipadam",
  saveBuilding: "Simpan bangunan",
  nSlots: (n) => `${n} petak`,
  buildingLine: (dorm, n) => `${dorm} · bangunan ${n}`,
  noPhoto: "Tiada gambar",
  permitLinked: "Ada permit",
  bayStatus: (code) => `Status petak ${code}`,
  available: "Kosong",
  occupied: "Diisi",
  closed: "Ditutup",
  replacePhoto: "Ganti gambar",
  bayPhoto: "Gambar petak",
  removePhoto: "Buang gambar",
  removePhotoTitle: (code) => `Buang gambar ${code}?`,
  removePhotoBody: "Petak kekal. Gambar sahaja dibuang.",
  photoNotRemoved: "Gambar tidak dibuang",
  photoRemoved: "Gambar dibuang",
  photoSaved: "Gambar petak disimpan",
  photoNotSaved: "Gambar tidak disimpan",
  removeBayTitle: (code) => `Buang ${code}?`,
  removeBayBody: "Buang hanya petak yang tidak diperlukan.",
  removeBay: "Buang petak",
  bayNotRemoved: "Petak tidak dibuang",
  bayRemoved: "Petak dibuang",
  remove: "Buang",
  loadingPhoto: "Memuatkan gambar…",
  photoAlt: (code) => `Gambar petak ${code}`,
  lettersTitle: "Jana surat kelulusan",
  lettersLede: "Muat turun satu PDF untuk dicetak. Ia bermula dengan surat tawaran yang diisi dari permohonan, kemudian lesen, insurans, cukai jalan, kad pengenalan, dan resit jika fail itu telah dimuat naik.",
  lettersEmpty: "Apabila pelajar memohon, surat boleh dijana di sini.",
  letterBuildFail: "Surat kelulusan tidak dapat dibina",
  to: "hingga",
  searchApps: "Cari nama, plat, atau petak",
  searchAppsPh: "Nama, plat, PL 14T",
  all: "Semua",
  pending: "Menunggu",
  endingMonth: (n) => (n ? `Tamat bulan ini (${n})` : "Tamat bulan ini"),
  studentsEmpty: "Apabila pelajar memohon, permit mereka muncul di sini.",
  filterEmpty: "Tiada padanan",
  filterEmptyBody: "Cuba nama, plat, petak, atau penapis yang lain.",
  endingNotice: "Tamat bulan ini",
  chooseBay: "Pilih petak",
  amountRm: "Jumlah (RM)",
  suggested: (days, amount) => `Jumlah cadangan: RM ${amount}. Anda boleh ubah.`,
  suggestedShort: (days, amount) => `Cadangan untuk ${days} hari: RM ${amount}`,
  accept: "Terima",
  reject: "Tolak",
  assignBay: "Tetapkan petak",
  setAmount: "Tetapkan jumlah",
  markPaid: "Tanda sudah bayar",
  letterPdf: "PDF surat kelulusan",
  rejectTitle: "Tolak permohonan ini?",
  rejectBody: "Pemohon akan terima sebab anda melalui e-mel dan nampak di Permohonan saya.",
  rejectReason: "Sebab penolakan",
  rejectReasonHint: "Dihantar kepada pemohon. Nyatakan apa yang perlu dibetulkan jika memohon semula.",
  rejectReasonCount: (used, max) => `${used}/${max}`,
  reasonFromStaff: "Sebab daripada staf",
  paidTitle: "Tanda bayaran ini sebagai sudah dibayar?",
  paidBody: "Lakukan hanya selepas resit disahkan betul.",
  notSaved: "Tidak disimpan",
  emailed: "E-mel telah dihantar kepada pemohon.",
  mailFail: "Disimpan, tetapi e-mel tidak dihantar",
  acceptedDone: "Permohonan diterima",
  rejectedDone: "Permohonan ditolak",
  paidDone: "Bayaran ditanda sudah dibayar",
  amountDone: "Jumlah disimpan",
  letterDone: "Surat kelulusan dimuat naik",
  bayDone: "Petak parkir ditetapkan",
  usersTitle: "Pengguna & peranan",
  usersLede: "Peranan disimpan dalam jadual user_roles yang dilindungi. Kolej sentiasa mengekalkan sekurang-kurangnya seorang admin.",
  usersForbidden: "Hanya admin boleh tetapkan peranan.",
  usersFail: "Pengguna tidak dapat dimuatkan.",
  loadingUsers: "Memuatkan pengguna…",
  you: "Anda",
  noRole: "Belum ada peranan",
  assign: "Tetapkan",
  roleTitle: (name, role) => `Tukar ${name} kepada ${role}?`,
  roleBody: "Hanya admin boleh tetapkan peranan.",
  saveRole: "Simpan peranan",
  roleNotSaved: "Peranan tidak disimpan",
  roleSaved: "Peranan disimpan",
  roleNow: (name, role) => `${name} kini ${role}.`,
  deletePerson: "Padam",
  deletePersonTitle: (name) => `Padam ${name}?`,
  deletePersonBody: "Akaun, permohonan, dan dokumen yang dimuat naik akan dibuang.",
  personDeleted: "Orang dipadam",
  personNotDeleted: "Orang ini tidak dapat dipadam",
  admin: "Admin",
  viewer: "Pemerhati",
  applicant: "Pemohon",
  statusPending: "Menunggu semakan",
  statusAccepted: "Diterima",
  statusEnded: "Tamat",
  statusRejected: "Ditolak",
  payPaid: "Sudah bayar",
  payWait: "Menunggu pengesahan",
  payUnpaid: "Belum bayar",
  amountUnset: "Jumlah belum ditetapkan",
  evSubmitted: "Permohonan dihantar",
  evAccepted: "Diterima",
  evRejected: "Ditolak",
  evBay: "Petak ditetapkan",
  evAmount: "Jumlah ditetapkan",
  evPaid: "Bayaran disahkan",
  evLetter: "Surat kelulusan dimuat naik",
  evEnded: "Permit tamat",
  evPurged: "Butiran peribadi dipadam",
  purgedNotice: "Butiran peribadi dan dokumen yang dimuat naik telah dipadam 30 hari selepas permohonan ini ditutup. Akaun log masuk dikekalkan.",
  activity: "Log aktiviti",
  months: ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogos", "Sep", "Okt", "Nov", "Dis"],
  guideLangTitle: "Tukar bahasa",
  guideLangText: "Guna butang EN atau BM di bahagian atas Laman ASiD. Nama Laman ASiD kekal sama dalam kedua-dua bahasa. Buka Cara memohon semula selepas bertukar, dan panduan ini ikut bahasa itu.",
  guideApplyTitle: "Mohon di halaman depan",
  guideApplyText: "Isi butiran anda, kenderaan, dan tarikh petak diperlukan. Muat naik lesen, insurans, cukai jalan, dan kad pengenalan.",
  guidePriceTitle: "Jumlah menyusul",
  guidePriceText: "Selepas permohonan diterima, jumlah bayaran muncul di Permohonan saya. Petak kekal tersembunyi sehingga bayaran disahkan.",
  guidePayTitle: "Bayar ke akaun kampus",
  guidePayText: `Pindahkan jumlah ke Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil, Bank Islam Malaysia Berhad, akaun ${PAYMENT.accountNumber}. Kemudian muat naik resit di Permohonan saya.`,
  guideLetterTitle: "Surat selepas bayaran",
  guideLetterText: "Surat kelulusan tidak dikeluarkan selagi bayaran belum disahkan. Selepas bayaran disahkan dan surat dimuat naik, PDF dihantar melalui e-mel.",
  next: "Seterusnya",
  back: "Kembali",
  skip: "Langkau",
  skipToContent: "Langkau ke kandungan utama",
  heroCta: "Mulakan permohonan",
  heroTrack: "Jejak permohonan saya",
  stepsTitle: "Cara ia berfungsi",
  progressTitle: "Kemajuan anda",
  progressDone: "Selesai",
  progressTodo: "Belum",
  gotIt: "Faham",
};

const copy: Record<Lang, Copy> = { en, ms };

const knownMs: Record<string, string> = {
  "Full name is required": "Nama penuh diperlukan",
  "Enter a valid phone number": "Masukkan nombor telefon yang sah",
  "Address is required": "Alamat diperlukan",
  "Vehicle plate is required": "Nombor plat diperlukan",
  "Vehicle model is required": "Model kenderaan diperlukan",
  "Vehicle color is required": "Warna kenderaan diperlukan",
  "Enter a real calendar date": "Masukkan tarikh yang sah",
  "End date must be on or after the start date": "Tarikh tamat mestilah pada atau selepas tarikh mula",
  "Start date cannot be in the past": "Tarikh mula tidak boleh pada masa lalu",
  "A rental can be at most 12 months": "Sewaan maksimum ialah 12 bulan",
  "Each file must be 4MB or smaller": "Setiap fail mestilah 4MB atau lebih kecil",
  "File too large. Choose a smaller file.": "Fail terlalu besar. Pilih fail yang lebih kecil.",
  "Slot not available": "Petak tidak tersedia",
  "Enter a valid amount in RM": "Masukkan jumlah RM yang sah",
  "Forbidden": "Tidak dibenarkan",
  "Application not found": "Permohonan tidak dijumpai",
  "This plate or account already has a permit covering those dates": "Plat atau akaun ini sudah ada permit pada tarikh tersebut",
  "A receipt must be uploaded before payment is confirmed": "Resit perlu dimuat naik sebelum bayaran disahkan",
  "Upload the approval letter only after payment is confirmed": "Muat naik surat kelulusan hanya selepas bayaran disahkan",
  "You cannot delete your own account": "Anda tidak boleh padam akaun sendiri",
  "The last admin cannot be deleted": "Admin terakhir tidak boleh dipadam",
  "User not found": "Pengguna tidak dijumpai",
  "Write a reason for the applicant": "Tulis sebab untuk pemohon",
  "Keep the reason to 500 characters or fewer": "Hadkan sebab kepada 500 aksara atau kurang",
};

export function readLang(): Lang {
  try {
    return localStorage.getItem(KEY) === "ms" ? "ms" : "en";
  } catch {
    return "en";
  }
}

export function textOf(lang: Lang, message: string): string {
  if (lang !== "ms") return message;
  return knownMs[message] ?? message;
}

export function uiDate(iso: string | null | undefined, t: Copy): string {
  if (!iso) return "—";
  const [year, month, day] = iso.slice(0, 10).split("-");
  const index = Number(month) - 1;
  if (!year || !day || index < 0 || index > 11) return iso;
  return `${Number(day)} ${t.months[index]} ${year}`;
}

export function uiRm(amount: string | number | null | undefined, t: Copy): string {
  if (amount === null || amount === undefined || amount === "") return t.amountUnset;
  const value = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(value)) return t.amountUnset;
  return `RM ${value.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function statusText(status: string, t: Copy): string {
  if (status === "accepted") return t.statusAccepted;
  if (status === "ended") return t.statusEnded;
  if (status === "rejected") return t.statusRejected;
  return t.statusPending;
}

export function payText(status: string, t: Copy): string {
  if (status === "paid") return t.payPaid;
  if (status === "pending_verification") return t.payWait;
  return t.payUnpaid;
}

export function eventText(action: string, t: Copy): string {
  if (action === "submitted") return t.evSubmitted;
  if (action === "accepted") return t.evAccepted;
  if (action === "rejected") return t.evRejected;
  if (action === "bay_assigned") return t.evBay;
  if (action === "amount_set") return t.evAmount;
  if (action === "marked_paid") return t.evPaid;
  if (action === "letter_uploaded") return t.evLetter;
  if (action === "ended") return t.evEnded;
  if (action === "purged") return t.evPurged;
  return action;
}

export function roleText(role: string, t: Copy): string {
  if (role === "admin") return t.admin;
  if (role === "viewer") return t.viewer;
  return t.applicant;
}

type I18nValue = { lang: Lang; setLang: (lang: Lang) => void; t: Copy };

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    setLangState(readLang());
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang === "ms" ? "ms" : "en";
  }, [lang]);
  const value = useMemo<I18nValue>(() => ({
    lang,
    setLang: (next) => {
      setLangState(next);
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* ignore private mode */
      }
    },
    t: copy[lang],
  }), [lang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("Language context is missing");
  return value;
}
