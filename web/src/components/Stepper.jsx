import { useLocale } from "../i18n/LocaleProvider.jsx";
import { setupReady, storyboardReady, canEnter } from "../store/selectors.js";
import { CheckIcon } from "./Icons.jsx";

export default function Stepper({ steps, project, job, step, ui, navigate }) {
  const { t } = useLocale();
  return (
    <nav className="stepper" aria-label={t("setup")}>
      {steps.map((s, i) => {
        const complete =
          s === "setup"
            ? setupReady(project)
            : s === "outline"
              ? !!project.longOutline &&
                (project.storyMode !== "four" ||
                  !!project.selectedFourPanelStories.length)
              : s === "storyboard"
                ? storyboardReady(project)
                : project.images.length > 0 &&
                  project.images.every((img) => img.dataUrl);
        const active = s === step;
        const unlocked = canEnter(project, s);
        const statusKey =
          ui.error && active
            ? "failed"
            : complete
              ? "completed"
              : active
                ? "inProgress"
                : "pending";
        return (
          <button
            key={s}
            className={
              "step-item" +
              (active ? " is-active" : "") +
              (complete ? " is-complete" : "") +
              (!unlocked ? " is-locked" : "")
            }
            disabled={!!job || !unlocked}
            aria-current={active ? "step" : undefined}
            onClick={() => navigate(s)}
          >
            <span className="step-number">
              {complete ? <CheckIcon width={14} height={14} /> : i + 1}
            </span>
            <span className="step-text">
              <span className="step-label">
                {t(
                  s === "outline" && project.storyMode === "four"
                    ? "candidates"
                    : s,
                )}
              </span>
              <small className="step-status">{t(statusKey)}</small>
            </span>
          </button>
        );
      })}
    </nav>
  );
}
