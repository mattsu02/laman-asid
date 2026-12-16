import { createRouter } from "@tanstack/react-router";
import { AppErrorComponent } from "@/lib/error-component";
import { previewPathRewrite } from "@/lib/preview-path-prefix";
import { Spinner } from "@/components/spinner";
import { routeTree } from "./routeTree.gen";
import { useI18n } from "@/lib/parkpass/i18n";

export function getRouter() {
  return createRouter({
    routeTree,
    rewrite: previewPathRewrite(),
    defaultErrorComponent: AppErrorComponent,
    defaultPendingComponent: PendingScreen,
    defaultNotFoundComponent: NotFoundScreen,
  });
}

function PendingScreen() {
  const { t } = useI18n();
  return (
    <main className="state-screen">
      <Spinner size="lg" />
      <p className="kicker">Laman ASiD</p>
      <h1>{t.loadingLot}</h1>
    </main>
  );
}

function NotFoundScreen() {
  const { t } = useI18n();
  return (
    <main className="state-screen">
      <p className="kicker">{t.wrongTurn}</p>
      <h1>{t.notOnMap}</h1>
      <p>{t.notOnMapBody}</p>
      <a className="btn btn-signal" href="/">
        {t.backLot}
      </a>
    </main>
  );
}
