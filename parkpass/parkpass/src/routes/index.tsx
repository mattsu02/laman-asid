import { createFileRoute } from "@tanstack/react-router";
import { ApplyForm } from "@/components/apply-form";
import { pageMeta } from "@/lib/parkpass/schema";
import { useI18n } from "@/lib/parkpass/i18n";

export const Route = createFileRoute("/")({
  head: () =>
    pageMeta(
      "Apply for parking — UiTM Kampus Dengkil",
      "Apply for a campus parking permit. Include the rental dates and a copy of your identification card.",
    ),
  component: Home,
});

function Home() {
  const { t } = useI18n();
  const steps = [
    { title: t.stepApply, body: t.stepApplyBody },
    { title: t.stepPay, body: t.stepPayBody },
    { title: t.stepPark, body: t.stepParkBody },
  ];
  return (
    <>
      <section className="hero-lite" id="how">
        <div className="hero-photo">
          <img src="/campus-dengkil.jpg" alt="" className="hero-photo-img" />
          <span className="hero-badge">
            <i aria-hidden="true" />
            {t.heroBadge}
          </span>
          <h1>{t.heroTitle}</h1>
          <p className="lede">{t.homeLine}</p>
        </div>
        <ol className="how-grid">
          {steps.map((step, index) => (
            <li key={step.title}>
              <span className="how-no">{index + 1}</span>
              <div>
                <h2>{step.title}</h2>
                <p>{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <ApplyForm />
    </>
  );
}
