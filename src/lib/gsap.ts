import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { SplitText } from "gsap/SplitText";
import { Draggable } from "gsap/Draggable";
import { InertiaPlugin } from "gsap/InertiaPlugin";
import { CustomEase } from "gsap/CustomEase";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { useGSAP } from "@gsap/react";

/**
 * Single place where GSAP plugins are registered. Every client component
 * imports GSAP from here so registration always happens before use.
 */
if (typeof window !== "undefined") {
  gsap.registerPlugin(
    ScrollTrigger,
    ScrollSmoother,
    SplitText,
    Draggable,
    InertiaPlugin,
    CustomEase,
    ScrambleTextPlugin,
    useGSAP,
  );
  // The curve iOS uses for sheets and app launches.
  CustomEase.create("ios", "0.32, 0.72, 0, 1");
  ScrollTrigger.config({ ignoreMobileResize: true });
}

export {
  gsap,
  ScrollTrigger,
  ScrollSmoother,
  SplitText,
  Draggable,
  InertiaPlugin,
  CustomEase,
  ScrambleTextPlugin,
  useGSAP,
};
