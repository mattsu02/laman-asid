import { createFileRoute } from "@tanstack/react-router";
import { ApplyForm } from "@/components/apply-form";
import { pageMeta } from "@/lib/parkpass/schema";
import { useI18n } from "@/lib/parkpass/i18n";

export const Route = createFileRoute("/")({
  head: () =>
    pageMeta(
      "Apply for parking — UiTM Kampus Dengkil",
      "Apply for a campus parking permit. Staff assign the bay. Include the rental dates and a copy of your identification card.",
    ),
  component: Home,
});

function Home() {
  const { t } = useI18n();
  return (
    <>
      <section className="hero">
        <div>
          <p className="kicker">{t.homeKicker}</p>
          <h1 className="campus-title">{t.homeTitle}</h1>
          <p className="lede">{t.homeLede}</p>
        </div>
      </section>
      <ApplyForm />
    </>
  );
}
