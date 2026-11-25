import { createRouter } from "@tanstack/react-router";
import { AppErrorComponent } from "@/lib/error-component";
import { previewPathRewrite } from "@/lib/preview-path-prefix";
import { Spinner } from "@/components/spinner";
import { routeTree } from "./routeTree.gen";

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
  return (
    <main className="state-screen">
      <Spinner size="lg" />
      <p className="kicker">ParkPass</p>
      <h1>Loading the lot</h1>
    </main>
  );
}

function NotFoundScreen() {
  return (
    <main className="state-screen">
      <p className="kicker">Wrong turn</p>
      <h1>That page is not on the map</h1>
      <p>The bay or desk you asked for is not here.</p>
      <a className="btn btn-signal" href="/">
        Back to the lot
      </a>
    </main>
  );
}
