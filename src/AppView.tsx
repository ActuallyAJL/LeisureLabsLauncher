import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AppEntry } from "./apps";
import { HOME_EVENT } from "./launch";

const ZOOM_MS = 260;
const SWIPE_UP_PX = 24;

/** Keyframes that grow the view out of the app's icon (or from the middle if it has none). */
function zoomFromIcon(appId: string): Keyframe[] {
  const icon = document.querySelector(`[data-app="${CSS.escape(appId)}"] .app-icon`)?.getBoundingClientRect();
  const x = icon ? icon.left + icon.width / 2 - window.innerWidth / 2 : 0;
  const y = icon ? icon.top + icon.height / 2 - window.innerHeight / 2 : 0;
  const scale = icon ? icon.width / window.innerWidth : 0.8;
  return [
    { transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: 0, borderRadius: "25%" },
    { opacity: 1, offset: 0.4 },
    { transform: "none", opacity: 1, borderRadius: "0" },
  ];
}

/** One app running full screen over the home screen. The bar at the bottom goes home. */
export default function AppView({ app, onClose }: { app: AppEntry; onClose: () => void }) {
  const view = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const pressY = useRef<number | null>(null);
  const [loaded, setLoaded] = useState(false);

  const zoom = useCallback(
    (direction: PlaybackDirection) => {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      return view.current!.animate(zoomFromIcon(app.id), {
        duration: reduced ? 0 : ZOOM_MS,
        easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
        direction,
        fill: "both",
      });
    },
    [app.id],
  );

  useLayoutEffect(() => {
    const opening = zoom("normal");
    return () => opening.cancel();
  }, [zoom]);

  const goHome = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    zoom("reverse");
    setTimeout(onClose, ZOOM_MS); // Not the animation's finish event: it can lag on a busy page.
  }, [zoom, onClose]);

  useEffect(() => {
    window.addEventListener(HOME_EVENT, goHome);
    return () => window.removeEventListener(HOME_EVENT, goHome);
  }, [goHome]);

  return (
    <div ref={view} className="app-view" role="dialog" aria-modal aria-label={app.name}>
      <div className="app-stage">
        <div className="app-splash" aria-hidden>
          <span className="app-icon" style={{ background: app.color }}>
            {app.glyph}
          </span>
        </div>
        <iframe
          className={loaded ? "loaded" : ""}
          src={app.url}
          title={app.name}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          onLoad={() => setLoaded(true)}
        />
      </div>
      <button
        className="home-bar"
        aria-label="Home"
        onClick={goHome}
        onPointerDown={(e) => {
          pressY.current = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId); // Keep the swipe when it leaves the bar.
        }}
        onPointerUp={(e) => {
          if (pressY.current !== null && pressY.current - e.clientY > SWIPE_UP_PX) goHome();
          pressY.current = null;
        }}
      />
    </div>
  );
}
