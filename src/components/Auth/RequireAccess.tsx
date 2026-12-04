import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  Box,
  Button,
  Callout,
  Heading,
  Text,
  TextField,
} from "@radix-ui/themes";
import { Link } from "react-router-dom";
import { ApiError } from "../../lib/api";
import { canAccess, loginAsAdmin, loginWithFamilyCode } from "../../lib/auth";
import { useSession } from "./SessionContext";
import styles from "./Auth.module.css";

interface RequireAccessProps {
  /** "family": the nephew or Thomas. "admin": Thomas only. */
  access: "family" | "admin";
  children: ReactNode;
}

export function RequireAccess({ access, children }: RequireAccessProps) {
  const { session } = useSession();
  if (canAccess(session, access)) return <>{children}</>;
  return access === "admin" ? <AdminLogin /> : <FamilyCodeLogin />;
}

function loginErrorMessage(error: unknown, wrong: string): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return wrong;
    if (error.status === 429)
      return "Trop d'essais ! Attends quelques minutes.";
  }
  return "Oups ! Une erreur est survenue. Réessaie !";
}

function FamilyCodeLogin() {
  const { refresh } = useSession();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await loginWithFamilyCode(code);
      await refresh();
    } catch (err) {
      setError(
        loginErrorMessage(err, "Oups, ce n'est pas le bon code. Réessaie !"),
      );
      setSubmitting(false);
    }
  };

  return (
    <Box className={styles.screen}>
      <form className={styles.panel} onSubmit={handleSubmit}>
        <Text size="8">🔐</Text>
        <Heading size="6" className={styles.title}>
          Code secret
        </Heading>
        <Text size="3" color="gray">
          Demande le code à Tonton Toto, puis tape-le ici.
        </Text>
        <TextField.Root
          size="3"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Le code secret"
          autoFocus
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Code secret"
          className={styles.input}
        />
        {error && (
          <Text color="red" size="2" role="alert">
            {error}
          </Text>
        )}
        <Button size="3" type="submit" disabled={!code.trim() || submitting}>
          {submitting ? "Vérification..." : "🚀 C'est parti !"}
        </Button>
      </form>
    </Box>
  );
}

function AdminLogin() {
  const { session, refresh } = useSession();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await loginAsAdmin(password);
      await refresh();
    } catch (err) {
      setError(loginErrorMessage(err, "Mot de passe incorrect."));
      setSubmitting(false);
    }
  };

  return (
    <Box className={styles.screen}>
      <form className={styles.panel} onSubmit={handleSubmit}>
        <Heading size="6" className={styles.title}>
          🔧 Administration
        </Heading>
        {session.adminConfigured ? (
          <>
            <TextField.Root
              size="3"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mot de passe"
              autoFocus
              autoComplete="current-password"
              aria-label="Mot de passe"
              className={styles.input}
            />
            {error && (
              <Text color="red" size="2" role="alert">
                {error}
              </Text>
            )}
            <Button size="3" type="submit" disabled={!password || submitting}>
              {submitting ? "Connexion..." : "Se connecter"}
            </Button>
          </>
        ) : (
          <Callout.Root color="orange">
            <Callout.Text>
              Le mot de passe admin n'est pas configuré. Ajoute la variable
              d'environnement <code>ADMIN_PASSWORD</code> dans Netlify, puis
              redéploie le site.
            </Callout.Text>
          </Callout.Root>
        )}
        <Link to="/" className={styles.backLink}>
          ← Retour à la mission en cours
        </Link>
      </form>
    </Box>
  );
}
