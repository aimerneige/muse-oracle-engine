import { useLocale } from "../i18n/LocaleProvider.jsx";
import { configured } from "../store/selectors.js";
import { useProject } from "../store/ProjectStore.jsx";
import ExportMenu from "./ExportMenu.jsx";
import { ArrowLeftIcon, ZapIcon } from "./Icons.jsx";

export default function ActionBar({
  job,
  index,
  steps,
  navigate,
  hint,
  step,
  auto,
  setAuto,
  nextReady,
  next,
  settings,
  canGenerate,
  generate,
  targetEpisode,
  onError,
}) {
  const { t } = useLocale();
  const { project } = useProject();
  const completed = project.panels.filter((p) =>
    project.images.some((i) => i.index === p.index && i.dataUrl),
  ).length;
  const needsImages =
    configured(settings, "image") && completed < project.panels.length;

  return (
    <footer className="action-bar">
      <button
        className="back-button"
        aria-label={t("back")}
        disabled={!!job || index === 0}
        onClick={() => navigate(steps[index - 1])}
      >
        <ArrowLeftIcon width={16} height={16} />
        <span className="back-label">{t("back")}</span>
      </button>

      <div className="action-hint" aria-live="polite">
        {job ? (
          <div className="job-progress">
            <span className="job-progress-text">
              {t(job.stage)} · {job.completed}/{job.total}
            </span>
            <progress value={job.completed} max={job.total} />
          </div>
        ) : (
          <span>{hint}</span>
        )}
      </div>

      {job ? (
        <button
          className="btn-danger"
          onClick={() => job.controller.abort()}
        >
          {t("stop")}
        </button>
      ) : (
        <div className="primary-actions">
          {step === "artwork" &&
            project.imagePrompts.length > 0 &&
            needsImages && <ExportMenu primary={false} onError={onError} />}
          {step !== "setup" && step !== "artwork" && (
            <label className="check auto-toggle" title={t("auto")}>
              <input
                type="checkbox"
                aria-label={t("auto")}
                checked={auto}
                onChange={(e) => setAuto(e.target.checked)}
              />
              <span className="auto-label">{t("auto")}</span>
              <span className="auto-short" aria-hidden="true">
                <ZapIcon width={14} height={14} />
              </span>
            </label>
          )}
          {step === "artwork" &&
          project.imagePrompts.length > 0 &&
          !needsImages ? (
            <ExportMenu onError={onError} />
          ) : (
            <button
              className="primary"
              disabled={!nextReady && !canGenerate}
              onClick={() =>
                canGenerate ? generate(step, targetEpisode) : next()
              }
            >
              {t(
                canGenerate
                  ? "generate"
                  : step === "setup"
                    ? "start"
                    : step === "artwork"
                      ? !project.imagePrompts.length
                        ? "buildImages"
                        : "generateImages"
                      : "next",
              )}
              {step === "artwork" &&
                project.imagePrompts.length > 0 &&
                `（${completed}/${project.panels.length}）`}
            </button>
          )}
        </div>
      )}
    </footer>
  );
}
