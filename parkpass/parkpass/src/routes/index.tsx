import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowDown, MapPin } from "lucide-react";
import { ApplyForm } from "@/components/apply-form";
import { pageMeta } from "@/lib/parkpass/schema";
import { useI18n } from "@/lib/parkpass/i18n";

export const Route = createFileRoute("/")({
  head: () =>
    pageMeta(
      "Apply for parking — UiTM Kampus Dengkil",
      "Apply for a parking permit at UiTM Kampus Dengkil. Submit your vehicle details and documents online, pay, and keep your digital permit in one place.",
    ),
  component: Home,
});

/** Wraps the last word of the headline so it can carry the yellow marker. */
function markLast(title: string) {
  const at = title.trimEnd().lastIndexOf(" ");
  if (at < 0) return title;
  return (
    <>
      {title.slice(0, at + 1)}
      <em>{title.slice(at + 1)}</em>
    </>
  );
}

function Home() {
  const { t } = useI18n();
  const steps = [
    { title: t.stepApply, body: t.stepApplyBody },
    { title: t.stepPay, body: t.stepPayBody },
    { title: t.stepPark, body: t.stepParkBody },
  ];
  return (
    <>
      <section className="hero" id="how" aria-labelledby="hero-title">
        <div>
          <p className="hero-tag">
            <MapPin size={16} aria-hidden="true" />
            {t.brandSub}
          </p>
          <h1 id="hero-title">{markLast(t.heroTitle)}</h1>
          <p className="lede">{t.homeLine}</p>
          <div className="hero-actions">
            <a href="#apply" className="btn btn-signal btn-lg">
              {t.heroCta}
              <ArrowDown size={18} aria-hidden="true" />
            </a>
            <Link to="/applications" className="btn btn-ghost btn-lg">
              {t.heroTrack}
            </Link>
          </div>
        </div>
        <aside className="hero-steps" aria-labelledby="steps-title">
          <h2 id="steps-title">{t.stepsTitle}</h2>
          <ol>
            {steps.map((step, index) => (
              <li key={step.title}>
                <span className="step-dot" aria-hidden="true">{index + 1}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </section>
      <ApplyForm />
    </>
  );
}
