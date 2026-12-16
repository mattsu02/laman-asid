import { Link, createFileRoute } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { useMe } from "@/components/app-shell";
import { useI18n } from "@/lib/parkpass/i18n";
import { pageMeta } from "@/lib/parkpass/schema";

export const Route = createFileRoute("/")({
  head: () =>
    pageMeta(
      "Laman ASiD — UiTM Kampus Dengkil",
      "Parking permits and short-term trading lots at Pusat Asasi UiTM Dengkil, in one place. Apply, upload documents and check decisions online.",
    ),
  component: Landing,
});

const copy = {
  ms: {
    place: "Pusat Asasi UiTM, Dengkil",
    title: "Permit parkir dan tapak niaga, dalam satu laman.",
    lede: "Mohon, muat naik dokumen, bayar dan semak keputusan dengan akaun Google anda. Tiada borang kertas.",
    signIn: "Log masuk",
    mine: "Buka Laman saya",
    see: "Lihat cara memohon",
    park: "Parkir",
    parkBody:
      "Permit letak kenderaan untuk penghuni Kolej Dahlia dan Kolej Tualang. Petak ditetapkan selepas bayaran disahkan.",
    parkGo: "Mohon permit parkir",
    niagaBody:
      "Sewa tapak 10 × 10 kaki di Tingkat 1 dan Tingkat 2 untuk jualan jangka pendek. Diurus oleh JKTSRN.",
    niagaGo: "Mohon tapak niaga",
    howTitle: "Cara memohon",
    howLede:
      "Langkah yang sama untuk kedua-dua perkhidmatan. Anda boleh menyemak status pada bila-bila masa di Laman saya.",
    steps: [
      [
        "Isi permohonan",
        "Butiran kenderaan, atau butiran perniagaan, pekerja dan senarai jualan. Draf disimpan semasa anda menaip.",
      ],
      [
        "Tunggu semakan",
        "Pentadbir menyemak dokumen anda. Anda akan dimaklumkan melalui e-mel apabila ada keputusan.",
      ],
      [
        "Bayar dan mula",
        "Muat naik resit. Permit digital atau surat kelulusan tapak muncul di akaun anda.",
      ],
    ],
  },
  en: {
    place: "Pusat Asasi UiTM, Dengkil",
    title: "Parking permits and trading lots, in one place.",
    lede: "Apply, upload documents, pay and check decisions with your Google account. No paper forms.",
    signIn: "Sign in",
    mine: "Open My page",
    see: "See how to apply",
    park: "Parking",
    parkBody:
      "Vehicle permits for Kolej Dahlia and Kolej Tualang residents. Your bay is assigned once payment is confirmed.",
    parkGo: "Apply for a parking permit",
    niagaBody:
      "Rent a 10 × 10 ft lot on Level 1 or Level 2 for short-term trading. Managed by JKTSRN.",
    niagaGo: "Apply for a trading lot",
    howTitle: "How to apply",
    howLede: "The same steps for both services. You can check the status at any time on My page.",
    steps: [
      [
        "Fill in the application",
        "Vehicle details, or business details, workers and items for sale. Your draft is kept as you type.",
      ],
      [
        "Wait for review",
        "Staff check your documents. You'll get an email when there is a decision.",
      ],
      [
        "Pay and start",
        "Upload your receipt. Your digital permit or lot approval letter appears in your account.",
      ],
    ],
  },
};

function Landing() {
  const { lang } = useI18n();
  const { user } = useMe();
  const c = copy[lang];
  return (
    <>
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-inner">
          <div className="landing-copy">
            <p className="hero-tag rise r1">
              <MapPin size={16} aria-hidden="true" />
              {c.place}
            </p>
            <div className="rise r2" key={lang}>
              <h1 id="landing-title">{c.title}</h1>
              <p className="lede">{c.lede}</p>
            </div>
            <div className="hero-actions rise r3">
              {user ? (
                <Link to="/laman" className="btn btn-light btn-lg">
                  {c.mine}
                </Link>
              ) : (
                <Link to="/login" className="btn btn-light btn-lg">
                  {c.signIn}
                </Link>
              )}
              <a href="#cara" className="btn btn-outline-light btn-lg">
                {c.see}
              </a>
            </div>
          </div>
          <div className="bays">
            <Link to="/parkir" className="bay-card is-parkir draw d1">
              <span className="bay-head">
                <span className="bay-name">{c.park}</span>
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <rect x="4" y="3" width="16" height="18" rx="2" />
                  <path d="M9 17V7h4a3 3 0 0 1 0 6H9" />
                </svg>
              </span>
              <span className="bay-body">{c.parkBody}</span>
              <span className="bay-go">{c.parkGo}</span>
            </Link>
            <Link to="/niaga" className="bay-card is-niaga draw d2">
              <span className="bay-head">
                <span className="bay-name">Ruang Niaga</span>
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M3 9l1.5-5h15L21 9M3 9h18M3 9v11h18V9M9 20v-6h6v6" />
                </svg>
              </span>
              <span className="bay-body">{c.niagaBody}</span>
              <span className="bay-go">{c.niagaGo}</span>
            </Link>
          </div>
        </div>
      </section>
      <section id="cara" className="how" aria-labelledby="cara-title">
        <h2 id="cara-title">{c.howTitle}</h2>
        <p className="how-lede">{c.howLede}</p>
        <ol className="how-steps">
          {c.steps.map(([title, body], index) => (
            <li key={title}>
              <span
                className="how-line"
                style={{ animationDelay: `${1.1 + index * 0.15}s` }}
                aria-hidden="true"
              />
              <span className="how-num">{index + 1}</span>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
