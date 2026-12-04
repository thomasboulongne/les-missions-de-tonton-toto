import { useEffect, type ReactNode } from "react";
import { Theme } from "@radix-ui/themes";
import { loadNativeApp } from "../../lib/platform";

/**
 * The nephew's screens: secret mission control. Radix's dark theme, on the
 * app's navy with a neon cyan accent (see .radix-themes.dark in
 * global.css). The admin, a work tool, stays in the light theme.
 */
export function MissionControl({ children }: { children: ReactNode }) {
  // In the Android and iOS apps, light status bar icons over the navy.
  useEffect(() => {
    loadNativeApp()?.then((app) => app.setSystemBarsFor("dark"));
    return () => {
      loadNativeApp()?.then((app) => app.setSystemBarsFor("light"));
    };
  }, []);

  return (
    <Theme appearance="dark" className="mission-control">
      {children}
    </Theme>
  );
}
