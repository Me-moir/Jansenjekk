import s from "./StoryRails.module.css";

/**
 * Two long rules down either side of Home's story, on the edges every
 * chapter lines up to; each chapter's opening rule meets them at a
 * registration mark. The light that runs down the left one, the length of
 * the page, is ./PageBeam.
 */
export function StoryRails() {
  return (
    <div className={s.rails} aria-hidden="true">
      <span className={s.rule} />
      <span className={s.rule} />
    </div>
  );
}
