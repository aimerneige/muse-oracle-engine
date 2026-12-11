import { useProject } from "../store/ProjectStore.jsx";
import { useLocale } from "../i18n/LocaleProvider.jsx";
import { clearedStoryboard } from "../store/actions.js";
import { CheckIcon, PlusIcon } from "./Icons.jsx";
import { AutoTextarea } from "./StoryboardView.jsx";

export default function OutlineView() {
  const { project, patchProject, job } = useProject();
  const { t } = useLocale();
  const outline = project.longOutline;
  if (!outline) return null;
  const four = project.storyMode === "four";
  const allSelected =
    four &&
    outline.episodes.length > 0 &&
    outline.episodes.every((e) =>
      project.selectedFourPanelStories.includes(e.episode),
    );

  const select = (selectedFourPanelStories) =>
    patchProject({ ...clearedStoryboard, selectedFourPanelStories });

  const edit = (episode, field, value) =>
    patchProject({
      ...clearedStoryboard,
      longOutline: {
        ...outline,
        episodes: outline.episodes.map((e) =>
          e.episode === episode ? { ...e, [field]: value } : e,
        ),
      },
    });

  return (
    <section className="outline-view">
      <div className="card-section outline-meta">
        <div className="outline-meta-grid">
          <label>
            {t("title")}
            <input
              value={outline.title || ""}
              disabled={!!job}
              onChange={(e) =>
                patchProject({
                  ...clearedStoryboard,
                  longOutline: { ...outline, title: e.target.value },
                })
              }
            />
          </label>
          <label>
            {t("summary")}
            <AutoTextarea
              className="outline-summary-input"
              rows={3}
              value={outline.summary || ""}
              disabled={!!job}
              onChange={(e) =>
                patchProject({
                  ...clearedStoryboard,
                  longOutline: { ...outline, summary: e.target.value },
                })
              }
            />
          </label>
        </div>
      </div>

      {four && (
        <div className="candidate-toolbar">
          <p className="section-desc">{t("candidateGuide")}</p>
          <button
            type="button"
            className="btn-subtle"
            onClick={() =>
              select(
                allSelected ? [] : outline.episodes.map((e) => e.episode),
              )
            }
            disabled={!!job}
          >
            {t(allSelected ? "deselectAll" : "all")}
          </button>
        </div>
      )}

      <div className="candidate-grid">
        {outline.episodes.map((e) => {
          const isSelected = project.selectedFourPanelStories.includes(
            e.episode,
          );
          return (
            <article
              key={e.episode}
              className={"outline-card" + (isSelected ? " is-selected" : "")}
            >
              {four && (
                <button
                  type="button"
                  className="candidate-select"
                  disabled={!!job}
                  aria-pressed={isSelected}
                  onClick={() =>
                    select(
                      isSelected
                        ? project.selectedFourPanelStories.filter(
                            (n) => n !== e.episode,
                          )
                        : [...project.selectedFourPanelStories, e.episode],
                    )
                  }
                >
                  <div className="candidate-select-head">
                    <span className="badge badge-muted">
                      {t("episode", { n: e.episode })}
                    </span>
                    <span
                      className={
                        "select-indicator" + (isSelected ? " is-selected" : "")
                      }
                      aria-hidden="true"
                    >
                      {isSelected ? (
                        <CheckIcon width={13} height={13} />
                      ) : (
                        <PlusIcon width={13} height={13} />
                      )}
                    </span>
                  </div>
                  <strong>{e.title}</strong>
                  <p>{e.summary}</p>
                </button>
              )}
              <details open={!four} className="outline-edit-details">
                <summary>
                  {four ? t("edit") : t("episode", { n: e.episode })}
                </summary>
                <div className="outline-edit-fields">
                  <label>
                    {t("title")}
                    <input
                      value={e.title}
                      disabled={!!job}
                      onChange={(event) =>
                        edit(e.episode, "title", event.target.value)
                      }
                    />
                  </label>
                  <label>
                    {t("summary")}
                    <AutoTextarea
                      className="episode-summary-input"
                      rows={4}
                      value={e.summary}
                      disabled={!!job}
                      onChange={(event) =>
                        edit(e.episode, "summary", event.target.value)
                      }
                    />
                  </label>
                </div>
              </details>
            </article>
          );
        })}
      </div>
    </section>
  );
}
