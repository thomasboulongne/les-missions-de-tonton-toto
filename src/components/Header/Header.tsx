import { Heading } from "../Heading";
import { Radar } from "../Radar";
import styles from "./Header.module.css";

/** Mission control: the wordmark on a console with a radar. */
export function Header() {
  return (
    <header className={styles.header}>
      <Radar />
      <span className={styles.frame} aria-hidden="true" />
      <Heading />
    </header>
  );
}
