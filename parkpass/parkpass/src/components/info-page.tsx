import { footerCopy, type InfoPageCopy } from "@/lib/parkpass/footer-copy";
import { useI18n } from "@/lib/parkpass/i18n";

export function InfoPage({ page }: { page: "faq" | "privacy" | "terms" }) {
  const { lang } = useI18n();
  const copy: InfoPageCopy = footerCopy(lang)[page];
  return (
    <article className="info-page stack">
      <header>
        <p className="kicker">Laman ASiD</p>
        <h1>{copy.title}</h1>
        <p className="lede">{copy.lede}</p>
      </header>
      {copy.sections.map((section) => (
        <section key={section.heading} className="info-block">
          <h2>{section.heading}</h2>
          <p>{section.body}</p>
        </section>
      ))}
    </article>
  );
}
