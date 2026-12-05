import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Flex, Text, Theme } from "@radix-ui/themes";
import { Home } from "./routes/Home";
import { Archives } from "./routes/Archives";
import { Admin } from "./routes/Admin";
import { RequireAccess, SessionProvider } from "./components/Auth";
import { NativeApp } from "./components/NativeApp";
import { MissionControl } from "./components/MissionControl";

// The block editor and its block library (about 2 MB) load only on its page.
const Editor = lazy(() =>
  import("./routes/Editor").then((m) => ({ default: m.Editor }))
);

export function App() {
  return (
    <Theme accentColor="cyan" grayColor="slate" radius="large" scaling="110%">
      <BrowserRouter>
        <Routes>
          {/* Not linked from the app yet: a preview to try on the tablet.
              It needs no server, so it doesn't wait for the session and
              opens offline too. */}
          <Route
            path="/atelier"
            element={
              <NativeApp>
                <Suspense
                  fallback={
                    <Flex align="center" justify="center" height="100vh">
                      <Text color="gray">Chargement de l'atelier…</Text>
                    </Flex>
                  }
                >
                  <Editor />
                </Suspense>
              </NativeApp>
            }
          />
          <Route
            path="*"
            element={
              <SessionProvider>
                <NativeApp>
                  <MissionRoutes />
                </NativeApp>
              </SessionProvider>
            }
          />
        </Routes>
      </BrowserRouter>
    </Theme>
  );
}

/** The pages that need to know who is there: the nephew or Thomas. */
function MissionRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <MissionControl>
            <RequireAccess access="family">
              <Home />
            </RequireAccess>
          </MissionControl>
        }
      />
      <Route
        path="/missions"
        element={
          <MissionControl>
            <RequireAccess access="family">
              <Archives />
            </RequireAccess>
          </MissionControl>
        }
      />
      <Route
        path="/admin"
        element={
          <RequireAccess access="admin">
            <Admin />
          </RequireAccess>
        }
      />
    </Routes>
  );
}

export default App;
