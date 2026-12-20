import React from "react";
import "./captain.css";

// Load the animation only when a workbench is visible. The surrounding greeting
// stays usable if a pose cannot be decoded or the browser lacks canvas support.
export function WelcomeCaptain({ children }: React.PropsWithChildren) {
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    let active = true;
    if (window.customElements && "IntersectionObserver" in window && document.createElement("canvas").getContext("2d")) {
      void import("./widget").then((widget) => widget.ready).then(() => {
        if (active) setReady(true);
      }).catch(() => { /* Optional illustration. */ });
    }
    return () => { active = false; };
  }, []);
  return <div className="welcome-greeting">
    {children}
    <div className="welcome-captain">
      {ready && React.createElement("captain-logo", { state: "welcome" })}
    </div>
  </div>;
}
