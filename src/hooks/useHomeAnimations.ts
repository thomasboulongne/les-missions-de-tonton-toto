import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { random } from "gsap/all";
import { useAnimationStore } from "../stores/animationStore";
import type {
  AnimationElements,
  SvgBannerElements,
  HeadingElements,
} from "../stores/animationStore";

/**
 * Home page animations.
 *
 * 1. The header (banner + heading) plays once both are registered.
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
  "noMissionState",
] as const satisfies readonly (keyof AnimationElements)[];

// Start revealing content this many seconds into the header animation,
// so the child doesn't wait for every decoration to settle.
const CONTENT_START_DELAY = 1.5;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function useHomeAnimations() {
  const elements = useAnimationStore((state) => state.elements);
  const reset = useAnimationStore((state) => state.reset);
  const [reduceMotion] = useState(prefersReducedMotion);
  const [headerReachedContent, setHeaderReachedContent] = useState(false);
  // With reduced motion, content is shown immediately.
  const contentUnlocked = reduceMotion || headerReachedContent;
  const headerTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const revealedRef = useRef(new WeakSet<Element>());

  const { svgBanner, heading } = elements;

  // 1. Header
  useEffect(() => {
    if (!svgBanner || !heading) return;

    if (reduceMotion) {
      gsap.set(
        [
          svgBanner.arc,
          ...svgBanner.decorations,
          heading.topLine,
          ...heading.bottomLineChars,
        ],
        { opacity: 1 }
      );
      return;
    }

    const tl = createHeaderTimeline(svgBanner, heading);
    tl.call(() => setHeaderReachedContent(true), [], CONTENT_START_DELAY);
    tl.eventCallback("onComplete", () => setHeaderReachedContent(true));
    headerTimelineRef.current = tl;

    return () => {
      tl.kill();
      headerTimelineRef.current = null;
    };
  }, [svgBanner, heading, reduceMotion]);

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
  svgBanner: SvgBannerElements,
  heading: HeadingElements
): gsap.core.Timeline {
  const tl = gsap.timeline();

  // 1. SVG Banner - Arc
  tl.fromTo(
    svgBanner.arc,
    { scaleY: 0, opacity: 1 },
    {
      scaleY: 1,
      opacity: 1,
      duration: 1,
      ease: "elastic.out",
      transformOrigin: "top center",
    }
  );

  // 2. SVG Banner - Decorations
  tl.fromTo(
    svgBanner.decorations,
    {
      scale: 0,
      opacity: 1,
      rotate: "random(-360, 360)",
      transformOrigin: "center center",
    },
    {
      scale: 1,
      opacity: 1,
      rotate: 0,
      duration: 1,
      ease: "elastic.out",
      transformOrigin: "center center",
      stagger: () => 0.5 + random(0.5, 1),
    },
    "-=1.5"
  );

  // 3. Heading - Top line
  tl.fromTo(
    heading.topLine,
    { y: 100, opacity: 0 },
    { y: 0, opacity: 1, duration: 1, ease: "power2.inOut" },
    "-=2"
  );

  // 4. Heading - Bottom line chars
  tl.fromTo(
    heading.bottomLineChars,
    { opacity: 1, scale: 0 },
    {
      scale: 1,
      duration: 1,
      opacity: 1,
      ease: "elastic.out",
      stagger: 0.1,
    },
    "-=0.5"
  );

  return tl;
}
