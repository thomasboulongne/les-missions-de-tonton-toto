import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Theme } from "@radix-ui/themes";
import { Home } from "./routes/Home";
import { Archives } from "./routes/Archives";
import { Admin } from "./routes/Admin";
import { RequireAccess, SessionProvider } from "./components/Auth";
import { NativeApp } from "./components/NativeApp";
import { MissionControl } from "./components/MissionControl";

export function App() {
  return (
    <Theme accentColor="cyan" grayColor="slate" radius="large" scaling="110%">
      <SessionProvider>
        <BrowserRouter>
          <NativeApp>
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
          </NativeApp>
        </BrowserRouter>
      </SessionProvider>
    </Theme>
  );
}

export default App;
