import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useAnimationStore } from "../stores/animationStore";
import type {
  AnimationElements,
  RadarElements,
  HeadingElements,
} from "../stores/animationStore";

/**
 * Home page animations.
 *
 * 1. The header (radar + wordmark) plays once both are registered.
 * 2. Once the header is far enough along, every content element that is
 *    registered (feedback card, subtitle, mission card, empty/pending state,
 *    loading state) is revealed. Elements that mount later (after a
 *    submission, after dismissing feedback, ...) are revealed as soon as
 *    they register.
 *
 * Content elements start at `opacity: 0` in CSS, so every registered
 * element MUST end up revealed. There is no path where one is skipped.
 */

// Content is revealed in this order when several appear together.
const CONTENT_KEYS = [
  "loadingState",
  "feedbackCard",
  "progress",
  "subtitle",
  "missionCard",
  "actions",
  "noMissionState",
] as const satisfies readonly (keyof AnimationElements)[];

// Start revealing content this many seconds into the header animation,
// so the child doesn't wait for every letter to land.
const CONTENT_START_DELAY = 1;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// The full entrance plays on the first visit of the day. Later visits (and
// coming back from the mission book) go straight to the mission.
const INTRO_DAY_KEY = "home-intro-day";

function today(): string {
  return new Date().toDateString();
}

function introPlayedToday(): boolean {
  try {
    return localStorage.getItem(INTRO_DAY_KEY) === today();
  } catch {
    return false;
  }
}

function rememberIntroPlayed(): void {
  try {
    localStorage.setItem(INTRO_DAY_KEY, today());
  } catch {
    // Storage blocked: the entrance plays on every visit, as it used to.
  }
}

export function useHomeAnimations() {
  const elements = useAnimationStore((state) => state.elements);
  const reset = useAnimationStore((state) => state.reset);
  const [reduceMotion] = useState(prefersReducedMotion);
  const [skipEntrance] = useState(() => reduceMotion || introPlayedToday());
  const [headerReachedContent, setHeaderReachedContent] = useState(false);
  // Without the entrance, content comes in at once.
  const contentUnlocked = skipEntrance || headerReachedContent;
  const headerTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const revealedRef = useRef(new WeakSet<Element>());

  const { radar, heading } = elements;

  // 1. Header
  useEffect(() => {
    if (!radar || !heading) return;

    if (skipEntrance) {
      gsap.set(
        [radar.rings, ...radar.blips, heading.topLine, ...heading.bottomLineChars],
        { opacity: 1 }
      );
      return;
    }

    rememberIntroPlayed();
    const tl = createHeaderTimeline(radar, heading);
    tl.call(() => setHeaderReachedContent(true), [], CONTENT_START_DELAY);
    tl.eventCallback("onComplete", () => setHeaderReachedContent(true));
    headerTimelineRef.current = tl;

    return () => {
      tl.kill();
      headerTimelineRef.current = null;
    };
  }, [radar, heading, skipEntrance]);

  // 2. Content: reveal anything registered that hasn't been revealed yet
  useEffect(() => {
    if (!contentUnlocked) return;

    const toReveal = CONTENT_KEYS.map((key) => elements[key]).filter(
      (el): el is HTMLElement =>
        el !== null && !revealedRef.current.has(el)
    );
    if (toReveal.length === 0) return;

    toReveal.forEach((el) => revealedRef.current.add(el));

    if (reduceMotion) {
      gsap.set(toReveal, { opacity: 1 });
      return;
    }

    gsap.fromTo(
      toReveal,
      { y: 40, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.7,
        ease: "power3.out",
        stagger: 0.15,
        clearProps: "transform",
      }
    );
  }, [contentUnlocked, elements, reduceMotion]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      headerTimelineRef.current?.kill();
      reset();
    };
  }, [reset]);
}

function createHeaderTimeline(
  radar: RadarElements,
  heading: HeadingElements
): gsap.core.Timeline {
  const tl = gsap.timeline();

  // 1. The radar powers up, then its blips light up one by one.
  tl.fromTo(
    radar.rings,
    { scale: 0.4, opacity: 0 },
    { scale: 1, opacity: 1, duration: 0.7, ease: "power2.out" }
  );
  tl.fromTo(
    radar.blips,
    { scale: 0, opacity: 1 },
    { scale: 1, duration: 0.35, ease: "back.out(3)", stagger: 0.18 },
    0.45
  );

  // 2. "Les missions de" is typed in...
  tl.fromTo(
    heading.topLine,
    { clipPath: "inset(0 100% 0 0)", opacity: 1 },
    { clipPath: "inset(0 0% 0 0)", duration: 0.6, ease: "steps(15)" },
    0.2
  );

  // 3. ...then "TONTON TOTO" is stamped, letter by letter.
  tl.fromTo(
    heading.bottomLineChars,
    { scale: 1.8, opacity: 0 },
    {
      scale: 1,
      opacity: 1,
      duration: 0.3,
      ease: "back.out(2.5)",
      stagger: 0.06,
    },
    0.75
  );

  return tl;
}
