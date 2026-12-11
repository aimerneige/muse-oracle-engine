import { useProject } from "../store/ProjectStore.jsx";
import { useLocale } from "../i18n/LocaleProvider.jsx";
import { buildImages } from "../store/actions.js";
import { configured } from "../store/selectors.js";
import { imageDownloadFilename } from "../engine/exporters.js";
import { AutoTextarea } from "../components/StoryboardView.jsx";
import {
  CopyIcon,
  DownloadIcon,
  ImageIcon,
  RefreshIcon,
  SparklesIcon,
} from "../components/Icons.jsx";

function excerpt(content) {
  const text = content
    .replace(/```[^\n]*\n?/g, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/^\s*(?:#{1,6}\s*|>\s*|[-+*]\s+|\d+[.)]\s+)/gm, "")
    .replace(/[*_`~#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 100 ? text.slice(0, 100) + "…" : text;
}

export default function ArtworkStep({
  data,
  onCopy,
  onGenerate,
  onLightbox,
}) {
  const { project, settings, characterSettings, update, patchProject, job } =
    useProject();
  const { t } = useLocale();
  const configuredImage = configured(settings, "image");
  const hasPrompts = project.imagePrompts.length > 0;

  return (
    <section className="artwork-step">
      <div className="artwork-intro">
        <p className="section-desc">
          {hasPrompts ? t("imageHelp") : t("artworkEmptyPromptHint")}
        </p>
        <div className="toolbar">
          <button
            type="button"
            className={hasPrompts ? "btn-subtle" : "btn-accent-soft"}
            disabled={!!job}
            onClick={() =>
              update({ project: buildImages(data, project, characterSettings) })
            }
          >
            <SparklesIcon width={15} height={15} />
            {t("buildImages")}
          </button>
        </div>
      </div>

      <div className="image-grid">
        {project.panels.map((panel, i) => {
          const prompt = project.imagePrompts.find(
            (p) => p.index === panel.index,
          );
          const image = project.images.find((p) => p.index === panel.index);
          const isDone = !!image?.dataUrl;
          const isGenerating = image?.status === "generating";
          const isFailed = image?.status === "failed";

          return (
            <article
              className="panel-card"
              key={panel.index}
              data-panel={panel.index}
            >
              <details className="episode-group" open>
                <summary className="panel-card-head">
                  <span className="panel-card-title">
                    {t("episode", {
                      n: project.longEpisodes[i]?.episode || panel.index,
                    })}{" "}
                    · {isDone ? "1/1" : "0/1"}
                  </span>
                  <span
                    className={
                      "badge " +
                      (isDone
                        ? "badge-success"
                        : isFailed
                          ? "badge-danger"
                          : isGenerating
                            ? "badge-accent"
                            : "badge-muted")
                    }
                  >
                    {t(
                      isDone
                        ? "completed"
                        : isGenerating
                          ? "generating"
                          : isFailed
                            ? "failed"
                            : "pending",
                    )}
                  </span>
                </summary>

                <details className="excerpt-drawer">
                  <summary className="panel-excerpt">
                    {excerpt(panel.content)}
                  </summary>
                  <label className="scene-editor">
                    {t("edit")}
                    <AutoTextarea
                      rows={2}
                      disabled={!!job}
                      value={panel.content}
                      onChange={(e) =>
                        patchProject({
                          panels: project.panels.map((p) =>
                            p.index === panel.index
                              ? { ...p, content: e.target.value }
                              : p,
                          ),
                          imagePrompts: [],
                          images: [],
                        })
                      }
                    />
                  </label>
                </details>

                <div
                  className={
                    "image-area " + (isGenerating ? "skeleton" : "")
                  }
                >
                  {isDone ? (
                    <button
                      type="button"
                      className="image-button"
                      title={t("artworkClickZoom")}
                      onClick={() => onLightbox(image)}
                    >
                      <img
                        src={image.dataUrl}
                        alt={t("panel", { n: panel.index })}
                      />
                    </button>
                  ) : (
                    <div className="image-placeholder">
                      <ImageIcon width={26} height={26} />
                      <p>
                        {t(
                          isGenerating
                            ? "generating"
                            : isFailed
                              ? "failed"
                              : configuredImage
                                ? "pending"
                                : "imageManual",
                        )}
                      </p>
                    </div>
                  )}
                </div>

                {image?.error && (
                  <p className="error status-callout" role="alert">
                    {image.error}
                  </p>
                )}

                <details className="prompt-preview">
                  <summary>{t("prompt")}</summary>
                  <textarea readOnly rows={5} value={prompt?.prompt || ""} />
                </details>

                <div className="toolbar panel-card-actions">
                  <button
                    type="button"
                    className="btn-subtle"
                    disabled={!prompt}
                    onClick={() => onCopy(prompt.prompt)}
                  >
                    <CopyIcon width={14} height={14} />
                    {t("copy")}
                  </button>
                  <button
                    type="button"
                    className="btn-subtle"
                    disabled={!!job || !configuredImage}
                    onClick={() =>
                      onGenerate("artwork", undefined, panel.index)
                    }
                  >
                    <RefreshIcon width={14} height={14} />
                    {t(isFailed ? "retry" : "regenerate")}
                  </button>
                  {isDone && (
                    <a
                      className="btn-link-download"
                      href={image.dataUrl}
                      download={imageDownloadFilename(panel.index)}
                    >
                      <DownloadIcon width={14} height={14} />
                      {t("download")}
                    </a>
                  )}
                </div>
              </details>
            </article>
          );
        })}
      </div>
    </section>
  );
}
