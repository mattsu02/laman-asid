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
          <div className="lane-sign">
            <span className="lane-sign-mark" aria-hidden="true">PL</span>
            <div>
              <p className="lane-sign-line">{t.homeSign}</p>
              <ul className="lane-pips">
                <li>{t.homeMarkA}</li>
                <li>{t.homeMarkB}</li>
                <li>{t.homeMarkC}</li>
              </ul>
            </div>
          </div>
        </div>
      </section>
      <ApplyForm />
    </>
  );
}
