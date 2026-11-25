import { createFileRoute } from "@tanstack/react-router";
import { ApplyForm } from "@/components/apply-form";
import { pageMeta } from "@/lib/parkpass/schema";

export const Route = createFileRoute("/")({
  head: () =>
    pageMeta(
      "Apply for parking — UiTM Kampus Dengkil",
      "Apply for a campus parking permit. Staff assign the bay. Include the rental dates and a copy of your identification card.",
    ),
  component: Home,
});

function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <p className="kicker">College parking control</p>
          <h1 className="campus-title">UiTM Kampus Dengkil Parking Management</h1>
          <p className="lede">
            Apply below. Campus staff choose the bay after they review your permit. Which stalls are free is not shown to applicants.
          </p>
        </div>
      </section>
      <ApplyForm />
    </>
  );
}
